"""Depth Anything V3 adapter — placeholder, ready for implementation."""
from typing import Callable, Optional
from depth_anything_v2 import BaseModelAdapter


class DepthAnythingV3Adapter(BaseModelAdapter):
    """
    Depth Anything V3 inference adapter.

    Requirements: pre-commit, trimesh, torch>=2, torchvision, einops, huggingface_hub,
    imageio, numpy<2, opencv-python, xformers, open3d, fastapi, uvicorn, requests, typer,
    pillow, omegaconf, evo, e3nn, moviepy, plyfile, pillow_heif, safetensors, pycolmap

    Implementation placeholder — fill in the run() method with actual V3 inference code.
    The method should:
    1. Load the V3 model weights from the Zenith models directory.
    2. Run depth estimation + optional 3D reconstruction on the input image.
    3. Save outputs (.ply, .glb, .splat) to output_path.
    4. Emit progress via progress_fn.
    """

    def run(
        self,
        input_path: str,
        output_path: str,
        variant: str = "large",
        progress_fn: Optional[Callable] = None,
    ) -> None:
        raise NotImplementedError(
            "Depth Anything V3 inference is not yet implemented. "
            "Provide the V3 implementation in depth_anything_v3.py."
        )
