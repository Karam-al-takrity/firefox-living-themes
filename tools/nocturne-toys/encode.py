"""Packs the toys trace.c wrote into chrome/themes/nocturne/ASSETS/toys/*.webp.
Usage: python3 tools/nocturne-toys/encode.py PREFIX W0 H0 W1 H1 W2 H2 W3 H3   (needs numpy and opencv)
Each picture is a stack: key light, rim left, rim right, sky, (laptop: screen glow), cut-out.
Light is stored as (value / 1.5) ^ (1 / 2.2)."""
import sys, pathlib
import numpy as np, cv2
pre, dims = sys.argv[1], list(map(int, sys.argv[2:10]))
out = pathlib.Path(__file__).resolve().parents[2] / "chrome/themes/nocturne/ASSETS/toys"
out.mkdir(parents=True, exist_ok=True)
byte = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)
for s, name in enumerate(["astronaut", "laptop", "island", "bits"]):
    W, H = dims[s * 2:s * 2 + 2]
    L = [np.fromfile(f"{pre}{s}_{i}.f32", np.float32).reshape(H, W, 3)[::-1].copy() for i in range(6)]
    tiles = []
    for i in ([0, 1, 2, 3, 4] if name == "laptop" else [0, 1, 2, 3]):
        x = (np.clip(L[i] / 1.5, 0, 1) ** (1 / 2.2)).astype(np.float32); med = cv2.medianBlur(x, 3)
        x = np.where(np.abs(x - med) > .08, med, x).astype(np.float32); tiles.append(byte(cv2.bilateralFilter(x, 5, .05, 1.6))[..., ::-1])
    tiles.append(byte(L[5]))
    cv2.imwrite(str(out / f"{name}.webp"), np.vstack(tiles), [cv2.IMWRITE_WEBP_QUALITY, 90])
print({p.name: p.stat().st_size // 1024 for p in sorted(out.glob("*.webp"))})
