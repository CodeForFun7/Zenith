"""Zenith AI Runner - entry point for model inference."""
import argparse
import json
import os
import sys
import time


def progress(step: str, message: str, percent: int):
    print(json.dumps({"step": step, "message": message, "percent": percent}), flush=True)


def main():
    parser = argparse.ArgumentParser(description="Zenith AI Runner")
    parser.add_argument("--model",      required=True,  help="Model ID (e.g. depth-anything-v2)")
    parser.add_argument("--variant",    default="vitg",  help="Model variant")
    parser.add_argument("--input",      required=True,  help="Input image path")
    parser.add_argument("--output-dir", required=True,  help="Output directory for generated assets")
    parser.add_argument("--weights",    default="",     help="Full path to model weights (.pth)")
    args = parser.parse_args()

    # Make the inference package importable
    runner_dir = os.path.dirname(os.path.abspath(__file__))
    python_dir = os.path.dirname(runner_dir)
    if python_dir not in sys.path:
        sys.path.insert(0, python_dir)
    if runner_dir not in sys.path:
        sys.path.insert(0, runner_dir)

    progress("loading", f"Initialising: {args.model} ({args.variant})", 3)

    start = time.time()

    try:
        if args.model == "depth-anything-v2":
            from inference.pipeline import run_pipeline
            result = run_pipeline(
                input_path=args.input,
                output_dir=args.output_dir,
                weights_path=args.weights,
                progress_fn=progress,
            )
            duration = time.time() - start
            # Emit final structured result for Tauri to parse
            print(json.dumps({
                "step": "result",
                "depth_path":  result["depth_path"],
                "ply_path":    result["ply_path"],
                "glb_path":    result["glb_path"],
                "duration":    round(duration, 2),
            }), flush=True)
            sys.exit(0)
        else:
            # Fallback to legacy ModelRunner for other model IDs
            from model_runner import ModelRunner
            runner = ModelRunner()
            runner.run(
                model_id=args.model,
                input_path=args.input,
                output_path=args.output_dir,
                variant=args.variant,
                progress_fn=progress,
            )
            duration = time.time() - start
            progress("complete", f"Inference completed in {duration:.1f}s", 100)
            sys.exit(0)
    except NotImplementedError as e:
        progress("error", f"Model not yet implemented: {e}", 0)
        sys.exit(2)
    except Exception as e:
        import traceback
        tb = traceback.format_exc()
        progress("error", f"Inference failed: {e}", 0)
        print(tb, file=sys.stderr, flush=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
