---
title: VerifAI Pretrained Image Forensics API
emoji: 🔍
colorFrom: cyan
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# VerifAI Pretrained Image Forensics Space

Independent FastAPI CPU inference Space for VerifAI Chat (`/chat`) image forensics:
- **AI-Generated Image Detection:** `Ateeqq/ai-vs-human-image-detector` (SigLIP2, Apache-2.0, 354.4 MB)
- **Deepfake / Manipulation Screening:** `prithivMLmods/Deep-Fake-Detector-v2-Model` (ViT-Base, Apache-2.0, 327.3 MB)

Processes uploaded images in memory (`BytesIO`) with zero disk persistence and leaves VerifAI's video detection Space (`aahsann/verifai-deepfake-detector`) untouched.
