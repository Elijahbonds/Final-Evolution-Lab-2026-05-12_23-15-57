# water.py: running water. Films, sheets and ropes whose points carry their place in the flow: metres across, metres along, and how far the water
# has thinned there (0 whole, 1 gone). The game's shader (lib/babylon/creatures/stormWater.ts) scrolls a pattern down the flow and lets the thin places
# break; `density` and `wet` here are the same sums, so the previews and the baked colour agree with it.
import numpy as np
from numba import njit, prange
import stuff
class Water:
    def __init__(s): s.V = []; s.F = []; s.Q = []; s.C = []; s.n = 0; s.K = []      # points, triangles, flow (u, v, thin), where each point hangs from (for the bones), a tag
    def add(s, V, F, Q, C, tag): s.V.append(V); s.F.append(np.asarray(F) + s.n); s.Q.append(Q); s.C.append(C); s.K += [tag] * len(V); s.n += len(V)
    def grid(s, P, Q, tag, C=None, flip=False):
        """P, Q: rows down the flow, columns across it."""
        m, n = P.shape[:2]; i = (np.arange(m - 1)[:, None] * n + np.arange(n - 1)).ravel(); F = np.concatenate([np.c_[i, i + n, i + 1], np.c_[i + 1, i + n, i + n + 1]]); s.add(P.reshape(-1, 3), F[:, ::-1] if flip else F, Q.reshape(-1, 3), (P if C is None else C).reshape(-1, 3), tag)
    def sheet(s, path, side, width, seed, nu=9, nv=12, fold=.05, thin=(.0, 1.0), pow_=1.6, tag='sheet', gap=.022, rag=.55):
        """A falling sheet, two skins a finger apart: `path` its middle, `width` at the top and foot, thinning from thin[0] to thin[1], its sides ragged."""
        from sdf import smooth_path
        q = smooth_path(np.c_[np.asarray(path, float), np.zeros(len(path))], 12)[:, :3]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; T = L[-1]; t = np.linspace(0, 1, nv + 1); p = np.stack([np.interp(t * T, L, q[:, k]) for k in range(3)], -1)
        side = np.asarray(side, float) / np.linalg.norm(side); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); fr = np.cross(side, -d); fr /= np.linalg.norm(fr, axis=1, keepdims=True); a = np.linspace(-.5, .5, nu + 1)
        wd = width[0] + (width[1] - width[0]) * t; w = fold * (.25 + t)[:, None] * (np.sin(a * 17 + seed)[None] + .5 * np.sin(a * 31 + seed * 2 + t[:, None] * 2)); th = thin[0] + (thin[1] - thin[0]) * t[:, None] ** pow_ + np.clip(1 - t * 6, 0, 1)[:, None] * (.35 + .5 * np.sin(a * 23 + seed * 3) + .3 * np.sin(a * 51 + seed))[None] + rag * np.clip(np.abs(a) * 2 - .62, 0, 1)[None] ** 1.2 * (.3 + t[:, None])
        for sg in (1, -1):
            P = p[:, None] + side * (a[None] * wd[:, None])[..., None] + fr[:, None] * (w + sg * gap * (1 - np.abs(a * 2) ** 4)[None])[..., None]; Q = np.stack([np.broadcast_to(a * width[0] + seed * .7 + (sg < 0) * 1.7, w.shape), np.broadcast_to((t * T)[:, None], w.shape), np.broadcast_to(th, w.shape)], -1); s.grid(P, Q, tag, flip=sg > 0)
    def rope(s, path, side, front, width, thin, u0, ring=4, tag='net'):
        off = [(-1, 0), (0, .7), (1, 0), (0, -.55)] if ring == 4 else [(-1, -.3), (0, .8), (1, -.3)]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        P = np.stack([path + side * (width * a)[:, None] + front * (width * c)[:, None] for a, c in off + off[:1]], 1); Q = np.stack([np.c_[u0 + width * a, L, thin] for a, c in off + off[:1]], 1); s.grid(P, Q, tag)
    def net(s, c, R, drop, r1, n, twist, seed, seg=12, rope=.021, ring=4, head=np.eye(3)):
        """The hoop's net, fallen water: two crossing families of ropes down a narrowing tube; each runs on past the foot and gives out."""
        g = np.random.default_rng(seed)
        for sg in (-1, 1):
            for j in range(n):
                e = 1.06 + g.uniform(.0, .5) * (g.random() < .7); t = np.linspace(0, e, seg + 1); h = np.minimum(t, 1); rr = R + (r1 - R) * h ** .7 + .012 * sg * np.sin(h * 9 + j); th = 2 * np.pi * (j / n + sg * twist * h / n) + .03 * np.sin(t * 8 + j * 1.9)
                p = np.stack([np.sin(th) * rr, -t * drop, np.cos(th) * rr], -1); fr = np.stack([np.sin(th), 0 * th, np.cos(th)], -1); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); si = np.cross(fr, d); si /= np.linalg.norm(si, axis=1, keepdims=True)
                w = rope * g.uniform(.8, 1.3) * (1 + .3 * np.sin(t * 13 + j * 2)); s.rope(np.asarray(c) + p @ head.T, si @ head.T, fr @ head.T, w, np.clip((t - .72) / (e - .72), 0, 1) ** .8 * 1.05, j * .13 + sg, ring)
    def column(s, c, R, r1, drop, seed, nu=10, nv=5, thin=(.45, .8), head=np.eye(3), tag='net'):
        """Loose rain falling through the ring."""
        a = np.linspace(0, 2 * np.pi, nu + 1)[None]; t = np.linspace(0, 1, nv + 1)[:, None]; r = R + (r1 - R) * t + .02 * np.sin(a * 3); P = np.stack([np.sin(a) * r, np.broadcast_to(-t * drop, r.shape), np.cos(a) * r], -1) @ head.T + np.asarray(c)
        s.grid(P, np.stack([np.broadcast_to(a * R * .8 + seed, r.shape), np.broadcast_to(t * drop, r.shape), np.broadcast_to(thin[0] + (thin[1] - thin[0]) * t, r.shape)], -1), tag)
    def run(s, d, nrm, start, push, seed, width=.11, length=2.2, step=.035, keep=2, nu=4, lift=.012, tag='run'):
        """A film let go on the body: it slides down the stones by itself (d the body's distance, nrm its normal) and falls free from an overhang."""
        p = np.asarray(start, float); v = np.asarray(push, float); P = []; N = []; A = []; tot = 0.0; free = 0.0
        while tot < length and p[1] > .05:
            n = nrm(p)
            if not free:
                p = p - n * (d(p) - lift); t = np.array((0, -1., 0)) + n * n[1] + v * .5; t -= n * (t @ n); v = t / max(np.linalg.norm(t), 1e-6) * .9; P.append(p.copy()); N.append(n.copy()); A.append(0.); q = p + v / .9 * step
                if n[1] < -.35: free = 1e-3; edge = p.copy()
                p = q
            else:
                P.append(p.copy()); N.append(N[-1]); A.append(free); p = p + np.array((0, -step, 0)); free += step; tot += step
                if d(p) < 0: free = 0.
            tot += step
            if free > .16: break          # past an edge it is spray, not a rope
        P = np.array(P); N = np.array(N); A = np.array(A)
        if len(P) < 6: return
        for _ in range(8): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4; N[1:-1] = (N[:-2] + 2 * N[1:-1] + N[2:]) / 4
        P = P[::keep]; N = N[::keep]; A = A[::keep]; N /= np.linalg.norm(N, axis=1, keepdims=True); D = np.gradient(P, axis=0); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; D /= np.linalg.norm(D, axis=1, keepdims=True); S = np.cross(D, N); S /= np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-6); t = np.linspace(0, 1, len(P))
        w = width * (1 + .22 * np.sin(t * 7 + seed) + .55 * t); a = np.linspace(-1, 1, nu + 1); G = P[:, None] + S[:, None] * (a[None] * w[:, None] / 2 * 1.0)[..., None]
        for i in range(G.shape[0]):
            for j in range(G.shape[1]):
                for _ in range(2):
                    n = nrm(G[i, j]); G[i, j] += n * ((lift - d(G[i, j])) if not A[i] else max(lift - d(G[i, j]), 0))
        th = .30 + .75 * np.abs(a)[None] ** 1.6 + np.clip(1 - t * 7, 0, 1)[:, None] + np.clip((t - .35) / .65, 0, 1)[:, None] ** 1.3 + np.clip(.25 * (A > 0) + A * 6, 0, 1.1)[:, None]
        s.grid(G, np.stack([np.broadcast_to(a * width / 2 + seed * .37, th.shape), np.broadcast_to(L[:, None], th.shape), th], -1), tag)
    def done(s): return np.vstack(s.V), np.vstack(s.F), np.vstack(s.Q), np.vstack(s.C), np.array(s.K)
