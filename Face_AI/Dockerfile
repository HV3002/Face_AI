# ===================================================
# Face_AI - production image (Flask web UI + CNN inference)
# Author: HarshaVardhan3002
# Repo:   https://github.com/HarshaVardhan3002/Face_AI
# ===================================================
FROM python:3.9-slim

# System deps for dlib / opencv / ffmpeg
RUN apt-get -y update \
    && apt-get install -y --no-install-recommends \
        ffmpeg \
        git \
        build-essential \
        cmake \
        libgl1 \
        libglib2.0-0 \
    && apt-get clean && rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/*

WORKDIR /app

COPY requirements.txt ./
RUN pip3 install --no-cache-dir -r requirements.txt

COPY ./ ./

EXPOSE 5000
ENV PYTHONUNBUFFERED=1
ENV PORT=5000
ENV FACE_DETECTOR=dlib

# Default: start the web UI so `docker run -p 5000:5000 face-ai` just works.
CMD ["python", "app.py"]
