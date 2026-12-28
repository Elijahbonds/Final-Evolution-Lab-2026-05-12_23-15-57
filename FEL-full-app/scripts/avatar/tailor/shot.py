# shot.py: a picture of posed meshes in a second, no Blender and no game: z-buffer, smooth normals, three lights, an ambient that knows up from
# down. For looking at cuts and folds while working. The game's own picture is the judge.
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../hero-one"))
from hlib import *
@njit(cache=True)
def _z(P, F, N, col, W, H, zb, nb, cb, two):
    for f in range(len(F)):
        a, b, c = F[f]; x0, y0, z0 = P[a]; x1, y1, z1 = P[b]; x2, y2, z2 = P[c]; d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-12: continue
        for y in range(max(0, int(min(y0, y1, y2))), min(H - 1, int(max(y0, y1, y2)) + 1) + 1):
            for x in range(max(0, int(min(x0, x1, x2))), min(W - 1, int(max(x0, x1, x2)) + 1) + 1):
                b1 = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d; b2 = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d; b0 = 1 - b1 - b2
                if b0 < 0 or b1 < 0 or b2 < 0: continue
                z = b0 * z0 + b1 * z1 + b2 * z2
                if z < zb[y, x]:
                    zb[y, x] = z
                    for k in range(3): nb[y, x, k] = b0 * N[a, k] + b1 * N[b, k] + b2 * N[c, k]; cb[y, x, k] = b0 * col[a, k] + b1 * col[b, k] + b2 * col[c, k]
def shot(parts, yaw=20, pitch=4, at=(0, 1.15, 0), half=.42, px=520, asp=.8, ss=2):
    """parts: [(P, F, colour 3 or per vertex, normals or None)] in metres."""
    W, H = int(px * asp) * ss, px * ss; y, q = np.radians(yaw), np.radians(pitch); f = np.array([np.sin(y) * np.cos(q), np.sin(q), np.cos(y) * np.cos(q)]); r = np.cross([0, 1, 0], f); r /= np.linalg.norm(r); u = np.cross(f, r); zb = np.full((H, W), 1e9); nb = np.zeros((H, W, 3)); cb = np.zeros((H, W, 3))
    for P, F, c, N in parts:
        N = vnormals(P, F, weld_ids(P)) if N is None else N; c = np.asarray(c, float); c = np.repeat(c[None], len(P), 0) if c.ndim == 1 else c; p = P - np.asarray(at); s = H / 2 / half; Q = np.stack([W / 2 + (p @ r) * s, H / 2 - (p @ u) * s, -(p @ f)], 1); _z(Q, F.astype(np.int64), N, c, W, H, zb, nb, cb, True)
    hit = zb < 1e8; n = nb / np.maximum(np.linalg.norm(nb, axis=2, keepdims=True), 1e-9); face = (n @ f)[..., None]; n = np.where(face < 0, -n, n); L = lambda *v: np.clip(n @ (np.array(v) / np.linalg.norm(v)), 0, 1)[..., None]
    key = r * -.75 + u * .8 + f * .55; rim = r * .9 + u * .3 - f * .3; light = .20 + .16 * (n[..., 1:2] * .5 + .5) + 1.0 * L(*key) + .22 * L(*rim); im = np.where(hit[..., None], srgb(cb * light), .82)
    return Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).resize((W // ss, H // ss), Image.LANCZOS)
def strip(ims): o = Image.new('RGB', (sum(i.width for i in ims), max(i.height for i in ims))); x = 0; [(o.paste(i, (sum(q.width for q in ims[:k]), 0))) for k, i in enumerate(ims)]; return o
def stack(ims): o = Image.new('RGB', (max(i.width for i in ims), sum(i.height for i in ims))); [(o.paste(i, (0, sum(q.height for q in ims[:k])))) for k, i in enumerate(ims)]; return o
