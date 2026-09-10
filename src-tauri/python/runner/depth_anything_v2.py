"""
Depth Anything V2 legacy adapter - delegates to inference.pipeline.

This file is kept for backward-compatibility with the ModelRunner dispatch
system. For the actual ViT-G implementation see inference/depth_anything_v2.py.
"""
from typing import Callable, Optional
import os
import sys


class BaseModelAdapter:
    """Base class for all Zenith model adapters."""

    def run(
        self,
        input_path: str,
        output_path: str,
        variant: str = "vitg",
        progress_fn: Optional[Callable] = None,
    ) -> None:
        raise NotImplementedError(
            f"{self.__class__.__name__}.run() is not yet implemented."
        )


class DepthAnythingV2Adapter(BaseModelAdapter):
    """
    Depth Anything V2 ViT-G adapter.
    Delegates to inference.pipeline.run_pipeline.
    """

    def run(
        self,
        input_path: str,
        output_path: str,
        variant: str = "vitg",
        progress_fn: Optional[Callable] = None,
    ) -> None:
        runner_dir = os.path.dirname(os.path.abspath(__file__))
        python_dir = os.path.dirname(runner_dir)
        if python_dir not in sys.path:
            sys.path.insert(0, python_dir)

        weights_path = os.environ.get("ZENITH_WEIGHTS_PATH", "")

        def _progress(step, message, percent):
            if progress_fn:
                progress_fn(step, message, percent)

        from inference.pipeline import run_pipeline
        run_pipeline(
            input_path=input_path,
            output_dir=output_path,
            weights_path=weights_path,
            progress_fn=_progress,
        )
