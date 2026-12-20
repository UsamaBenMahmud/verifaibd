import json
import urllib.request
from pathlib import Path

import cv2
import numpy as np

from yunet_face_gate import YuNetFaceGate

YUNET_URL = "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx"
PORTRAIT_URL = "https://picsum.photos/id/64/512/512"


def main():
    tmp = Path("yunet_ci_tmp")
    tmp.mkdir(exist_ok=True)
    model_path = tmp / "face_detection_yunet_2023mar.onnx"
    if not model_path.exists():
        urllib.request.urlretrieve(YUNET_URL, model_path)

    gate = YuNetFaceGate(str(model_path))

    # 1. No-face negative control (synthetic testsrc-like frames)
    no_face_frames = [np.full((240, 320, 3), 120, dtype=np.uint8) for _ in range(3)]
    no_face_res = gate.evaluate_clip_frames(no_face_frames)

    # 2. Genuine human portrait (3 slightly shifted frames to test tracking consistency)
    req = urllib.request.Request(PORTRAIT_URL, headers={"User-Agent": "VerifAI-Bench/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        arr = np.frombuffer(resp.read(), dtype=np.uint8)
    portrait = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    h, w = portrait.shape[:2]
    frames = [
        portrait,
        np.roll(portrait, 8, axis=1),
        np.roll(portrait, 16, axis=1),
    ]
    tracked = []
    for idx, f in enumerate(frames):
        boxes = gate.detect_frame(f)
        tracked.append({
            "frame": idx,
            "faces": [
                {
                    "track_id": b.track_id,
                    "box": [b.x, b.y, b.width, b.height],
                    "confidence": b.confidence,
                    "coverage": b.frame_coverage,
                }
                for b in boxes
            ],
        })

    print("YUNET_GATE_CI_SUMMARY=" + json.dumps({
        "no_face_gate": no_face_res,
        "portrait_tracking": tracked,
    }, indent=2))


if __name__ == "__main__":
    main()
