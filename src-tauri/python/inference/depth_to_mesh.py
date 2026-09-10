"""
Convert a depth array into a textured triangulated mesh and export as GLB.

Uses trimesh for mesh construction and GLB serialisation.
"""

from __future__ import annotations

import cv2
import numpy as np


def depth_to_glb(
    depth: np.ndarray,
    color_image: np.ndarray,
    output_glb_path: str,
    *,
    stride: int = 2,
    elevation_scale: float = 1.0,
) -> None:
    """
    Build a height-field mesh from depth and export to GLB.

    Parameters
    ----------
    depth:
        HxW float32 depth array.
    color_image:
        HxW x3 BGR image used as vertex colours.
    output_glb_path:
        Destination .glb path.
    stride:
        Pixel stride when sampling vertices (higher = coarser mesh).
        Default 2 balances quality vs file size.
    elevation_scale:
        Multiplier applied to the normalised depth for the Z axis.
    """
    try:
        import trimesh
    except ImportError as exc:
        raise RuntimeError(
            "trimesh is required for GLB export.  Run: pip install trimesh"
        ) from exc

    h, w = depth.shape

    # Normalise depth to [0, 1]
    d_min, d_max = float(depth.min()), float(depth.max())
    if d_max - d_min < 1e-6:
        d_max = d_min + 1.0
    depth_norm = (depth - d_min) / (d_max - d_min)

    # Sample grid
    ys = np.arange(0, h, stride)
    xs = np.arange(0, w, stride)
    gh, gw = len(ys), len(xs)

    xg, yg = np.meshgrid(xs, ys, indexing="ij")  # (gw, gh)
    xg, yg = xg.T, yg.T  # (gh, gw)

    # Bilinear sample depth at grid positions
    zg = depth_norm[yg, xg] * elevation_scale

    # Vertices: X = pixel column, Y = elevation (depth), Z = pixel row
    # Normalise XZ to [-1, 1] for world scale independence
    x_v = (xg.ravel().astype(np.float32) / (w - 1)) * 2 - 1
    y_v = zg.ravel().astype(np.float32)
    z_v = (yg.ravel().astype(np.float32) / (h - 1)) * 2 - 1
    vertices = np.column_stack([x_v, y_v, z_v])

    # Vertex colours (BGR -> RGB)
    rgb = cv2.cvtColor(color_image, cv2.COLOR_BGR2RGB)
    # Downsample colour to match grid
    color_small = cv2.resize(rgb, (gw, gh), interpolation=cv2.INTER_AREA)
    vertex_colors = color_small.reshape(-1, 3)  # (N, 3) uint8

    # Build quad-triangulated faces
    faces = []
    for row in range(gh - 1):
        for col in range(gw - 1):
            i0 = row * gw + col
            i1 = i0 + 1
            i2 = (row + 1) * gw + col
            i3 = i2 + 1
            faces.append([i0, i1, i2])
            faces.append([i1, i3, i2])
    faces = np.array(faces, dtype=np.int32)

    mesh = trimesh.Trimesh(
        vertices=vertices,
        faces=faces,
        vertex_colors=vertex_colors,
        process=False,
    )

    mesh.export(output_glb_path, file_type="glb")
