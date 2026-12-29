# locks.py: hair that is hair. Two builders, both laid out by places on the reference head (so they fit whoever is built):
#   coils()  short coily hair: thin layers over the scalp, each printed with the cut through the same coils at that height and transparent
#            between them, plus loose curl strips that break up the outline. Also the short beard.
#   braids() cornrows along the scalp to a band at the back, and the braids that hang from it.
# Everything else about the hair (the crop and the partings painted on the scalp) is in skin_maps.py.
from skin_maps import *
import math
L709 = np.array([.2126, .7152, .0722])
def welded(b, *names):
    w = b['weld']; n = w.max() + 1; out = []
    for x in [b['p'], b['c'], *names]: X = np.zeros((n, x.shape[1])); X[w] = x; out.append(X)
    return w[b['idx']], out
def patch(b, inside, split, keep=-.002):
    """The scalp (or jaw) under hair: faces, places, reference places, normals; split = how many times each face is divided onto the smooth surface."""
    F, (P, C) = welded(b); comp = components(b['idx'], len(b['p'])); headc = comp[np.argmax(np.where(b['W'][:, B['Head']] > .9, b['p'][:, 1], 0))]; F = F[comp[b['idx'][:, 0]] == headc]; N = vnormals(P, F); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; F, _, P, C, N = compact(F[(inside(C)[F] > keep - .008).any(1)], P, C, N)
    for _ in range(split):
        n0 = len(P); e = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0); a, c = e.T; m = (P[a] + P[c]) / 2; q = m - .375 * (((m - P[a]) * N[a]).sum(1, keepdims=True) * N[a] + ((m - P[c]) * N[c]).sum(1, keepdims=True) * N[c]); P2, F, C, N = subdivide(P, F, C, N); assert len(P2) == n0 + len(q); P2[n0:] = q; P = P2; N /= np.linalg.norm(N, axis=1, keepdims=True)
    F, _, P, C, N = compact(F[(inside(C)[F] > keep).any(1)], P, C, N); return F, P, C, N
def disc(C, centre=(0, 1.640, .020), span=2.05):
    """The scalp flattened from above: 0..1 square, evenly enough."""
    v = C - np.array(centre); v = v / np.linalg.norm(v, axis=1, keepdims=True); th = np.arccos(np.clip(v[:, 1], -1, 1)); a = np.arctan2(v[:, 2], v[:, 0]); r = np.minimum(th / span, 1.0) * .49; return np.stack([.5 + r * np.cos(a), .5 + r * np.sin(a)], 1)
def coil_cut(q, t, size=.0036, seed=5):
    """How far inside a coil each scalp point is at height t (0 root .. 1 tip), and the coil's own shading there."""
    lean = np.stack([fbm(q + k, 26, seed + k, 2) - .5 for k in range(3)], 1) * .018 * t; x = q + lean; k = cells3(x, 1 / size, seed); d = k[:, 0]; own = noise3(np.floor(x / size * .5) + .37, 1.0, seed + 9); wob = fbm(x, 900, seed + 3, 2) - .5
    strand = .5 + .5 * np.cos(2 * math.pi * (d * 2.3 + 1.6 * wob + t * 1.7)); r = .74 * (1 - .52 * t ** 1.4) - .20 * smoothstep(.45, 1, t) * own * 1.6; return r + .16 * wob + .05 * strand - d, strand, own
def lift(C, who):
    """The hair's length over the scalp (metres): long on top, down to a skin fade at the sides."""
    h = who['hair']; e = hair_edge(C, who); y = C[:, 1]; top = smoothstep(h['fade_from'], h['fade_to'], y + .10 * np.maximum(0, C[:, 2] - .09)); return (h['short'] + (h['long'] - h['short']) * top) * smoothstep(-.002, .032, e), top
