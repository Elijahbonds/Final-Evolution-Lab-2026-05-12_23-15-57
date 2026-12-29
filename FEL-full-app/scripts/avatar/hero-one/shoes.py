# shoes.py: an original mid-cut court shoe, built from curves round the kit's foot (upper, collar, tongue, laces, separate sole), and a
# ribbed crew sock. One texture set for all of it; the right shoe is the left one mirrored.
from cloth_maps import *
SOCK_TOP = .212
# plan outline of the sole's top edge (x across, z along; the left foot), heel → outer side → toe → inner side
PLAN = np.array([[.081, -.079], [.099, -.071], [.110, -.045], [.115, -.010], [.118, .030], [.125, .070], [.129, .105], [.125, .140], [.111, .176], [.090, .200], [.067, .207], [.047, .196], [.034, .172], [.027, .140], [.025, .108], [.032, .070], [.041, .030], [.045, -.010], [.050, -.045], [.063, -.071]])
# where the upper ends above each of those: collar rim, then the lace edge, then the front of the throat
TOPS = np.array([[.088, .117, -.061], [.106, .112, -.050], [.119, .102, -.025], [.1215, .098, .004], [.116, .106, .030], [.104, .088, .058], [.0985, .064, .086], [.091, .0525, .106], [.083, .0485, .1135], [.0795, .0475, .1155], [.0775, .0475, .1155], [.0745, .0475, .1150], [.071, .0485, .1125], [.064, .0535, .105], [.0585, .066, .086], [.0600, .091, .058], [.0575, .108, .030], [.0545, .104, .004], [.0585, .108, -.025], [.070, .114, -.050]])
def closed(P, n):
    from scipy.interpolate import CubicSpline
    Q = np.r_[P, P[:1]]; t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1) ** .6)]; return CubicSpline(t, Q, bc_type='periodic'), t
def sole_y(z): return -.0035 + .007 * smoothstep(.06, -.05, z) + .010 * np.clip((z - .125) / .085, 0, 1) ** 2      # the sole's top edge: heel lift, toe spring
def ground_y(z): return -.028 + .010 * np.clip((z - .135) / .075, 0, 1) ** 2 + .004 * np.clip((-.050 - z) / .03, 0, 1) ** 2
def outline(n):
    cs, t = closed(PLAN, n); ct, _ = closed(TOPS, n); ts = np.linspace(0, len(PLAN), n + 1)[:-1]; tt = np.interp(ts, np.arange(len(PLAN) + 1), t); _, t2 = closed(TOPS, n)
    # evenly spaced along the sole edge
    f = np.linspace(0, t[-1], 2001); p = cs(f); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; q = np.interp(np.linspace(0, s[-1], n + 1)[:-1], s, f); k = np.interp(q, t, np.arange(len(PLAN) + 1)); o = cs(q); top = ct(np.interp(k, np.arange(len(PLAN) + 1), t2))
    d = cs(q, 1); N = np.stack([d[:, 1], -d[:, 0]], 1); N /= np.linalg.norm(N, axis=1, keepdims=True); return o, N, top, k, s[-1]
def grid(R, U, V, close=True, flip=False):
    """R (rows, cols, 3) → a mesh; the seam column is repeated so the UV can run on."""
    r, c = R.shape[:2]
    if close: R = np.concatenate([R, R[:, :1]], 1); U = np.concatenate([U, U[:, :1] + 1], 1); V = np.concatenate([V, V[:, :1]], 1); c += 1
    i = np.arange(r * c).reshape(r, c); a, b, d, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(); F = np.concatenate([np.stack([a, d, e], 1), np.stack([a, e, b], 1)]); F = F[:, ::-1] if flip else F
    P = R.reshape(-1, 3); return dict(P=P, F=F, U=np.stack([U.ravel(), V.ravel()], 1), N=vnormals(P, F, weld_ids(P)))
