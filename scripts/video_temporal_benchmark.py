import json
import subprocess
import time
import urllib.request
from pathlib import Path

from gradio_client import Client, handle_file

SPACE_URL = "https://aahsann-verifai-deepfake-detector.hf.space"
# Public-domain / CC0 short face/person sample video (Wikimedia Commons)
SAMPLE_VIDEO_URL = "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c0/Big_Buck_Bunny_4K.webm/Big_Buck_Bunny_4K.webm.360p.vp9.webm"


def get_duration(video_path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(video_path),
        ],
        text=True,
    ).strip()
    return float(out)


def extract_clip(video_path: Path, start: float, duration: float, out_path: Path):
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-ss",
            str(start),
            "-i",
            str(video_path),
            "-t",
            str(duration),
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-an",
            str(out_path),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def main():
    work = Path("video_bench_tmp")
    work.mkdir(exist_ok=True)
    src = work / "sample.mp4"

    # Download a short 6-second clip from a public sample, or generate a 6s testsrc2 if blocked
    try:
        raw = work / "raw.webm"
        req = urllib.request.Request(SAMPLE_VIDEO_URL, headers={"User-Agent": "VerifAI-Bench/1.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw.write_bytes(resp.read())
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(raw), "-t", "6", "-c:v", "libx264", "-an", str(src)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except Exception as e:
        print(f"[warn] sample download failed ({e}), generating synthetic 6s video")
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc2=size=320x240:rate=25:duration=6",
                "-c:v",
                "libx264",
                str(src),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

    duration = get_duration(src)
    windows = [(0.0, 3.0), (1.5, 3.0), (3.0, 3.0)]

    client = Client(SPACE_URL)
    clip_results = []
    for idx, (start, dur) in enumerate(windows):
        clip_path = work / f"clip_{idx}.mp4"
        extract_clip(src, start, dur, clip_path)
        t0 = time.perf_counter()
        try:
            res = client.predict(video=handle_file(str(clip_path)), api_name="/analyze")
            lat_ms = (time.perf_counter() - t0) * 1000.0
            clip_results.append({
                "clip_index": idx,
                "start_sec": start,
                "end_sec": round(start + dur, 2),
                "latency_ms": round(lat_ms, 2),
                "raw_output": res,
            })
        except Exception as e:
            lat_ms = (time.perf_counter() - t0) * 1000.0
            clip_results.append({
                "clip_index": idx,
                "start_sec": start,
                "end_sec": round(start + dur, 2),
                "latency_ms": round(lat_ms, 2),
                "error": str(e),
            })

    summary = {
        "space_url": SPACE_URL,
        "duration_sec": round(duration, 2),
        "clips_analyzed": len(clip_results),
        "clip_results": clip_results,
    }
    print("VIDEO_TEMPORAL_BENCH_SUMMARY=" + json.dumps(summary, indent=2, default=str))


if __name__ == "__main__":
    main()
