# lane/workout-moves: draws form-sheet.ts's output (numpy + PIL z-buffer, flat light, no browser).
#   python3 form-raster.py <in.bin> <out.jpg> [yaw=60] [pitch=8] [cell=300] [cols=5] [height=2.2] [y=0] [tag=text]
import sys, json, numpy as np
from PIL import Image, ImageDraw
src, out = sys.argv[1:3]; o = dict(a.split('=', 1) for a in sys.argv[3:])
yaw, pit, S, cols, H, y0 = np.radians(float(o.get('yaw', 60))), np.radians(float(o.get('pitch', 8))), int(o.get('cell', 300)), int(o.get('cols', 5)), float(o.get('height', 2.2)), float(o.get('y', 0))
cells = json.load(open(src + '.json')); raw = open(src, 'rb').read(); at = 0; done = []
COL = (('rig_frame', (96, 104, 124)), ('rig_pad', (52, 50, 58)), ('rig_steel', (175, 180, 190)), ('rig_iron', (38, 40, 46)), ('rig_cable', (200, 204, 214)), ('rig_band', (235, 88, 46)), ('rig_rope', (190, 170, 120)), ('rig_stone', (130, 126, 120)), ('rig_wood', (124, 84, 52)), ('rig_person', (104, 122, 156)), ('heldiron', (38, 40, 46)), ('heldplate', (38, 40, 46)), ('heldhead', (38, 40, 46)), ('heldball', (38, 40, 46)), ('heldring', (38, 40, 46)), ('held', (175, 180, 190)), ('prop', (88, 92, 112)), ('top', (228, 230, 236)), ('short', (44, 64, 128)), ('shoe', (205, 70, 45)), ('hair', (45, 32, 26)), ('eyes', (240, 240, 240)))
def col(n):
    n = n.lower()
    if n.startswith('body'): return (160, 108, 78)
    return next((c for k, c in COL if k in n), (150, 100, 72))
for f in cells:
    im = np.full((S, S, 3), 26.0); zb = np.full((S, S), 1e9); k = S / H; cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pit), np.sin(pit)
    def draw(v, ix, c):
        x = v[:, 0] * cy - v[:, 2] * sy; dd = -(v[:, 0] * sy + v[:, 2] * cy); u_ = v[:, 1] - y0; d = dd * cp - u_ * sp; up = u_ * cp + -(-dd) * sp * -1 if False else u_ * cp + dd * sp
        X = S / 2 - x * k; Y = S - (up + 0.30) * k
        a, b, cc = ix.T; nrm = np.cross(v[b] - v[a], v[cc] - v[a]); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
        L = np.array([sy * .6 + .3, .75, cy * .6]); L /= np.linalg.norm(L); sh = .35 + .65 * np.abs(nrm @ L)
        ext = np.maximum(np.ptp(np.stack([X[a], X[b], X[cc]]), 0), np.ptp(np.stack([Y[a], Y[b], Y[cc]]), 0)); q = np.clip(np.ceil(ext * 1.5).astype(int), 1, 400)
        q = np.where(q > 60, (np.ceil(q / 40) * 40).astype(int), q)
        for n in np.unique(q):
            t = np.where(q == n)[0]; g = np.array([(i / n, j / n) for i in range(n + 1) for j in range(n + 1 - i)]); r = 1 - g.sum(1)
            for part in np.array_split(t, max(1, len(t) * len(g) // 400000)):
                px = (np.outer(r, X[a[part]]) + np.outer(g[:, 0], X[b[part]]) + np.outer(g[:, 1], X[cc[part]])).astype(int).ravel(); py = (np.outer(r, Y[a[part]]) + np.outer(g[:, 0], Y[b[part]]) + np.outer(g[:, 1], Y[cc[part]])).astype(int).ravel(); pz = (np.outer(r, d[a[part]]) + np.outer(g[:, 0], d[b[part]]) + np.outer(g[:, 1], d[cc[part]])).ravel(); tt = np.tile(part, len(g))
                ok = (px >= 0) & (px < S) & (py >= 0) & (py < S); px, py, pz, tt = px[ok], py[ok], pz[ok], tt[ok]
                od = np.argsort(-pz, kind='stable'); px, py, pz, tt = px[od], py[od], pz[od], tt[od]; near = pz < zb[py, px]; px, py, pz, tt = px[near], py[near], pz[near], tt[near]
                zb[py, px] = pz; im[py, px] = np.array(c, float) * sh[tt][:, None]
    fl = np.array([[-1.3, 0, -1.3], [1.3, 0, -1.3], [1.3, 0, 1.3], [-1.3, 0, 1.3]], float)
    draw(fl, np.array([[0, 1, 2], [0, 2, 3]]), (52, 56, 66))
    for p in f['mesh']:
        ix = np.frombuffer(raw, np.uint32, p['tris'] * 3, at).reshape(-1, 3).astype(int); at += p['tris'] * 12
        v = np.frombuffer(raw, np.float32, p['verts'] * 3, at).reshape(-1, 3).astype(float); at += p['verts'] * 12
        draw(v, ix, col(p['name']))
    I = Image.fromarray(im.clip(0, 255).astype(np.uint8)); ImageDraw.Draw(I).text((5, 4), f"{o.get('tag', '')} {f['clip'].replace('ex_', '')}  {f['t']:.2f}s", fill=(255, 220, 90)); done.append(I)
rows = -(-len(done) // cols); P = Image.new('RGB', (min(cols, len(done)) * S, rows * S))
for i, c in enumerate(done): P.paste(c, (i % cols * S, i // cols * S))
P.save(out, quality=88); print(out, P.size)
