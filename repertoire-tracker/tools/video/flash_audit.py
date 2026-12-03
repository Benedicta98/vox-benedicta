#!/usr/bin/env python3
"""Photosensitivity check of the recorded animation frames (WCAG 2.3.1, general flash).

Reads every frame sequence the moment tests wrote (app/build/screenshots/v5/*/frames/*/f%03d.png,
32 ms per frame) and, for overlapping screen regions each about a quarter of the screen width
squared (roughly 25 % of a 10-degree field of view at a phone's reading distance), follows the
mean relative luminance over time. A transition is a swing of at least 0.10 between a local
maximum and minimum whose darker end is below 0.80; two opposing transitions make a flash.
A sequence fails when any region has more than 3 flashes in any one-second window.

The check is a conservative automated approximation: it does not model the red-flash rule or
the exact visual angle of a particular device, so it supplements, not replaces, a human review.

    python3 tools/video/flash_audit.py            # prints a table; exit code 1 on a failure
"""
import glob
import os
import sys

import numpy as np
from PIL import Image

FRAME_MS = 32
WINDOW = round(1000 / FRAME_MS)  # frames in one second
SWING = 0.10
DARK_LIMIT = 0.80
MAX_FLASHES = 3


def luminance(path, size=(72, 128)):
    rgb = np.asarray(Image.open(path).convert("RGB").resize(size, Image.BILINEAR), dtype=np.float64) / 255.0
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    return 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]


def regions(h, w):
    side = w // 2
    step = max(1, side // 2)
    for y in range(0, h - side + 1, step):
        for x in range(0, w - side + 1, step):
            yield y, x, side


def transitions(series):
    """Frame indices where a qualifying swing completes; successive swings alternate."""
    out = []
    lo = hi = series[0]
    direction = 0  # +1 after a rise, -1 after a fall
    ext = series[0]  # the running extreme since the last transition
    for i, v in enumerate(series):
        if direction == 0:
            lo, hi = min(lo, v), max(hi, v)
            if v - lo >= SWING and lo < DARK_LIMIT:
                out.append(i); direction = 1; ext = v
            elif hi - v >= SWING and v < DARK_LIMIT:
                out.append(i); direction = -1; ext = v
        elif direction > 0:
            ext = max(ext, v)
            if ext - v >= SWING and v < DARK_LIMIT:
                out.append(i); direction = -1; ext = v
        else:
            ext = min(ext, v)
            if v - ext >= SWING and ext < DARK_LIMIT:
                out.append(i); direction = 1; ext = v
    return out


def max_flashes_per_second(frames):
    stack = np.stack([luminance(f) for f in frames])  # t, h, w
    worst = 0
    for y, x, side in regions(stack.shape[1], stack.shape[2]):
        series = stack[:, y:y + side, x:x + side].mean(axis=(1, 2))
        ts = transitions(series)
        for i, start in enumerate(ts):
            n = sum(1 for t in ts[i:] if t - start < WINDOW)
            worst = max(worst, n // 2)
    return worst


def main():
    root = os.path.join(os.path.dirname(__file__), "..", "..", "app", "build", "screenshots", "v5")
    seqs = sorted(d for d in glob.glob(os.path.join(root, "*", "frames", "*")) if os.path.isdir(d))
    if not seqs:
        print("no frame sequences: touch app/build/record_frames and run the moment tests first")
        return 2
    failed = 0
    print(f"{'sequence':34} {'frames':>6} {'flashes/s':>9}  result")
    for d in seqs:
        frames = sorted(glob.glob(os.path.join(d, "f*.png")))
        if len(frames) < 2:
            continue
        worst = max_flashes_per_second(frames)
        ok = worst <= MAX_FLASHES
        failed += 0 if ok else 1
        print(f"{os.path.basename(d):34} {len(frames):>6} {worst:>9}  {'ok' if ok else 'FAIL'}")
    print(f"\n{len(seqs) - failed}/{len(seqs)} sequences within the general flash threshold (≤ {MAX_FLASHES} flashes per second)")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
