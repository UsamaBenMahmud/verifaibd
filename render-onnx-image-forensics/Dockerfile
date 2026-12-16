# Stage 1: Export & INT8-quantize both Apache-2.0 models (never shipped in runtime image)
FROM python:3.11-slim AS builder

WORKDIR /build
RUN pip install --no-cache-dir \
    torch --index-url https://download.pytorch.org/whl/cpu && \
    pip install --no-cache-dir transformers onnx onnxscript onnxruntime onnxconverter-common pillow numpy

COPY export_onnx_int8.py .
RUN python export_onnx_int8.py --out-dir /build/models && \
    rm -f /build/models/*_fp32.onnx /build/models/*_prep.onnx /build/models/*_selective_int8.onnx /build/models/*_fp16.onnx /build/models/*_int8.onnx

# Stage 2: Minimal runtime image (NO torch, NO transformers)
FROM python:3.11-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    VERIFAI_ONNX_DIR=/app/models \
    PORT=10000

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --from=builder /build/models /app/models
COPY app.py .

EXPOSE 10000
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1"]
