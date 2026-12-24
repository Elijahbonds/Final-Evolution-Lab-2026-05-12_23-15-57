# hair.py: short two-strand twists, every one real geometry, standing on a scalp that is painted as cropped hair (so no bare skin shows
# between them and the hairline fades out by itself).
from hlib import *
import math
def scalp(b, dark):
    """Where the painted crop is dense (0..1 per vertex) and, of that, where the twists grow: the top, stopping above a taper."""
    p = b['p']; line = np.interp(p[:, 2], [-.09, -.05, 0, .05, .09, .13], [1.600, 1.604, 1.626, 1.650, 1.668, 1.668]); return dark * smoothstep(line - .004, line + .008, p[:, 1])
def scatter(P, F, w, r, seed):
    """Points on the marked surface no closer than r: (place, face, barycentric)."""
    rng = np.random.default_rng(seed); A = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) / 2 * (w[F].min(1) > .5); n = 24000; f = rng.choice(len(F), n, p=A / A.sum()); a = np.sqrt(rng.random(n)); c = rng.random(n); bc = np.stack([1 - a, a * (1 - c), a * c], 1); q = np.einsum('nk,nkd->nd', bc, P[F[f]]); t = cKDTree(q); dead = np.zeros(n, bool); keep = []
    for i in range(n):
        if dead[i]: continue
        keep.append(i); dead[t.query_ball_point(q[i], r)] = True
    return q[keep], f[keep], bc[keep]
def twists(b, dark, lod=1.0, seed=11):
    P, F = b['p'], b['idx']; w = scalp(b, dark); N = vnormals(P, F, b['weld']); r = .0083 if lod > .7 else .0105; q, f, bc = scatter(P, F, w, r, seed); n = np.einsum('nk,nkd->nd', bc, N[F[f]]); n /= np.linalg.norm(n, axis=1, keepdims=True); wt = np.einsum('nk,nk->n', bc, w[F[f]]); rng = np.random.default_rng(seed + 1); m = len(q); c = np.array([0, 1.70, -.015]); sides = 5 if lod > .7 else 4; segs = 4
    away = q - c; away -= (away * n).sum(1, keepdims=True) * n; away /= np.linalg.norm(away, axis=1, keepdims=True) + 1e-6; sw = np.cross(n, away); flow = away + .45 * sw + rng.normal(0, .35, (m, 3)); flow -= (flow * n).sum(1, keepdims=True) * n; flow /= np.linalg.norm(flow, axis=1, keepdims=True)
    edge = smoothstep(.5, 1.0, wt); top = smoothstep(1.62, 1.70, q[:, 1]); front = smoothstep(.085, .125, q[:, 2]); L = (.0130 + .0150 * smoothstep(1.615, 1.705, q[:, 1])) * (.62 + .38 * edge) * (1 - .22 * front) * rng.uniform(.88, 1.12, m); R = (r * .50) * rng.uniform(.92, 1.08, m) * (.85 + .15 * edge); PP, NN, UU, FF = [], [], [], []; o = 0
    for i in range(m):
        t = np.linspace(0, 1, segs + 1); lift = .80 * (.55 + .45 * top[i]) - .12 * front[i]; d0 = n[i] * lift + flow[i] * .5; d1 = flow[i] * .95 + n[i] * .06 + np.array([0, -.50, 0]); C = q[i] - n[i] * .0015 + L[i] * (d0 * t[:, None] + (d1 - d0) * .5 * (t ** 2)[:, None]); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); S = np.cross(T, flow[i] + .01); S /= np.linalg.norm(S, axis=1, keepdims=True); B_ = np.cross(T, S); a = np.arange(sides + 1) / sides * 2 * math.pi
        prof = np.interp(t, [0, .25, .75, .93, 1], [.86, 1.0, .90, .70, .20]); tw = 1 + .0 * t; rr = R[i] * prof * tw; ph = 2.4 * t + i; ring = np.cos(a)[None, :, None] * S[:, None] + np.sin(a)[None, :, None] * B_[:, None]; ell = 1 + .13 * np.cos(2 * (a[None] - ph[:, None])); X = C[:, None] + rr[:, None, None] * ell[..., None] * ring; PP.append(X.reshape(-1, 3)); nn = ring + T[:, None] * np.interp(t, [0, .7, 1], [0, .15, 1.6])[:, None, None]; NN.append((nn / np.linalg.norm(nn, axis=2, keepdims=True)).reshape(-1, 3)); UU.append(np.stack([np.tile(a / (2 * math.pi), segs + 1) + (i * .37 if lod > .7 else 0), np.repeat(1 - t, sides + 1)], 1)); k = np.arange((segs + 1) * (sides + 1)).reshape(segs + 1, sides + 1) + o; a_, b_, c_, d_ = k[:-1, :-1].ravel(), k[:-1, 1:].ravel(), k[1:, :-1].ravel(), k[1:, 1:].ravel(); FF.append(np.concatenate([np.stack([a_, b_, d_], 1), np.stack([a_, d_, c_], 1)])); o += k.size
    p = np.concatenate(PP); W = np.zeros((len(p), 22)); W[:, B['Head']] = 1; u = np.concatenate(UU); print('twists', m); return dict(p=p, n=np.concatenate(NN), uv=u, idx=np.concatenate(FF), W=W)
def hair_maps(w=512, h=256):
    """One twist, unrolled: two strands wound round each other, fine kinked fibres, dark at the root. u wraps."""
    y, x = np.mgrid[0:h, 0:w]; u, v = (x + .5) / w, 1 - (y + .5) / h; along = 1 - v; ph = 2 * math.pi * (u * 2 - (1 - (y + .5) / h) * -3.2); st = np.abs(np.cos(ph / 2)) ** .55; q = np.stack([np.cos(2 * math.pi * u).ravel() * 9, np.sin(2 * math.pi * u).ravel() * 9, (v * 5).ravel()], 1); sk = np.stack([np.cos(ph).ravel() * 3, np.sin(ph).ravel() * 3, (u * 0 + v * 34).ravel()], 1); f = fbm(sk, 2.4, 3, 3).reshape(h, w) - .5; f2 = fbm(q, 2.5, 8, 4).reshape(h, w) - .5
    H = st * .0011 + f * .0007 + f2 * .0005; tx, ty = .029 / w, .022 / h; gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / 2; gy = np.gradient(H, axis=0); n = np.stack([-gx / tx, gy / ty, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True); tip = 1 - v if False else np.clip((y + .5) / h, 0, 1); tip = 1 - tip
    c = np.array([.0145, .0105, .0085]) * (.40 + .60 * smoothstep(0, .55, v))[..., None] * (.55 + .55 * st + .9 * f + .3 * f2)[..., None]; c = c * (1 + .5 * smoothstep(.8, 1, v))[..., None]; ao = (.30 + .70 * smoothstep(0, .6, v)) * (.6 + .4 * st); return dict(base=(srgb(c) * 255 + .5).astype(np.uint8), normal=(encode_n(n) * 255 + .5).astype(np.uint8), orm=(np.clip(np.stack([ao, .62 + .2 * f, 0 * ao], -1), 0, 1) * 255 + .5).astype(np.uint8))
