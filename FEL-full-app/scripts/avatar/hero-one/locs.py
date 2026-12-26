# locs.py: hair worn in locs. Every strand has a root on the wearer's own scalp, leaves it away from the parting, falls under its own weight and
# lies on the skull and on the strands beneath it, so the head of hair gets its volume from the strands and not from a shape drawn over them.
from locks import *
from mathutils import Vector

def loc_map(w=256, h=512, ink=(.02, .014, .01)):
    """One strand unrolled (wraps both ways): matted hair wound round itself, with soft lumps and no plait."""
    y, x = np.mgrid[0:h, 0:w]; a, v = (x + .5) / w * 2 * math.pi, (y + .5) / h; t = 2 * math.pi * v; q = np.stack([np.cos(a), np.sin(a), np.cos(t) * 2.6, np.sin(t) * 2.6], -1).reshape(-1, 4)
    lump = fbm(q[:, :3] + q[:, 3:] * [.7, 1.3, .4], 1.5, 3, 3).reshape(h, w); wind = a / (2 * math.pi) * 3 - v * 9 + 1.3 * (lump - .5); f = np.zeros((h, w))
    for k, (m, g) in enumerate(((5, 1.), (11, .6), (23, .4))): f += g * (.5 + .5 * np.cos(2 * math.pi * wind * m / 3 * 1. + 5 * lump * (k + 1)))
    f = f / 2; dep = np.clip(.62 * smoothstep(.3, .72, lump) + .38 * f, 0, 1); H = lump * .0016 + f * .00026; tx, ty = .029 / w, .048 / h; gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / 2; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / 2; n = np.stack([-gx / tx, gy / ty, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True)
    c = np.array(ink) * (.55 + 1.1 * dep)[..., None]; c *= np.array(ink) / c.reshape(-1, 3).mean(0); return c, n
def tube(C, R, sides, v0, vs):
    """A tube whose rings are carried along without twisting, so it may turn from straight up to straight down. v runs up and back, never over the edge of the picture."""
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); u = np.cross(T[0], [0, 0, 1.]); u = u if np.linalg.norm(u) > .1 else np.cross(T[0], [1., 0, 0]); u /= np.linalg.norm(u); U = [u]
    for t in T[1:]: u = u - t * (u @ t); u /= np.linalg.norm(u); U.append(u)
    U = np.array(U); S = np.cross(T, U); a = np.arange(sides + 1) / sides * 2 * math.pi; d = np.cos(a)[None, :, None] * U[:, None] + np.sin(a)[None, :, None] * S[:, None]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; v = v0 + l * vs; n_ = np.arange(math.ceil(v[0]), math.floor(v[-1]) + 1); v[[int(np.abs(v - x).argmin()) for x in n_]] = n_; v = 1 - np.abs(v % 2 - 1); k = np.arange(len(C) * (sides + 1)).reshape(len(C), sides + 1); a_, b_, c_, d_ = k[:-1, :-1].ravel(), k[:-1, 1:].ravel(), k[1:, :-1].ravel(), k[1:, 1:].ravel()
    return (C[:, None] + d * R[:, None, None]).reshape(-1, 3), d.reshape(-1, 3), np.stack([np.tile(np.arange(sides + 1) / sides, len(C)), np.repeat(v, sides + 1)], 1), np.concatenate([np.stack([a_, b_, d_], 1), np.stack([a_, d_, c_], 1)])
