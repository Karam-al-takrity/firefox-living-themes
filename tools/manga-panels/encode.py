"""Packs the panels trace.c wrote into chrome/themes/manga/assets/panels/*.webp.
Usage: python3 tools/manga-panels/encode.py PREFIX W0 H0 W1 H1 W2 H2   (needs numpy and opencv)
Each picture is a stack of grey tiles: main light, other light, outlines (and distance for the city).
Light is stored as (value / 1.2) ^ (1 / 2.2). city-windows.webp: r = window number, g = window, b = sky."""
import sys, pathlib
import numpy as np, cv2
pre, dims = sys.argv[1], list(map(int, sys.argv[2:8]))
out = pathlib.Path(__file__).resolve().parents[2] / "chrome/themes/manga/assets/panels"
out.mkdir(parents=True, exist_ok=True)
byte = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)
def light(x):
    x = (np.clip(x / 1.2, 0, 1) ** (1 / 2.2)).astype(np.float32)
    med = cv2.medianBlur(x, 3); x = np.where(np.abs(x - med) > .06, med, x)
    return byte(cv2.bilateralFilter(x, 7, .06, 2))
for s, name in enumerate(["city", "chair", "mask"]):
    W, H = dims[s * 2:s * 2 + 2]
    L = [np.fromfile(f"{pre}{s}_{i}.f32", np.float32).reshape(H, W, 3)[::-1].copy() for i in range(5)]
    N, D = L[3], L[4]; edge = np.zeros((H, W), np.float32)
    for c, k in [(N[..., 0], 1), (N[..., 1], 1), (N[..., 2], 1), (np.log(np.maximum(D[..., 0], 1e-3)), 1.1), (D[..., 1], 1.6)]:
        c = c.astype(np.float32); edge = np.maximum(edge, k * np.hypot(cv2.Sobel(c, cv2.CV_32F, 1, 0), cv2.Sobel(c, cv2.CV_32F, 0, 1)))
    edge = cv2.GaussianBlur(np.clip((edge - .75) / .9, 0, 1), (3, 3), .7)
    tiles = [light(L[0][..., 0]), light(L[1][..., 0]), byte(edge)]
    if s == 0:
        tiles.append(byte(D[..., 0]))
        w = L[2]; wid = np.where(w[..., 1] > .05, w[..., 0] / np.maximum(w[..., 1], 1e-3), 0)
        cv2.imwrite(str(out / "city-windows.webp"), np.dstack([byte(w[..., 2]), byte(w[..., 1]), byte(wid)]), [cv2.IMWRITE_WEBP_QUALITY, 101])
    cv2.imwrite(str(out / f"{name}.webp"), np.vstack(tiles), [cv2.IMWRITE_WEBP_QUALITY, 90])
print({p.name: p.stat().st_size // 1024 for p in sorted(out.glob("*.webp"))})
