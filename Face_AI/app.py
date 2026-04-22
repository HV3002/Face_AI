# ---- coding: utf-8 ----
# ===================================================
# Author: HarshaVardhan3002
# Repo:   https://github.com/HarshaVardhan3002/Face_AI
# ===================================================
"""Flask web UI for the Face_AI emotion-recognition pipeline.

Run:
    python app.py

Then open http://localhost:5000 in your browser.

Endpoints
---------
GET  /               -> landing page (templates/index.html)
POST /api/predict    -> accepts either:
                          * multipart form-data with field "image"
                          * JSON body { "image": "<base64 dataURL or raw b64>" }
                        returns JSON:
                          { "faces": [ {bbox, emotion, confidence_scores} ],
                            "annotated": "<base64 PNG>",
                            "latency_ms": <float> }
GET  /api/health     -> quick liveness probe (includes detector info).
"""
# ===================================================
import base64
import io
import os
import sys
import time
import traceback
from typing import Any, Dict, List, Tuple

import cv2
import numpy as np
from flask import Flask, jsonify, render_template, request

# Make sure the package root is importable when running `python app.py`
_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)

from emotion_analyzer.emotion_detector import EmotionDetector  # noqa: E402
from emotion_analyzer.logger import LoggerFactory  # noqa: E402

logger = LoggerFactory(logger_name=__name__).get_logger()

# -------------------------------------------------------------------
# Flask setup
# -------------------------------------------------------------------
app = Flask(__name__, template_folder="templates", static_folder="static")
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024  # 16 MB upload cap

# Which face detector to use for the web demo. dlib HOG is the fastest on CPU.
FACE_DETECTOR_BACKEND = os.environ.get("FACE_DETECTOR", "dlib")
MODEL_DIR = os.environ.get("MODEL_DIR", "models")

# Build the detector once at boot (slow) instead of per-request (unusable).
logger.info("Loading EmotionDetector with backend=%s ...", FACE_DETECTOR_BACKEND)
try:
    DETECTOR = EmotionDetector(
        model_loc=MODEL_DIR,
        face_detection_threshold=0.0,
        face_detector=FACE_DETECTOR_BACKEND,
    )
    logger.info("Detector ready.")
except Exception as exc:
    logger.error("Failed to load detector: %s", exc)
    DETECTOR = None


# Palette for the seven emotions, matches the front-end CSS.
EMOTION_COLORS = {
    "Angry":     (84,  57,  239),   # red
    "Disgusted": (50,  205, 50),    # green
    "Fearful":   (139, 0,   255),   # purple
    "Happy":     (0,   215, 255),   # yellow
    "Sad":       (255, 144, 30),    # blue
    "Surprised": (203, 192, 255),   # pink
    "Neutral":   (200, 200, 200),   # grey
}


# -------------------------------------------------------------------
# Helpers
# -------------------------------------------------------------------
def _decode_image_from_request() -> np.ndarray:
    """Read an image either from multipart upload or JSON base64 payload."""
    if "image" in request.files:
        file = request.files["image"]
        buf = np.frombuffer(file.read(), np.uint8)
        img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("Could not decode uploaded image")
        return img

    payload: Dict[str, Any] = request.get_json(silent=True) or {}
    b64 = payload.get("image", "")
    if not b64:
        raise ValueError("No image provided (expected file 'image' or JSON 'image')")

    if b64.startswith("data:"):
        b64 = b64.split(",", 1)[1]
    raw = base64.b64decode(b64)
    buf = np.frombuffer(raw, np.uint8)
    img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Could not decode base64 image")
    return img


def _annotate(image_bgr: np.ndarray, faces: List[Dict[str, Any]]) -> np.ndarray:
    """Draw bounding boxes + top emotion labels on a copy of the image."""
    out = image_bgr.copy()
    for face in faces:
        x1, y1, x2, y2 = [int(v) for v in face["bbox"]]
        color = EMOTION_COLORS.get(face["emotion"], (0, 255, 0))
        cv2.rectangle(out, (x1, y1), (x2, y2), color, 2)
        label = f"{face['emotion']} ({float(face['top_confidence']):.0f}%)"
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2)
        cv2.rectangle(out, (x1, max(0, y1 - th - 10)), (x1 + tw + 10, y1), color, -1)
        cv2.putText(
            out, label, (x1 + 5, max(0, y1 - 6)),
            cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2, cv2.LINE_AA,
        )
    return out


def _encode_png_b64(image_bgr: np.ndarray) -> str:
    ok, enc = cv2.imencode(".png", image_bgr)
    if not ok:
        raise RuntimeError("Failed to PNG-encode annotated image")
    return base64.b64encode(enc.tobytes()).decode("ascii")


def _serialise_faces(raw_faces: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Convert Decimal / numpy types into plain python for JSON."""
    out = []
    for f in raw_faces:
        scores = {k: float(v) for k, v in f["confidence_scores"].items()}
        top_emotion = max(scores, key=scores.get)
        out.append({
            "bbox": [int(v) for v in f["bbox"]],
            "emotion": f["emotion"],
            "top_confidence": scores[top_emotion],
            "confidence_scores": scores,
        })
    return out


# -------------------------------------------------------------------
# Routes
# -------------------------------------------------------------------
@app.route("/")
def index():
    return render_template("index.html", backend=FACE_DETECTOR_BACKEND)


@app.route("/api/health")
def health():
    return jsonify({
        "status": "ok" if DETECTOR is not None else "degraded",
        "detector": FACE_DETECTOR_BACKEND,
        "emotions": ["Angry", "Disgusted", "Fearful", "Happy",
                     "Sad", "Surprised", "Neutral"],
    })


@app.route("/api/predict", methods=["POST"])
def predict():
    if DETECTOR is None:
        return jsonify({"error": "Detector failed to load at boot"}), 503

    try:
        image_bgr = _decode_image_from_request()
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400

    try:
        # The internal detectors expect RGB
        image_rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)
        t0 = time.time()
        raw_faces = DETECTOR.detect_emotion(image_rgb)
        latency_ms = (time.time() - t0) * 1000.0
        faces = _serialise_faces(raw_faces)
        annotated = _annotate(image_bgr, faces)
        return jsonify({
            "faces": faces,
            "annotated": _encode_png_b64(annotated),
            "latency_ms": round(latency_ms, 1),
        })
    except Exception as exc:
        logger.error("predict() failed: %s\n%s", exc, traceback.format_exc())
        return jsonify({"error": "inference failed", "detail": str(exc)}), 500


if __name__ == "__main__":
    # host 0.0.0.0 so it works inside Docker too
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False, threaded=True)
