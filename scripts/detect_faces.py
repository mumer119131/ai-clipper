#!/usr/bin/env python3
"""
Produce a horizontal pan track for face-aware vertical cropping.

Samples a clip at a few frames per second, detects the primary face in each
sampled frame, and emits a smoothed track of the normalized horizontal center
(0..1) the vertical crop should follow. Prints JSON to stdout:

    {
      "width": 1920, "height": 1080, "duration": 47.3, "hasFaces": true,
      "track": [{"t": 0.0, "x": 0.51}, {"t": 0.33, "x": 0.53}, ...]
    }

Detection uses OpenCV YuNet (DNN) when the model is present, else the bundled
Haar cascade. On any failure it exits 0 with hasFaces=false and an empty track
so the caller can fall back to a plain center crop.
"""
import json
import os
import sys

SAMPLE_FPS = 3.0          # detections per second
DETECT_WIDTH = 640        # downscale frames to this width before detecting
EMA_ALPHA = 0.2           # smoothing: lower = steadier, slower to follow
MODEL_PATH = os.path.join(os.path.dirname(__file__), "models", "face_detection_yunet_2023mar.onnx")


def emit(payload):
    print(json.dumps(payload))
    sys.exit(0)


def main():
    if len(sys.argv) < 2:
        emit({"hasFaces": False, "track": [], "error": "no input path"})

    input_path = sys.argv[1]

    try:
        import cv2
        import numpy as np
    except Exception as e:  # opencv not installed
        emit({"hasFaces": False, "track": [], "error": f"opencv unavailable: {e}"})

    cap = cv2.VideoCapture(input_path)
    if not cap.isOpened():
        emit({"hasFaces": False, "track": [], "error": "could not open video"})

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
    duration = total_frames / fps if fps else 0.0
    if width == 0 or height == 0:
        cap.release()
        emit({"hasFaces": False, "track": [], "error": "zero dimensions"})

    scale = DETECT_WIDTH / width
    det_w, det_h = DETECT_WIDTH, max(1, int(height * scale))

    # Prefer YuNet (accurate, handles off-angle faces); else Haar cascade.
    yunet = None
    haar = None
    if os.path.exists(MODEL_PATH):
        try:
            yunet = cv2.FaceDetectorYN.create(MODEL_PATH, "", (det_w, det_h), 0.6, 0.3, 5000)
        except Exception:
            yunet = None
    if yunet is None:
        haar = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")

    raw = []  # (t, x_norm) for sample times where a face was found

    # Seek to each sample timestamp so we only decode the frames we detect on,
    # instead of demuxing the whole stream.
    n_samples = max(1, int(duration * SAMPLE_FPS)) if duration else 1
    for i in range(n_samples):
        t = i / SAMPLE_FPS
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000.0)
        ok, frame = cap.read()
        if not ok or frame is None:
            continue
        small = cv2.resize(frame, (det_w, det_h))
        cx = detect_center_x(small, det_w, det_h, yunet, haar, cv2)
        if cx is not None:
            raw.append((t, cx))

    cap.release()

    if not raw:
        emit({
            "width": width, "height": height, "duration": duration,
            "hasFaces": False, "track": [],
        })

    # Fill, smooth (EMA), and build the output track.
    track = smooth_track(raw, duration)
    emit({
        "width": width, "height": height, "duration": duration,
        "hasFaces": True, "track": track,
    })


def detect_center_x(frame, w, h, yunet, haar, cv2):
    """Return normalized x (0..1) of the largest face, or None."""
    if yunet is not None:
        yunet.setInputSize((w, h))
        _, faces = yunet.detect(frame)
        if faces is None or len(faces) == 0:
            return None
        # faces[i] = [x, y, w, h, ...landmarks..., score]; pick the largest area
        best = max(faces, key=lambda f: f[2] * f[3])
        return float(best[0] + best[2] / 2.0) / w

    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    dets = haar.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(40, 40))
    if len(dets) == 0:
        return None
    x, y, fw, fh = max(dets, key=lambda d: d[2] * d[3])
    return float(x + fw / 2.0) / w


def smooth_track(raw, duration):
    """EMA-smooth the detected centers and clamp to [0.08, 0.92]."""
    smoothed = []
    ema = raw[0][1]
    for t, x in raw:
        ema = EMA_ALPHA * x + (1 - EMA_ALPHA) * ema
        clamped = max(0.08, min(0.92, ema))
        smoothed.append({"t": round(t, 3), "x": round(clamped, 4)})
    # Anchor the ends so interpolation covers the whole clip
    if smoothed[0]["t"] > 0:
        smoothed.insert(0, {"t": 0.0, "x": smoothed[0]["x"]})
    if duration and smoothed[-1]["t"] < duration:
        smoothed.append({"t": round(duration, 3), "x": smoothed[-1]["x"]})
    return smoothed


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        # Never hard-fail the pipeline over face detection
        emit({"hasFaces": False, "track": [], "error": str(e)})
