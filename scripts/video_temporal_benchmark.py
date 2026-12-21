import json
import subprocess
import time
from pathlib import Path

from gradio_client import Client, handle_file

SPACE_URL = "https://aahsann-verifai-deepfake-detector.hf.space"


def main():
    work = Path("video_bench_tmp")
    work.mkdir(exist_ok=True)
    src = work / "sample.mp4"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=320x240:rate=25:duration=3",
            "-c:v",
            "libx264",
            str(src),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    client = Client(SPACE_URL)

    t0 = time.perf_counter()
    analyze_res = client.predict(handle_file(str(src)), True, api_name="/analyze")
    analyze_ms = (time.perf_counter() - t0) * 1000.0

    t1 = time.perf_counter()
    try:
        explain_res = client.predict({"video": handle_file(str(src))}, api_name="/analyze_explainable")
        explain_err = None
    except Exception as e:
        explain_res = None
        explain_err = str(e)
    explain_ms = (time.perf_counter() - t1) * 1000.0

    print(
        "EXPLAINABLE_VALIDATION_SUMMARY="
        + json.dumps(
            {
                "analyze_ms": round(analyze_ms, 2),
                "analyze_ok": bool(analyze_res),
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
