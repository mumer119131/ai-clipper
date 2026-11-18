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
so the caller can preserve the full frame.
"""
import json
import os
import sys

SAMPLE_FPS = 4.0          # detections per second
DETECT_WIDTH = 960        # retain detail in small webcam faces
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

    cv2.setNumThreads(2)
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

    tracks = []

    # Walk short clips forward. Repeated seeks can re-decode the same long GOP
    # for every sample. Grab skipped frames without converting them to BGR.
    n_samples = max(1, int(duration * SAMPLE_FPS)) if duration else 1
    frame_number = -1
    for i in range(n_samples):
        target = round(i * fps / SAMPLE_FPS)
        if target <= frame_number:
            continue
        while frame_number < target and cap.grab():
            frame_number += 1
        if frame_number < target:
            break
        t = frame_number / fps
        ok, frame = cap.retrieve()
        if not ok or frame is None:
            continue
        small = cv2.resize(frame, (det_w, det_h))
        detections = detect_faces(small, det_w, det_h, yunet, haar, cv2)
        matched = set()
        for x, y, fw, fh, mouth in detections:
            center = (float(x + fw / 2) / det_w, float(y + fh / 2) / det_h)
            patch = mouth_patch(small, mouth, cv2)
            nearby = [
                (distance, j) for j, track in enumerate(tracks)
                if j not in matched and t - track["last"] <= 1.0
                and (distance := np.hypot(center[0] - track["center"][0],
                                         center[1] - track["center"][1])) < 0.12
            ]
            if nearby:
                _, j = min(nearby)
                track = tracks[j]
                if patch is not None and track["patch"] is not None:
                    # Contrast-normalized lower-face change downweights static artwork
                    # and uniform lighting changes. This is a motion cue, not lip sync.
                    track["motion"].append(float(np.mean(np.abs(patch - track["patch"]))))
            else:
                j = len(tracks)
                track = {"samples": [], "motion": []}
                tracks.append(track)
            matched.add(j)
            track.update(last=t, center=center, patch=patch)
            track["samples"].append((t, center[0]))

    cap.release()

    eligible = [track for track in tracks if len(track["samples"]) >= max(3, n_samples * 0.5)]
    raw = []
    if eligible:
        def activity(track):
            return float(np.median(track["motion"])) if track["motion"] else 0.0

        eligible.sort(key=activity, reverse=True)
        best = eligible[0]
        # Require facial activity even with one detection. A static portrait
        # can be the only face the detector sees in a wide frame.
        runner_up = activity(eligible[1]) if len(eligible) > 1 else 0.0
        if activity(best) >= max(0.12, 1.35 * runner_up):
            raw = best["samples"]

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


def detect_faces(frame, w, h, yunet, haar, cv2):
    """Return face boxes and lower-face regions centered on the mouth."""
    if yunet is not None:
        yunet.setInputSize((w, h))
        _, faces = yunet.detect(frame)
        if faces is None or len(faces) == 0:
            return []
        return [
            (x, y, fw, fh, ((mx1 + mx2) / 2, (my1 + my2) / 2, fw, fh))
            for x, y, fw, fh, _, _, _, _, _, _, mx1, my1, mx2, my2, _ in faces
        ]

    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    dets = haar.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(40, 40))
    return [(x, y, fw, fh, (x + fw / 2, y + fh * 0.72, fw, fh)) for x, y, fw, fh in dets]


def mouth_patch(frame, mouth, cv2):
    x, y, w, h = mouth
    height, width = frame.shape[:2]
    roi = frame[max(0, int(y - h * 0.16)):min(height, int(y + h * 0.16)),
                max(0, int(x - w * 0.28)):min(width, int(x + w * 0.28))]
    if roi.size == 0:
        return None
    gray = cv2.cvtColor(cv2.resize(roi, (24, 16)), cv2.COLOR_BGR2GRAY).astype("float32")
    return (gray - gray.mean()) / max(16.0, float(gray.std()))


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
