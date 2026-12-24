# hair.py: short two-strand twists, every one real geometry, standing on a scalp that is painted as cropped hair (so no bare skin shows
# between them and the hairline fades out by itself).
from hlib import *; from skin_maps import sample
import math
def scalp(b, dark):
    """Where the painted crop is dense (0..1 per vertex) and, of that, where the twists grow: the top, stopping above a taper."""
    p = b['p']; line = np.interp(p[:, 2], [-.09, -.05, 0, .05, .09, .13], [1.600, 1.604, 1.626, 1.650, 1.668, 1.668]); return dark * smoothstep(line - .004, line + .008, p[:, 1])
def cap_points(b, dark):
    """Where the hair stands on the scalp, as close-set points: the painted crop runs out from here."""
    w0 = weld_ids(b['p']); n = w0.max() + 1; P = np.zeros((n, 3)); P[w0] = b['p']; w = np.zeros(n); w[w0] = scalp(b, dark); F = w0[b['idx']]; F = F[(w[F] > .02).any(1)]; F, _, P, w = compact(F, P, w[:, None])
    for _ in range(3): P, F, w = subdivide(P, F, w)
    return cKDTree(P[w[:, 0] > .25])      # the edge is a line across the faces, not a row of corners
def scatter(P, F, w, r, seed):
    """Points on the marked surface no closer than r: (place, face, barycentric)."""
    rng = np.random.default_rng(seed); A = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) / 2 * (w[F].min(1) > .5); n = 24000; f = rng.choice(len(F), n, p=A / A.sum()); a = np.sqrt(rng.random(n)); c = rng.random(n); bc = np.stack([1 - a, a * (1 - c), a * c], 1); q = np.einsum('nk,nkd->nd', bc, P[F[f]]); t = cKDTree(q); dead = np.zeros(n, bool); keep = []
    for i in range(n):
        if dead[i]: continue
        keep.append(i); dead[t.query_ball_point(q[i], r)] = True
    return q[keep], f[keep], bc[keep]
def twists(b, dark, lod=1.0, seed=11):
    P, F = b['p'], b['idx']; w = scalp(b, dark); N = vnormals(P, F, b['weld']); r = .0083 if lod > .7 else .0105; q, f, bc = scatter(P, F, w, r, seed); n = np.einsum('nk,nkd->nd', bc, N[F[f]]); n /= np.linalg.norm(n, axis=1, keepdims=True); wt = np.einsum('nk,nk->n', bc, w[F[f]]); rng = np.random.default_rng(seed + 1); m = len(q); c = np.array([0, 1.70, -.015]); sides = 5; segs = 4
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
    c = np.array([.0145, .0105, .0085]) * (.40 + .60 * smoothstep(0, .55, v))[..., None] * (.55 + .55 * st + .9 * f + .3 * f2)[..., None]; c = c * (1 + .5 * smoothstep(.8, 1, v))[..., None]; ao = (.30 + .70 * smoothstep(0, .6, v)) * (.6 + .4 * st); return dict(base=(srgb(c) * 255 + .5).astype(np.uint8), normal=(encode_n(n) * 255 + .5).astype(np.uint8), orm=(np.clip(np.stack([ao, .86 + .2 * f, 0 * ao], -1), 0, 1) * 255 + .5).astype(np.uint8))
