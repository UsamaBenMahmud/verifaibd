import json
import subprocess
import time
import urllib.request
from pathlib import Path

import cv2
import numpy as np
from gradio_client import Client, handle_file

SPACE_URL = "https://aahsann-verifai-deepfake-detector.hf.space"
PORTRAIT_URL = "https://picsum.photos/id/64/512/512"


def main():
    work = Path("video_bench_tmp")
    work.mkdir(exist_ok=True)
    frames_dir = work / "frames"
    frames_dir.mkdir(exist_ok=True)

    req = urllib.request.Request(PORTRAIT_URL, headers={"User-Agent": "VerifAI-Bench/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        arr = np.frombuffer(resp.read(), dtype=np.uint8)
    portrait = cv2.imdecode(arr, cv2.IMREAD_COLOR)

    for i in range(15):
        shifted = np.roll(portrait, i * 2, axis=1)
        cv2.imwrite(str(frames_dir / f"f_{i:03d}.png"), shifted)

    face_vid = work / "face_fixture.mp4"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-framerate",
            "5",
            "-i",
            str(frames_dir / "f_%03d.png"),
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            str(face_vid),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    client = Client(SPACE_URL)
    t0 = time.perf_counter()
    try:
        explain_res = client.predict({"video": handle_file(str(face_vid))}, api_name="/analyze_explainable")
        explain_err = None
    except Exception as e:
        explain_res = None
        explain_err = str(e)
    explain_ms = (time.perf_counter() - t0) * 1000.0

    print(
        "FACE_EXPLAINABLE_SUMMARY="
        + json.dumps(
            {
                "fixture_source": PORTRAIT_URL,
                "fixture_note": "Controlled portrait-motion fixture for YuNet tracking & Grad-CAM execution only (not a deepfake).",
                "explain_ms": round(explain_ms, 2),
                "explain_res": explain_res,
                "explain_err": explain_err,
            },
            indent=2,
            default=str,
        )
    )


if __name__ == "__main__":
    main()
