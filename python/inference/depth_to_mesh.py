"""
Convert depth array + image into a 3D Point Cloud or mesh and export as GLB.

Exports standard glTF 2.0 binary GLB with POINTS mode (mode: 0) and vertex colors,
using pinhole camera unprojection matching depth_to_pointcloud.
"""

from __future__ import annotations

import json
import struct
import cv2
import numpy as np


def depth_to_glb(
    depth: np.ndarray,
    color_image: np.ndarray,
    output_glb_path: str,
    *,
    stride: int = 1,
    focal_length_px: float | None = None,
    max_points: int = 2_000_000,
    depth_scale: float = 0.35,
    z_base: float = 2.0,
    elevation_scale: float | None = None,
) -> None:
    """
    Build a 3D point cloud from depth and color image, exporting to binary GLB (glTF 2.0).

    Parameters
    ----------
    depth:
        HxW float32 depth array (disparity units).
    color_image:
        HxW x3 BGR image used as vertex colours.
    output_glb_path:
        Destination .glb path.
    stride:
        Pixel stride when sampling vertices (1 = full density, 2 = half density).
    focal_length_px:
        Camera focal length in pixels. Defaults to max(h, w).
    max_points:
        Maximum points to export in the GLB point cloud.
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
    f = float(focal_length_px)

    # Robust 1st and 99th percentile clipping
    p1, p99 = np.percentile(depth, 1), np.percentile(depth, 99)
    disp_clipped = np.clip(depth, p1, p99)
    disp_norm = (disp_clipped - p1) / (p99 - p1 + 1e-8)

    # Sample grid
    if stride > 1:
        ys = np.arange(0, h, stride)
        xs = np.arange(0, w, stride)
        yg, xg = np.meshgrid(ys, xs, indexing="ij")
        cur_disp = disp_norm[yg, xg]
        rgb_full = cv2.cvtColor(color_image, cv2.COLOR_BGR2RGB)
        rgb = rgb_full[yg, xg]
    else:
        ys, xs = np.meshgrid(np.arange(h), np.arange(w), indexing="ij")
        cur_disp = disp_norm
        rgb = cv2.cvtColor(color_image, cv2.COLOR_BGR2RGB)

    # Horizontal coordinates on the ground plane (X = East-West, Z = North-South)
    x = ((xs - cx) / f * z_base).astype(np.float32)
    z = ((ys - cy) / f * z_base).astype(np.float32)

    # Vertical elevation pointing UP along Y axis
    y = (cur_disp * depth_scale).astype(np.float32)

    # Filter out invalid / non-finite points
    mask = np.isfinite(x.ravel()) & np.isfinite(y.ravel()) & np.isfinite(z.ravel())
    x_pts = x.ravel()[mask]
    y_pts = y.ravel()[mask]
    z_pts = z.ravel()[mask]

    r_pts = rgb[:, :, 0].ravel()[mask].astype(np.uint8)
    g_pts = rgb[:, :, 1].ravel()[mask].astype(np.uint8)
    b_pts = rgb[:, :, 2].ravel()[mask].astype(np.uint8)

    n_total = len(x_pts)
    if n_total > max_points:
        idx = np.random.choice(n_total, max_points, replace=False)
        x_pts = x_pts[idx]
        y_pts = y_pts[idx]
        z_pts = z_pts[idx]
        r_pts = r_pts[idx]
        g_pts = g_pts[idx]
        b_pts = b_pts[idx]

    n_points = len(x_pts)
    if n_points == 0:
        return

    _write_pointcloud_glb(output_glb_path, x_pts, y_pts, z_pts, r_pts, g_pts, b_pts, n_points)


def _write_pointcloud_glb(
    path: str,
    x: np.ndarray,
    y: np.ndarray,
    z: np.ndarray,
    r: np.ndarray,
    g: np.ndarray,
    b: np.ndarray,
    n_points: int,
) -> None:
    """Write glTF 2.0 binary GLB file with POINTS primitive."""
    positions = np.column_stack([x, y, z]).astype("<f4")
    pos_bytes = positions.tobytes()
    pos_len = len(pos_bytes)

    colors = np.column_stack([r, g, b]).astype("u1")
    col_bytes = colors.tobytes()
    col_len = len(col_bytes)
    col_padding = (4 - (col_len % 4)) % 4
    col_bytes_padded = col_bytes + b"\x00" * col_padding

    pos_offset = 0
    col_offset = pos_len

    bin_data = pos_bytes + col_bytes_padded
    bin_length = len(bin_data)

    min_pos = [float(x.min()), float(y.min()), float(z.min())]
    max_pos = [float(x.max()), float(y.max()), float(z.max())]

    min_col = [float(r.min()) / 255.0, float(g.min()) / 255.0, float(b.min()) / 255.0]
    max_col = [float(r.max()) / 255.0, float(g.max()) / 255.0, float(b.max()) / 255.0]

    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "Zenith 3D Point Cloud GLB Exporter"
        },
        "scene": 0,
        "scenes": [
            {
                "nodes": [0]
            }
        ],
        "nodes": [
            {
                "mesh": 0,
                "name": "pointcloud"
            }
        ],
        "meshes": [
            {
                "name": "pointcloud",
                "primitives": [
                    {
                        "attributes": {
                            "POSITION": 0,
                            "COLOR_0": 1
                        },
                        "mode": 0
                    }
                ]
            }
        ],
        "buffers": [
            {
                "byteLength": bin_length
            }
        ],
        "bufferViews": [
            {
                "buffer": 0,
                "byteOffset": pos_offset,
                "byteLength": pos_len,
                "target": 34962
            },
            {
                "buffer": 0,
                "byteOffset": col_offset,
                "byteLength": col_len,
                "target": 34962
            }
        ],
        "accessors": [
            {
                "bufferView": 0,
                "byteOffset": 0,
                "componentType": 5126,
                "count": n_points,
                "type": "VEC3",
                "min": min_pos,
                "max": max_pos
            },
            {
                "bufferView": 1,
                "byteOffset": 0,
                "componentType": 5121,
                "normalized": True,
                "count": n_points,
                "type": "VEC3",
                "min": min_col,
                "max": max_col
            }
        ]
    }

    json_str = json.dumps(gltf, separators=(",", ":"))
    json_bytes = json_str.encode("utf-8")
    json_padding = (4 - (len(json_bytes) % 4)) % 4
    json_bytes_padded = json_bytes + b" " * json_padding

    bin_padding = (4 - (len(bin_data) % 4)) % 4
    bin_data_padded = bin_data + b"\x00" * bin_padding

    total_length = 12 + 8 + len(json_bytes_padded) + 8 + len(bin_data_padded)

    header = struct.pack("<4sII", b"glTF", 2, total_length)
    chunk0_header = struct.pack("<II", len(json_bytes_padded), 0x4E4F534A)
    chunk1_header = struct.pack("<II", len(bin_data_padded), 0x004E4942)

    with open(path, "wb") as f:
        f.write(header)
        f.write(chunk0_header)
        f.write(json_bytes_padded)
        f.write(chunk1_header)
        f.write(bin_data_padded)
