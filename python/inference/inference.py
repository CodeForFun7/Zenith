"""
Zenith AI Inference Entrypoint.
Accepts structured JSON requests via CLI arguments or stdin,
executes model pipelines (Depth Anything V2), and emits structured JSON progress & completion events.
"""

from __future__ import annotations

import argparse
import json
import os
import site
import sys
import traceback


def emit_event(event: dict) -> None:
    """Emit a JSON event line to stdout."""
    print(json.dumps(event), flush=True)


def emit_progress(stage: str, progress: float) -> None:
    """Emit a standardized progress event."""
    emit_event({
        "type": "progress",
        "stage": stage,
        "progress": round(progress, 3)
    })


def emit_complete(outputs: dict[str, str]) -> None:
    """Emit a standardized completion event."""
    emit_event({
        "type": "complete",
        "outputs": outputs
    })


def emit_error(code: str, message: str) -> None:
    """Emit a standardized error event."""
    emit_event({
        "type": "error",
        "code": code,
        "message": message
    })


def setup_environment(env_dir: str | None) -> None:
    """Add Zenith's shared environment to sys.path and DLL search paths."""
    if not env_dir:
        return

    abs_env = os.path.abspath(env_dir)
    if not os.path.exists(abs_env):
        return

    # Add both raw env_dir (if installed via --target) and Lib/site-packages
    site_packages = os.path.join(abs_env, "Lib", "site-packages")
    if os.path.exists(site_packages):
        site.addsitedir(site_packages)
        if site_packages not in sys.path:
            sys.path.insert(0, site_packages)
    else:
        site.addsitedir(abs_env)
        if abs_env not in sys.path:
            sys.path.insert(0, abs_env)

    # Windows DLL directories for PyTorch / TorchVision C-extensions
    if sys.platform == "win32":
        candidates = [
            abs_env,
            os.path.join(abs_env, "torch", "lib"),
            os.path.join(site_packages, "torch", "lib"),
            os.path.join(abs_env, "DLLs"),
        ]
        for d in candidates:
            if os.path.exists(d):
                try:
                    os.add_dll_directory(d)
                except Exception:
                    pass


def main() -> None:
    parser = argparse.ArgumentParser(description="Zenith AI Inference Subprocess")
    parser.add_argument("--request", type=str, default="", help="JSON request string")
    parser.add_argument("--request-file", type=str, default="", help="Path to JSON request file")
    parser.add_argument("--env-dir", type=str, default="", help="Path to Zenith shared environment")
    parser.add_argument("--operation", type=str, default="generate", help="Operation (generate, check_environment, test)")
    parser.add_argument("--model", type=str, default="depth-v2", help="Model ID")
    parser.add_argument("--variant", type=str, default="vitg", help="Model variant")
    parser.add_argument("--input", type=str, default="", help="Input image path")
    parser.add_argument("--output-dir", type=str, default="", help="Output directory")
    parser.add_argument("--weights", type=str, default="", help="Model weights path")
    args = parser.parse_args()

    # Make the inference package importable
    inference_dir = os.path.dirname(os.path.abspath(__file__))
    parent_dir = os.path.dirname(inference_dir)
    for p in [inference_dir, parent_dir]:
        if p not in sys.path:
            sys.path.insert(0, p)

    # Parse request from JSON argument, file, or individual args
    request = {}
    if args.request:
        try:
            request = json.loads(args.request)
        except Exception as e:
            emit_error("INVALID_REQUEST_JSON", f"Failed to parse --request JSON: {e}")
            sys.exit(1)
    elif args.request_file and os.path.exists(args.request_file):
        try:
            with open(args.request_file, "r", encoding="utf-8") as f:
                request = json.load(f)
        except Exception as e:
            emit_error("INVALID_REQUEST_FILE", f"Failed to read --request-file: {e}")
            sys.exit(1)
    else:
        request = {
            "operation": args.operation,
            "model": args.model,
            "variant": args.variant,
            "input": args.input,
            "output_dir": args.output_dir,
            "weights": args.weights,
            "env_dir": args.env_dir,
        }

    env_dir = request.get("env_dir") or args.env_dir
    setup_environment(env_dir)

    operation = request.get("operation", "generate")
    model_id = request.get("model", "depth-v2")

    # Operation: test / ping
    if operation == "test" or operation == "hello":
        emit_event({
            "type": "hello",
            "python_version": sys.version,
            "model": model_id,
            "status": "ok"
        })
        sys.exit(0)

    # Operation: check_environment
    if operation == "check_environment":
        try:
            import torch
            import torchvision
            import safetensors
            import cv2
            import numpy
            import PIL
            emit_event({
                "type": "environment_ready",
                "torch": torch.__version__,
                "cuda_available": torch.cuda.is_available(),
                "device": "cuda" if torch.cuda.is_available() else "cpu",
            })
            sys.exit(0)
        except ImportError as e:
            emit_error("MISSING_DEPENDENCIES", f"Required dependency missing: {e}")
            sys.exit(2)

    # Operation: generate
    if operation == "generate":
        input_path = request.get("input")
        output_dir = request.get("output_dir")
        weights_path = request.get("weights")
        variant = request.get("variant", "vitg")

        if not input_path or not os.path.exists(input_path):
            emit_error("INVALID_INPUT", f"Input image does not exist: {input_path}")
            sys.exit(1)

        if not output_dir:
            emit_error("INVALID_OUTPUT_DIR", "No output directory specified.")
            sys.exit(1)

        if not weights_path or not os.path.exists(weights_path):
            emit_error("MISSING_WEIGHTS", f"Model weights file not found: {weights_path}")
            sys.exit(1)

        if model_id != "depth-v2" and model_id != "depth-anything-v2":
            emit_error("UNSUPPORTED_MODEL", f"Model '{model_id}' is not implemented yet.")
            sys.exit(1)

        try:
            from depth_v2 import run_depth_v2_inference

            outputs = run_depth_v2_inference(
                image_path=input_path,
                output_dir=output_dir,
                weights_path=weights_path,
                variant=variant,
                progress_fn=emit_progress,
            )

            emit_complete(outputs)
            sys.exit(0)

        except Exception as e:
            tb = traceback.format_exc()
            print(tb, file=sys.stderr, flush=True)
            emit_error("INFERENCE_FAILED", str(e))
            sys.exit(1)

    emit_error("UNKNOWN_OPERATION", f"Unknown operation '{operation}'")
    sys.exit(1)


if __name__ == "__main__":
    main()
