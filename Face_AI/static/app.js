// ===================================================
// Face_AI web demo front-end
// Author: HarshaVardhan3002
// ===================================================

const EMOTIONS = ["Angry", "Disgusted", "Fearful", "Happy", "Sad", "Surprised", "Neutral"];
const EMOJI = {
  Angry:     "😠",
  Disgusted: "🤢",
  Fearful:   "😨",
  Happy:     "😄",
  Sad:       "😢",
  Surprised: "😲",
  Neutral:   "😐",
};

// ---------------- Tabs ----------------
document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    const target = tab.dataset.tab;
    document.querySelectorAll(".panel").forEach(p => {
      p.classList.toggle("hidden", p.dataset.panel !== target);
    });
  });
});

// ---------------- Helpers ----------------
function renderBars(containerId, scores) {
  const el = document.getElementById(containerId);
  if (!scores) { el.innerHTML = ""; return; }
  const rows = EMOTIONS.map(e => {
    const v = Number(scores[e] ?? 0);
    return `
      <div class="bar-row">
        <div class="bar-label">${EMOJI[e]} ${e}</div>
        <div class="bar-track"><div class="bar-fill tint-${e}" style="width:${v.toFixed(1)}%"></div></div>
        <div class="bar-val">${v.toFixed(1)}%</div>
      </div>
    `;
  }).join("");
  el.innerHTML = rows;
}

function setVerdict(emojiId, labelId, face) {
  const emoji = document.getElementById(emojiId);
  const label = document.getElementById(labelId);
  if (!face) {
    emoji.textContent = "🙂";
    label.textContent = "No face detected.";
    return;
  }
  emoji.textContent = EMOJI[face.emotion] || "❓";
  label.innerHTML = `${face.emotion} <span class="verdict-sub">(${face.top_confidence.toFixed(1)}% confidence)</span>`;
}

