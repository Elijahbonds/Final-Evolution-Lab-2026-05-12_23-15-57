# Draws clips.ts STICKS=<dir> as stick figures: one row a clip from the side (z to the right), one from the front. python3 sticks.py <dir> <out.jpg> clip...
import json, sys
from PIL import Image, ImageDraw
d, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]
W, H, S = 128, 170, 76
im = Image.new("RGB", (W * 13 + 10, (H * 2 + 6) * len(names)), (24, 26, 32)); dr = ImageDraw.Draw(im)
for r, n in enumerate(names):
    c = json.load(open(f"{d}/{n}.json"))
    for v in (0, 1):
        y0 = r * (H * 2 + 6) + v * H + H - 16
        dr.line([(0, y0), (W * 13, y0)], fill=(80, 84, 96))
        for k, fr in enumerate(c["frames"]):
            x0 = k * W + W // 2
            P = [(x0 + (p[2] if v == 0 else p[0]) * S, y0 - p[1] * S) for p in fr]
            for i, q in enumerate(c["par"]):
                nm = c["names"][i]
                if q < 0 or any(t in nm for t in ("Thumb", "Index", "Middle", "Ring", "Pinky")): continue
                col = (255, 150, 90) if "Right" in nm else (110, 180, 255) if "Left" in nm else (230, 230, 230)
                dr.line([P[q], P[i]], fill=col, width=3)
            h = next(i for i, nm in enumerate(c["names"]) if nm.endswith("Head"))
            dr.ellipse([P[h][0] - 7, P[h][1] - 14, P[h][0] + 7, P[h][1]], outline=(230, 230, 230), width=2)
            if v == 0: dr.text((k * W + 4, r * (H * 2 + 6) + 2), f"{n if k == 0 else ''} {c['sec'] * k / 12:.2f}", fill=(200, 200, 200))
im.save(out, quality=85)
