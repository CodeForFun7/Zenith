"""
Zenith AI Generation Pipeline - Depth Anything V2 ViT-G.

Orchestrates:
  1. Load model
  2. Load image
  3. Run depth estimation
  4. Save depth.png
  5. Generate terrain.ply
  6. Generate terrain.glb

All progress is emitted as JSON lines to stdout:
  {"step": "<slug>", "message": "<human readable>", "percent": <0-100>}
"""

from __future__ import annotations

import json
import os
import sys
from typing import Callable

import cv2
import numpy as np


ProgressFn = Callable[[str, str, int], None]


def _emit(step: str, message: str, percent: int) -> None:
    print(json.dumps({"step": step, "message": message, "percent": percent}), flush=True)


def run_pipeline(
    input_path: str,
    output_dir: str,
    weights_path: str,
    *,
    progress_fn: ProgressFn = _emit,
) -> dict[str, str]:
    """
    Run the full Depth Anything V2 ViT-G pipeline.

    Returns a dict with keys: depth_path, ply_path, glb_path.
    """
    os.makedirs(output_dir, exist_ok=True)

    # ------------------------------------------------------------------ #
    # Stage 1: Load model
    # ------------------------------------------------------------------ #
    progress_fn("loading_model", "Loading Depth Anything V2 ViT-G...", 5)

    import torch
    from inference.depth_anything_v2 import DepthAnythingV2

    model = DepthAnythingV2(
        encoder="vitg",
        features=384,
        out_channels=[1536, 1536, 1536, 1536],
    )

    progress_fn("loading_weights", "Loading checkpoint weights...", 12)
    state_dict = torch.load(weights_path, map_location="cpu", weights_only=False)
    model.load_state_dict(state_dict)
    model.eval()

    # GPU detection
    device = "cpu"
    if torch.cuda.is_available():
        device = "cuda"
        progress_fn("cuda_detected", f"CUDA detected: {torch.cuda.get_device_name(0)}", 18)
    elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        device = "mps"
        progress_fn("mps_detected", "Apple Silicon GPU (MPS) detected", 18)
    else:
        progress_fn("cpu_mode", "No GPU detected - running on CPU (slow)", 18)

    model = model.to(device)

    # ------------------------------------------------------------------ #
    # Stage 2: Load input image
    # ------------------------------------------------------------------ #
    progress_fn("loading_image", "Loading input image...", 22)

    raw_image = cv2.imread(input_path)
    if raw_image is None:
        raise ValueError(f"Cannot read image: {input_path}")

    # ------------------------------------------------------------------ #
    # Stage 3: Depth estimation
    # ------------------------------------------------------------------ #
    progress_fn("estimating_depth", "Running depth estimation (ViT-G)...", 30)

    depth = model.infer_image(raw_image)  # HxW float32

    progress_fn("depth_done", "Depth estimation complete", 60)

    # ------------------------------------------------------------------ #
    # Stage 4: Save depth.png
    # ------------------------------------------------------------------ #
    progress_fn("saving_depth", "Saving depth map...", 62)

    depth_path = os.path.join(output_dir, "depth.png")
    depth_vis = _depth_to_uint8(depth)
    depth_color = cv2.applyColorMap(depth_vis, cv2.COLORMAP_JET)
    cv2.imwrite(depth_path, depth_color)

    # ------------------------------------------------------------------ #
    # Stage 5: terrain.ply
    # ------------------------------------------------------------------ #
    progress_fn("generating_pointcloud", "Generating point cloud (terrain.ply)...", 68)

    ply_path = os.path.join(output_dir, "terrain.ply")
    from inference.depth_to_pointcloud import depth_to_pointcloud
    depth_to_pointcloud(depth, raw_image, ply_path)

    progress_fn("pointcloud_done", "Point cloud saved", 82)

    # ------------------------------------------------------------------ #
    # Stage 6: terrain.glb (Watertight Textured 3D Mesh)
    # ------------------------------------------------------------------ #
    progress_fn("generating_mesh", "Building 3D triangulated mesh...", 83)

    glb_path = os.path.join(output_dir, "terrain.glb")
    try:
        from inference.pointcloud_to_textured_mesh import generate_textured_mesh_from_pointcloud
        generate_textured_mesh_from_pointcloud(
            input_pointcloud=ply_path,
            image_path=input_path,
            output_glb_path=glb_path,
            resolution=600,
            postprocess=True,
            progress_fn=progress_fn,
        )
    except Exception as e:
        progress_fn("mesh_fallback", f"Textured mesh fallback: {e}", 88)
        from inference.depth_to_mesh import depth_to_glb
        depth_to_glb(depth, raw_image, glb_path)

    progress_fn("mesh_done", "Textured 3D mesh saved", 96)

    progress_fn("complete", "Pipeline complete", 100)

    return {
        "depth_path": depth_path,
        "ply_path": ply_path,
        "glb_path": glb_path,
    }


def _depth_to_uint8(depth: np.ndarray) -> np.ndarray:
    """Normalise depth to [0,255] uint8 using robust percentile clipping."""
    p1, p99 = np.percentile(depth, 1), np.percentile(depth, 99)
    disp_clipped = np.clip(depth, p1, p99)
    disp_norm = (disp_clipped - p1) / (p99 - p1 + 1e-8)
    return (disp_norm * 255.0).astype(np.uint8)
