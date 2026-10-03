"""
Mesh Post-Processor: Wall Hole Filler (v2)
============================================
Fixes the dark vertical gaps / holes in walls of grid-triangulated meshes.
"""

from __future__ import annotations

import argparse
import sys
import time
import numpy as np
from pathlib import Path
from typing import Tuple, Optional, Dict, Any


def find_boundary_edges_fast(faces: np.ndarray) -> np.ndarray:
    """Find boundary (open) edges -- edges belonging to exactly one triangle."""
    e0 = faces[:, [0, 1]]
    e1 = faces[:, [1, 2]]
    e2 = faces[:, [2, 0]]
    all_edges = np.vstack([e0, e1, e2])

    sorted_edges = np.sort(all_edges, axis=1)
    max_v = int(sorted_edges.max()) + 1
    edge_hash = sorted_edges[:, 0].astype(np.int64) * max_v + sorted_edges[:, 1].astype(np.int64)

    unique_hashes, inverse, counts = np.unique(edge_hash, return_inverse=True, return_counts=True)
    is_boundary = counts[inverse] == 1
    boundary_edges = sorted_edges[is_boundary]
    boundary_edges = np.unique(boundary_edges, axis=0)

    print(f"[postproc]  Found {len(boundary_edges):,} boundary edges")
    return boundary_edges


def find_steep_interior_edges(vertices: np.ndarray, faces: np.ndarray, height_axis: int, height_jump_ratio: float = 0.15) -> np.ndarray:
    """Find interior edges where there is a large height discontinuity."""
    e0 = faces[:, [0, 1]]
    e1 = faces[:, [1, 2]]
    e2 = faces[:, [2, 0]]
    all_edges = np.vstack([e0, e1, e2])
    sorted_edges = np.sort(all_edges, axis=1)

    max_v = int(sorted_edges.max()) + 1
    edge_hash = sorted_edges[:, 0].astype(np.int64) * max_v + sorted_edges[:, 1].astype(np.int64)

    unique_hashes, inverse, counts = np.unique(edge_hash, return_inverse=True, return_counts=True)

    is_interior = counts[inverse] == 2
    interior_edges = sorted_edges[is_interior]
    interior_edges = np.unique(interior_edges, axis=0)

    if len(interior_edges) == 0:
        return np.zeros((0, 2), dtype=np.int32)

    h = vertices[:, height_axis]
    h_range = h.max() - h.min()
    threshold = h_range * height_jump_ratio

    dh = np.abs(h[interior_edges[:, 0]] - h[interior_edges[:, 1]])
    steep_mask = dh > threshold
    steep_edges = interior_edges[steep_mask]

    print(f"[postproc]  Found {len(steep_edges):,} steep interior edges (dh > {threshold:.4f})")
    return steep_edges


def detect_height_axis(vertices: np.ndarray) -> int:
    """Auto-detect the height axis (smallest bounding-box extent)."""
    ranges = vertices.max(axis=0) - vertices.min(axis=0)
    h_ax = int(np.argmin(ranges))
    axis_names = ['X', 'Y', 'Z']
    print(f"[postproc]  Height axis: {axis_names[h_ax]} (ranges: X={ranges[0]:.3f}, Y={ranges[1]:.3f}, Z={ranges[2]:.3f})")
    return h_ax


def compute_local_drop_heights(
    vertices: np.ndarray,
    wall_vertex_indices: np.ndarray,
    height_axis: int,
    search_radius_factor: float = 0.03,
    base_percentile: float = 2.0,
) -> Tuple[Dict[int, float], float]:
    """For each vertex that needs a wall, compute how far to drop it."""
    from scipy.spatial import cKDTree

    h = vertices[:, height_axis]
    g_axes = [i for i in range(3) if i != height_axis]

    global_base = float(np.percentile(h, base_percentile))
    tree = cKDTree(vertices[:, g_axes])

    bbox_diag = np.linalg.norm(vertices.max(axis=0) - vertices.min(axis=0))
    search_r = bbox_diag * search_radius_factor

    drop_heights: Dict[int, float] = {}
    query_pts = vertices[wall_vertex_indices][:, g_axes]

    neighbor_lists = tree.query_ball_point(query_pts, r=search_r, workers=-1)

    for i, vi in enumerate(wall_vertex_indices):
        neighbors = neighbor_lists[i]
        if len(neighbors) > 1:
            neighbor_h = h[neighbors]
            local_min = float(neighbor_h.min())
            drop_heights[int(vi)] = max(local_min, global_base)
        else:
            drop_heights[int(vi)] = global_base

    return drop_heights, global_base