async function postImage(blob) {
  const fd = new FormData();
  fd.append("image", blob, "frame.png");
  const resp = await fetch("/api/predict", { method: "POST", body: fd });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${resp.status}`);
  }
  return resp.json();
}

function drawOverlay(canvas, video, faces) {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return;
  // Keep canvas internal size matched to the video feed
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);
  ctx.lineWidth = Math.max(2, Math.round(w / 320));
  ctx.font = `${Math.max(14, Math.round(w / 40))}px -apple-system, Segoe UI, Roboto, sans-serif`;
  ctx.textBaseline = "top";

  const tints = {
    Angry: "#ef4444", Disgusted: "#22c55e", Fearful: "#8b5cf6",
    Happy: "#facc15", Sad: "#3b82f6", Surprised: "#ec4899", Neutral: "#94a3b8",
  };

  (faces || []).forEach(f => {
    const [x1, y1, x2, y2] = f.bbox;
    const color = tints[f.emotion] || "#22c55e";
    ctx.strokeStyle = color;
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    const label = `${f.emotion} ${f.top_confidence.toFixed(0)}%`;
    const padding = 4;
    const textW = ctx.measureText(label).width;
    const textH = parseInt(ctx.font, 10) + 4;
    ctx.fillStyle = color;
    ctx.fillRect(x1, Math.max(0, y1 - textH - padding), textW + padding * 2, textH + padding);
    ctx.fillStyle = "white";
    ctx.fillText(label, x1 + padding, Math.max(0, y1 - textH));
  });
}

// ---------------- Webcam ----------------
const video = document.getElementById("webcam");
const overlay = document.getElementById("webcamOverlay");
const btnStart = document.getElementById("btnStart");
const btnStop = document.getElementById("btnStop");
const webcamStatus = document.getElementById("webcamStatus");
const latencyEl = document.getElementById("latency");
const intervalMs = document.getElementById("intervalMs");

let mediaStream = null;
let sampleTimer = null;
let inFlight = false;
let offscreen = null;

btnStart.addEventListener("click", async () => {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    webcamStatus.textContent = "Camera API unavailable";
    webcamStatus.classList.add("err");
    return;
  }
  try {
    webcamStatus.textContent = "Requesting camera...";
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      audio: false,
    });
    video.srcObject = mediaStream;
    await video.play();
    webcamStatus.textContent = "Live";
    webcamStatus.classList.remove("err");
    webcamStatus.classList.add("ok");
    btnStart.disabled = true;
    btnStop.disabled = false;
    offscreen = document.createElement("canvas");
    scheduleSample();
  } catch (e) {
    webcamStatus.textContent = "Blocked: " + (e.message || "denied");
    webcamStatus.classList.add("err");
  }
});

btnStop.addEventListener("click", () => {
  stopWebcam();
});

function stopWebcam() {
  if (mediaStream) {
    mediaStream.getTracks().forEach(t => t.stop());
    mediaStream = null;
  }
  video.srcObject = null;
  if (sampleTimer) { clearTimeout(sampleTimer); sampleTimer = null; }
  btnStart.disabled = false;
  btnStop.disabled = true;
  webcamStatus.textContent = "Idle";
  webcamStatus.classList.remove("ok", "err");
  const ctx = overlay.getContext("2d");
  ctx && ctx.clearRect(0, 0, overlay.width, overlay.height);
}

function scheduleSample() {
  const ms = Number(intervalMs.value) || 700;
  sampleTimer = setTimeout(runSample, ms);
}

async function runSample() {
  if (!mediaStream) return;
  if (inFlight) { scheduleSample(); return; }
  const w = video.videoWidth, h = video.videoHeight;
  if (!w || !h) { scheduleSample(); return; }

  inFlight = true;
  try {
    offscreen.width = w;
    offscreen.height = h;
    const ctx = offscreen.getContext("2d");
    ctx.drawImage(video, 0, 0, w, h);
    const blob = await new Promise(res => offscreen.toBlob(res, "image/jpeg", 0.8));
    const t0 = performance.now();
    const result = await postImage(blob);
    const elapsed = performance.now() - t0;
    latencyEl.textContent = `${result.latency_ms} ms model / ${elapsed.toFixed(0)} ms round-trip`;
    drawOverlay(overlay, video, result.faces);
    const top = (result.faces || []).sort((a, b) => b.top_confidence - a.top_confidence)[0];
    setVerdict("verdictEmoji", "verdictLabel", top);
    renderBars("bars", top ? top.confidence_scores : null);
  } catch (err) {
    webcamStatus.textContent = "Error: " + err.message;
    webcamStatus.classList.add("err");
  } finally {
    inFlight = false;
    if (mediaStream) scheduleSample();
  }
}

// ---------------- Upload ----------------
const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const previewImg = document.getElementById("previewImg");
const btnAnalyze = document.getElementById("btnAnalyze");
const btnClear = document.getElementById("btnClear");
const uploadStatus = document.getElementById("uploadStatus");
const uploadLatency = document.getElementById("uploadLatency");

let pendingFile = null;

function setPending(file) {
  pendingFile = file;
  btnAnalyze.disabled = !file;
  btnClear.disabled = !file;
  if (file) {
    const url = URL.createObjectURL(file);
    previewImg.src = url;
    uploadStatus.textContent = `Loaded: ${file.name}`;
  } else {
    previewImg.removeAttribute("src");
    uploadStatus.textContent = "Idle";
    uploadStatus.classList.remove("ok", "err");
    uploadLatency.textContent = "—";
    setVerdict("uploadEmoji", "uploadLabel", null);
    document.getElementById("uploadLabel").textContent = "Upload an image to begin.";
    document.getElementById("uploadEmoji").textContent = "🖼️";
    renderBars("uploadBars", null);
  }
}

dropzone.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", (e) => {
  const f = e.target.files && e.target.files[0];
  if (f) setPending(f);
});
["dragenter", "dragover"].forEach(evt => dropzone.addEventListener(evt, e => {
  e.preventDefault(); dropzone.classList.add("drag");
}));
["dragleave", "drop"].forEach(evt => dropzone.addEventListener(evt, e => {
  e.preventDefault(); dropzone.classList.remove("drag");
}));
dropzone.addEventListener("drop", e => {
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) setPending(f);
});

btnClear.addEventListener("click", () => setPending(null));

btnAnalyze.addEventListener("click", async () => {
  if (!pendingFile) return;
  btnAnalyze.disabled = true;
  uploadStatus.textContent = "Analyzing...";
  uploadStatus.classList.remove("ok", "err");
  try {
    const result = await postImage(pendingFile);
    uploadLatency.textContent = `${result.latency_ms} ms model time`;
    uploadStatus.textContent = `Done · ${result.faces.length} face(s) detected`;
    uploadStatus.classList.add("ok");
    // Show annotated image
    previewImg.src = "data:image/png;base64," + result.annotated;
    const top = (result.faces || []).sort((a, b) => b.top_confidence - a.top_confidence)[0];
    setVerdict("uploadEmoji", "uploadLabel", top);
    renderBars("uploadBars", top ? top.confidence_scores : null);
  } catch (err) {
    uploadStatus.textContent = "Error: " + err.message;
    uploadStatus.classList.add("err");
  } finally {
    btnAnalyze.disabled = false;
  }
});

// Stop webcam if the user hides the tab (saves laptops)
document.addEventListener("visibilitychange", () => {
  if (document.hidden && mediaStream) stopWebcam();
});
