# field.py: from fibre lines (anatomy.py) to numbers at any point on the skin: which muscle, how far along and across it, how high it stands.
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../hero-one'))
from hlib import *
from scipy.interpolate import CubicSpline
from anatomy import MUSCLES

@njit
def _ray(P, F, o, d):
    best = 1e9; bf = -1
    for f in range(len(F)):
        a = P[F[f, 0]]; e1 = P[F[f, 1]] - a; e2 = P[F[f, 2]] - a
        px = d[1] * e2[2] - d[2] * e2[1]; py = d[2] * e2[0] - d[0] * e2[2]; pz = d[0] * e2[1] - d[1] * e2[0]
        det = e1[0] * px + e1[1] * py + e1[2] * pz
        if abs(det) < 1e-14: continue
        t0 = o[0] - a[0]; t1 = o[1] - a[1]; t2 = o[2] - a[2]; u = (t0 * px + t1 * py + t2 * pz) / det
        if u < 0 or u > 1: continue
        qx = t1 * e1[2] - t2 * e1[1]; qy = t2 * e1[0] - t0 * e1[2]; qz = t0 * e1[1] - t1 * e1[0]; v = (d[0] * qx + d[1] * qy + d[2] * qz) / det
        if v < 0 or u + v > 1: continue
        t = (e2[0] * qx + e2[1] * qy + e2[2] * qz) / det
        if t > 1e-6 and t < best: best = t; bf = f
    return best, bf

class Skin3:
    """The reference skin: rays onto it, and the nearest place on it."""
    def __init__(s, P, F):
        s.P = P.astype(float); s.F = F.astype(np.int64); s.N = vnormals(P, F, weld_ids(P)); s.miss = []
        q = P[F]; k = 5; bc = np.array([(i + 1 / 3, j + 1 / 3, k - i - j - 2 / 3) for i in range(k) for j in range(k - i)]) / k
        s.s = np.einsum('kc,fcx->fkx', bc, q).reshape(-1, 3); s.sn = np.einsum('kc,fcx->fkx', bc, s.N[F]).reshape(-1, 3); s.tree = cKDTree(s.s)
    def at(s, v, a, b, who=''):
        o, d = {'F': ((a, b, 1.), (0, 0, -1.)), 'B': ((a, b, -1.), (0, 0, 1.)), 'S': ((.30 if b < 1.0 else .215, b, a), (-1., 0, 0)), 'M': ((1e-4, b, a), (1., 0, 0)), 'T': ((a, 2.5 if a > .13 else 1.47, b), (0, -1., 0)), 'U': ((a, 1.0 if a > .2 else 1.2, b), (0, 1., 0))}[v]
        t, f = _ray(s.P, s.F, np.array(o, float), np.array(d, float))
        if f < 0 or t > 1.6:      # just off the edge as seen from there: the nearest skin to the line
            r = np.array(o)[None] + np.linspace(0, 1.4, 700)[:, None] * np.array(d); q, i = s.tree.query(r); k = q.argmin(); s.miss.append((who, v, a, b, round(float(q[k]) * 1000, 1))); return s.s[i[k]]
        return np.array(o) + np.array(d) * t
    def snap(s, X, it=2):
        """X onto the skin, smoothly: the mean of the near samples' planes."""
        for _ in range(it):
            d, i = s.tree.query(X, k=8); w = 1 / (d + 1e-4) ** 2; w /= w.sum(1, keepdims=True); n = (s.sn[i] * w[..., None]).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True); c = (s.s[i] * w[..., None]).sum(1); X = X - n * ((X - c) * n).sum(1, keepdims=True) if _ else c
        return X, n

def spline(X, t):
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; L /= L[-1]
    if len(X) == 2: return X[0] + (X[1] - X[0]) * t[:, None]
    return CubicSpline(L, X, bc_type='natural')(t)

