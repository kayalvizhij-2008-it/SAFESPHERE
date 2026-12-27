"""Download the ONNX model files that are too large to commit.

Usage (from the backend folder):
    python scripts/download_models.py
    python scripts/download_models.py --force
"""
import argparse
import os
import sys
import urllib.request

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, "models")

MODELS = {
    "ppe_yolo11s.onnx": {
        "url": "https://huggingface.co/nduka1999/nd_ppe_yolo11s/resolve/main/best.onnx",
        "bytes": 37934347,
        "note": "nd_ppe_yolo11s (YOLO11s PPE). Model card MIT; YOLO11s/Ultralytics AGPL-3.0.",
    },
    "yolox_s.onnx": {
        "url": "https://github.com/opencv/opencv_zoo/raw/main/models/object_detection_yolox/object_detection_yolox_2022nov.onnx",
        "bytes": 35858002,
        "note": "YOLOX-S person detector (Apache-2.0, OpenCV Model Zoo).",
    },
}


def download(name, info, force=False):
    os.makedirs(MODELS_DIR, exist_ok=True)
    dest = os.path.join(MODELS_DIR, name)
    if os.path.isfile(dest) and os.path.getsize(dest) == info["bytes"] and not force:
        print(f"skip {name}: already present ({info['bytes']} bytes)")
        return True
    part = dest + ".part"
    print(f"download {name}: {info['bytes']} bytes")
    print(f"  {info['note']}")
    req = urllib.request.Request(info["url"], headers={"User-Agent": "SafeSphereModelDownload/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=120) as resp, open(part, "wb") as fh:
            total = 0
            while True:
                chunk = resp.read(1024 * 1024)
                if not chunk:
                    break
                fh.write(chunk)
                total += len(chunk)
                print(f"\r  {total / (1024 * 1024):.1f} MB", end="", flush=True)
        print()
        if os.path.getsize(part) != info["bytes"]:
            raise RuntimeError(f"size mismatch: got {os.path.getsize(part)}, expected {info['bytes']}")
        os.replace(part, dest)
        print(f"ok {name}")
        return True
    except Exception as exc:
        print(f"\nfailed {name}: {exc}", file=sys.stderr)
        if os.path.exists(part):
            os.remove(part)
        return False


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="download even if the file already exists")
    args = parser.parse_args()
    ok = True
    for name, info in MODELS.items():
        ok = download(name, info, force=args.force) and ok
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
