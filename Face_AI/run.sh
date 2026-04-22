#!/usr/bin/env bash
# ===================================================
# One-command launcher for the Face_AI web demo.
# Author: HarshaVardhan3002
# ===================================================
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -d ".venv" ]; then
  echo "[face_ai] Creating virtual environment in .venv ..."
  python3 -m venv .venv
fi

# shellcheck disable=SC1091
source .venv/bin/activate

echo "[face_ai] Installing dependencies (first run only is slow) ..."
pip install --upgrade pip >/dev/null
pip install -r requirements.txt

echo "[face_ai] Starting web UI on http://localhost:5000 ..."
exec python app.py
