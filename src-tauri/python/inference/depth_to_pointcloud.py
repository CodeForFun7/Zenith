"""
Convert a depth array + source image into a 3-D point cloud and save as PLY.

The coordinate system is image-space X (right), Y (down), Z (depth).
Points with zero depth are filtered out.
"""

from __future__ import annotations

import numpy as np
import cv2


def depth_to_pointcloud(
    depth: np.ndarray,
    color_image: np.ndarray,
    output_ply_path: str,
    *,
    focal_length_px: float | None = None,
    max_points: int = 4_000_000,
) -> None:
    """
    Convert a depth map to a coloured PLY point cloud.

    Parameters
    ----------
    depth:
        HxW float32 depth array (arbitrary units).
    color_image:
        HxW x3 BGR image (same spatial resolution as depth).
    output_ply_path:
        Destination .ply file path.
    focal_length_px:
        Approximate focal length in pixels.  When None, defaults to
        max(H, W) (reasonable estimate for a 60-degree FoV).
    max_points:
        Subsample if the image produces more than this many valid points.
    """
    h, w = depth.shape
    if focal_length_px is None:
        focal_length_px = max(h, w)

    cx, cy = w / 2.0, h / 2.0
    f = focal_length_px

    # Normalise depth to [0, 1] relative range then scale to reasonable metric-like units
    d_min, d_max = float(depth.min()), float(depth.max())
    if d_max - d_min < 1e-6:
        d_max = d_min + 1.0
    depth_norm = (depth - d_min) / (d_max - d_min)  # [0, 1]

    # Back-project to 3-D
    ys, xs = np.meshgrid(np.arange(h), np.arange(w), indexing="ij")
    z = depth_norm.astype(np.float32)
    x = (xs - cx) / f * z
    y = (ys - cy) / f * z

    # Filter out near-zero (background / invalid) depth
    mask = z > 0.01
    x, y, z = x[mask], y[mask], z[mask]

    # Colour (BGR -> RGB)
    rgb = cv2.cvtColor(color_image, cv2.COLOR_BGR2RGB)
    r = rgb[:, :, 0][mask].astype(np.uint8)
    g = rgb[:, :, 1][mask].astype(np.uint8)
    b = rgb[:, :, 2][mask].astype(np.uint8)

    n_total = x.shape[0]
    if n_total > max_points:
        idx = np.random.choice(n_total, max_points, replace=False)
        x, y, z, r, g, b = x[idx], y[idx], z[idx], r[idx], g[idx], b[idx]

    n_points = x.shape[0]
    _write_ply(output_ply_path, x, y, z, r, g, b, n_points)


def _write_ply(
    path: str,
    x: np.ndarray,
    y: np.ndarray,
    z: np.ndarray,
    r: np.ndarray,
    g: np.ndarray,
    b: np.ndarray,
    n_points: int,
) -> None:
    """Write a binary little-endian PLY file."""
    header = (
        "ply\n"
        "format binary_little_endian 1.0\n"
        f"element vertex {n_points}\n"
        "property float x\n"
        "property float y\n"
        "property float z\n"
        "property uchar red\n"
        "property uchar green\n"
        "property uchar blue\n"
        "end_header\n"
    )
    with open(path, "wb") as f:
        f.write(header.encode("ascii"))
        data = np.empty(n_points, dtype=[
            ("x", "<f4"), ("y", "<f4"), ("z", "<f4"),
            ("r", "u1"),  ("g", "u1"),  ("b", "u1"),
        ])
        data["x"] = x
        data["y"] = y
        data["z"] = z
        data["r"] = r
        data["g"] = g
        data["b"] = b
        f.write(data.tobytes())
