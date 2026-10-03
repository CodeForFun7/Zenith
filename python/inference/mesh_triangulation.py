"""
Method 1: Depth Map / Grid Triangulation
=========================================
Takes a point cloud (GLB/PLY file or arrays), projects points onto a regular 2D
XY/XZ/YZ grid, interpolates Z/Y values, and builds a triangulated mesh by
connecting neighbouring grid cells.
"""

from __future__ import annotations

import argparse
import sys
import time
import numpy as np
from pathlib import Path
from typing import Callable, Tuple, Optional


def load_point_cloud(glb_path: str) -> Tuple[np.ndarray, Optional[np.ndarray]]:
    """Load vertices (and optional per-vertex colours) from a GLB or PLY file."""
    import trimesh

    loaded = trimesh.load(glb_path, force=None, process=False)

    vertices_list = []
    colors_list = []

    def _extract(geom):
        verts = np.asarray(geom.vertices, dtype=np.float64)
        vertices_list.append(verts)
        try:
            vc = np.asarray(geom.visual.vertex_colors, dtype=np.uint8)
            if vc.shape == (len(verts), 4):
                colors_list.append(vc)
                return
            elif vc.shape == (len(verts), 3):
                # Convert RGB to RGBA
                rgba = np.column_stack([vc, np.full((len(verts), 1), 255, dtype=np.uint8)])
                colors_list.append(rgba)
                return
        except Exception:
            pass
        colors_list.append(None)

    if isinstance(loaded, trimesh.Scene):
        for geom in loaded.geometry.values():
            _extract(geom)
    elif hasattr(loaded, "vertices"):
        _extract(loaded)
    else:
        raise ValueError(f"Unsupported geometry type in '{glb_path}'")

    if not vertices_list:
        raise ValueError(f"No vertices found in '{glb_path}'")

    vertices = np.vstack(vertices_list)

    if all(c is not None for c in colors_list):
        colors = np.vstack(colors_list)
    else:
        colors = None

    print(f"[load]  {len(vertices):,} points loaded from '{glb_path}'")
    return vertices, colors


