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
    depth_scale: float = 0.35,
    z_base: float = 2.0,
    elevation_scale: float | None = None,
) -> None:
    """
    Convert a depth map to a coloured PLY point cloud.

    Parameters
    ----------
    depth:
        HxW float32 depth array (disparity units).
    color_image:
        HxW x3 BGR image (same spatial resolution as depth).
    output_ply_path:
        Destination .ply file path.
    focal_length_px:
        Approximate focal length in pixels.  When None, defaults to
        max(H, W) (reasonable estimate for a 60-degree FoV).
    max_points:
        Subsample if the image produces more than this many valid points.
    depth_scale:
        Linear depth relief scale factor (default: 0.35).
    z_base:
        Base distance in front of virtual camera (default: 2.0).
    elevation_scale:
        Legacy alias for depth_scale.
    """
    if elevation_scale is not None:
        depth_scale = elevation_scale

    h, w = depth.shape
    if focal_length_px is None:
        focal_length_px = max(h, w)

    cx, cy = w / 2.0, h / 2.0
    f = focal_length_px

    # Robust 1st and 99th percentile clipping
    p1, p99 = np.percentile(depth, 1), np.percentile(depth, 99)
    disp_clipped = np.clip(depth, p1, p99)
    disp_norm = (disp_clipped - p1) / (p99 - p1 + 1e-8)

    # Horizontal coordinates on the ground plane (X = East-West, Z = North-South)
    ys, xs = np.meshgrid(np.arange(h), np.arange(w), indexing="ij")
    x = ((xs - cx) / f * z_base).astype(np.float32)
    z = ((ys - cy) / f * z_base).astype(np.float32)

    # Vertical elevation pointing UP along Y axis
    y = (disp_norm * depth_scale).astype(np.float32)

    # Filter out invalid / non-finite points
    mask = np.isfinite(x) & np.isfinite(y) & np.isfinite(z)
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
