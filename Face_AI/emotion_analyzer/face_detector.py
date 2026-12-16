# ---- coding: utf-8 ----
# ===================================================
# Author: HV3002
# Repo:   https://github.com/HV3002/Face_AI
# ===================================================
"""Description: Abstract class for face detectors"""
# ===================================================
from abc import ABC, abstractmethod


class FaceDetector(ABC):
    @abstractmethod
    def detect_faces(self):
        pass