def build_grid_mesh(
    vertices: np.ndarray,
    colors: Optional[np.ndarray],
    resolution: int = 600,
    interp_method: str = "fast",
    max_edge_ratio: float = 0.03,
    plane: str = "auto",
    max_input_points: int = 1500000,
    progress_fn: Optional[Callable[[str, str, int], None]] = None,
) -> Tuple[np.ndarray, np.ndarray, Optional[np.ndarray]]:
    """
    Auto-detect the ground plane, project point cloud onto a 2-D grid,
    interpolate the height axis, and triangulate adjacent grid cells.
    """
    from scipy.spatial import cKDTree

    t0 = time.time()
    num_pts = len(vertices)

    # Auto-detect height axis (smallest bounding-box range)
    axis_names = ['X', 'Y', 'Z']
    axis_ranges = vertices.max(axis=0) - vertices.min(axis=0)

    if plane == "auto":
        h_ax = int(np.argmin(axis_ranges))
        g_axes = [i for i in range(3) if i != h_ax]
    elif plane == "xz":
        h_ax, g_axes = 1, [0, 2]
    elif plane == "xy":
        h_ax, g_axes = 2, [0, 1]
    elif plane == "yz":
        h_ax, g_axes = 0, [1, 2]
    else:
        raise ValueError(f"Unknown plane '{plane}'. Use: auto | xz | xy | yz")

    ax0, ax1 = g_axes
    u = vertices[:, ax0]
    v = vertices[:, ax1]
    h = vertices[:, h_ax]

    u_min, u_max = u.min(), u.max()
    v_min, v_max = v.min(), v.max()
    bbox_diag = np.sqrt((u_max - u_min) ** 2 + (v_max - v_min) ** 2)
    max_edge = max_edge_ratio * bbox_diag

    print(f"[grid]  Axis ranges: X={axis_ranges[0]:.3f}  Y={axis_ranges[1]:.3f}  Z={axis_ranges[2]:.3f}")
    print(f"[grid]  Ground plane: {axis_names[ax0]}{axis_names[ax1]}  ->  Height axis: {axis_names[h_ax]}")
    print(f"[grid]  Grid {resolution}x{resolution}  max_edge={max_edge:.4f}")

    ui = np.linspace(u_min, u_max, resolution)
    vi = np.linspace(v_min, v_max, resolution)
    Ui, Vi = np.meshgrid(ui, vi)

    Hi = np.full((resolution, resolution), np.nan, dtype=np.float32)
    grid_colors = None
    if colors is not None:
        grid_colors = np.zeros((resolution, resolution, colors.shape[1]), dtype=np.float32)

    # Fast O(N) direct binning
    if interp_method == "fast":
        print(f"[grid]  Running FAST direct binning for {num_pts:,} points...")
        t_bin = time.time()

        u_span = u_max - u_min if u_max > u_min else 1.0
        v_span = v_max - v_min if v_max > v_min else 1.0

        col_idx = np.clip(np.floor((u - u_min) / u_span * (resolution - 1)).astype(np.int32), 0, resolution - 1)
        row_idx = np.clip(np.floor((v - v_min) / v_span * (resolution - 1)).astype(np.int32), 0, resolution - 1)
        flat_idx = row_idx * resolution + col_idx

        counts = np.bincount(flat_idx, minlength=resolution * resolution)
        sum_h = np.bincount(flat_idx, weights=h, minlength=resolution * resolution)

        valid_cells = counts > 0
        avg_h = np.full(resolution * resolution, np.nan, dtype=np.float32)
        avg_h[valid_cells] = (sum_h[valid_cells] / counts[valid_cells]).astype(np.float32)
        Hi = avg_h.reshape(resolution, resolution)

        if colors is not None:
            c_flat = np.zeros((resolution * resolution, colors.shape[1]), dtype=np.float32)
            for c_i in range(colors.shape[1]):
                sum_c = np.bincount(flat_idx, weights=colors[:, c_i].astype(np.float32), minlength=resolution * resolution)
                c_flat[valid_cells, c_i] = sum_c[valid_cells] / counts[valid_cells]
            grid_colors = c_flat.reshape(resolution, resolution, colors.shape[1])

        print(f"[grid]  Binning completed in {time.time() - t_bin:.2f}s. Active cells: {valid_cells.sum():,}")

        # Quick inpainting / hole filling for unvisited cells
        nan_mask = np.isnan(Hi)
        if np.any(nan_mask) and np.any(~nan_mask):
            from scipy.ndimage import distance_transform_edt
            indices = distance_transform_edt(nan_mask, return_distances=False, return_indices=True)
            Hi[nan_mask] = Hi[tuple(indices[:, nan_mask])]
            if grid_colors is not None:
                for c_i in range(colors.shape[1]):
                    c_ch = grid_colors[:, :, c_i]
                    c_ch[nan_mask] = c_ch[tuple(indices[:, nan_mask])]

    else:
        from scipy.interpolate import griddata

        pts_to_interp_u = u
        pts_to_interp_v = v
        pts_to_interp_h = h
        interp_colors = colors

        if num_pts > max_input_points:
            sub_idx = np.random.choice(num_pts, size=max_input_points, replace=False)
            pts_to_interp_u = u[sub_idx]
            pts_to_interp_v = v[sub_idx]
            pts_to_interp_h = h[sub_idx]
            if colors is not None:
                interp_colors = colors[sub_idx]

        Hi = griddata((pts_to_interp_u, pts_to_interp_v), pts_to_interp_h, (Ui, Vi), method=interp_method)
        nan_count = np.isnan(Hi).sum()
        if nan_count > 0:
            Hi_nn = griddata((pts_to_interp_u, pts_to_interp_v), pts_to_interp_h, (Ui, Vi), method='nearest')
            mask = np.isnan(Hi)
            Hi[mask] = Hi_nn[mask]

    # Vertex array
    valid = ~np.isnan(Hi)
    idx_map = np.full((resolution, resolution), -1, dtype=np.int32)
    rows, cols = np.where(valid)
    idx_map[rows, cols] = np.arange(len(rows))

    out_verts = np.zeros((len(rows), 3), dtype=np.float64)
    out_verts[:, ax0] = Ui[rows, cols]
    out_verts[:, ax1] = Vi[rows, cols]
    out_verts[:, h_ax] = Hi[rows, cols]

    # Colour transfer
    out_colors = None
    if colors is not None:
        if grid_colors is not None and interp_method == "fast":
            out_colors = np.clip(grid_colors[rows, cols], 0, 255).astype(np.uint8)
        else:
            tree = cKDTree(vertices[:, g_axes])
            query_pts = out_verts[:, g_axes]
            _, nn_idx = tree.query(query_pts, workers=-1)
            out_colors = colors[nn_idx]

    # Face array
    R = resolution
    i_idx = np.arange(R - 1)
    j_idx = np.arange(R - 1)
    ii, jj = np.meshgrid(i_idx, j_idx, indexing="ij")
    ii = ii.ravel()
    jj = jj.ravel()

    v00 = idx_map[ii, jj]
    v01 = idx_map[ii, jj + 1]
    v10 = idx_map[ii + 1, jj]
    v11 = idx_map[ii + 1, jj + 1]

    maskA = (v00 >= 0) & (v01 >= 0) & (v10 >= 0)
    trisA = np.column_stack([v00[maskA], v01[maskA], v10[maskA]])

    maskB = (v01 >= 0) & (v11 >= 0) & (v10 >= 0)
    trisB = np.column_stack([v01[maskB], v11[maskB], v10[maskB]])

    faces = np.vstack([trisA, trisB])

    # Remove stretchy edge triangles
    if max_edge > 0:
        p0 = out_verts[faces[:, 0]]
        p1 = out_verts[faces[:, 1]]
        p2 = out_verts[faces[:, 2]]
        e0 = np.linalg.norm(p1 - p0, axis=1)
        e1 = np.linalg.norm(p2 - p1, axis=1)
        e2 = np.linalg.norm(p0 - p2, axis=1)
        longest = np.maximum(e0, np.maximum(e1, e2))
        good = longest <= max_edge
        before = len(faces)
        faces = faces[good]
        print(f"[grid]  Removed {before - len(faces):,} stretched triangles (max edge = {max_edge:.4f})")

    print(f"[grid]  Total mesh generation time: {time.time() - t0:.2f}s")
    print(f"[grid]  Result: {len(out_verts):,} vertices, {len(faces):,} triangles")
    return out_verts, faces, out_colors


def save_glb(out_path: str, vertices: np.ndarray, faces: np.ndarray, colors: Optional[np.ndarray] = None):
    """Export mesh to GLB via trimesh."""
    import trimesh
    t0 = time.time()
    mesh = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
    if colors is not None:
        mesh.visual.vertex_colors = colors
    mesh.export(out_path)
    size_mb = Path(out_path).stat().st_size / 1e6
    print(f"[save]  Saved '{out_path}' ({size_mb:.2f} MB) in {time.time() - t0:.2f}s")
