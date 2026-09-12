"""ModelRunner — dispatches to model-specific adapters."""
from typing import Callable, Optional

class ModelRunner:
    def __init__(self):
        self._registry = {
            "depth-anything-v2": self._load_v2,
            "depth-anything-v3": self._load_v3,
        }

    def _load_v2(self):
        from depth_anything_v2 import DepthAnythingV2Adapter
        return DepthAnythingV2Adapter()

    def _load_v3(self):
        from depth_anything_v3 import DepthAnythingV3Adapter
        return DepthAnythingV3Adapter()

    def run(
        self,
        model_id: str,
        input_path: str,
        output_path: str,
        variant: str = "large",
        progress_fn: Optional[Callable] = None,
    ) -> None:
        if model_id not in self._registry:
            raise ValueError(f"Unknown model: {model_id}. Registered: {list(self._registry.keys())}")

        loader = self._registry[model_id]
        adapter = loader()

        if progress_fn:
            progress_fn("inference", "Running depth estimation...", 30)

        adapter.run(
            input_path=input_path,
            output_path=output_path,
            variant=variant,
            progress_fn=progress_fn,
        )