def roots(b, who, gap, seed=11):
    """Places on the scalp about `gap` apart, inside the hairline and clear of the shaved sides and the ears: where, which way is out, the place on the reference head."""
    from mathutils.bvhtree import BVHTree; L = who['hair']['locs']; F, P, C, N = patch(b, lambda c: hair_edge(c, who), 2); rng = np.random.default_rng(seed); A = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1); f = rng.choice(len(F), 6000, p=A / A.sum()); r = np.sqrt(rng.random(6000)); s = rng.random(6000); bc = np.stack([1 - r, r * (1 - s), r * s], 1); g = lambda X: np.einsum('nk,nkd->nd', bc, X[F[f]]); p, c, n = g(P), g(C), g(N); n /= np.linalg.norm(n, axis=1, keepdims=True)
    deg = np.degrees(around(c)[:, 0] / .080); low = np.interp(deg, *np.array(L['from'], float).T); ok = (hair_edge(c, who) > L.get('edge', .004)) & (c[:, 1] > low) & (ear_free(c) > .9); order = np.flatnonzero(ok); order = order[np.argsort(hair_edge(c, who)[order] >= .012, kind='stable')]; got = []      # the hairline first: the strands that frame the face stand in an even row
    px = L.get('part', 0.); near = lambda i: L.get('row', 0.) and .7 * L['row'] < abs(c[i][0] - px) < 1.3 * L['row']; order = np.array(sorted(order, key=lambda i: not near(i)), int)      # `row`: first a row close on each side of the parting, so the parting is a line and not a stripe
    for i in order:
        if L.get('row') and not near(i) and abs(c[i][0] - px) < L['row']: continue
        g_ = gap * (.86 if hair_edge(c[i][None], who)[0] < .012 else .74 if abs(c[i][0] - L.get('part', 0.)) < .016 else L.get('top', 1) if deg[i] < 48 and hair_edge(c[i][None], who)[0] < .050 else 1)      # `top`: the scalp behind the front hairline, which the camera looks down on; closer along the parting, where the strands leave to both sides and would show a bare stripe
        if all(np.linalg.norm(p[i] - p[j]) > g_ or (near(i) and near(j) and (c[i][0] - px) * (c[j][0] - px) < 0) for j in got): got.append(i)
    return p[got], n[got], c[got]
