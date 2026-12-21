"""
Phase 5: Isolated Grad-CAM preparation for the EfficientNet-B2 frame branch.
Produces a "Model Attribution Heatmap" mapped back to original frame coordinates.
Does NOT represent a confirmed pixel-level manipulation mask.
"""

from __future__ import annotations

from typing import Tuple

import numpy as np
import torch
import torch.nn.functional as F


class EfficientNetGradCAM:
    def __init__(self, model: torch.nn.Module, target_layer: torch.nn.Module):
        self.model = model
        self.target_layer = target_layer
        self.activations: torch.Tensor | None = None
        self.gradients: torch.Tensor | None = None
        self._fwd_handle = target_layer.register_forward_hook(self._save_activation)
        self._bwd_handle = target_layer.register_full_backward_hook(self._save_gradient)

    def _save_activation(self, _module, _inp, output):
        self.activations = output.detach()

    def _save_gradient(self, _module, _grad_input, grad_output):
        self.gradients = grad_output[0].detach()

    def compute_crop_heatmap(self, input_tensor: torch.Tensor, class_idx: int = 1) -> np.ndarray:
        self.model.zero_grad(set_to_none=True)
        logits = self.model(input_tensor)
        score = logits[:, class_idx].sum()
        score.backward()

        assert self.activations is not None and self.gradients is not None
        weights = self.gradients.mean(dim=(2, 3), keepdim=True)
        cam = (weights * self.activations).sum(dim=1, keepdim=True)
        cam = F.relu(cam)
        cam = F.interpolate(cam, size=input_tensor.shape[-2:], mode="bilinear", align_corners=False)
        cam_np = cam.squeeze().cpu().numpy()
        max_val = float(np.max(cam_np))
        if max_val > 0:
            cam_np = cam_np / max_val
        return cam_np.astype(np.float32)

    @staticmethod
    def map_to_original_frame(
        crop_heatmap: np.ndarray,
        crop_box: Tuple[int, int, int, int],
        frame_shape: Tuple[int, int],
    ) -> dict:
        x0, y0, x1, y1 = crop_box
        fh, fw = frame_shape
        canvas = np.zeros((fh, fw), dtype=np.float32)
        cw, ch = max(1, x1 - x0), max(1, y1 - y0)
        resized = torch.nn.functional.interpolate(
            torch.from_numpy(crop_heatmap).unsqueeze(0).unsqueeze(0),
            size=(ch, cw),
            mode="bilinear",
            align_corners=False,
        ).squeeze().numpy()
        canvas[y0:y1, x0:x1] = resized
        return {
            "kind": "model_attribution_heatmap",
            "label": "Model Attribution Heatmap",
            "heatmap": canvas,
        }

    def close(self):
        self._fwd_handle.remove()
        self._bwd_handle.remove()
