"""The homes kit's one shared trim sheet (lane/homes-cities). Every wall, floor, roof and piece of furniture reads this picture; colour
comes from the paint, so the sheet is light grey detail only. Rows run across (they repeat along u); each row is one material.
Made from noise and arithmetic here, no outside picture. Run by build_kit.py; ROWS is mirrored in lib/homes/kitRows.ts."""
import numpy as np
from PIL import Image, ImageFilter

W = 2048
# name, top pixel, height (at 2048), metres the row covers up its height
ROWS = [
    ('plaster', 0, 384, 3.0), ('boards', 384, 384, 3.0), ('brick', 768, 256, 3.0), ('stone', 1024, 320, 3.0),
    ('planks', 1344, 192, 2.0), ('tiles', 1536, 128, 2.0), ('rooftile', 1664, 128, 1.2), ('wood', 1792, 64, 0.25),
    ('fabric', 1856, 64, 0.3), ('leaf', 1920, 64, 0.6), ('plain', 1984, 64, 1.0),
]
PAD = 8

def noise(h, w, cell_y, cell_x, seed):
    """Smooth noise that repeats along x."""
    r = np.random.default_rng(seed)
    gy, gx = max(2, h // cell_y + 2), max(1, w // cell_x)
    g = r.random((gy, gx))
    y = np.arange(h) / cell_y; x = np.arange(w) / (w / gx)
    y0 = np.floor(y).astype(int); x0 = np.floor(x).astype(int)
    fy = (y - y0)[:, None]; fx = (x - x0)[None, :]
    fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    a = g[y0 % gy][:, x0 % gx]; b = g[y0 % gy][:, (x0 + 1) % gx]
    c = g[(y0 + 1) % gy][:, x0 % gx]; d = g[(y0 + 1) % gy][:, (x0 + 1) % gx]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

def emboss(height, k):
    """Light from the top left, so a flat wall shows its grain with no normal map."""
    gy = np.roll(height, 1, 0) - height; gx = np.roll(height, 1, 1) - height
    gy[0] = 0
    return (gy + gx * 0.6) * k

def row(name, h):
    if name == 'plaster':
        n = 0.5 * noise(h, W, 48, 64, 1) + 0.3 * noise(h, W, 14, 18, 2) + 0.2 * noise(h, W, 5, 6, 3)
        v = 0.93 + (n - 0.5) * 0.09 + emboss(n, 0.35)
        foot = np.linspace(0, 1, h)[:, None]          # the row's last pixel is the foot of the wall
        return v - 0.06 * np.clip((foot - 0.88) / 0.12, 0, 1)
    if name == 'boards':
        n = 15; bh = h / n; y = np.arange(h); f = (y % bh) / bh; i = (y // bh).astype(int)
        r = np.random.default_rng(7); tone = r.uniform(-0.03, 0.03, n)[np.clip(i, 0, n - 1)]
        grain = noise(h, W, 3, 160, 8)
        v = 0.94 + tone[:, None] + (grain - 0.5) * 0.06 - 0.22 * np.clip((f - 0.88) / 0.12, 0, 1)[:, None] + 0.05 * np.clip(1 - f / 0.12, 0, 1)[:, None]
        for b in range(n):                           # a butt joint or two in each board
            for x in r.integers(0, W, 2):
                a, c = int(b * bh), int((b + 1) * bh); v[a:c, x:x + 3] -= 0.14
        return v
    if name in ('brick', 'stone'):
        r = np.random.default_rng(11 if name == 'brick' else 12)
        courses, per = (24, 34) if name == 'brick' else (7, 10)
        mort = 2.4 if name == 'brick' else 4.5
        bh = h / courses; bw = W / per; v = np.full((h, W), 0.80)
        yy, xx = np.mgrid[0:h, 0:W]
        c = (yy // bh).astype(int); sh = np.where(c % 2 == 0, 0, bw / 2)
        wob = (r.random(courses + 1) - 0.5) * bw * (0.0 if name == 'brick' else 0.5)
        xs = (xx + sh + wob[np.clip(c, 0, courses)]) % W; k = np.clip((xs // bw).astype(int), 0, per - 1)
        fx = xs - k * bw; fy = yy - c * bh
        d = np.minimum(np.minimum(fx, bw - fx), np.minimum(fy, bh - fy))
        face = np.clip((d - mort * 0.5) / (1.5 if name == 'brick' else 4), 0, 1)
        tone = r.uniform(-0.09, 0.05, (courses + 1, per))[np.clip(c, 0, courses), k]
        n = noise(h, W, 6, 8, 13)
        body = 0.92 + tone + (n - 0.5) * 0.08 + emboss(face, 0.10)
        return v * (1 - face) + body * face
    if name == 'planks':
        n = 10; bh = h / n; y = np.arange(h); f = (y % bh) / bh; r = np.random.default_rng(21)
        v = np.zeros((h, W)); g = noise(h, W, 2, 120, 22) * 0.6 + noise(h, W, 5, 300, 23) * 0.4
        for b in range(n):
            a, c = int(b * bh), int((b + 1) * bh); x0 = int(r.integers(0, W)); cuts = sorted([(x0 + W * j // 3 + int(r.integers(-80, 80))) % W for j in range(3)])
            base = np.zeros(W)
            for j, cut in enumerate(cuts):
                nxt = cuts[(j + 1) % 3]; t = r.uniform(-0.08, 0.05)
                if nxt > cut: base[cut:nxt] = t
                else: base[cut:] = t; base[:nxt] = t
            v[a:c] = 0.90 + base[None, :]
            for cut in cuts: v[a:c, cut:cut + 3] -= 0.2
        return v + (g - 0.5) * 0.13 - 0.24 * ((f > 0.93))[:, None] + 0.04 * (f < 0.08)[:, None]
    if name == 'tiles':
        per_y, per_x = 4, 8 * 1; per_x = 8; bh = h / per_y; bw = W / per_x; yy, xx = np.mgrid[0:h, 0:W]; r = np.random.default_rng(31)
        c = (yy // bh).astype(int); k = (xx // bw).astype(int); d = np.minimum(np.minimum(xx % bw, bw - xx % bw) * (bh / bw), np.minimum(yy % bh, bh - yy % bh))
        face = np.clip((d - 0.8) / 1.2, 0, 1); tone = r.uniform(-0.05, 0.03, (per_y, per_x))[c, k]
        return 0.76 * (1 - face) + (0.94 + tone + (noise(h, W, 20, 60, 32) - 0.5) * 0.05) * face
    if name == 'rooftile':
        n = 4; bh = h / n; per = 32; bw = W / per; yy, xx = np.mgrid[0:h, 0:W]; r = np.random.default_rng(41)
        c = (yy // bh).astype(int); xs = (xx + (c % 2) * bw / 2) % W; k = np.clip((xs // bw).astype(int), 0, per - 1)
        fx = (xs - k * bw) / bw; fy = (yy - c * bh) / bh
        roll = np.sin(fx * np.pi)                    # each tile is a soft barrel
        edge = 1 - 0.18 * (fx - 0.5) ** 2 * 4
        cut = fy > edge
        tone = r.uniform(-0.10, 0.06, (n, per))[c, k]
        return np.where(cut, 0.55, 0.72 + 0.22 * roll + tone + 0.05 * (1 - fy)) + (noise(h, W, 5, 7, 42) - 0.5) * 0.05
    if name == 'wood':
        g = 0.5 * noise(h, W, 3, 200, 51) + 0.3 * noise(h, W, 2, 90, 52) + 0.2 * noise(h, W, 9, 420, 53)
        return 0.92 + (g - 0.5) * 0.24
    if name == 'fabric':
        yy, xx = np.mgrid[0:h, 0:W]; w = np.sin(xx * np.pi / 2) * np.sin(yy * np.pi / 2)
        return 0.93 + 0.035 * w + (noise(h, W, 8, 12, 61) - 0.5) * 0.08
    if name == 'leaf':
        n = 0.6 * noise(h, W, 7, 9, 71) + 0.4 * noise(h, W, 3, 4, 72)
        return 0.80 + (n - 0.5) * 0.5 + emboss(n, 0.8)
    return np.full((h, W), 0.985)

def build(size):
    out = np.zeros((W, W))
    for name, top, h, _ in ROWS:
        v = row(name, h)
        out[top:top + h] = v
        out[top:top + PAD] = v[PAD:PAD + 1]; out[top + h - PAD:top + h] = v[h - PAD - 1:h - PAD]
    im = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))
    return im if size == W else im.resize((size, size), Image.LANCZOS)