def tube(C, r, sides, ref=np.array([0, 1., 0]), flat=1.0):
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); S = np.cross(T, ref); S /= np.linalg.norm(S, axis=1, keepdims=True); B_ = np.cross(S, T); a = np.arange(sides) / sides * 2 * math.pi; r = np.broadcast_to(r, len(C))
    R = C[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * S[:, None] + flat * np.sin(a)[None, :, None] * B_[:, None]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    return grid(R, np.tile(a / (2 * math.pi), (len(C), 1)), np.tile(s[:, None], (1, sides)))
def shoe(lod=1.0):
    """The left shoe's parts: name → mesh with part coordinates U."""
    n = int(round(60 * lod / 2)) * 2; nv = max(6, int(11 * lod)); o, N, top, k, per = outline(n); y = sole_y(o[:, 1]); P0 = np.stack([o[:, 0], y - .002, o[:, 1]], 1); out = np.stack([N[:, 0], 0 * y, N[:, 1]], 1); toe = np.exp(-((k - 10) / 3.6) ** 2); heel = np.exp(-(np.minimum(k, 20 - k) / 2.6) ** 2)
    up = np.array([0, 1., 0]); H = np.linalg.norm(top - P0, axis=1); P1 = P0 + up * (H * (.36 - .06 * toe))[:, None] + out * (.004 + .005 * toe + .001 * heel)[:, None]
    inn = P0 - top; inn[:, 1] = 0; inn /= np.linalg.norm(inn, axis=1, keepdims=True) + 1e-9; ank = smoothstep(4.6, 3.4, np.minimum(k, 20 - k)); P2 = top + inn * (H * (.40 + .06 * toe) * (1 - ank))[:, None] - up * (H * (.10 * (1 - toe) + .015 * toe) * (1 - ank))[:, None] - up * (H * .34 * ank)[:, None] - out * (.0035 * ank)[:, None]
    v = np.linspace(0, 1, nv); bz = lambda t: ((1 - t) ** 3)[:, None, None] * P0 + (3 * (1 - t) ** 2 * t)[:, None, None] * P1 + (3 * (1 - t) * t ** 2)[:, None, None] * P2 + (t ** 3)[:, None, None] * top
    K = k / 20; M = {}; M['upper'] = grid(bz(v), np.tile(K, (nv, 1)), np.tile(v[:, None], (1, n)), flip=False)
    # the rolled edge: padded at the collar, a clean cut at the laces
    Tn = bz(np.array([1.0]))[0] - bz(np.array([.97]))[0]; Tn /= np.linalg.norm(Tn, axis=1, keepdims=True) + 1e-12; al = np.roll(top, -1, 0) - np.roll(top, 1, 0); nn = np.cross(al, Tn); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12; ct = np.array([.086, .1, .03]); sg = np.sign(((top - ct) * nn).sum(1)); nn *= np.where(sg == 0, 1, sg)[:, None]
    pad = (.0016 + .0042 * ank)[:, None]; rim = [top, top + Tn * pad * .55 - nn * pad * .5, top + Tn * pad * .5 - nn * pad * 1.4, top - Tn * pad * .4 - nn * pad * 2.0, top - up * (.004 + .020 * ank)[:, None] - nn * pad * 1.5]
    M['rim'] = grid(np.array(rim), np.tile(K, (5, 1)), np.tile(np.linspace(0, 1, 5)[:, None], (1, n)))
    # tongue: a padded strip from under the throat to above the collar, wide enough to run under both sides, and lined all the way down (its open back showed)
    m = max(6, int(9 * lod)); w = max(5, int(8 * lod)); t = np.linspace(0, 1, m); C = np.stack([np.interp(t, [0, .5, 1], [.0785, .0825, .0875]), np.interp(t, [0, .25, .5, .75, .92, 1], [.041, .0585, .0800, .1055, .129, .136]), np.interp(t, [0, .25, .5, .75, .92, 1], [.119, .0945, .0720, .0520, .0410, .0390])], 1); hw = np.interp(t, [0, .15, .3, .6, .85, 1], [.015, .021, .026, .0295, .028, .0255]); a = np.linspace(-1, 1, w)
    d = np.gradient(C, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); nr = np.cross(d, [1., 0, 0]); nr *= np.where(nr[:, 1:2] < 0, -1, 1); rows = [C[i] + np.outer(a * hw[i], [1, 0, 0]) - np.outer((a * a) * hw[i] * .55, nr[i]) for i in range(m)]; th = .006
    rows += [rows[-1] + d[-1] * .003 - nr[-1] * th * .4, rows[-1] + d[-1] * .001 - nr[-1] * th, rows[-3] - nr[-1] * th * .8, rows[1] - nr[1] * th * .8]; tv = np.r_[t, 1.02, 1.05, 1.08, 1.08]; M['tongue'] = grid(np.array(rows), np.tile(a[None] * .5 + .5, (len(rows), 1)), np.tile(tv[:, None], (1, w)), close=False); g = M['tongue']
    if (g['N'] * np.array([0, .6, .8])).sum(1).mean() < 0: g['F'] = g['F'][:, ::-1]; g['N'] = -g['N']
    # laces: six flat bars over the tongue, eyelet to eyelet, and a small tied bow
    L = []; sd = max(4, int(6 * lod)); ns = max(5, int(9 * lod)); topat = lambda q: np.array([np.interp(q, k, top[:, c]) for c in range(3)])
    for i, f in enumerate(np.linspace(0, 1, 6)):
        qa, qb = 7.3 - 2.55 * f, 12.7 + 2.55 * f; A_, B_ = topat(qa), topat(qb); q = np.linspace(-.12, 1.12, ns); mid = (A_ + B_) / 2; nrm = np.array([0, .75 - .3 * f, .66 + .25 * f]); nrm /= np.linalg.norm(nrm); wid = np.linalg.norm(A_ - B_); c = A_ + (B_ - A_) * q[:, None] + nrm * (.0032 + wid * .20 * (1 - (2 * q - 1) ** 2))[:, None] - nrm * (.004 * (np.abs(q - .5) > .56))[:, None]; c[:, 1] += (q - .5) * (.0035 if i % 2 else -.0035); L.append(tube(c, .0030, sd, nrm, .42))
    kn = topat(4.75) * .5 + topat(15.25) * .5 + np.array([0, .0125, .012]); nrm = np.array([0, .45, .89])
    for s in (-1, 1):
        q = np.linspace(0, 2 * math.pi, max(8, int(13 * lod))); c = kn + np.stack([s * (.014 * (1 - np.cos(q)) + .001), -.012 * (1 - np.cos(q)) + .0055 * np.sin(q), .0035 * (1 - np.cos(q)) + .001 * np.sin(q)], 1); L.append(tube(c, .0021, sd, nrm, .5)); q = np.linspace(0, 1, 5); c = kn + np.stack([s * (.004 + .010 * q), -.026 * q, .010 * q - .002 * q ** 2], 1); L.append(tube(c, .0021, sd, nrm, .5))
    L.append(tube(kn + np.outer(np.linspace(-1, 1, 4), [.0035, 0, 0]) + nrm * .001, np.array([.002, .0036, .0036, .002]), sd, nrm, .8)); M['laces'] = cat(L)
    # the sole: sidewall rings, then the flat bottom
    yb = ground_y(o[:, 1]); h = y - yb; prof = [(-.0030, 1.10), (.0010, 1.11), (.0030, 1.03), (.0042, .80), (.0040, .50), (.0052, .22), (.0046, .06), (.0015, 0.0)]; prof = prof if lod > .7 else [prof[i] for i in (0, 2, 4, 6, 7)]
    R = np.array([np.stack([o[:, 0] + N[:, 0] * (a_ + .003 * heel * (1 - b_)), yb + h * b_, o[:, 1] + N[:, 1] * (a_ + .003 * heel * (1 - b_))], 1) for a_, b_ in prof]); M['sole'] = grid(R[::-1], np.tile(K, (len(prof), 1)), np.tile(np.array([p[1] / 1.11 for p in prof])[::-1, None], (1, n)))
    b = R[-1]; c = b.mean(0); inner = [b, c + (b - c) * .6, c + (b - c) * .001]; 
    for q in inner[1:]: q[:, 1] = ground_y(q[:, 2])
    G = grid(np.array(inner), np.tile(K, (3, 1)), np.tile(np.array([0, .4, 1])[:, None], (1, n)), flip=False); G['U'] = np.stack([(G['P'][:, 0] - .02) / .3, (G['P'][:, 2] + .09) / .3], 1); M['tread'] = G
    for n_, g in M.items():      # every part faces out
        if n_ in ('tongue', 'laces'): continue
        cc = np.array([.08, .03, .06]); ref = g['P'] - cc if n_ != 'tread' else np.tile([0, -1., 0], (len(g['P']), 1))
        if n_ == 'rim': continue
        if (g['N'] * ref).sum(1).mean() < 0: g['F'] = g['F'][:, ::-1]; g['N'] = -g['N']
    g = M['rim']; u0 = M['upper']; j = n + 1; s = (g['N'][:j] * u0['N'][-j:]).sum(1).mean()
    if s < 0: g['F'] = g['F'][:, ::-1]; g['N'] = -g['N']
    return M
def cat(L):
    o = 0; r = {k: [] for k in ('P', 'F', 'U', 'N')}
    for m in L:
        for k in 'PUN': r[k].append(m[k])
        r['F'].append(m['F'] + o); o += len(m['P'])
    return {k: np.concatenate(v) for k, v in r.items()}
def sock(sk, rig, lod=1.0):
    """A tube over the left shin, from inside the shoe to mid-calf, its cuff folded down onto the skin."""
    import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
    # Skin's own points carry no faces here: a tube is found by nearest points along each spoke
    a0, a1 = rig.at[B['LeftFoot']], rig.at[B['LeftLeg']]; n = int(28 * lod); ys = np.r_[np.linspace(.062, .130, max(3, int(6 * lod))), np.linspace(.145, SOCK_TOP, max(3, int(6 * lod)))]; th = np.arange(n) / n * 2 * math.pi; m = (np.abs(sk.P[:, 1] - .15) < .11) & (sk.P[:, 0] > 0); Q, W = sk.P[m], sk.W[m]; rows, ws = [], []
    for y in ys:
        s = Q[np.abs(Q[:, 1] - y) < .006]; c = (s.min(0) + s.max(0)) / 2; c = np.array([c[0], y, min(c[2], .005 + .2 * max(0, .1 - y))]); a = np.arctan2(s[:, 0] - c[0], s[:, 2] - c[2]); r = np.hypot(s[:, 0] - c[0], s[:, 2] - c[2]); g = np.abs((a[None] - th[:, None] + math.pi) % (2 * math.pi) - math.pi); w = np.exp(-(g / .16) ** 2) + 1e-12; rr = (w * r).sum(1) / w.sum(1); rr = np.minimum(rr, .062) + .0028 - .0050 * smoothstep(.118, .098, y); rows.append(np.stack([c[0] + np.sin(th) * rr, np.full(n, y), c[2] + np.cos(th) * rr], 1))
    top = rows[-1]; c = top.mean(0); d = (top - c) / np.linalg.norm(top - c, axis=1, keepdims=True); rows += [top + [0, .0022, 0] - d * .0008, top + [0, .0018, 0] - d * .0026, top - [0, .006, 0] - d * .0050]; rows[-1] = sk.on(top + [0, .004, 0], .0015)[0]; rows[-2] = (rows[-2] + sk.on(top + [0, .003, 0], -.0012)[0]) / 2; yy = np.r_[ys, SOCK_TOP + .002, SOCK_TOP + .003, SOCK_TOP + .006]
    g = grid(np.array(rows), np.tile(th / (2 * math.pi), (len(rows), 1)), np.tile(yy[:, None], (1, n))); q = g['P'] - np.array([.088, 0, 0]); q[:, 1] = 0
    if (g['N'] * q).sum(1).mean() < 0: g['F'] = g['F'][:, ::-1]; g['N'] = -g['N']
    d, i = sk.t.query(g['P'], k=5); k = 1 / (d + 1e-3) ** 2; k /= k.sum(1, keepdims=True); g['W'] = np.einsum('nk,nkd->nd', k, sk.W[i]); return g
# the texture square: part → (x, y, w, h) in 0..1
SLOT = dict(upper=(.005, .005, .99, .33), sole=(.005, .345, .99, .13), rim=(.005, .485, .99, .05), sock=(.005, .545, .48, .33), tongue=(.495, .545, .16, .33), tread=(.665, .545, .325, .325), laces=(.005, .885, .48, .11))
def uv_of(name, U):
    x, y, w, h = SLOT[name]; u, v = U[:, 0].copy(), U[:, 1].copy()
    if name == 'sock': v = (v - .062) / (SOCK_TOP + .006 - .062)
    if name == 'tongue': v = v / 1.08
    if name == 'laces': u, v = v / .115, u
    if name in ('upper', 'rim', 'sole', 'sock'): u = u / 1.0
    return np.stack([x + np.clip(u, 0, 1.0) * w, y + (1 - np.clip(v, 0, 1)) * h], 1)
SWAP = [B[x.replace('Left', 'Right') if x.startswith('Left') else x.replace('Right', 'Left')] for x in BONES]
class Mirrored:
    """The skin seen in a mirror, so the right leg can be measured as a left one (the two legs differ by a few millimetres)."""
    def __init__(s, k): s.P = k.P * [-1, 1, 1]; s.N = k.N * [-1, 1, 1]; s.W = k.W[:, SWAP]; s.t = cKDTree(s.P); s.on = lambda Q, depth, side=None: Skin_on(s, Q, depth)
def Skin_on(s, Q, depth):
    d, i = s.t.query(Q, k=6); k = 1 / (d + 1e-4) ** 2; k /= k.sum(1, keepdims=True); p = np.einsum('nk,nkd->nd', k, s.P[i]); n = np.einsum('nk,nkd->nd', k, s.N[i]); n /= np.linalg.norm(n, axis=1, keepdims=True); return p - n * depth, np.einsum('nk,nkd->nd', k, s.W[i])
def footwear(b, sk, lod=1.0):
    """Both shoes and socks as one mesh → dict(p, n, uv, idx, W, part)."""
    M = shoe(lod); M['sock'] = sock(sk, b['rig'], lod); out = []
    for name, g in M.items():
        W = g.get('W')
        if W is None:
            P = g['P']; W = np.zeros((len(P), 22)); f = smoothstep(.095, .140, P[:, 2]) * smoothstep(.075, .045, P[:, 1]); s = .55 * smoothstep(.085, .125, P[:, 1]) * smoothstep(.075, .045, P[:, 2]); W[:, B['LeftToeBase']] = f; W[:, B['LeftLeg']] = s * (1 - f); W[:, B['LeftFoot']] = 1 - W.sum(1)
        out.append(dict(p=g['P'], n=g['N'], uv=uv_of(name, g['U']), idx=g['F'], W=W))
    from head import join
    s2 = sock(Mirrored(sk), b['rig'], lod); k = list(M).index('sock'); f_ = smoothstep(.125, .165, out[k]['p'][:, 1])[:, None]; s2['P'] = out[k]['p'] * (1 - f_) + s2['P'] * f_; right = list(out); right[k] = dict(p=s2['P'], n=s2['N'], uv=uv_of('sock', s2['U']), idx=s2['F'], W=s2['W'])
    R_ = [{**m, 'uv': m['uv'] * (1, 1)} for m in right]; q = R_[list(M).index('tongue')]['uv']; q[:, 0] = 2 * SLOT['tongue'][0] + SLOT['tongue'][2] - q[:, 0]      # the label reads the right way on both feet
    L = join(out); R = {k: v.copy() for k, v in join(R_).items()}; R['p'][:, 0] *= -1; R['n'][:, 0] *= -1; R['idx'] = R['idx'][:, ::-1]; R['W'] = R['W'][:, SWAP]; return join([L, R])
def shoe_maps(size, sk, b, mirror=False, who=None):
    """Leather, knit, stitching, moulded sole, rib: painted on the parts' own coordinates of a fine shoe."""
    INK, TEAL = np.array(who['kit']['panel']), np.array(who['kit']['main'])      # the shoe is white with the kit's dark and the kit's colour
    M = shoe(2.0); M['sock'] = sock(sk, b['rig'], 2.0); base = np.full((size, size, 3), .5); nrm = np.zeros((size, size, 3)); nrm[..., 2] = 1; orm = np.ones((size, size, 3)); orm[..., 1] = .7; orm[..., 2] = 0; hit = np.zeros((size, size), bool); W_ = np.array([.76, .765, .77]); INK2 = INK * 1.1
    for name, g in M.items():
        if name == 'laces': 
            x, y, w, h = [int(round(q * size)) for q in SLOT[name]]; yy, xx = np.mgrid[y:y + h, x:x + w]; a = (xx - x) * (.115 / w); c = (yy - y) / h * 2 * math.pi; wv = np.sin(a * 2 * math.pi / .0016 + c * 2) * np.sin(a * 2 * math.pi / .0016 - c * 2); hh = wv * 1.6e-4; base[yy, xx] = (W_ * .97)[None, None] * (1 + .10 * wv[..., None]); nn = height_to_n(hh, .115 / w); nrm[yy, xx] = nn; orm[yy, xx, 1] = .85; hit[yy, xx] = True; continue
        uv = uv_of(name, g['U']); tr, bc = raster(uv, g['F'], size); m = tr >= 0; U = lerp(g['U'], g['F'], tr, bc)[m]; P = lerp(g['P'], g['F'], tr, bc)[m]; u, v = U.T; n = len(u); col = np.tile(W_, (n, 1)); ro = np.full(n, .55); h = np.zeros(n); ao = np.ones(n); px = size
        X = np.full((size, size, 3), np.nan); X[m] = P; dx = np.linalg.norm(np.diff(X, axis=1, append=np.nan), axis=2); dy = np.linalg.norm(np.diff(X, axis=0, append=np.nan), axis=2); tx = np.nanmedian(dx); fr = fbm(P, 220, 5, 3) - .5
        aa = lambda d, s=.0004: np.clip(d / s + .5, 0, 1); mix = lambda c, k_: col * (1 - k_[:, None]) + c * k_[:, None]
        def panel(d, c, rough, lift=.0009, stitch=True):
            """An overlay where d > 0 (metres): its colour, its cut edge standing proud, a stitch line just inside."""
            nonlocal col, ro, h
            k_ = aa(d); col = mix(c, k_); ro = ro * (1 - k_) + rough * k_; h = h + lift * smoothstep(-.0002, .0007, d); col = col * (1 - .35 * np.exp(-((d + .0002) / .0005) ** 2))[:, None]
            if stitch: q = np.exp(-((d - .0028) / .00045) ** 2) * (np.mod((P[:, 2] + P[:, 1] * .8 + P[:, 0] * .3), .0032) < .0022); h = h + q * .0004 - .0003 * np.exp(-((d - .0028) / .0009) ** 2); col = col * (1 - .22 * q)[:, None]
        if name == 'upper':
            k = u * 20; s = np.minimum(k, 20 - k); y = P[:, 1]; z = P[:, 2]; H = .10
            # knit quarter
            q = .0024; e = np.clip(np.cos(2 * math.pi * z / q) * np.cos(math.pi * y / (q * .8)), 0, 1) ** 2; h -= e * .00028; col = col * (1 - .12 * e)[:, None]; ro += .2
            per = cells3(P * [1, 1, 1], 1 / .0062, 3) if False else None; gx, gz = (P[:, 0] - .077) / .0075, (z - .12) / .0065; gx = gx + .5 * (np.floor(gz) % 2); dd = np.hypot((gx - np.floor(gx) - .5) * .0075, (gz - np.floor(gz) - .5) * .0065); vamp = (z > .124) * smoothstep(.196, .188, z) * smoothstep(.036, .030, np.abs(P[:, 0] - .077))
            top_d = (1 - v) * (.030 + .055 * smoothstep(5.2, 3, s)); lace = .0135 - top_d; lace = np.where((s > 4.3), lace, -.01 - 0 * lace)
            zz = z + .050; low = np.interp(z, [-.05, -.01, .04, .08, .12], [.030, .014, .006, .003, .006]); hi_ = np.interp(z, [-.055, -.03, .0, .04, .075, .11], [.052, .064, .070, .062, .040, .012]); from scipy.ndimage import gaussian_filter1d
            zq = np.linspace(-.08, .2, 400); low = np.interp(z, zq, gaussian_filter1d(np.interp(zq, [-.05, -.01, .04, .08, .12], [.030, .014, .006, .003, .006]), 14)); hi_ = np.interp(z, zq, gaussian_filter1d(np.interp(zq, [-.055, -.03, .0, .04, .075, .11], [.050, .064, .070, .060, .036, .008]), 14))
            quarter = np.minimum(y - low, hi_ - y) * .85; panel(quarter, INK2, .42); mid_ = .42 * low + .58 * hi_; col = mix(TEAL, aa(.0011 - np.abs(y - mid_) * .9) * aa(quarter - .0045)); 
            toe = (.0165 + .006 * smoothstep(.13, .20, z)) - (y - sole_y(z)); toe = np.minimum(toe, (z - .088) * .7); panel(toe, W_ * .94, .40)
            heel = np.minimum(.030 - (z + .078) - .16 * (y - .02), .078 - y); panel(heel, W_ * .97, .38); panel(lace, W_ * .97, .40)
            tab = np.minimum(.0105 - np.abs(P[:, 0] - .0845), y - .080); tab = np.where(z < -.03, tab, -.01); panel(tab, TEAL * .9, .45, .0012)
            hole = np.exp(-(dd / .00085) ** 4) * vamp * (toe < -.001) * (lace < -.001); h -= hole * .0010; col = col * (1 - .85 * hole)[:, None]; ao = 1 - .5 * hole
            for i, f in enumerate(np.linspace(0, 1, 6)):
                for q_ in (7.3 - 2.55 * f, 12.7 + 2.55 * f): de = np.hypot((k - q_) * .014, top_d - .0068); r_ = np.exp(-((de - .0019) / .0006) ** 2); h += r_ * .0006; ho = aa(.0013 - de); col = mix(INK * .3, ho); h -= ho * .0012
            ao = ao * (1 - .45 * np.exp(-np.maximum(0, y - sole_y(z)) / .004)); h += fr * 1.2e-4
        elif name == 'sole':
            z = P[:, 2]; y = P[:, 1]; hh = v * 1.11; col = np.tile(W_ * .98, (n, 1)); ro[:] = .52; groove = np.exp(-((hh - .30) / .018) ** 2); h -= groove * .0012; out_ = aa((.30 - hh) * .036); col = mix(INK2, out_); ro = ro * (1 - out_) + .72 * out_; t = aa(.0011 - np.abs(hh - .62) * .036); col = mix(TEAL, t * smoothstep(-.10, -.02, -np.abs(z - .02) + .06)); h -= .0006 * t
            rib = (np.mod(u * per_len() / .0058, 1) - .5); h += out_ * .0008 * np.sin(2 * math.pi * rib); tex_ = np.sin(2 * math.pi * (z + y) / .0022) * np.sin(2 * math.pi * (z - y) / .0022); band = smoothstep(.70, .74, hh) * smoothstep(1.02, .98, hh) * smoothstep(.10, .13, z); h += .00025 * tex_ * band; ao = .65 + .35 * smoothstep(0, .35, hh); col = col * (1 + .05 * fr)[:, None]
        elif name == 'tread':
            x, z = P[:, 0], P[:, 2]; w_ = np.abs(np.mod(z / .009 + np.abs(np.mod(x / .024, 1) - .5) * 1.4, 1) - .5); g_ = smoothstep(.12, .20, w_); col = np.tile(INK2 * 1.2, (n, 1)); h += g_ * .0018; ro[:] = .75; ao = .5 + .5 * g_
        elif name == 'rim': s = np.minimum(u, 1 - u) * 20; c_ = smoothstep(5.0, 4.4, s); col = mix(INK2, c_); ro = .8 * c_ + .5 * (1 - c_); q = .0022; h += c_ * 2e-4 * np.sin(2 * math.pi * P[:, 2] / q) * np.sin(2 * math.pi * P[:, 1] / q); ao = 1 - .65 * smoothstep(.35, 1, v)
        elif name == 'tongue':
            col = np.tile(INK2, (n, 1)); ro[:] = .8; q = .0026; e = np.sin(2 * math.pi * P[:, 0] / q) * np.sin(2 * math.pi * v * .125 / q); h += e * 2.2e-4; e2 = np.minimum(np.minimum(u, 1 - u) * .045, 1) ; h -= .0008 * np.exp(-((e2 - .005) / .0008) ** 2); lab = np.minimum(.0125 - np.abs(u - .5) * .047, .0085 - np.abs(v - .915) * .125); panel(lab, W_, .5, .0008); q = stamp((u - .5) * .047, (v - .915) * .125, 'FEL', 0, 0, .0085, size * .16 / .047, mirror); col = mix(INK, q); ao = .45 + .55 * smoothstep(.55, .95, v)
        elif name == 'sock':
            y = v; ph = u * 60; rb = np.cos(2 * math.pi * ph); h += rb * .00045; col = np.tile(W_, (n, 1)) * (1 + .05 * rb)[:, None]; ro[:] = .92; q = .0016; h += 1.0e-4 * np.sin(2 * math.pi * y / q); b1 = aa(.0030 - np.abs(y - .186)); b2 = aa(.0030 - np.abs(y - .174)); col = mix(INK2, b1); col = mix(TEAL, b2); h += .0004 * fr; ao = (.55 + .45 * smoothstep(.105, .15, y)) * (.6 + .4 * smoothstep(SOCK_TOP + .003, SOCK_TOP + .0015, y))
        Hh = np.zeros((size, size)); Hh[m] = h; gy, gx = np.gradient(Hh); med = lambda d: np.where(np.isfinite(d) & (d > 0), d, np.nan); from scipy.ndimage import binary_erosion
        sx, sy = np.nanmedian(med(dx)), np.nanmedian(med(dy)); det = np.stack([-gx / sx, gy / sy, np.ones_like(Hh)], -1); det /= np.linalg.norm(det, axis=2, keepdims=True); det[~binary_erosion(m, iterations=2)] = [0, 0, 1]; nrm[m] = det[m]; base[m] = np.clip(col, 0, 1); orm[m] = np.stack([ao, np.clip(ro, .25, 1), 0 * ao], 1); hit |= m
    base, nrm, orm = (dilate(z, hit, 6) for z in (base, nrm, orm)); return dict(base=(srgb(base) * 255 + .5).astype(np.uint8), normal=(encode_n(nrm) * 255 + .5).astype(np.uint8), orm=(np.clip(orm, 0, 1) * 255 + .5).astype(np.uint8))
def per_len(): return .66