def build_shared_vertex_walls(
    vertices: np.ndarray,
    wall_edges: np.ndarray,
    height_axis: int,
    drop_heights: Dict[int, float],
    global_base: float,
    num_subdivisions: int = 3,
) -> Tuple[np.ndarray, np.ndarray, int]:
    """Build curtain wall geometry using SHARED vertices with double-sided faces."""
    n_levels = num_subdivisions + 2

    unique_vids = np.unique(wall_edges.ravel())
    n_unique = len(unique_vids)

    vid_to_col = {int(vid): col for col, vid in enumerate(unique_vids)}
    wall_verts = np.zeros((n_unique * n_levels, 3), dtype=np.float64)

    for col, vid in enumerate(unique_vids):
        vid_int = int(vid)
        p_top = vertices[vid_int].copy()
        p_bot = vertices[vid_int].copy()
        target_h = drop_heights.get(vid_int, global_base)
        p_bot[height_axis] = target_h

        for lev in range(n_levels):
            t = lev / max(1, n_levels - 1)
            wall_verts[col * n_levels + lev] = p_top * (1 - t) + p_bot * t

    wall_faces_list = []

    for edge in wall_edges:
        v0, v1 = int(edge[0]), int(edge[1])
        col0 = vid_to_col[v0]
        col1 = vid_to_col[v1]

        for lev in range(n_levels - 1):
            a = col0 * n_levels + lev
            b = col1 * n_levels + lev
            c = col0 * n_levels + lev + 1
            d = col1 * n_levels + lev + 1

            # Front face
            wall_faces_list.append([a, b, c])
            wall_faces_list.append([b, d, c])

            # Back face (reversed winding for double-sided visibility)
            wall_faces_list.append([a, c, b])
            wall_faces_list.append([b, c, d])

    wall_faces = np.array(wall_faces_list, dtype=np.int32)
    print(f"[postproc]  Shared-vertex walls: {len(wall_verts):,} verts, {len(wall_faces):,} faces")
    return wall_verts, wall_faces, n_unique


def transfer_wall_colors(vertices: np.ndarray, colors: Optional[np.ndarray], wall_verts: np.ndarray, height_axis: int) -> Optional[np.ndarray]:
    """Transfer colors from original mesh to wall vertices."""
    if colors is None:
        return None

    from scipy.spatial import cKDTree
    tree = cKDTree(vertices)
    _, nn_idx = tree.query(wall_verts, workers=-1)
    return colors[nn_idx]


def merge_meshes(
    verts1: np.ndarray,
    faces1: np.ndarray,
    colors1: Optional[np.ndarray],
    verts2: np.ndarray,
    faces2: np.ndarray,
    colors2: Optional[np.ndarray],
) -> Tuple[np.ndarray, np.ndarray, Optional[np.ndarray]]:
    """Merge two meshes into one."""
    offset = len(verts1)
    merged_verts = np.vstack([verts1, verts2])
    merged_faces = np.vstack([faces1, faces2 + offset])

    merged_colors = None
    if colors1 is not None and colors2 is not None:
        merged_colors = np.vstack([colors1, colors2])
    elif colors1 is not None:
        default = np.full((len(verts2), colors1.shape[1]), 180, dtype=np.uint8)
        if colors1.shape[1] == 4:
            default[:, 3] = 255
        merged_colors = np.vstack([colors1, default])

    return merged_verts, merged_faces, merged_colors