class Patch:
    """One muscle as a sheet of points on the skin, every point knowing its place along (s 0..1) and across (w -1..1)."""
    def __init__(p, sk, mu, step=.0022):
        p.mu = mu; C = [np.array([sk.at(*q, who=mu['id']) for q in line]) for line in mu['lines']]
        ln = np.mean([np.linalg.norm(np.diff(c, axis=0), axis=1).sum() for c in C]); ns = max(24, int(ln / step)); s = np.linspace(0, 1, ns); G = np.stack([spline(c, s) for c in C], 1)      # ns, columns, 3
        wd = np.linalg.norm(np.diff(G, axis=1), axis=2).sum(1).max(); nw = max(9, int(wd / step)); k = np.linspace(0, 1, G.shape[1]); w = np.linspace(0, 1, nw)
        G = (CubicSpline(k, G, axis=1)(w) if G.shape[1] > 2 else G[:, :1] + (G[:, 1:] - G[:, :1]) * w[None, :, None]).reshape(-1, 3)
        X, N = sk.snap(G); X = X.reshape(ns, nw, 3)
        def calm(X, it):      # smooth inside, and along the borders, whose ends stay put
            for _ in range(it):
                Y = X.copy(); Y[1:-1, 1:-1] = X[1:-1, 1:-1] * .5 + (X[:-2, 1:-1] + X[2:, 1:-1] + X[1:-1, :-2] + X[1:-1, 2:]) * .125
                for j in (0, -1): Y[1:-1, j] = X[1:-1, j] * .5 + (X[:-2, j] + X[2:, j]) * .25
                for j in (0, -1): Y[j, 1:-1] = X[j, 1:-1] * .5 + (X[j, :-2] + X[j, 2:]) * .25
                X = Y
            return X
        X, N = sk.snap(calm(X, 6).reshape(-1, 3)); g = calm(X.reshape(ns, nw, 3), 4); X = g.reshape(-1, 3); p.X = X; p.N = N; p.ns, p.nw = ns, nw; p.ds = np.gradient(g, axis=0).reshape(-1, 3); p.dw = np.gradient(g, axis=1).reshape(-1, 3); p.tree = cKDTree(X); p.len = ln
        p.half = np.repeat(np.linalg.norm(np.diff(g, axis=1), axis=2).sum(1) / 2, nw)
        rail = lambda c: np.concatenate([c[:-1] + (c[1:] - c[:-1]) * t for t in np.linspace(0, 1, 6)[:, None]]); p.sides = cKDTree(np.r_[rail(g[:, 0]), rail(g[:, -1])]); p.ends = cKDTree(np.r_[rail(g[0]), rail(g[-1])]); q = np.arange(ns * nw).reshape(ns, nw); a, b, c, d = q[:-1, :-1].ravel(), q[1:, :-1].ravel(), q[1:, 1:].ravel(), q[:-1, 1:].ravel(); p.tris = np.r_[np.c_[a, b, c], np.c_[a, c, d]]
    def query(p, Q, NQ, reach=.02):
        """→ index of the points in reach, s, w, signed distance to the long edges (m, + inside), to the ends, half width there, fibre direction."""
        d, i = p.tree.query(Q, distance_upper_bound=reach); k = np.flatnonzero(np.isfinite(d)); i = i[k]; k2 = (NQ[k] * p.N[i]).sum(1) > .15; k, i = k[k2], i[k2]
        if not len(k): return None
        s, w, gap = _place(Q[k], p.X, p.N, i, p.ns, p.nw); inside = gap < .0004; side = p.sides.query(Q[k])[0]; end = p.ends.query(Q[k])[0]; off = np.abs(((Q[k] - p.X[i]) * p.N[i]).sum(1)); inside &= off < .012
        a = p.ds[i]; return k, s, w, np.where(inside, side, -np.maximum(gap, 1e-6)), side, end, p.half[i], a / np.linalg.norm(a, axis=1, keepdims=True)

@njit
def _place(Q, X, N, I, ns, nw):
    """Each point's place on the sheet: the nearest of the triangles round its nearest sheet point, seen along the skin's normal."""
    n = len(Q); S = np.zeros(n); W = np.zeros(n); G = np.full(n, 1e9)
    for q in range(n):
        i0, j0 = I[q] // nw, I[q] % nw; nn = N[I[q]]; o = Q[q]
        for i in range(max(0, i0 - 2), min(ns - 1, i0 + 2)):
            for j in range(max(0, j0 - 2), min(nw - 1, j0 + 2)):
                for t in range(2):
                    if t == 0: I1, J1, I2, J2, I3, J3 = i, j, i + 1, j, i + 1, j + 1
                    else: I1, J1, I2, J2, I3, J3 = i, j, i + 1, j + 1, i, j + 1
                    a = X[I1 * nw + J1]; e1 = X[I2 * nw + J2] - a; e2 = X[I3 * nw + J3] - a; e = o - a; e1 = e1 - nn * (e1 * nn).sum(); e2 = e2 - nn * (e2 * nn).sum(); e = e - nn * (e * nn).sum()
                    aa = (e1 * e1).sum(); bb = (e2 * e2).sum(); ab = (e1 * e2).sum(); ea = (e * e1).sum(); eb = (e * e2).sum(); det = aa * bb - ab * ab
                    if det < 1e-18: continue
                    u = (ea * bb - eb * ab) / det; v = (eb * aa - ea * ab) / det
                    if u < 0 or v < 0 or u + v > 1:      # onto the triangle's rim
                        bd = 1e9; bu = 0.; bv = 0.
                        c = min(1., max(0., ea / aa)); r = e - e1 * c; r2 = (r * r).sum()
                        if r2 < bd: bd = r2; bu = c; bv = 0.
                        c = min(1., max(0., eb / bb)); r = e - e2 * c; r2 = (r * r).sum()
                        if r2 < bd: bd = r2; bu = 0.; bv = c
                        f = e2 - e1; c = min(1., max(0., ((e - e1) * f).sum() / max((f * f).sum(), 1e-18))); r = e - e1 - f * c; r2 = (r * r).sum()
                        if r2 < bd: bd = r2; bu = 1 - c; bv = c
                        u, v = bu, bv; dd = np.sqrt(bd)
                    else: dd = 0.
                    if dd < G[q] - 1e-9:
                        G[q] = dd; w0 = 1 - u - v; S[q] = (w0 * I1 + u * I2 + v * I3) / (ns - 1); W[q] = (w0 * J1 + u * J2 + v * J3) / (nw - 1) * 2 - 1
    return S, W, G

