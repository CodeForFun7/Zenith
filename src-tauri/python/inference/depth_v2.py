"""
Depth Anything V2 (ViT-G) Model Loader and Inference Engine.
Loads model weights (.safetensors or .pth) into the official DepthAnythingV2 architecture.
"""

from __future__ import annotations

import os
from typing import Callable, Optional
import cv2
import numpy as np
import torch


ProgressCallback = Callable[[str, float], None]


def get_device() -> torch.device:
    """Detect available computing device (NVIDIA CUDA with CPU fallback)."""
    if torch.cuda.is_available():
        return torch.device("cuda")
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


def load_model(weights_path: str, encoder: str = "vitg", device: Optional[torch.device] = None) -> torch.nn.Module:
    """
    Load the official DepthAnythingV2 model and weights.
    Supports both .safetensors and .pth checkpoints.
    """
    try:
        from depth_anything_v2.dpt import DepthAnythingV2
    except ImportError:
        from .depth_anything_v2.dpt import DepthAnythingV2

    model_configs = {
        "vits": {"encoder": "vits", "features": 64, "out_channels": [48, 96, 192, 384]},
        "vitb": {"encoder": "vitb", "features": 128, "out_channels": [96, 192, 384, 768]},
        "vitl": {"encoder": "vitl", "features": 256, "out_channels": [256, 512, 1024, 1024]},
        "vitg": {"encoder": "vitg", "features": 384, "out_channels": [1536, 1536, 1536, 1536]},
    }

    if encoder not in model_configs:
        raise ValueError(f"Unsupported encoder: {encoder}. Available: {list(model_configs.keys())}")

    config = model_configs[encoder]
    model = DepthAnythingV2(**config)

    if not os.path.exists(weights_path):
        raise FileNotFoundError(f"Model weights file not found: {weights_path}")

    # Load weights
    if weights_path.endswith(".safetensors"):
        from safetensors.torch import load_file
        state_dict = load_file(weights_path, device="cpu")
    else:
        state_dict = torch.load(weights_path, map_location="cpu", weights_only=False)

    # Strip any prefix if present (e.g. diffusers 'model.')
    clean_state_dict = {}
    for k, v in state_dict.items():
        if k.startswith("model."):
            clean_state_dict[k[6:]] = v
        else:
            clean_state_dict[k] = v

    model.load_state_dict(clean_state_dict, strict=True)

    if device is None:
        device = get_device()

    model = model.to(device)
    model.eval()
    return model


def run_depth_v2_inference(
    image_path: str,
    output_dir: str,
    weights_path: str,
    variant: str = "vitg",
    progress_fn: Optional[ProgressCallback] = None,
) -> dict[str, str]:
    """
    Run full Depth Anything V2 pipeline on an image.
    Generates:
      - depth.png (8-bit RGB temperature-scale depth map)
      - terrain.ply (3D Point Cloud PLY)
      - terrain.glb (3D Point Cloud GLB in standard glTF 2.0 POINTS mode)
    """
    os.makedirs(output_dir, exist_ok=True)

    if progress_fn:
        progress_fn("Initializing model and device...", 0.05)

    device = get_device()
    device_name = "CUDA (" + torch.cuda.get_device_name(0) + ")" if device.type == "cuda" else "CPU"

    if progress_fn:
        progress_fn(f"Loading Depth Anything V2 ({variant}) on {device_name}...", 0.15)

    model = load_model(weights_path, encoder=variant, device=device)

    if progress_fn:
        progress_fn("Reading input image...", 0.35)

    raw_image = cv2.imread(image_path)
    if raw_image is None:
        raise ValueError(f"Failed to read image at: {image_path}")

    if progress_fn:
        progress_fn("Running monocular depth estimation...", 0.50)

    with torch.no_grad():
        depth = model.infer_image(raw_image, input_size=518)  # HxW float32 depth map

    # 1. Save depth.png
    if progress_fn:
        progress_fn("Saving depth map (depth.png)...", 0.70)

    depth_path = os.path.join(output_dir, "depth.png")
    p1, p99 = np.percentile(depth, 1), np.percentile(depth, 99)
    disp_clipped = np.clip(depth, p1, p99)
    disp_norm = (disp_clipped - p1) / (p99 - p1 + 1e-8)
    depth_uint8 = (disp_norm * 255.0).astype(np.uint8)
    depth_color = cv2.applyColorMap(depth_uint8, cv2.COLORMAP_JET)
    cv2.imwrite(depth_path, depth_color)

    # 2. Generate terrain.ply
    if progress_fn:
        progress_fn("Generating point cloud (terrain.ply)...", 0.80)

    try:
        from depth_to_pointcloud import depth_to_pointcloud
    except ImportError:
        from .depth_to_pointcloud import depth_to_pointcloud
    ply_path = os.path.join(output_dir, "terrain.ply")
    depth_to_pointcloud(depth, raw_image, ply_path)

    # 3. Generate terrain.glb
    if progress_fn:
        progress_fn("Generating 3D model (terrain.glb)...", 0.90)

    try:
        from depth_to_mesh import depth_to_glb
    except ImportError:
        from .depth_to_mesh import depth_to_glb
    glb_path = os.path.join(output_dir, "terrain.glb")
    depth_to_glb(depth, raw_image, glb_path)

    if progress_fn:
        progress_fn("Generation complete!", 1.0)

    return {
        "depth_map": os.path.abspath(depth_path),
        "point_cloud": os.path.abspath(glb_path),
        "gaussian_splat": os.path.abspath(ply_path),
    }