def hair_cap(b, dark, tw, size=576, thick=.0075):
    """The phone's hair: one dense cap over the scalp, its silhouette and its normal map read off the desktop's twists (tw), its edge
    lying on the painted crop, so there is no lump to count and no rim. -> (mesh with uv 0..1, maps)"""
    from mathutils.bvhtree import BVHTree; from mathutils import Vector; from scipy.ndimage import gaussian_filter
    w0 = weld_ids(b['p']); n = w0.max() + 1; P = np.zeros((n, 3)); P[w0] = b['p']; w = np.zeros(n); w[w0] = scalp(b, dark); F = w0[b['idx']]; F = F[(w[F] > .02).any(1)]; F, _, P, w = compact(F, P, w[:, None])
    for _ in range(2):
        N = vnormals(P, F); n0 = len(P); e = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0); a, c = e.T; m = (P[a] + P[c]) / 2; q = m - .375 * (((m - P[a]) * N[a]).sum(1, keepdims=True) * N[a] + ((m - P[c]) * N[c]).sum(1, keepdims=True) * N[c]); P2, F, w = subdivide(P, F, w); assert len(P2) == n0 + len(q); P2[n0:] = q; P = P2
    N = vnormals(P, F); N /= np.linalg.norm(N, axis=1, keepdims=True); A = adjacency(F, len(P)); w = np.clip(smooth(w, A, 24)[:, 0], 0, 1); T = BVHTree.FromPolygons(tw['p'].tolist(), tw['idx'].tolist())
    def cast(q, n, up=.035):      # the first twist met coming in from outside: how high it stands over q, which face, and where
        h = np.zeros(len(q)); f = np.full(len(q), -1); at = np.zeros((len(q), 3))
        for i in range(len(q)):
            o = q[i] + n[i] * up; r = T.ray_cast(Vector(o.tolist()), Vector((-n[i]).tolist()), up)
            if r[0] is not None: h[i] = up - r[3]; f[i] = r[2]; at[i] = r[0]
        return h, f, at
    h = cast(P, N)[0]; ee = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); eu, ec = np.unique(ee, axis=0, return_counts=True); rim = cKDTree(P[np.unique(eu[ec == 1])]); k = smoothstep(.10, .80, w) * smoothstep(0, .022, rim.query(P)[0]) ** .8; H = k * (.35 * thick + .80 * np.clip(smooth(h[:, None], A, 1)[:, 0], 0, .018)) - .0006 * (1 - k); Q = P + N * H[:, None]; NQ = vnormals(Q, F); NQ = smooth(NQ, A, 1); NQ /= np.linalg.norm(NQ, axis=1, keepdims=True)
    c0 = np.array([0, 1.640, -.010]); v = P - c0; v /= np.linalg.norm(v, axis=1, keepdims=True); th = np.arccos(np.clip(v[:, 1], -1, 1)); r = th / th.max() * .485; a = np.arctan2(v[:, 2], v[:, 0]); uv = np.stack([.5 + r * np.cos(a), .5 + r * np.sin(a)], 1)
    tri, bc = raster(uv, F, size); m, Tt, Bi, n = frames(Q, uv, F, NQ, tri, bc); q = lerp(P, F, tri, bc)[m]; ns = lerp(N, F, tri, bc)[m]; ns /= np.linalg.norm(ns, axis=1, keepdims=True); hh, f, at = cast(q, ns); hit = f >= 0; fn = np.zeros((len(q), 3)); u = np.zeros((len(q), 2))
    G = tw['idx'][f[hit]]; p0, p1, p2 = (tw['p'][G[:, i]] for i in range(3)); ar = np.cross(p1 - p0, p2 - p0); den = (ar * ar).sum(1) + 1e-20; x = at[hit]; b0 = (np.cross(p2 - p1, x - p1) * ar).sum(1) / den; b1 = (np.cross(p0 - p2, x - p2) * ar).sum(1) / den; bb = np.clip(np.stack([b0, b1, 1 - b0 - b1], 1), 0, 1); bb /= bb.sum(1, keepdims=True)
    fn[hit] = np.einsum('nk,nkd->nd', bb, tw['n'][G]); u[hit] = np.einsum('nk,nkd->nd', bb, tw['uv'][G]); fn[~hit] = ns[~hit]; fl = (fn * n).sum(1, keepdims=True); fn = fn + n * np.maximum(0, .30 - fl); fn /= np.linalg.norm(fn, axis=1, keepdims=True)
    hm = hair_maps(); sm = lambda im: sample(im.astype(float) / 255, np.stack([u[:, 0] % 1, np.clip(u[:, 1], 0, 1)], 1)); st = sm(hm['normal']) * 2 - 1; ts = np.stack([(fn * Tt).sum(1), (fn * Bi).sum(1), (fn * n).sum(1)], 1); st[~hit] = [0, 0, 1]; ts = blend_n(ts, st * [.6, .6, 1])
    img = lambda: np.zeros((size, size, 3)); base, nrm, orm = img(), img(), img(); nrm[..., 2] = 1; Hh = np.zeros((size, size)); Hh[m] = hh; low = gaussian_filter(Hh, 7) - Hh; ao = np.clip(1 - np.maximum(low, 0)[m] / .006, .35, 1)
    col = linear(sm(hm['base'])); col[~hit] = [.007, .0055, .005]; fr = fbm(q, 700, 5, 2) - .5; base[m] = col * (1 + .5 * fr[:, None]); nrm[m] = ts; orm[m] = np.stack([ao * .6, np.full(len(ao), 1.), 0 * ao], 1); base, nrm, orm = (dilate(z, m) for z in (base, nrm, orm)); W = np.zeros((len(Q), 22)); W[:, B['Head']] = 1; print('cap', len(F), 'twist met on', round(float(hit.mean()), 2), 'of it')
    return dict(p=Q, n=NQ, uv=uv, idx=F, W=W), dict(base=(srgb(base) * 255 + .5).astype(np.uint8), normal=(encode_n(nrm) * 255 + .5).astype(np.uint8), orm=(np.clip(orm, 0, 1) * 255 + .5).astype(np.uint8))
