@echo off
REM ===================================================
REM One-command launcher for the Face_AI web demo (Windows).
REM Author: HarshaVardhan3002
REM ===================================================
cd /d "%~dp0"

if not exist ".venv" (
    echo [face_ai] Creating virtual environment in .venv ...
    python -m venv .venv
)

call .venv\Scripts\activate.bat

echo [face_ai] Installing dependencies (first run only is slow) ...
python -m pip install --upgrade pip >nul
python -m pip install -r requirements.txt

echo [face_ai] Starting web UI on http://localhost:5000 ...
python app.py
