# ---- coding: utf-8 ----
# ===================================================
# Author: HarshaVardhan3002
# Repo:   https://github.com/HarshaVardhan3002/Face_AI
# ===================================================
"""Description: Base class for emotion detectcion

Usage: python -m emotion_analyzer.emotion_detector_base

"""
# ===================================================
from abc import ABC, abstractmethod


class EmotionDetectorBase(ABC):
    @abstractmethod
    def detect_emotion(self):
        pass
