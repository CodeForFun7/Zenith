"""
Texture Projection: Map an Image onto a 3D Mesh
==================================================
Projects an aerial / satellite image onto a mesh as a UV-mapped texture.
"""

from __future__ import annotations

import argparse
import sys
import time
import numpy as np
from pathlib import Path
from typing import Tuple, Optional


def detect_ground_plane(vertices: np.ndarray) -> Tuple[int, int, int]:
    """Auto-detect which two axes form the ground plane."""
    ranges = vertices.max(axis=0) - vertices.min(axis=0)
    h_ax = int(np.argmin(ranges))
    g_axes = sorted([i for i in range(3) if i != h_ax])
    axis_names = ['X', 'Y', 'Z']
    print(f"[texture]  Ground plane: {axis_names[g_axes[0]]}{axis_names[g_axes[1]]}  Height: {axis_names[h_ax]}")
    return g_axes[0], g_axes[1], h_ax


def compute_uv_planar(
    vertices: np.ndarray,
    g_ax0: int,
    g_ax1: int,
    flip_v: bool = True,
    margin: float = 0.0,
) -> np.ndarray:
    """Compute UV coordinates by linearly mapping ground-plane vertex positions to [0, 1]."""
    u = vertices[:, g_ax0].copy()
    v = vertices[:, g_ax1].copy()

    u_min, u_max = u.min(), u.max()
    v_min, v_max = v.min(), v.max()

    u_span = u_max - u_min if u_max > u_min else 1.0
    v_span = v_max - v_min if v_max > v_min else 1.0

    uv_u = (u - u_min) / u_span
    uv_v = (v - v_min) / v_span

    if margin > 0:
        uv_u = uv_u * (1 - 2 * margin) + margin
        uv_v = uv_v * (1 - 2 * margin) + margin

    if flip_v:
        uv_v = 1.0 - uv_v

    uv = np.column_stack([uv_u, uv_v])
    print(f"[texture]  UV range: U=[{uv_u.min():.4f}, {uv_u.max():.4f}]  V=[{uv_v.min():.4f}, {uv_v.max():.4f}]")
    return uv


def apply_texture(
    vertices: np.ndarray,
    faces: np.ndarray,
    image_path: str,
    uv: Optional[np.ndarray] = None,
    g_ax0: Optional[int] = None,
    g_ax1: Optional[int] = None,
    flip_v: bool = True,
    max_texture_size: int = 4096,
):
    """Apply a texture image to a mesh via planar UV projection."""
    import trimesh
    from PIL import Image
    from trimesh.visual.material import PBRMaterial
    from trimesh.visual import TextureVisuals

    t0 = time.time()
    print(f"[texture]  Loading texture image: {image_path}")
    img = Image.open(image_path)
    if img.mode != 'RGB':
        img = img.convert('RGB')

    if max(img.size) > max_texture_size:
        ratio = max_texture_size / max(img.size)
        new_size = (int(img.size[0] * ratio), int(img.size[1] * ratio))
        img = img.resize(new_size, Image.LANCZOS)
        print(f"[texture]  Resized texture to: {img.size[0]}x{img.size[1]}")

    if g_ax0 is None or g_ax1 is None:
        g_ax0, g_ax1, _ = detect_ground_plane(vertices)

    if uv is None:
        uv = compute_uv_planar(vertices, g_ax0, g_ax1, flip_v=flip_v)

    material = PBRMaterial(
        baseColorFactor=[1.0, 1.0, 1.0, 1.0],
        baseColorTexture=img,
        metallicFactor=0.0,
        roughnessFactor=0.85,
    )

    texture_visual = TextureVisuals(uv=uv, material=material)

    mesh = trimesh.Trimesh(
        vertices=vertices,
        faces=faces,
        visual=texture_visual,
        process=False,
    )

    elapsed = time.time() - t0
    print(f"[texture]  Texture applied in {elapsed:.2f}s ({len(vertices):,} verts, {len(faces):,} faces)")
    return mesh


def project_texture_on_mesh(
    vertices: np.ndarray,
    faces: np.ndarray,
    image_path: str,
    out_path: str,
    plane: str = "auto",
    flip_v: bool = True,
    max_texture_size: int = 4096,
):
    """Convenience function: apply texture to vertices/faces and export to GLB."""
    import trimesh

    g_ax0, g_ax1 = None, None
    if plane == "xz":
        g_ax0, g_ax1 = 0, 2
    elif plane == "xy":
        g_ax0, g_ax1 = 0, 1
    elif plane == "yz":
        g_ax0, g_ax1 = 1, 2

    mesh = apply_texture(
        vertices,
        faces,
        image_path,
        g_ax0=g_ax0,
        g_ax1=g_ax1,
        flip_v=flip_v,
        max_texture_size=max_texture_size,
    )

    t0 = time.time()
    mesh.export(out_path, file_type='glb')
    size_mb = Path(out_path).stat().st_size / 1e6
    print(f"[texture]  Saved textured GLB '{out_path}' ({size_mb:.2f} MB) in {time.time() - t0:.2f}s")
    return out_path