def locs(b, who, desk=True):
    """→ (mesh, colour with alpha, relief), laid out like braids(): the strand in the left quarter of the picture, flyaways beside it."""
    h = who['hair']; L = h['locs']; tex = 1024 if desk else 576; sides = 6 if desk else 4; step = L.get('step', .0150) if desk else L.get('step_phone', .024); gap = L.get('gap', .0150) * (1 if desk else 1.3); r0 = L.get('radius', .0046) * (1 if desk else 1.28); T, Psk, _, Fsk = skull(b); from mathutils.bvhtree import BVHTree
    up_ = who['body'].get('head_move', [0, 0, 0])[1]      # a head carried higher takes its heights along
    p, n, c = roots(b, who, gap); order = np.argsort(c[:, 1] + .25 * np.maximum(0, c[:, 2] - .06)); px = L.get('part', 0.); rng = np.random.default_rng(29); laid = np.zeros((0, 3)); parts = []; U = .25; pack = L.get('pack', 1.2); snug = L.get('snug', .020); down = np.array([0, -1., 0]); W0 = np.zeros(22); W0[B['Head']] = 1; ends = []
    # `front`: at most so many each side hang before the face, evenly spread along the hairline; every other one goes back over the ear
    chosen = None
    if L.get('front'):
        chosen = set(); ed_ = hair_edge(c, who); dg = np.degrees(around(c)[:, 0] / .080)
        for s_ in (-1, 1):
            q_ = [i for i in range(len(c)) if (c[i][0] - px) * s_ > 0 and ed_[i] < .015 and abs(dg[i]) < 52]
            if q_: q_ = sorted(q_, key=lambda i: abs(dg[i])); at_ = np.linspace(L.get('front_from', 6), L.get('front_to', 44), int(L['front'])); chosen |= {min(q_, key=lambda i: abs(abs(dg[i]) - a)) for a in at_}
    for k, i in enumerate(order):      # from the lowest roots up: each strand comes to lie on those already there
        q0, n0 = p[i], n[i]; side = np.sign(q0[0] - px) or 1.; front = smoothstep(.05, .11, c[i][2]); back = smoothstep(.02, -.05, c[i][2]); deg = np.degrees(around(c[i][None])[0, 0] / .080); lead = smoothstep(L.get('frame', .013) + .004, L.get('frame', .013), hair_edge(c[i][None], who)[0]) * (deg < 46); lead = lead if chosen is None else float(i in chosen); back_ = chosen is not None and i not in chosen; comb = np.array([side * (1 - .55 * back - .35 * (deg > 46) * (1 - back)), 0, -.35 - .75 * back - .75 * (deg > 46) * (1 - back)]) * (1 - lead) + np.array([side, 0, .02]) * lead; comb /= np.linalg.norm(comb); target = np.interp(np.degrees(around(c[i][None])[0, 0] / .080), *np.array(L['to'], float).T) + rng.normal(0, .010); r = r0 * rng.uniform(.88, 1.12) * (1 + (L.get('front_fat', 1.) - 1) * (lead if chosen is not None else 0)); C = [q0 - n0 * r * L.get('root', .4)]; v = n0 * (.40 - .36 * smoothstep(.80, .95, n0[1]) * (1 - lead)) * (1 - L.get('flat', 0.) * back_) + comb * (1 + .5 * lead); v /= np.linalg.norm(v); st = .006
        near = cKDTree(laid) if len(laid) else None
        for j in range(90):
            v = v + down * (st / L.get('fall', .018)) + comb * .05 * (j < 8 + 6 * lead) - [0, 0, L.get('swept', 0.) * max(smoothstep(38, 58, deg), .9 * smoothstep(.100, .080, c[i][2]), 1.35 * back_) * smoothstep(150, 120, deg) * (1 - lead) * (j < 26)]; v /= np.linalg.norm(v); x = C[-1] + v * st
            for _ in range(3):
                s_, sn, _, _ = T.find_nearest(Vector(x.tolist())); s_, sn = np.array(s_), np.array(sn); want = r * (1.05 if j > 2 else .35) + .0022 * min(1, j / 8); dd = (x - s_) @ sn
                if dd < want: x = x + sn * (want - dd)
                if dd > snug and x[1] > 1.55 + up_: x = x - sn * (dd - snug) * .5      # heavy hair stays close to the head
                if near is not None and j > 1:
                    d_, m_ = near.query(x, k=3)
                    for a_, b_ in zip(np.atleast_1d(d_), np.atleast_1d(m_)):
                        if a_ < pack * r0 and np.isfinite(a_): away = x - laid[b_]; away = away + sn * .45 * np.linalg.norm(away); x = x + away / (np.linalg.norm(away) + 1e-9) * (pack * r0 - a_) * .5
            v = .55 * v + .45 * (x - C[-1]) / (np.linalg.norm(x - C[-1]) + 1e-9); v /= np.linalg.norm(v); C.append(x)
            if x[1] < target: break
        C = np.array(C); g_ = np.linspace(0, 1, len(C))[:, None]; C = C + .0040 * g_ * np.stack([np.sin(g_[:, 0] * 7 + k), 0 * g_[:, 0], np.cos(g_[:, 0] * 6 + 2.3 * k)], 1); laid = np.concatenate([laid, C[2:]]); f_ = np.minimum(np.arange(len(C)), 4) / 4      # smoothed, its root kept
        for _ in range(4): C[1:-1] = C[1:-1] * .5 + (C[:-2] + C[2:]) * .25
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; LL = s[-1]; m = max(5, int(LL / step)); t = np.r_[np.linspace(0, 1 - .010 / LL, m), 1 - .004 / LL, 1]; C = np.stack([np.interp(t * LL, s, C[:, a]) for a in range(3)], 1); R = r * np.interp(t, [0, .05, .25, .8, 1 - .010 / LL, 1 - .004 / LL, 1], [*L.get('foot', [.62, .85]), 1, .93, .82, .58, .14]) * (1 + .10 * np.sin(t * LL / .016 + k * 1.7) * smoothstep(.05, .2, t)); X, nn, uv, F = tube(C, R, sides, rng.random() * 2, 1 / .048); uv[:, 0] = uv[:, 0] * (U - .008) + .004
        W = np.repeat(W0[None], len(X), 0); hang = np.repeat(smoothstep(b['c'][:, 1].max() - .13 + up_, 1.50 + up_, C[:, 1]), sides + 1) * .30; W *= (1 - hang)[:, None]; W[:, B['Neck']] += hang * .7; W[:, B['Spine2']] += hang * .3; parts.append(dict(p=X, n=nn, uv=uv, idx=F, W=W)); ends.append(C[-1])
        if desk and k % 3 == 0: S = np.cross(np.gradient(C, axis=0), n0 + [0, .01, .01]); S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-9; parts.append(ribbon(C, S * (R * 1.75)[:, None], np.repeat(n0[None], len(C), 0), (.27, .60), (0, LL / .16), W[::sides + 1]))
    print('locs', len(order), 'ends from', np.min(ends, 0).round(3), 'to', np.max(ends, 0).round(3))
    img = np.zeros((tex, tex, 4)); nr = np.zeros((tex, tex, 3)); nr[..., 2] = 1; wb = int(U * tex); cc, nn = loc_map(wb, tex, h['ink']); img[:, :wb, :3] = cc; img[:, :wb, 3] = 1; nr[:, :wb] = nn; fz = fuzz_strip(int(.34 * tex), tex, np.array(h['ink'])); x0 = int(.265 * tex); img[:, x0:x0 + fz.shape[1]] = fz
    return finish(parts), texture(img), (encode_n(nr) * 255 + .5).astype(np.uint8)
