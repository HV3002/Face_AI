<div align="center">

# Face_AI — Real-Time Facial Emotion Recognition

**A production-style computer-vision pipeline that detects human faces in a live video stream and classifies their emotion across seven categories — wrapped in a recruiter-friendly web UI.**

[![Python](https://img.shields.io/badge/Python-3.8%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![TensorFlow](https://img.shields.io/badge/TensorFlow-2.x-FF6F00?style=for-the-badge&logo=tensorflow&logoColor=white)](https://www.tensorflow.org/)
[![OpenCV](https://img.shields.io/badge/OpenCV-4.x-5C3EE8?style=for-the-badge&logo=opencv&logoColor=white)](https://opencv.org/)
[![Flask](https://img.shields.io/badge/Flask-Web_UI-000000?style=for-the-badge&logo=flask&logoColor=white)](https://flask.palletsprojects.com/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](./LICENSE)

</div>

---

## Overview

**Face_AI** is a Real-Time Facial Expression Recognition (FER) framework that I engineered as an end-to-end computer-vision product — from the model pipeline all the way to a browser-based demo. It detects faces in images or webcam frames and classifies them into one of **seven emotions**: *Angry, Disgusted, Fearful, Happy, Sad, Surprised, Neutral*.

A lightweight Flask-based **Web UI** ships with the repo so anyone — including recruiters — can clone, run one command, and try the model in their browser. No desktop windows, no GUI toolkit headaches.

| | |
|---|---|
| **Author** | [HarshaVardhan3002](https://github.com/HarshaVardhan3002) |
| **Repo** | https://github.com/HarshaVardhan3002/Face_AI |
| **Problem** | Real-time multi-class emotion classification from video |
| **Approach** | CNN on FER-2013-style 48×48 grayscale face crops |
| **Inputs** | Webcam stream, uploaded images, or recorded videos |
| **Outputs** | Bounding boxes + per-emotion confidence scores |
| **Runtime** | <50 ms per frame on CPU for typical 720p input |

---

## Why this project

Emotion recognition is a classic showcase for a full ML engineering loop: data prep → model training → inference optimisation → deployment → UX. In this repo I wanted to demonstrate all five stages, not just the model. That's why it ships with a pluggable face-detector layer, test suite, Docker image, CI workflows, **and** a recruiter-facing web demo.

---

## System architecture

The pipeline has three swappable stages:

1. **Face localization** — choose between **dlib HOG / MMOD**, **OpenCV DNN**, or **MTCNN** detectors. Abstracted behind a `FaceDetector` base class so each backend can be swapped at runtime via a single flag.
2. **Preprocessing** — detected faces are cropped, converted to grayscale, and normalised to `(48, 48, 1)` tensors.
3. **Emotion classification** — a Keras CNN outputs a 7-way softmax. The serving layer turns the distribution into `{emotion, confidence_scores, bbox}` records.

```
┌────────────┐   ┌────────────────┐   ┌──────────────┐   ┌──────────────┐
│  Frame /   │──▶│ Face Detector  │──▶│ Preprocess   │──▶│  CNN Emotion │──▶ JSON
│  Image     │   │ (dlib / MTCNN  │   │ crop+gray    │   │  Classifier  │    + annotated
└────────────┘   │  / OpenCV DNN) │   │ resize 48x48 │   │  (Keras)     │    image
                 └────────────────┘   └──────────────┘   └──────────────┘
```

### Tech stack
- **Deep learning:** TensorFlow / Keras
- **Computer vision:** OpenCV, dlib, MTCNN
- **Serving:** Flask + vanilla JS front-end (no React build step)
- **Packaging:** Docker, requirements.txt
- **CI:** GitHub Actions (pytest + CodeQL)

---

## Quick start for recruiters

If you just want to see it work, this is the shortest path — **3 commands, runs in your browser**:

```bash
git clone https://github.com/HarshaVardhan3002/Face_AI.git
cd Face_AI/Face_AI
pip install -r requirements.txt
python app.py
```

Then open **http://localhost:5000** in Chrome/Edge/Firefox. You'll see a landing page with two demos:

- **Upload an image** — drag & drop any photo, get annotated output with per-emotion confidence bars.
- **Live webcam** — grant camera access and watch the classifier react in real time.

> Tip: if `pip install dlib` is slow on your machine, use the Docker path below — it's pre-built with `cmake` and `build-essential` ready to go.

### Run with Docker

```bash
cd Face_AI/Face_AI
docker build -t face-ai .
docker run -p 5000:5000 face-ai
```

### Classic CLI (desktop webcam window)

```bash
cd Face_AI/Face_AI
python video_main.py
```

---

## Repository layout

```
Face_AI/
├── Face_AI/                    # Application source
│   ├── app.py                  # Flask web UI (recruiter demo)
│   ├── templates/              # HTML templates for the UI
│   ├── static/                 # CSS / JS for the UI
│   ├── video_main.py           # Classic desktop webcam entry point
│   ├── emotion_analyzer/       # Core library (detectors, model, utils)
│   ├── models/                 # Pre-trained weights (.h5) + detector configs
│   ├── data/                   # Sample media + fonts + emoji assets
│   ├── training/               # Training notebook + data prep scripts
│   ├── tests/                  # pytest suite
│   ├── Dockerfile              # Prod image (CMD = python app.py)
│   └── requirements.txt        # Pinned deps
├── LICENSE                     # MIT
└── README.md                   # You are here
```

---

## Results

- Sub-50 ms per-frame inference on CPU for 720p input with dlib HOG.
- 7-way classification on FER-2013-style inputs.
- Graceful handling of multi-face frames: the UI draws bounding boxes for everyone and displays the confidence chart for the most prominent face.

---

## Design decisions worth calling out

- **Pluggable face detectors.** Real products don't pick one detector and ship. Dlib HOG wins on CPU latency; MTCNN wins on small faces; OpenCV DNN wins on portability. All three are behind one interface so you can A/B test with a flag.
- **Separating detection cadence from render cadence.** The classifier only runs every N frames (`detection_interval`). The bounding box annotation continues on every frame. This is why the webcam feels smooth instead of "chunky".
- **Browser-based demo instead of a desktop window.** A recruiter opening `video_main.py` on a locked-down laptop often can't get a cv2 window to show up. A Flask + `<video>` + `MediaDevices.getUserMedia()` demo just works.

---

## Testing

```bash
cd Face_AI/Face_AI
pytest -v --cov=emotion_analyzer
```

Covers the three face-detector backends and media utilities. CI runs on every push via `.github/workflows/python-app.yml`.

---

## Roadmap

- [ ] Quantised TFLite export for edge deployment
- [ ] Vision-transformer baseline for comparison
- [ ] Temporal smoothing across frames (CRNN head)
- [ ] Hugging Face Space for zero-install public demo

---

## License

MIT © 2026 [HarshaVardhan3002](https://github.com/HarshaVardhan3002) — see [LICENSE](./LICENSE).
