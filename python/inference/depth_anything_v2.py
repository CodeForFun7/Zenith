"""
Depth Anything V2 ViT-G inference.

Follows the official Depth Anything V2 implementation:
  https://github.com/DepthAnything/Depth-Anything-V2

The DepthAnythingV2 class is the canonical architecture used by the official
codebase.  We inline the minimal architecture here so the runner does not
need to clone the upstream repo.
"""

from __future__ import annotations

import math
import os
from typing import Callable, Optional

import cv2
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F


# ---------------------------------------------------------------------------
# DepthAnythingV2 official architecture (ViT-G variant)
# Adapted from https://github.com/DepthAnything/Depth-Anything-V2
# ---------------------------------------------------------------------------

class DepthAnythingV2(nn.Module):
    """
    Depth Anything V2 model.

    model_configs = {
        "vitg": {
            "encoder": "vitg",
            "features": 384,
            "out_channels": [1536, 1536, 1536, 1536],
        }
    }
    """

    def __init__(
        self,
        encoder: str = "vitg",
        features: int = 384,
        out_channels: list[int] | None = None,
    ) -> None:
        super().__init__()

        if out_channels is None:
            out_channels = [1536, 1536, 1536, 1536]

        self.encoder = encoder
        self.pretrained = _build_dinov2_backbone(encoder)
        self.depth_head = _DPTHead(
            in_channels=self.pretrained.embed_dim,
            features=features,
            use_bn=False,
            out_channels=out_channels,
            use_clstoken=False,
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        patch_h, patch_w = x.shape[-2] // 14, x.shape[-1] // 14
        features = self.pretrained.get_intermediate_layers(
            x, n=[2, 5, 8, 11], reshape=True
        )
        depth = self.depth_head(features, patch_h, patch_w)
        depth = F.relu(depth)
        return depth.squeeze(1)

    @torch.no_grad()
    def infer_image(self, raw_image: np.ndarray, input_size: int = 518) -> np.ndarray:
        """Run depth estimation on a BGR numpy image. Returns HxW float32 depth array."""
        image, (h, w) = _prepare_image(raw_image, input_size)
        image = image.unsqueeze(0).to(next(self.parameters()).device)
        depth = self.forward(image)
        depth = F.interpolate(depth[:, None], (h, w), mode="bilinear", align_corners=True)[
            0, 0
        ]
        return depth.cpu().numpy()


# ---------------------------------------------------------------------------
# DPT head
# ---------------------------------------------------------------------------

class _DPTHead(nn.Module):
    def __init__(
        self,
        in_channels: int,
        features: int = 256,
        use_bn: bool = False,
        out_channels: list[int] | None = None,
        use_clstoken: bool = False,
    ) -> None:
        super().__init__()

        self.use_clstoken = use_clstoken

        if out_channels is None:
            out_channels = [in_channels // 8, in_channels // 4, in_channels // 2, in_channels]

        self.projects = nn.ModuleList(
            [
                nn.Conv2d(in_channels, out_ch, kernel_size=1)
                for out_ch in out_channels
            ]
        )

        self.resize_layers = nn.ModuleList(
            [
                nn.ConvTranspose2d(out_channels[0], out_channels[0], kernel_size=4, stride=4),
                nn.ConvTranspose2d(out_channels[1], out_channels[1], kernel_size=2, stride=2),
                nn.Identity(),
                nn.Conv2d(out_channels[3], out_channels[3], kernel_size=3, stride=2, padding=1),
            ]
        )

        self.scratch = _ScratchBlock(
            features=features,
            in_shape=out_channels,
            use_bn=use_bn,
        )

    def forward(
        self, out_features: list[torch.Tensor], patch_h: int, patch_w: int
    ) -> torch.Tensor:
        out = []
        for i, x in enumerate(out_features):
            x = self.projects[i](x)
            x = self.resize_layers[i](x)
            out.append(x)

        layer_1, layer_2, layer_3, layer_4 = out
        layer_1_rn = self.scratch.layer1_rn(layer_1)
        layer_2_rn = self.scratch.layer2_rn(layer_2)
        layer_3_rn = self.scratch.layer3_rn(layer_3)
        layer_4_rn = self.scratch.layer4_rn(layer_4)

        path_4 = self.scratch.refinenet4(layer_4_rn, size=layer_3_rn.shape[2:])
        path_3 = self.scratch.refinenet3(path_4, layer_3_rn, size=layer_2_rn.shape[2:])
        path_2 = self.scratch.refinenet2(path_3, layer_2_rn, size=layer_1_rn.shape[2:])
        path_1 = self.scratch.refinenet1(path_2, layer_1_rn)

        depth = self.scratch.output_conv1(path_1)
        depth = F.interpolate(
            depth, (patch_h * 14, patch_w * 14), mode="bilinear", align_corners=True
        )
        depth = self.scratch.output_conv2(depth)
        return depth


class _ScratchBlock(nn.Module):
    def __init__(self, features: int, in_shape: list[int], use_bn: bool) -> None:
        super().__init__()
        self.layer1_rn = nn.Conv2d(in_shape[0], features, kernel_size=3, padding=1, bias=False)
        self.layer2_rn = nn.Conv2d(in_shape[1], features, kernel_size=3, padding=1, bias=False)
        self.layer3_rn = nn.Conv2d(in_shape[2], features, kernel_size=3, padding=1, bias=False)
        self.layer4_rn = nn.Conv2d(in_shape[3], features, kernel_size=3, padding=1, bias=False)
        self.refinenet1 = _FeatureFusionBlock(features, use_bn)
        self.refinenet2 = _FeatureFusionBlock(features, use_bn)
        self.refinenet3 = _FeatureFusionBlock(features, use_bn)
        self.refinenet4 = _FeatureFusionBlock(features, use_bn)
        self.output_conv1 = nn.Conv2d(features, features // 2, kernel_size=3, padding=1)
        self.output_conv2 = nn.Sequential(
            nn.Conv2d(features // 2, 32, kernel_size=3, padding=1),
            nn.ReLU(True),
            nn.Conv2d(32, 1, kernel_size=1),
            nn.Sigmoid(),
        )


class _FeatureFusionBlock(nn.Module):
    def __init__(self, features: int, use_bn: bool) -> None:
        super().__init__()
        self.resConfUnit1 = _ResidualConvUnit(features, use_bn)
        self.resConfUnit2 = _ResidualConvUnit(features, use_bn)
        self.project = nn.Conv2d(features, features, kernel_size=1)

    def forward(
        self, *xs: torch.Tensor, size: tuple[int, int] | None = None
    ) -> torch.Tensor:
        output = xs[0]
        if len(xs) == 2:
            res = self.resConfUnit1(xs[1])
            output = output + res
        output = self.resConfUnit2(output)
        output = F.interpolate(
            output,
            size=size or (output.shape[2] * 2, output.shape[3] * 2),
            mode="bilinear",
            align_corners=True,
        )
        output = self.project(output)
        return output


class _ResidualConvUnit(nn.Module):
    def __init__(self, features: int, use_bn: bool) -> None:
        super().__init__()
        self.conv1 = nn.Conv2d(features, features, kernel_size=3, padding=1, bias=True)
        self.conv2 = nn.Conv2d(features, features, kernel_size=3, padding=1, bias=True)
        if use_bn:
            self.norm1 = nn.BatchNorm2d(features)
            self.norm2 = nn.BatchNorm2d(features)
        else:
            self.norm1 = nn.Identity()
            self.norm2 = nn.Identity()
        self.act = nn.ReLU(True)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out = self.act(self.norm1(x))
        out = self.conv1(out)
        out = self.act(self.norm2(out))
        out = self.conv2(out)
        return out + x


# ---------------------------------------------------------------------------
# DINOv2 backbone shim
# ---------------------------------------------------------------------------

def _build_dinov2_backbone(encoder: str) -> nn.Module:
    """
    Build the DINOv2 backbone via torch.hub.  This requires internet access
    the first time (weights are cached by torch.hub automatically).
    """
    _ENCODER_MAP = {
        "vits": "dinov2_vits14",
        "vitb": "dinov2_vitb14",
        "vitl": "dinov2_vitl14",
        "vitg": "dinov2_vitg14",
    }
    hub_name = _ENCODER_MAP.get(encoder, "dinov2_vitg14")
    backbone = torch.hub.load("facebookresearch/dinov2", hub_name, pretrained=True)
    backbone.eval()
    return backbone


# ---------------------------------------------------------------------------
# Image pre-processing helpers
# ---------------------------------------------------------------------------

_IMAGENET_MEAN = [0.485, 0.456, 0.406]
_IMAGENET_STD  = [0.229, 0.224, 0.225]


def _prepare_image(
    raw_image: np.ndarray, input_size: int = 518
) -> tuple[torch.Tensor, tuple[int, int]]:
    """Resize, normalise and convert a BGR OpenCV image to a CHW float tensor."""
    h, w = raw_image.shape[:2]
    scale = input_size / max(h, w)
    new_h, new_w = int(round(h * scale)), int(round(w * scale))
    # Make dimensions multiples of 14 (ViT patch size)
    new_h = (new_h // 14) * 14
    new_w = (new_w // 14) * 14
    image = cv2.resize(raw_image, (new_w, new_h), interpolation=cv2.INTER_CUBIC)
    image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    mean = np.array(_IMAGENET_MEAN, dtype=np.float32)
    std  = np.array(_IMAGENET_STD,  dtype=np.float32)
    image = (image - mean) / std
    tensor = torch.from_numpy(image).permute(2, 0, 1)  # HWC -> CHW
    return tensor, (h, w)