# ── the pattern (stormWater.ts holds the same sums) ───────────────────────────────────────────────────────
@njit(inline='always')
def h12(x, y):
    a = x * .1031; a -= np.floor(a); b = y * .1031; b -= np.floor(b); c = a; q = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += q; b += q; c += q; r = (a + b) * c; return r - np.floor(r)
@njit(inline='always')
def vn(x, y):
    i, j = np.floor(x), np.floor(y); x -= i; y -= j; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); return (h12(i, j) * (1 - x) + h12(i + 1, j) * x) * (1 - y) + (h12(i, j + 1) * (1 - x) + h12(i + 1, j + 1) * x) * y
@njit(inline='always')
def density(u, v, t):
    """0..1: how much water passes here now."""
    return .52 * vn(u * 26 + 40, v * 2.2 - t * 5.5 + 90) + .33 * vn(u * 61 + 9, v * 5.0 - t * 9.5 + 90) + .15 * vn(u * 120, v * 16 - t * 24 + 90)
@njit(inline='always')
def wetness(u, v, thin, t):
    d = density(u, v, t); keep = d - (thin * .86 - .06); f = min(max((d - .50) / .22, 0.), 1.); e = 1 - min(max(keep / .13, 0.), 1.) if thin > .06 else 0.; f = max(f, e * .45)
    return keep, f
@njit(parallel=True)
def wet(Q, t=0.):
    """linear r g b, roughness, metal, glow: the still picture of it."""
    O = np.zeros((len(Q), 8))
    for i in prange(len(Q)):
        k, f = wetness(Q[i, 0], Q[i, 1], Q[i, 2], t); O[i, 0] = .055 + .62 * f; O[i, 1] = .185 + .62 * f; O[i, 2] = .27 + .57 * f; O[i, 3] = .10 + .3 * f; O[i, 5] = .01 + .03 * f; O[i, 6] = .025 + .04 * f; O[i, 7] = .035 + .05 * f
    return O
