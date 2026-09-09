"""Depth Anything V2 adapter — placeholder, ready for implementation."""
from typing import Callable, Optional


class BaseModelAdapter:
    """Base class for all Zenith model adapters."""

    def run(
        self,
        input_path: str,
        output_path: str,
        variant: str = "large",
        progress_fn: Optional[Callable] = None,
    ) -> None:
        """Run inference on the input image and write output to output_path."""
        raise NotImplementedError(
            f"{self.__class__.__name__}.run() is not yet implemented. "
            "Provide the model implementation to enable inference."
        )


class DepthAnythingV2Adapter(BaseModelAdapter):
    """
    Depth Anything V2 inference adapter.

    Requirements: gradio_imageslider, gradio, matplotlib, opencv-python, torch, torchvision

    Implementation placeholder — fill in the run() method with actual V2 inference code.
    The method should:
    1. Load the model weights from the Zenith models directory.
    2. Run depth estimation on the input image.
    3. Save the depth map + any auxiliary outputs to output_path.
    4. Emit progress via progress_fn({"step": ..., "message": ..., "percent": ...}).
    """

    def run(
        self,
        input_path: str,
        output_path: str,
        variant: str = "large",
        progress_fn: Optional[Callable] = None,
    ) -> None:
        raise NotImplementedError(
            "Depth Anything V2 inference is not yet implemented. "
            "Provide the V2 implementation in depth_anything_v2.py."
        )