def smooth_wall_vertices(
    vertices: np.ndarray,
    faces: np.ndarray,
    wall_mask: np.ndarray,
    iterations: int = 2,
    lam: float = 0.5,
) -> np.ndarray:
    """Laplacian smoothing on wall vertices only."""
    from collections import defaultdict

    adj = defaultdict(set)
    for f in faces:
        for i in range(3):
            a, b = int(f[i]), int(f[(i + 1) % 3])
            adj[a].add(b)
            adj[b].add(a)

    result = vertices.copy()
    wall_idx = np.where(wall_mask)[0]

    for _ in range(iterations):
        new_pos = result.copy()
        for vi in wall_idx:
            nbrs = adj.get(vi, set())
            if not nbrs:
                continue
            avg = np.mean(result[list(nbrs)], axis=0)
            new_pos[vi] = result[vi] + lam * (avg - result[vi])
        result = new_pos

    return result


def fill_small_holes(mesh):
    """Fill remaining small holes via trimesh repair."""
    import trimesh
    initial = len(mesh.faces)
    try:
        trimesh.repair.fill_holes(mesh)
        added = len(mesh.faces) - initial
        if added > 0:
            print(f"[postproc]  Filled holes: added {added:,} faces")
    except Exception as e:
        print(f"[postproc]  trimesh hole fill skipped: {e}")
    return mesh


def postprocess_mesh(
    vertices: np.ndarray,
    faces: np.ndarray,
    colors: Optional[np.ndarray] = None,
    height_axis: Any = "auto",
    wall_subdivisions: int = 4,
    smooth_iterations: int = 2,
    smooth_lambda: float = 0.3,
    fill_holes: bool = True,
    steep_edge_ratio: float = 0.10,
    drop_search_radius: float = 0.05,
) -> Tuple[np.ndarray, np.ndarray, Optional[np.ndarray]]:
    """Full post-processing pipeline to fix wall holes and building boundaries."""
    import trimesh

    t0 = time.time()
    n_orig_v = len(vertices)
    n_orig_f = len(faces)

    if height_axis == "auto":
        h_ax = detect_height_axis(vertices)
    else:
        h_ax = int(height_axis)

    boundary_edges = find_boundary_edges_fast(faces)
    steep_edges = find_steep_interior_edges(vertices, faces, h_ax, height_jump_ratio=steep_edge_ratio)

    if len(steep_edges) > 0 and len(boundary_edges) > 0:
        all_wall_edges = np.vstack([boundary_edges, steep_edges])
        all_wall_edges = np.unique(np.sort(all_wall_edges, axis=1), axis=0)
    elif len(boundary_edges) > 0:
        all_wall_edges = boundary_edges
    else:
        print("[postproc]  No boundary or steep edges to process.")
        return vertices, faces, colors

    wall_vids = np.unique(all_wall_edges.ravel())
    drop_heights, global_base = compute_local_drop_heights(
        vertices, wall_vids, h_ax, search_radius_factor=drop_search_radius
    )

    wall_verts, wall_faces, _ = build_shared_vertex_walls(
        vertices, all_wall_edges, h_ax, drop_heights, global_base, num_subdivisions=wall_subdivisions
    )

    if len(wall_verts) == 0:
        return vertices, faces, colors

    wall_colors = transfer_wall_colors(vertices, colors, wall_verts, h_ax)

    merged_v, merged_f, merged_c = merge_meshes(
        vertices, faces, colors, wall_verts, wall_faces, wall_colors
    )

    if smooth_iterations > 0:
        wall_mask = np.zeros(len(merged_v), dtype=bool)
        wall_mask[n_orig_v:] = True
        merged_v = smooth_wall_vertices(
            merged_v, merged_f, wall_mask, iterations=smooth_iterations, lam=smooth_lambda
        )

    if fill_holes:
        mesh = trimesh.Trimesh(vertices=merged_v, faces=merged_f, process=False)
        if merged_c is not None:
            mesh.visual.vertex_colors = merged_c
        mesh = fill_small_holes(mesh)
        merged_v = np.asarray(mesh.vertices, dtype=np.float64)
        merged_f = np.asarray(mesh.faces, dtype=np.int32)
        if merged_c is not None:
            try:
                merged_c = np.asarray(mesh.visual.vertex_colors, dtype=np.uint8)
            except Exception:
                pass

    elapsed = time.time() - t0
    print(f"[postproc]  Done in {elapsed:.2f}s: {n_orig_v:,} -> {len(merged_v):,} verts, {n_orig_f:,} -> {len(merged_f):,} faces")
    return merged_v, merged_f, merged_c
