"""Packs the layers trace.c wrote into chrome/themes/relics/assets/light/*.webp.
Usage: python3 tools/relics-room/encode.py WIDTH HEIGHT PREFIX   (needs numpy and opencv)
Stored as (value / scale) ^ (1 / 2.4); assets/room.js holds the same scales."""
import sys, pathlib
import numpy as np, cv2
W, H, pre = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
out = pathlib.Path(__file__).resolve().parents[2] / "chrome/themes/relics/assets/light"
out.mkdir(parents=True, exist_ok=True)
load = lambda i: np.fromfile(f"{pre}{i}.f32", np.float32).reshape(H, W, 3)[::-1].copy()
mask = load(6)
for i, name, scale in [(0, "lamp", .5), (1, "lamp-left", .5), (2, "lamp-right", .5), (3, "moon", .3), (4, "sky", .8), (5, "john", .3), (7, "fill", .3)]:
    x = np.clip(load(i) / scale, 0, 1) ** (1 / 2.4)
    med = cv2.medianBlur(x.astype(np.float32), 3)                     # stray bright pixels
    x = np.where(x > med + .07, med, x).astype(np.float32)
    x = cv2.bilateralFilter(x, 7 if name in ("john", "sky") else 5, .06 if name in ("john", "sky") else .035, 2.2 if name in ("john", "sky") else 1.6)
    cv2.imwrite(str(out / f"{name}.webp"), np.round(x[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90])
cv2.imwrite(str(out / "mask.webp"), np.round(np.clip(mask, 0, 1)[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 101])   # lossless: its channels must not bleed
print({p.name: p.stat().st_size // 1024 for p in sorted(out.glob("*.webp"))})