def coils(b, who, layers=7, split=1, strips=560, tile=680, seed=17, size=.0036, low=0., high=1.0):
    """→ (mesh, texture, how it is laid out). Texture: base colour with alpha; layer i in tile i, the strips' picture in the last tile."""
    h = who['hair']; inside = lambda C: hair_edge(C, who); F, P, C, N = patch(b, inside, split); near_ear = 1 - ear_free(C); E = np.zeros(b['weld'].max() + 1)
    H, top = lift(C, who); H = H * (.86 + .34 * fbm(P, 160, 23, 2)); keep = (near_ear < .9) & (H > .0010); F1 = F[keep[F].any(1)]; uv = disc(C); u1 = uv[np.unique(F1)]; uv = .004 + .992 * (uv - u1.min(0)) / (u1.max(0) - u1.min(0)); grid = 3 if layers == 7 else 2; T = grid * tile; img = np.zeros((T, T, 4)); nr = np.zeros((T, T, 3)); nr[..., 2] = 1; ink = np.array(h['ink']); parts = []
    for i in range(layers):
        t = low + (i + .55) / layers * (high - low); uq = uv.copy(); tri, bc = raster(uq, F1, tile); m = tri >= 0; q = lerp(P, F1, tri, bc)[m]; Hq = lerp(H[:, None], F1, tri, bc)[m][:, 0]; eq = hair_edge(lerp(C, F1, tri, bc)[m], who); ear_ = lerp(near_ear[:, None], F1, tri, bc)[m][:, 0]; cut, st, own = coil_cut(q, t, size); fz = fbm(q, 1500, 71 + i, 2) - .5; short = smoothstep(.004, .010, Hq); a = np.clip((cut + .20 * fz * t) / .085 + .5, 0, 1); a = a * short + (1 - short) * np.clip((.62 - .5 * t - cells3(q, 1 / .0011, 31)[:, 0]) / .15 + .5, 0, 1)
        if i == 0: a = np.maximum(a, smoothstep(.0040, .0075, Hq))      # nothing shows through at the root, near or far
        thin = np.minimum(smoothstep(.0012, .0052, Hq), smoothstep(.001, .027 + .009 * t, eq + (.0040 if layers == 4 else .0015) + (.013 if layers == 4 else .007) * (fbm(q, 90, 67, 2) - .5) + (.007 * (fbm(q, 420, 69, 2) - .5) if layers == 4 else 0))) * smoothstep(.40, .12, ear_); a = a * smoothstep(-.08, .22, thin * 1.35 - .5 * own - .5 * np.clip(.5 + 1.6 * fz, 0, 1)); tint = ink[None] * ((.62 + .50 * t) * (.80 + .45 * fbm(q, 120, 61, 2)))[:, None]; col = tint * ((.55 + .75 * st + .6 * fz) * (.30 + 1.25 * np.clip(cut / .45, 0, 1)))[:, None];      # dark between the curls, light on them: the game's flat light shows no other shape in black hair
        col = col * (1 + h.get('sun', .25) * smoothstep(.6, 1, t)); x0, y0 = (i % grid) * tile, (i // grid) * tile; lay = np.zeros((tile, tile, 4)); c3 = np.zeros((tile, tile, 3)); c3[m] = np.clip(col, .001, 1); lay[..., :3] = dilate(c3, m); lay[m, 3] = a; img[y0:y0 + tile, x0:x0 + tile] = lay
        hg = np.zeros((tile, tile)); hg[m] = .7 * np.clip(cut, 0, .6) + .16 * st; gy, gx = np.gradient(hg); nl = np.stack([-gx * 2.2, gy * 2.2, np.ones_like(hg)], -1); nr[y0:y0 + tile, x0:x0 + tile] = nl / np.linalg.norm(nl, axis=2, keepdims=True); fa = np.zeros(len(F1)); np.maximum.at(fa, tri[m], a)      # a face with no hair on it in this layer is not kept
        up = N * (H * t)[:, None] - np.array([0, 1., 0]) * (H * t * t * .10)[:, None]; F2, u, p, n, uu = compact(F1[fa > .35], P + up, N, uv); parts.append(dict(p=p, n=n, uv=(uu * (tile - 8) + 4 + [x0, y0]) / T, idx=F2))
    if not strips: return finish(parts), texture(img), (encode_n(nr) * 255 + .5).astype(np.uint8)
    # loose curls: narrow strips springing off the top layers, each a bent ribbon carrying a few fine strands
    rng = np.random.default_rng(seed); w = smoothstep(.006, .012, H) * keep; A = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) * w[F].min(1); f = rng.choice(len(F), strips, p=A / A.sum()); a = np.sqrt(rng.random(strips)); c = rng.random(strips); bc = np.stack([1 - a, a * (1 - c), a * c], 1); g = lambda X: np.einsum('nk,nkd->nd', bc, X[F[f]]); q, n, Hs = g(P), g(N), g(H[:, None])[:, 0]; n /= np.linalg.norm(n, axis=1, keepdims=True); segs = 5 if layers == 7 else 3; i = grid * grid - 1; x0, y0 = (i % grid) * tile, (i // grid) * tile; PP, NN, UU, FF = [], [], [], []; o = 0
    for k in range(strips):
        ax = np.cross(n[k], rng.normal(size=3)); ax /= np.linalg.norm(ax); s2 = np.cross(n[k], ax); t = np.linspace(0, 1, segs + 1); turn = rng.uniform(5.0, 8.5) * rng.choice([-1, 1]); R = rng.uniform(.0014, .0024); hgt = Hs[k] * rng.uniform(.86, 1.12); C_ = q[k] + n[k] * (Hs[k] * .30 + (hgt - Hs[k] * .30) * np.sin(t * math.pi * .5))[:, None] + (ax * np.cos(turn * t)[:, None] + s2 * np.sin(turn * t)[:, None]) * (R * (.35 + t))[:, None]; tan = np.gradient(C_, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True); sd = np.cross(tan, n[k] + .001); sd /= np.linalg.norm(sd, axis=1, keepdims=True); wd = rng.uniform(.0014, .0022) * np.interp(t, [0, .3, 1], [1, 1, .8])
        X = np.stack([C_ - sd * wd[:, None], C_ + sd * wd[:, None]], 1).reshape(-1, 3); col = rng.integers(0, 8); u0 = (col + .06) / 8; u1 = (col + .94) / 8; UU.append(np.stack([np.tile([u0, u1], segs + 1) * tile + x0, (1 - np.repeat(t, 2)) * (tile - 8) + 4 + y0], 1) / T); PP.append(X); NN.append(np.repeat((n[k] * .8 + (C_ - q[k]) / (np.linalg.norm(C_ - q[k], axis=1, keepdims=True) + 1e-6) * .4), 2, 0)); r = np.arange(segs) * 2 + o; FF.append(np.concatenate([np.stack([r, r + 1, r + 3], 1), np.stack([r, r + 3, r + 2], 1)])); o += len(X)
    nn = np.concatenate(NN); nn /= np.linalg.norm(nn, axis=1, keepdims=True); parts.append(dict(p=np.concatenate(PP), n=nn, uv=np.concatenate(UU), idx=np.concatenate(FF))); img[y0:y0 + tile, x0:x0 + tile] = strand_tile(tile, 8, ink * 1.15, seed)
    # the beard: two thin layers of short hairs over the painted stubble
    if who.get('beard') and layers == 7 and who['beard'].get('length', 0) > .004:      # stubble is painted: laid over the skin as a layer it read as black dots
        i = 7; x0, y0 = (i % grid) * tile, (i // grid) * tile; bin_ = lambda C: beard_edge(C, who); Fb, Pb, Cb, Nb = patch(b, bin_, split, .002); lips = target_mask(b, ['mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-upperlip-volume-incr'], .12, .35); E[b['weld']] = lips; ok = E[cKDTree(welded(b)[1][0]).query(Pb)[1]] < .30; Fb = Fb[ok[Fb].all(1)]; ub = around(Cb); ub[:, 0] *= np.sign(Cb[:, 0] + 1e-9); lo, hi = ub[np.unique(Fb)].min(0), ub[np.unique(Fb)].max(0); sc = 1 / max(hi - lo) * .49; e_ = bin_(Cb); half = [0, .5]
        for j, t in enumerate((.45, .95)):
            uj = (ub - (lo + hi) / 2) * [2 * sc, 2 * sc] * .98 / 2; uj = uj + [.5, .25 + .5 * j]; tri, bc_ = raster(uj, Fb, tile); m = tri >= 0; q = lerp(Pb, Fb, tri, bc_)[m]; ee = lerp(e_[:, None], Fb, tri, bc_)[m][:, 0]; cc = lerp(Cb, Fb, tri, bc_)[m]; heavy = np.maximum(np.exp(-(cc[:, 0] / .030) ** 2), .60); d = cells3(q, 1 / .00072, 47)[:, 0]; a_ = np.clip((.52 * heavy * smoothstep(.001, .010, ee) * (1.12 - .62 * t) + .10 * (fbm(q, 700, 8, 2) - .5) - d) / .12 + .5, 0, 1); lay = img[y0:y0 + tile, x0:x0 + tile]; lay[m, :3] = ink * .9; lay[m, 3] = a_
            F2, u, p, n_, uu = compact(Fb, Pb + Nb * (who['beard'].get('length', .0024) * t), Nb, uj); parts.append(dict(p=p, n=n_, uv=(uu * tile + [x0, y0]) / T, idx=F2))
    return finish(parts), texture(img), (encode_n(nr) * 255 + .5).astype(np.uint8)
def strand_tile(tile, cols, ink, seed, density=5, soft=1.0):
    """Side by side strips of a few hairs each, thick at the root (bottom), thinning and parting at the tip."""
    y, x = np.mgrid[0:tile, 0:tile]; u = (x + .5) / tile * cols; col = np.minimum(u.astype(int), cols - 1); u = u - col; v = 1 - (y + .5) / tile; rng = np.random.default_rng(seed + 99); a = np.zeros((tile, tile)); sh = np.zeros((tile, tile))
    for c in range(cols):
        for s in range(density):
            x0 = rng.uniform(.18, .82); amp = rng.uniform(.04, .14); fr = rng.uniform(1.0, 2.6); ph = rng.uniform(0, 6.3); end = rng.uniform(.72, 1.0); wd = rng.uniform(.05, .09); mid = .5 + (x0 - .5) * (1 - .35 * v) + amp * np.sin(fr * 6.28 * v + ph) * (.3 + v); w = wd * (1 - .75 * np.clip(v / end, 0, 1) ** 1.5); k = np.clip((w - np.abs(u - mid)) * tile / cols * .55 * soft + .5, 0, 1) * (v < end) * (col == c); a = np.maximum(a, k); sh = np.where(k > .5, rng.uniform(.75, 1.35), sh)
    o = np.zeros((tile, tile, 4)); o[..., :3] = ink * np.where(sh > 0, sh, 1)[..., None] * (.6 + .55 * v[..., None]); o[..., 3] = a; return o
def finish(parts):
    """One mesh, all of it on the Head joint unless a part says otherwise."""
    o = 0; r = dict(p=[], n=[], uv=[], idx=[], W=[])
    for m in parts:
        w = m.get('W')
        if w is None: w = np.zeros((len(m['p']), 22)); w[:, B['Head']] = 1
        for k, x in (('p', m['p']), ('n', m['n']), ('uv', m['uv']), ('W', w)): r[k].append(x)
        r['idx'].append(m['idx'] + o); o += len(m['p'])
    r = {k: np.concatenate(v) for k, v in r.items()}; F = r['idx']; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; r['idx'] = F[np.sort(np.unique(np.sort(F, 1), axis=0, return_index=True)[1])]; r['n'] = r['n'] / np.linalg.norm(r['n'], axis=1, keepdims=True); return r
def texture(img):
    """Linear colour + alpha → bytes; the colour runs on under the transparent part so no dark or light rim shows."""
    a = img[..., 3]; c = img[..., :3].copy(); m = a > .02; c = dilate(c, m, 40); c[~(c.sum(-1) > 0)] = img[..., :3][m].mean(0) if m.any() else 0; return (np.dstack([srgb(np.clip(c, 0, 1)), np.clip(a, 0, 1)]) * 255 + .5).astype(np.uint8)

# ── braids ──
def braid_maps(w=256, h=512, turns=8, ink=(.02, .014, .01)):
    """One braid unrolled (u once round, v along, `turns` crossings, wraps): three strands over and under, seen from outside."""
    y, x = np.mgrid[0:h, 0:w]; u, v = (x + .5) / w, (y + .5) / h * turns; hgt = np.full((h, w), -.2); fib = np.zeros((h, w))
    for face in (0, .5):      # the front and the back: two columns of plump lobes that slant in to the middle and tuck under each other, a V at every crossing
        s_ = ((u - face + .5) % 1 - .5) * 4; on = np.abs(s_) <= 1.02
        for side in (-1, 1):
            a = np.clip(s_ * side, -.12, 1.02); k = v + (.5 if side > 0 else 0) + a * .95 + .5 * face; f = np.mod(k, 1) - .5; body = np.sqrt(np.clip(1 - (f / .52) ** 2, 0, 1)); z = body * (.62 + .38 * np.sin(np.clip(a, 0, 1) * math.pi)) * smoothstep(-.12, .10, a); m = on & (s_ * side > -.12) & (z > hgt); hgt = np.where(m, z, hgt); fib = np.where(m, f * 5 + 2.1 * np.floor(k) + side, fib)
    vv = np.stack([(fib * 2.6).ravel(), np.cos(2 * math.pi * v / turns).ravel() * 5 + u.ravel() * 2, np.sin(2 * math.pi * v / turns).ravel() * 5], 1); f = fbm(vv, 1.8, 3, 3).reshape(h, w) - .5; H = np.clip(hgt, 0, 1) * .0010 + f * .00022; tx, ty = .026 / w, .0060 * turns / h; gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / 2; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / 2; n = np.stack([-gx / tx, gy / ty, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True); dep = smoothstep(.10, .95, hgt); w1 = .5 + .5 * np.sin(2 * math.pi * (v / turns + .13 + .06 * np.sin(4 * math.pi * v / turns)))
    c = np.array(ink) * (1.10 + 2.40 * dep)[..., None] * (1 + .8 * f)[..., None] * (.82 + .40 * w1[..., None] * np.array([1.2, 1., .85]))      # no two braids, and no braid along its length, are one black
    c *= np.array(ink) / c.reshape(-1, 3).mean(0)      # the average is the colour the spec asked for: the light and dark above are around it
    return c, n, dep
def skull(b):
    from mathutils.bvhtree import BVHTree; F, (P, C) = welded(b); return BVHTree.FromPolygons(P.tolist(), F.tolist()), P, C, F
def sweep(C, R, up, sides, v0, vscale, flat=1.0):
    """A tube along C (radius R per point): rings, normals, uv (u once round, v along)."""
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12; S = np.cross(T, up); S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-12; U = np.cross(S, T); a = np.arange(sides + 1) / sides * 2 * math.pi; ring = np.cos(a)[None, :, None] * U[:, None] * flat + np.sin(a)[None, :, None] * S[:, None]; X = C[:, None] + ring * R[:, None, None]; nn = np.cos(a)[None, :, None] * U[:, None] / flat + np.sin(a)[None, :, None] * S[:, None]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; uv = np.stack([np.tile(a / (2 * math.pi), len(C)), np.repeat(v0 + l * vscale, sides + 1)], 1); k = np.arange(len(C) * (sides + 1)).reshape(len(C), sides + 1); a_, b_, c_, d_ = k[:-1, :-1].ravel(), k[:-1, 1:].ravel(), k[1:, :-1].ravel(), k[1:, 1:].ravel(); return X.reshape(-1, 3), nn.reshape(-1, 3), uv, np.concatenate([np.stack([a_, d_, b_], 1), np.stack([a_, c_, d_], 1)])
def rows_of(b, who, n=140):
    """The cornrows' lines on her own scalp, each a polyline from the hairline to the band."""
    from mathutils import Vector
    T, P, C, F = skull(b); hb = who['hair']['braids']; t = cKDTree(C); c0 = np.array([0, 1.640, .020]); own = lambda c: P[t.query(c)[1]]; line = np.array(who['hair']['line'], float); O = own(c0[None] + [[0, .07, 0]])[0] - [0, .07, 0]; tie = np.array(hb['tie']); out = []
    for d in hb['from']:      # degrees round from the nose where a row starts; + left, - right
        deg_ = abs(d); y = np.interp(deg_, line[:, 0], line[:, 1]) + .003; y = max(y, np.interp(deg_, [58, 66, 76, 84, 104, 113, 121], [1.606, 1.610, 1.626, 1.631, 1.629, 1.602, 1.572])) if 58 < deg_ < 140 else y; a = math.radians(d); s = np.array([math.sin(a) * .08, y, .03 + math.cos(a) * .08]); u0 = s - c0; u0 /= np.linalg.norm(u0); u1 = tie - c0; u1 /= np.linalg.norm(u1); w = math.acos(np.clip(u0 @ u1, -1, 1)); pts = []
        for k in np.linspace(0, 1, n):
            kk = k; u = (math.sin((1 - kk) * w) * u0 + math.sin(kk * w) * u1) / math.sin(w); 
            if hb.get('bow'): side = np.array([1., 0, 0]) * np.sign(d) * hb['bow'] * math.sin(math.pi * k) * min(1, deg_ / 30); u = u + side; u /= np.linalg.norm(u)
            r = T.ray_cast(Vector((O + u * .22).tolist()), Vector((-u).tolist()), .22)
            if r[0] is not None: pts.append([*r[0], *r[1]])
        out.append(np.array(pts))
    return out, O
def braids(b, who, sides=6, step=.0078, hang=28, fuzz=True, tex=1024):
    h = who['hair']; hb = h['braids']; rows, O = rows_of(b, who); r0 = hb['radius']; parts = []; vs = 1 / (.0060 * 8); rng = np.random.default_rng(23); U = .25; end = np.mean([r[-1, :3] for r in rows], 0); nend = np.mean([r[-1, 3:] for r in rows], 0); nend /= np.linalg.norm(nend)
    lead = hb.get('lead', .008)      # a row starts this far inside the hairline and comes up out of the scalp there; the short fine hair in front of it is painted (its end stood on the forehead as a black thorn)
    for i, r in enumerate(rows):
        l_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(r[:, :3], axis=0), axis=1))]; r = r[l_ >= lead * (.55 if abs(hb['from'][i]) > 60 else 1)]; L = arc(r[:, :3]); m = max(4, int(L / (step * 1.42))); s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(r[:, :3], axis=0), axis=1))]; t = np.r_[[0, .007, .020] if fuzz else [0, .018], np.linspace(.045, 1, m)]; q = np.stack([np.interp(t * s_[-1], s_, r[:, j]) for j in range(6)], 1); C, N = q[:, :3], q[:, 3:]; N = N / np.linalg.norm(N, axis=1, keepdims=True);      # two rings close to the tip round it off
        R = r0 * np.interp(t, [0, .007, .020, .045, .12, .24, .80, 1], [.30, .44, .54, .64, .84, 1, .95, .70]); C = C + N * (R * np.interp(t, [0, .020, .06, .24], [-1.0, -.35, .12, .26]) + .010 * smoothstep(.86, 1, t))[:, None]; X, n, uv, F = sweep(C, R, N, sides if fuzz else 3, rng.random(), vs, .94)
        k_ = np.repeat(np.arange(len(C)), len(X) // len(C)); assert len(k_) == len(X); d_ = X - C[k_]; up = (d_ * N[k_]).sum(1, keepdims=True); f_ = (1 - smoothstep(.70, .92, t))[k_, None]; X = X + f_ * (.29 * (d_ - up * N[k_]) - .30 * up * N[k_])      # on the scalp a row lies flat and wide, close to its neighbours
        uv[:, 0] = uv[:, 0] * (U - .008) + .004; parts.append(dict(p=X, n=n, uv=uv, idx=F))
    # the band
    k = np.arange(25) / 24 * 2 * math.pi; ax = nend; s1 = np.cross(ax, [1., 0, 0]); s1 /= np.linalg.norm(s1); s2 = np.cross(ax, s1); knot = end + ax * .016; ring = knot + (np.cos(k)[:, None] * s1 + np.sin(k)[:, None] * s2) * hb['knot']; Rb = np.full(25, .0052); X, n, uv, F = sweep(ring, Rb, np.repeat(ax[None], 25, 0), 8, 0, 0); uv[:] = [.97, .97] ; parts.append(dict(p=X, n=n, uv=uv, idx=F))
    # what hangs from it: out from the band, then down, clear of the neck and back
    down = np.array([0, -1., 0]); W0 = np.zeros(22); W0[B['Head']] = 1
    for i in range(hang):
        a = i * 2.39996; rr = math.sqrt((i + .5) / hang); off = (math.cos(a) * s1 + math.sin(a) * s2) * hb['knot'] * .82 * rr; L = hb['length'] * rng.uniform(.88, 1.06); m = max(6, int(L / step / 1.15)); t = np.linspace(0, 1, m); d0 = ax * 1.0 + off / hb['knot'] * .55; d0 /= np.linalg.norm(d0); out_ = np.array([off[0] * 1.6, 0, -.010 + off[2] * .8]); C = [knot + off]; v = d0.copy(); st = L / (m - 1)
        for j in range(m - 1): v = v + down * (st / .034); v /= np.linalg.norm(v); C.append(C[-1] + v * st)
        C = np.array(C) + out_ * smoothstep(0, .5, t)[:, None]; C += .0035 * np.stack([np.sin(t * 9 + i), 0 * t, np.cos(t * 7 + 2 * i)], 1) * t[:, None]; R = hb.get('hang', r0 * .96) * np.interp(t, [0, .04, .55, .85, 1], [.85, 1, .94, .70, .28]); X, n, uv, F = sweep(C, R, np.repeat((-ax * .3 + [0, 0, 1.])[None], m, 0) + rng.normal(0, .2, 3), max(5, sides), rng.random(), vs); uv[:, 0] = uv[:, 0] * (U - .008) + .004; W = np.repeat(W0[None], len(X), 0); k_ = np.repeat(smoothstep(.45, 1.0, t), X.shape[0] // m) * .45; W *= (1 - k_)[:, None]; W[:, B['Neck']] += k_ * .5; W[:, B['Spine2']] += k_ * .5; parts.append(dict(p=X, n=n, uv=uv, idx=F, W=W))
        if fuzz and i % 3 == 0: S = np.cross(np.gradient(C, axis=0), [0, 0, 1.]); S /= np.linalg.norm(S, axis=1, keepdims=True); parts.append(ribbon(C, S * (R * 2.1)[:, None], np.repeat([[0, 0, -1.]], m, 0), (.27, .60), (0, L / .16), W[::X.shape[0] // m]))
    if fuzz:
        for r in rows[::3]:
            q = resample(r[:, :3], 14, r)[0]; N = q[:, 3:]; N = N / np.linalg.norm(N, axis=1, keepdims=True); T_ = np.gradient(q[:, :3], axis=0); S = np.cross(T_, N); S /= np.linalg.norm(S, axis=1, keepdims=True); parts.append(ribbon(q[:, :3] + N * r0 * .95, S * r0 * 1.9, N, (.27, .60), (0, arc(r[:, :3]) / .16)))
    img = np.zeros((tex, tex, 4)); nr = np.zeros((tex, tex, 3)); nr[..., 2] = 1; wb = int(U * tex); c, n, dep = braid_maps(wb, tex, 8, h['ink']); img[:, :wb, :3] = c; img[:, :wb, 3] = 1; nr[:, :wb] = n; ink = np.array(h['ink'])
    fz = fuzz_strip(int(.34 * tex), tex, ink); x0 = int(.265 * tex); img[:, x0:x0 + fz.shape[1]] = fz; bw = int(.33 * tex); st = strand_tile(bw, 4, ink, 5, 7, .8); x1 = int(.62 * tex); img[:bw, x1:x1 + bw] = st; j = int(.93 * tex); img[j:, j:, :3] = h['braids']['band']; img[j:, j:, 3] = 1
    return finish(parts), texture(img), (encode_n(nr) * 255 + .5).astype(np.uint8)
def ribbon(C, S, N, ur, vr, W=None):
    m = len(C); X = np.stack([C - S, C + S], 1).reshape(-1, 3); r = np.arange(m - 1) * 2; o = dict(p=X, n=np.repeat(N, 2, 0), uv=np.stack([np.tile(ur, m), np.repeat(np.linspace(*vr, m), 2)], 1), idx=np.concatenate([np.stack([r, r + 1, r + 3], 1), np.stack([r, r + 3, r + 2], 1)]))
    if W is not None: o['W'] = np.repeat(W, 2, 0)
    return o
def fuzz_strip(w, h, ink, n=150):
    """Flyaways along a braid: fine short hairs leaning out of the middle (wraps along v)."""
    y, x = np.mgrid[0:h, 0:w]; u, v = (x + .5) / w - .5, (y + .5) / h; a = np.zeros((h, w)); rng = np.random.default_rng(4)
    for _ in range(n): s = rng.choice([-1, 1]); v0 = rng.random(); L = rng.uniform(.02, .055); dv = (v - v0 + .5) % 1 - .5; k = np.clip(dv / L, 0, 1); mid = s * (.20 + rng.uniform(.12, .27) * np.sin(k * rng.uniform(1.2, 2.2))); a = np.maximum(a, np.clip((.9 - np.abs(u - mid) * w) + .3, 0, 1) * (dv > 0) * (dv < L) * (1 - .5 * k))
    o = np.zeros((h, w, 4)); o[..., :3] = ink * 1.3; o[..., 3] = a; return o
