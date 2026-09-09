"""Zenith AI Runner — entry point for model inference."""
import argparse
import json
import sys
import time
from model_runner import ModelRunner

def progress(step: str, message: str, percent: int):
    print(json.dumps({"step": step, "message": message, "percent": percent}), flush=True)

def main():
    parser = argparse.ArgumentParser(description="Zenith AI Runner")
    parser.add_argument("--model", required=True, help="Model ID (e.g. depth-anything-v2)")
    parser.add_argument("--variant", default="large", help="Model variant (small/base/large)")
    parser.add_argument("--input", required=True, help="Input image path")
    parser.add_argument("--output", required=True, help="Output directory or file path")
    args = parser.parse_args()

    progress("loading", f"Loading model: {args.model} ({args.variant})", 10)

    runner = ModelRunner()
    start = time.time()

    try:
        runner.run(
            model_id=args.model,
            input_path=args.input,
            output_path=args.output,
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
        progress("error", f"Inference failed: {e}", 0)
        sys.exit(1)

if __name__ == "__main__":
    main()
