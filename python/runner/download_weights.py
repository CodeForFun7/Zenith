"""
Zenith weight downloader — streams a file from a URL with JSON progress output.

Usage:
    python download_weights.py --url <URL> --dest <path> --model-id <id>

Progress lines emitted to stdout (one JSON per line):
    {"step": "downloading", "message": "...", "percent": <0-100>}
"""
import argparse
import json
import os
import sys
import time


def emit(step: str, message: str, percent: int) -> None:
    print(json.dumps({"step": step, "message": message, "percent": percent}), flush=True)


def download_with_requests(url: str, dest: str) -> None:
    import requests  # available because pip installs it as a dependency

    session = requests.Session()
    session.headers.update({
        "User-Agent": "Mozilla/5.0 (compatible; Zenith/0.1)",
        "Accept": "application/octet-stream",
    })

    emit("downloading", "Connecting to server…", 1)

    # HuggingFace resolve URLs return a 302 → CDN signed URL.
    # requests follows redirects automatically.
    response = session.get(url, stream=True, timeout=(30, None), allow_redirects=True)
    response.raise_for_status()

    total_bytes = int(response.headers.get("content-length", 0))
    total_gb = total_bytes / 1024 / 1024 / 1024

    emit(
        "downloading",
        f"Downloading… 0 MB / {total_gb:.1f} GB" if total_bytes > 0 else "Downloading…",
        2,
    )

    part_path = dest + ".part"
    downloaded = 0
    last_pct = -1
    chunk_size = 4 * 1024 * 1024  # 4 MB chunks

    with open(part_path, "wb") as f:
        for chunk in response.iter_content(chunk_size=chunk_size):
            if not chunk:
                continue
            f.write(chunk)
            downloaded += len(chunk)

            if total_bytes > 0:
                pct = int(2 + (downloaded * 95 / total_bytes))
                pct = min(97, pct)
                if pct > last_pct:
                    last_pct = pct
                    dl_gb = downloaded / 1024 / 1024 / 1024
                    dl_mb = downloaded / 1024 / 1024
                    if total_gb >= 1.0:
                        label = f"Downloading… {dl_gb:.2f} GB / {total_gb:.1f} GB"
                    else:
                        label = f"Downloading… {dl_mb:.0f} MB / {total_bytes / 1024 / 1024:.0f} MB"
                    emit("downloading", label, pct)
            else:
                dl_mb = downloaded / 1024 / 1024
                # Emit every 100 MB when size is unknown
                if int(dl_mb) % 100 == 0 and int(dl_mb) != 0:
                    emit("downloading", f"Downloading… {dl_mb:.0f} MB received", 50)

    # Atomic rename
    if os.path.exists(dest):
        os.remove(dest)
    os.rename(part_path, dest)
    emit("downloaded", "Download complete", 98)


def download_with_huggingface_hub(url: str, dest: str) -> None:
    """
    Parse a HuggingFace resolve URL and use hf_hub_download which
    handles auth tokens, retries, and resumable downloads natively.
    """
    # URL format: https://huggingface.co/<owner>/<repo>/resolve/<revision>/<filename>
    try:
        from huggingface_hub import hf_hub_download
        import re
        m = re.match(
            r"https://huggingface\.co/([^/]+/[^/]+)/resolve/([^/]+)/(.+)",
            url,
        )
        if not m:
            raise ValueError(f"Cannot parse HuggingFace URL: {url}")
        repo_id, revision, filename = m.group(1), m.group(2), m.group(3)
        local_dir = os.path.dirname(dest)
        emit("downloading", f"Connecting via huggingface_hub…", 1)
        hf_hub_download(
            repo_id=repo_id,
            filename=filename,
            revision=revision,
            local_dir=local_dir,
        )
        emit("downloaded", "Download complete", 98)
    except Exception:
        # Fall back to plain requests
        download_with_requests(url, dest)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url",      required=True)
    parser.add_argument("--dest",     required=True)
    parser.add_argument("--model-id", default="model")
    args = parser.parse_args()

    os.makedirs(os.path.dirname(args.dest), exist_ok=True)

    # If the file already exists, skip
    if os.path.exists(args.dest):
        emit("downloaded", "Already downloaded", 98)
        sys.exit(0)

    try:
        is_hf_url = "huggingface.co" in args.url and "/resolve/" in args.url
        if is_hf_url:
            # Try huggingface_hub first; fall back to requests
            try:
                download_with_huggingface_hub(args.url, args.dest)
            except ImportError:
                download_with_requests(args.url, args.dest)
        else:
            download_with_requests(args.url, args.dest)
        sys.exit(0)
    except Exception as e:
        emit("error", f"Download failed: {e}", 0)
        sys.exit(1)


if __name__ == "__main__":
    main()