def patches(P, F):
    sk = Skin3(P, F); out = [Patch(sk, mu) for mu in MUSCLES]; print('points off the skin as pointed (mm):', [x for x in sk.miss if x[4] > 4]); return out

def round_(x): x = np.clip(x, 0, 1); return np.sqrt(np.maximum(1 - (1 - x) ** 2, 0))

def field(PT, Q, NQ):
    """Q: points on the left half (x >= 0). → dict of arrays: id (-1 none), s, w, h (m above the bare surface), gap (m to the nearest muscle's long edge), tendon (0..1), solid (0 where a tendon has run out into what it is tied to)."""
    n = len(Q); r = dict(id=np.full(n, -1), h=np.zeros(n), gap=np.full(n, .02), tendon=np.zeros(n), across=np.zeros(n), along=np.zeros(n), dir=np.zeros((n, 3)), sheet=np.zeros(n), belly=np.zeros(n), solid=np.zeros(n))
    for p in sorted(PT, key=lambda p: p.mu['over']):
        z = p.query(Q, NQ)
        if z is None: continue
        k, s, w, sd, side, end, half, d = z; mu = p.mu; a = sd > 0; near = ~a & (side < end); r['gap'][k[near]] = np.minimum(r['gap'][k[near]], -sd[near]); kk = k[a]; k, s, w, sd, side, end, half, d = (q[a] for q in (k, s, w, sd, side, end, half, d))
        t0, t1 = mu['tendon']; full = t0 + t1 >= .98; solid = smoothstep(.0003, .0075, end); r['gap'][k] = sd * solid + np.maximum(r['gap'][k], sd) * (1 - solid)
        jag = 1 + .30 * noise3(np.stack([side * 420, w * 0 + p.half.max() * 99, s * 3], 1), 1, 5)       # the tendon's edge runs up between the bundles
        ten = np.ones(len(s)) if full else np.maximum(smoothstep(t0 * 1.4, t0 * .5, s * jag), smoothstep(t1 * 1.4, t1 * .5, (1 - s) * jag))
        b = np.sin(np.pi * np.clip((s - .35 * t0) / (1 - .35 * t0 - .35 * t1), 0, 1)) ** (.55 * mu['belly']) if not full else np.ones(len(s))
        band = np.zeros(len(s)); wave = .006 * noise3(np.stack([w * 1.7, s * 0 + 3.1, s * 6], 1), 1, 8)
        for q in mu['bands']: band = np.maximum(band, np.exp(-((s - q - wave - .012 * w * w) * p.len / .0034) ** 2)); b = b * (1 - .75 * np.exp(-((s - q - wave - .012 * w * w) * p.len / .012) ** 2))
        R = np.minimum(half, .030); top = round_(sd / np.maximum(R, 1e-4)); r['h'][k] = r['h'][k] * (1 - solid) + mu['h'] / 1000 * top * (.18 + .82 * b) * solid
        # across = the fibre a point is on (w), so the drawn bundles follow the fibres themselves
        keep = solid > .5; r['id'][k[keep]] = MUSCLES.index(mu); mix = lambda key, v: r[key].__setitem__(k, r[key][k] * (1 - solid) + v * solid); mix('tendon', np.maximum(ten, band)); mix('sheet', mu['sheet']); mix('belly', b * top); r['solid'][k] = np.maximum(r['solid'][k] * (1 - solid), solid); r['across'][k[keep]] = (w * 1.3 * np.median(p.half))[keep]; r['along'][k[keep]] = (s * p.len)[keep]; r['dir'][k[keep]] = d[keep]
    return r
