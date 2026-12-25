# lane/motion-bar: draws clip-sheet.mts's output as a strip (numpy + PIL z-buffer, flat light, no browser).
#   python3 raster.py <in.bin> <out.jpg> [yaw=35] [cell=300] [cols=12] [height=3.0]
import sys, json, numpy as np
from PIL import Image, ImageDraw
src, out = sys.argv[1:3]; o = dict(a.split('=') for a in sys.argv[3:])
yaw, S, cols, H = np.radians(float(o.get('yaw', 35))), int(o.get('cell', 300)), int(o.get('cols', 12)), float(o.get('height', 2.7))
m = json.load(open(src + '.json')); raw = open(src, 'rb').read(); at = 0; idx = []
for p in m['mesh']: n = p['tris'] * 3; idx.append(np.frombuffer(raw, np.uint32, n, at).reshape(-1, 3)); at += n * 4
def col(n):
    n = n.lower()
    for k, c in (('top', (235, 235, 240)), ('short', (40, 60, 120)), ('shoe', (210, 60, 40)), ('hair_lashes', (30, 22, 20)), ('hair', (45, 32, 26)), ('eyes', (240, 240, 240))):
        if k in n and not n.startswith('body'): return c
    return (150, 100, 72)
cells = []
for f in m['frames']:
    im = np.full((S, S, 3), 24.0); zb = np.full((S, S), 1e9); k = S / H
    gy = int(S - 0.12 * k); im[gy:] = 44
    for p, ix in zip(m['mesh'], idx):
        v = np.frombuffer(raw, np.float32, p['verts'] * 3, at).reshape(-1, 3).astype(float); at += p['verts'] * 12
        x = v[:, 0] * np.cos(yaw) - v[:, 2] * np.sin(yaw); d = -(v[:, 0] * np.sin(yaw) + v[:, 2] * np.cos(yaw)); X = S / 2 - x * k; Y = S - (v[:, 1] + 0.12) * k
        c = np.array(col(p['name']), float); a, b, cc = ix.T
        nrm = np.cross(v[b] - v[a], v[cc] - v[a]); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
        L = np.array([np.sin(yaw) * .6 + .3, .75, np.cos(yaw) * .6]); L /= np.linalg.norm(L); sh = .35 + .65 * np.abs(nrm @ L)
        # small triangles: splat a barycentric grid (every triangle is a few pixels wide at this size)
        ext = np.maximum(np.ptp(np.stack([X[a], X[b], X[cc]]), 0), np.ptp(np.stack([Y[a], Y[b], Y[cc]]), 0)); q = np.clip(np.ceil(ext * 1.5).astype(int), 1, 60)
        for n in np.unique(q):
            t = np.where(q == n)[0]; g = [(i / n, j / n) for i in range(n + 1) for j in range(n + 1 - i)]
            for u, w in g:
                r = 1 - u - w; px = (X[a[t]] * r + X[b[t]] * u + X[cc[t]] * w).astype(int); py = (Y[a[t]] * r + Y[b[t]] * u + Y[cc[t]] * w).astype(int); pz = d[a[t]] * r + d[b[t]] * u + d[cc[t]] * w
                ok = (px >= 0) & (px < S) & (py >= 0) & (py < S); px, py, pz, tt = px[ok], py[ok], pz[ok], t[ok]
                od = np.argsort(-pz); px, py, pz, tt = px[od], py[od], pz[od], tt[od]; near = pz < zb[py, px]; px, py, pz, tt = px[near], py[near], pz[near], tt[near]
                zb[py, px] = pz; im[py, px] = c * sh[tt][:, None]
    I = Image.fromarray(im.clip(0, 255).astype(np.uint8)); ImageDraw.Draw(I).text((5, 4), f"{f['clip']}  {f['t']:.2f}s", fill=(255, 220, 90)); cells.append(I)
rows = -(-len(cells) // cols); W = Image.new('RGB', (min(cols, len(cells)) * S, rows * S))
for i, c in enumerate(cells): W.paste(c, (i % cols * S, i // cols * S))
W.save(out, quality=88); print(out, W.size)
