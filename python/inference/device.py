"""Compute-device detection shared by Zenith inference entry points."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import torch


@dataclass(frozen=True)
class ComputeDevice:
    device: Any
    backend: str
    label: str


def _can_allocate(device: Any) -> bool:
    """Confirm that the backend can create a tensor, not just report availability."""
    try:
        torch.empty(1).to(device)
        return True
    except Exception:
        return False


def select_compute_device() -> ComputeDevice:
    """Select the fastest usable accelerator, with a guaranteed CPU fallback."""
    if torch.cuda.is_available():
        try:
            device = torch.device("cuda")
            if _can_allocate(device):
                return ComputeDevice(device, "cuda", f"CUDA ({torch.cuda.get_device_name(0)})")
        except Exception:
            pass

    mps = getattr(torch.backends, "mps", None)
    if mps is not None and mps.is_available():
        device = torch.device("mps")
        if _can_allocate(device):
            return ComputeDevice(device, "mps", "Apple Metal (MPS)")

    # torch-directml is optional because it currently pins an older PyTorch release.
    try:
        import torch_directml

        device = torch_directml.device()
        if _can_allocate(device):
            return ComputeDevice(device, "directml", "DirectML")
    except Exception:
        pass

    return ComputeDevice(torch.device("cpu"), "cpu", "CPU")
