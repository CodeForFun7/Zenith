"""
Zenith Pipeline: Point Cloud -> 3D Mesh -> Post-Process -> Texture Projection
=============================================================================
Unified pipeline orchestrator that transforms a raw point cloud into a
high-fidelity, watertight, textured 3D GLB mesh.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from typing import Callable, Optional, Tuple, Union
import numpy as np

# Ensure inference folder is importable
current_dir = os.path.dirname(os.path.abspath(__file__))
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)

from mesh_triangulation import build_grid_mesh, load_point_cloud, save_glb
from mesh_postprocess import postprocess_mesh
from mesh_texture_projection import project_texture_on_mesh


ProgressFn = Callable[[str, str, int], None]


def generate_textured_mesh_from_pointcloud(
    input_pointcloud: Union[str, Tuple[np.ndarray, Optional[np.ndarray]]],
    image_path: str,
    output_glb_path: str,
    *,
    resolution: int = 600,
    interp_method: str = "fast",
    max_edge_ratio: float = 0.03,
    plane: str = "auto",
    postprocess: bool = True,
    wall_subdivisions: int = 4,
    smooth_iterations: int = 2,
    max_texture_size: int = 4096,
    progress_fn: Optional[ProgressFn] = None,
) -> str:
    """
    Complete end-to-end pipeline:
      1. Load or receive point cloud
      2. Grid Triangulation (Point Cloud -> 3D Mesh)
      3. Wall Hole Filling & Boundary Post-Processing
      4. Texture Projection from input image -> Final Textured GLB
    """
    def _report(step: str, msg: str, pct: int):
        if progress_fn:
            progress_fn(step, msg, pct)
        else:
            print(f"[{step}] ({pct}%): {msg}")

    t_start = time.time()
    _report("triangulation_start", "Starting grid triangulation from point cloud...", 82)

    # 1. Load point cloud if path is given
    if isinstance(input_pointcloud, str):
        vertices, colors = load_point_cloud(input_pointcloud)
    else:
        vertices, colors = input_pointcloud

    # 2. Triangulate into 3D mesh
    _report("triangulating", f"Triangulating {len(vertices):,} points (grid {resolution}x{resolution})...", 85)
    out_verts, faces, out_colors = build_grid_mesh(
        vertices=vertices,
        colors=colors,
        resolution=resolution,
        interp_method=interp_method,
        max_edge_ratio=max_edge_ratio,
        plane=plane,
    )

    # 3. Post-processing to fill curtain walls and gaps
    if postprocess:
        _report("postprocessing_mesh", "Post-processing walls, boundary edges & filling holes...", 89)
        out_verts, faces, out_colors = postprocess_mesh(
            out_verts,
            faces,
            out_colors,
            height_axis=plane if plane in ("0", "1", "2") else "auto",
            wall_subdivisions=wall_subdivisions,
            smooth_iterations=smooth_iterations,
            fill_holes=True,
        )

    # 4. Texture Projection using input image
    _report("projecting_texture", "Projecting high-res texture onto 3D mesh...", 93)
    project_texture_on_mesh(
        vertices=out_verts,
        faces=faces,
        image_path=image_path,
        out_path=output_glb_path,
        plane=plane,
        max_texture_size=max_texture_size,
    )

    total_time = time.time() - t_start
    _report("textured_mesh_done", f"Textured 3D mesh saved in {total_time:.1f}s", 96)
    return output_glb_path


def main():
    parser = argparse.ArgumentParser(
        description="Convert point cloud (PLY/GLB) to high-fidelity textured 3D GLB mesh"
    )
    parser.add_argument("pointcloud", help="Input point cloud file (.ply or .glb)")
    parser.add_argument("image", help="Input reference/satellite/aerial image (.png or .jpg)")
    parser.add_argument("output", help="Output textured GLB file (.glb)")
    parser.add_argument("--resolution", type=int, default=600, help="Grid resolution (default: 600)")
    parser.add_argument("--no-postprocess", action="store_true", help="Skip wall hole-filling postprocessing")
    parser.add_argument("--max-texture-size", type=int, default=4096, help="Max texture size (default: 4096)")
    args = parser.parse_args()

    generate_textured_mesh_from_pointcloud(
        input_pointcloud=args.pointcloud,
        image_path=args.image,
        output_glb_path=args.output,
        resolution=args.resolution,
        postprocess=not args.no_postprocess,
        max_texture_size=args.max_texture_size,
    )
    print("Done!")


if __name__ == "__main__":
    main()
