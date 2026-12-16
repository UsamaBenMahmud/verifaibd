# VerifAI — ONNX INT8 Sequential Image Forensics Service

Lightweight FastAPI runtime using **only** `onnxruntime-cpu` + `numpy` + `pillow` (no `torch` or `transformers` in the runtime container).

## Included Pretrained Models (Apache-2.0)
1. `Ateeqq/ai-vs-human-image-detector` (SigLIP2, exported to ONNX INT8)
2. `prithivMLmods/Deep-Fake-Detector-v2-Model` (ViT-Base, exported to ONNX INT8)

## Local Export & Benchmark (Requires Python 3.11+ & ~2 GB Temp Disk)
```bash
python export_onnx_int8.py --out-dir ./models
```
Outputs quantized `*_int8.onnx` weights, `*_meta.json`, FP32-vs-INT8 `max_prob_diff`, `top1_match`, `ort_latency_ms`, and `rss_mb`.

## Deployment Note for Render Free (512 MB RAM)
- Sequential load/unload (`del sess; gc.collect()`) + `enable_mem_pattern=False` + `enable_cpu_mem_arena=False` minimizes peak RSS.
- **Do not deploy to Render Free 512 MB** until `export_onnx_int8.py` + `/analyze-image` peak `ram_mb` is verified `<= 450 MB` in a real Linux container.
