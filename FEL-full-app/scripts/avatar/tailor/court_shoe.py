# court_shoe.py: the Closet's shoe for the finished bodies (lane/closet-clothes; After Hours wears it): FEL's own low court shoe in smooth leather. A full round toe
# with a stitched toe box, a padded collar and tongue, flat laces, a straight thick cupsole in two layers, and on each side of the heel a crescent moon in the
# second colour, its horns running along the sole and under the collar. Not the free pair and not the Low-Tops: no carving, no knit, no cup.
#   <blender python> scripts/avatar/tailor/court_shoe.py --out public/models/players/clothes
# One file for both bodies on a computer and one for a phone: below the knee the two are the same leg to 0.1 mm. Colours are the game's, zone by zone
# (lib/babylon/core/finishedClothes.ts shoeColours); the pictures hold only shade and relief. The ribbed sock is the free pair's own, on this file's sheet.
import sys, os, io, math; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', 'hero-one')]
from shoes import *
from scipy.ndimage import gaussian_filter1d
APP = os.path.abspath(os.path.join(HERE, '..', '..', '..')); A_ = sys.argv[1:]; opt = lambda k, d=None: A_[A_.index(k) + 1] if k in A_ else d
UPPER, SECOND, LINER, TREAD, LIGHT, METAL = range(6)      # the colour zones: upper and foxing; crescent, heel tab and sole; collar lining; outsole; laces and sock; eyelets
# where the upper meets the sole (x across, z along; the left foot), heel → outer side → toe → inner side, and the upper's top edge over each point
PLAN = np.array([[.081, -.0775], [.0990, -.0700], [.1105, -.045], [.1155, -.010], [.1180, .030], [.1245, .070], [.1290, .105], [.1262, .142], [.1140, .178], [.0940, .2025], [.0700, .2095], [.0475, .2000], [.0335, .175], [.0262, .141], [.0243, .108], [.0318, .070], [.0400, .030], [.0435, -.010], [.0495, -.045], [.0628, -.070]])
TOPS = np.array([[.0850, .0980, -.0690], [.1060, .0915, -.0575], [.1198, .0815, -.0290], [.1230, .0785, .0010], [.1160, .0875, .0290], [.1040, .0885, .0530], [.0992, .0690, .0810], [.0925, .0565, .1020], [.0845, .0515, .1110], [.0803, .0502, .1137], [.0775, .0500, .1140], [.0740, .0503, .1132], [.0695, .0520, .1095], [.0625, .0580, .1000], [.0572, .0705, .0810], [.0552, .0895, .0530], [.0470, .0890, .0290], [.0435, .0800, .0010], [.0492, .0830, -.0290], [.0642, .0930, -.0575]])
_Z = np.linspace(-.09, .22, 400); _sm = lambda x, y, s=13: gaussian_filter1d(np.interp(_Z, x, y), s, mode='nearest')
_E = _sm([-.08, -.03, .04, .12, .175, .212], [.0135, .0110, .0070, .0060, .0085, .0140]); _G = _sm([-.085, -.060, .135, .165, .190, .212], [.0045, 0, 0, .0016, .0060, .0120], 7); _G -= _G.min()
edge_y = lambda z: np.interp(z, _Z, _E); ground = lambda z: -.028 + np.interp(z, _Z, _G)
class Last:
    """The upper as one smooth surface: S(u, v), u once round the sole's edge from the heel by the outer side, v from the sole to the top edge; k counts the 20 points of PLAN."""
    def __init__(s):
        cs, t = closed(PLAN, 0); ct, t2 = closed(TOPS, 0); f = np.linspace(0, t[-1], 4001); p = cs(f); a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; s.per = a[-1]; s.u = a / a[-1]; k = np.interp(f, t, np.arange(21)); s.k = k; s.o = p; s.top = ct(np.interp(k, np.arange(21), t2)); d = cs(f, 1); N = np.stack([d[:, 1], -d[:, 0]], 1); s.N = N / np.linalg.norm(N, axis=1, keepdims=True)
    def at(s, u, X): u = np.mod(u, 1); return np.interp(u, s.u, X) if X.ndim == 1 else np.stack([np.interp(u, s.u, X[:, i]) for i in range(X.shape[1])], -1)
    def of_k(s, k): return np.interp(np.mod(k, 20), s.k, s.u) + np.floor(np.asarray(k) / 20)
    def frame(s, u):
        o, N, top, k = (s.at(u, x) for x in (s.o, s.N, s.top, s.k)); y = edge_y(o[..., 1]); P0 = np.stack([o[..., 0], y - .003, o[..., 1]], -1); out = np.stack([N[..., 0], 0 * y, N[..., 1]], -1); toe = np.exp(-((k - 10) / 3.6) ** 2); m = np.minimum(k, 20 - k); return P0, out, top, k, toe, np.exp(-(m / 2.4) ** 2), smoothstep(4.7, 3.5, m)
    def S(s, u, v):
        P0, out, top, k, toe, heel, ank = s.frame(u); up = np.array([0, 1., 0]); H = np.linalg.norm(top - P0, axis=-1); E = lambda q: q[..., None]
        P1 = P0 + up * E(H * (.36 - .02 * toe)) + out * E(.0040 + .0030 * toe + .0034 * heel); inn = P0 - top; inn[..., 1] = 0; inn /= np.linalg.norm(inn, axis=-1, keepdims=True) + 1e-9
        P2 = top + inn * E(H * (.42 + .16 * toe) * (1 - ank)) - up * E(H * (.10 * (1 - toe) - .05 * toe) * (1 - ank)) - up * E(H * .34 * ank) + out * E(.0022 * ank * (1 - heel) - .0030 * heel); v = E(np.asarray(v) * np.ones(H.shape)); return (1 - v) ** 3 * P0 + 3 * (1 - v) ** 2 * v * P1 + 3 * (1 - v) * v ** 2 * P2 + v ** 3 * top
    def n(s, u, v, e=1e-3): a = s.S(u + e, v) - s.S(u - e, v); b = s.S(u, np.minimum(v + e, 1)) - s.S(u, np.maximum(v - e, 0)); n = np.cross(a, b); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12; return n * np.sign((n * s.frame(u)[1]).sum(-1, keepdims=True) + n[..., 1:2] * .5 + 1e-9)
def cols(L, n):
    """Columns closer together where the outline turns (toe and heel)."""
    d = np.gradient(L.N, axis=0); w = .55 + .45 * np.clip(np.linalg.norm(d, axis=1) / np.linalg.norm(d, axis=1).mean(), 0, 2.5); c = np.r_[0, np.cumsum(w[1:])]; return np.interp(np.arange(n) / n, c / c[-1], L.u)
MOON = dict(k=3.05, v=.52, rk=2.30, rv=.335, tip=(-62, 78))      # the disc the crescent is cut by, in the upper's own two directions, and where its horns end (degrees from straight forward, down and up)
def moon(L, side, hi):
    """One side's crescent: from the disc's edge out to the sole, the heel and the collar, a leather's thickness off the upper."""
    a = np.radians(np.linspace(360 + MOON['tip'][0], MOON['tip'][1], 25 if hi else 13)); ca, sa = np.cos(a), np.sin(a); K0, V0 = MOON['k'] + MOON['rk'] * ca, MOON['v'] + MOON['rv'] * sa; t = np.full(len(a), 9.)      # how far each ray runs to the frame round the quarter: k = 0 (heel), v = .015 (sole), v = .955 (collar)
    for lim, at, d in ((0., MOON['k'], MOON['rk'] * ca), (.015, MOON['v'], MOON['rv'] * sa), (.955, MOON['v'], MOON['rv'] * sa)): q = (lim - at) / np.where(np.abs(d) < 1e-6, 1e-6, d); t = np.where(q > 1, np.minimum(t, q), t)
    e = np.minimum(np.arange(len(a)), np.arange(len(a))[::-1]) / (len(a) - 1); t = 1 + (np.minimum(t, 4) - 1) * smoothstep(0, .22, e); r = [0, .0, .12, .5, .9, 1.0] if hi else [0, .06, .5, 1.0]; lift = [-.0009, .0014, .0017, .0017, .0014, .0012] if hi else [-.0009, .0022, .0024, .0018]; rows, U, V = [], [], []
    for j, (q, l) in enumerate(zip(r, lift)):
        s = 1 + (t - 1) * q + (.012 if j == 1 and hi else 0); k = np.maximum(MOON['k'] + MOON['rk'] * ca * s, 0); v = np.clip(MOON['v'] + MOON['rv'] * sa * s, .0, .97); fade = smoothstep(0, .05, e); u = L.of_k(k if side > 0 else 20 - k); rows.append(L.S(u, v) + L.n(u, np.clip(v, .01, .99)) * (l * fade - .0009 * (1 - fade))[:, None]); U.append(a / (2 * math.pi)); V.append(np.full(len(a), q))
    return grid(np.array(rows), np.array(U), np.array(V), close=False)
EYES = 6
def pairs(L, i): f = i / (EYES - 1); return L.of_k(7.45 - 2.45 * f), L.of_k(12.55 + 2.45 * f)
def _along(t, q, y): from scipy.interpolate import PchipInterpolator; return PchipInterpolator(q, y)(t)
def court(lod=1.0):
    """The left shoe's parts: name → mesh with part coordinates U and a colour zone Z."""
    L = Last(); M = {}; hi = lod > .7; n = int(54 * max(1, lod)) if hi else 26; nv = int(9 * max(1, lod)) if hi else 5; u = cols(L, n); P0, out, top, k, toe, heel, ank = L.frame(u); up = np.array([0, 1., 0]); v = np.linspace(0, 1, nv); M['upper'] = grid(np.stack([L.S(u, q) for q in v]), np.tile(u, (nv, 1)), np.tile(v[:, None], (1, n)))
    g = M['upper']; k_ = L.at(g['U'][:, 0], L.k); k_ = np.minimum(k_, 20 - k_); v_ = g['U'][:, 1]; far = np.hypot((k_ - MOON['k']) / MOON['rk'], (v_ - MOON['v']) / MOON['rv']); deep = ((far > 1.18) & (k_ < 2.7) & (v_ < .93)) if lod < 1.5 else np.zeros(len(v_), bool); F_, _, g['P'], g['U'], g['N'] = compact(g['F'][~deep[g['F']].all(1)], g['P'] - g['N'] * (.0034 * smoothstep(.98, 1.12, far) * (k_ < 3.4) * smoothstep(.985, .94, v_) * (lod < 1.5))[:, None], g['U'], g['N']); g['F'] = F_      # under the crescent the leather is sunk in and left out, or a coarse shoe's comes through it
    # the collar: a soft roll, well padded round the ankle, thin along the laces
    Tn = L.S(u, 1.0) - L.S(u, .97); Tn /= np.linalg.norm(Tn, axis=1, keepdims=True) + 1e-12; nn = L.n(u, .98); pad = (.0014 + .0052 * ank)[:, None]
    rim = [top, top + Tn * pad * .62 + nn * pad * .10, top + Tn * pad * .95 - nn * pad * .55, top + Tn * pad * .60 - nn * pad * 1.35, top - Tn * pad * .5 - nn * pad * 1.75, top - up * (.004 + .020 * ank)[:, None] - nn * pad * 1.3]; rim = rim if hi else [rim[i] for i in (0, 1, 3, 5)]; M['rim'] = grid(np.array(rim), np.tile(u, (len(rim), 1)), np.tile(np.linspace(0, 1, len(rim))[:, None], (1, n)))
    for s, nm in ((1, 'moon_out'), (-1, 'moon_in')): M[nm] = moon(L, s, hi)
    # the heel tab over the two crescents' meeting line, folded over the collar
    a = np.array([-1, -.94, -.5, 0, .5, .94, 1]) if hi else np.array([-1, 0, 1.]); w_ = lambda q: .62 + .16 * np.cos(q * math.pi); T = np.array([.0, .2, .45, .7, .9, .97]) if hi else np.array([.0, .35, .7, .97]); G = []
    for q in T: kk = a * w_(q); uu = L.of_k(kk); G.append(L.S(uu, q) + L.n(uu, np.clip(q, .01, .99)) * np.where(np.abs(a) > .97, .0004, .0033)[:, None])
    e_ = L.S(L.of_k(a * w_(1.)), 1.); G += [e_ + up * .0050 + np.array([0, 0, -.0012]), e_ + up * .0054 + np.array([0, 0, .0052]), e_ - up * .0080 + np.array([0, 0, .0098])]; T = np.r_[T, 1.06, 1.14, 1.3]; M['tab'] = grid(np.array(G), np.tile(a * .5 + .5, (len(G), 1)), np.tile(T[:, None] / 1.3, (1, len(a))), close=False)
    # the tongue: thick, standing up behind the laces
    m, w = max(6, int(10 * min(lod, 1.4))), max(5, int(9 * min(lod, 1.4))); t = np.linspace(0, 1, m); q = [0, .25, .5, .75, .92, 1]; C = np.stack([np.interp(t, [0, .5, 1], [.0780, .0812, .0838]), _along(t, q, [.0420, .0605, .0785, .0975, .1115, .1155]), _along(t, q, [.1190, .0950, .0745, .0595, .0512, .0498])], 1); hw = np.interp(t, [0, .15, .3, .6, .85, .95, 1], [.016, .021, .0255, .0285, .0285, .0260, .0215]); a = np.linspace(-1, 1, w)
    d = np.gradient(C, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); nr = np.cross(d, [1., 0, 0]); nr *= np.where(nr[:, 1:2] < 0, -1, 1); rows = [C[i] + np.outer(a * hw[i], [1, 0, 0]) - np.outer(np.abs(a) ** 2.2 * hw[i] * .56, nr[i]) - np.outer(np.abs(a) ** 3 * .0050 * max(0., t[i] - .5) * 2, d[i]) for i in range(m)]; th = .0095
    rows += [rows[-1] + d[-1] * .0036 - nr[-1] * th * .35, rows[-1] + d[-1] * .0030 - nr[-1] * th * .8, rows[-1] - d[-1] * .002 - nr[-1] * th * 1.05, rows[-3] - nr[-1] * th * .9, rows[1] - nr[1] * th * .8]; M['tongue'] = grid(np.array(rows), np.tile(a[None] * .5 + .5, (len(rows), 1)), np.tile(np.r_[t, 1.02, 1.04, 1.06, 1.08, 1.08][:, None], (1, w)), close=False); g = M['tongue']
    if (g['N'] * np.array([0, .6, .8])).sum(1).mean() < 0: g['F'] = g['F'][:, ::-1]; g['N'] = -g['N']
    # laces: six flat bars from eyelet to eyelet, and a small tied bow
    X = []; EYE = lambda q_: 1 - .0072 / (.030 + .034 * smoothstep(5.2, 3, np.minimum(L.at(q_, L.k), 20 - L.at(q_, L.k)))); sd = 5 if hi else 4; ns = 8 if hi else 4
    def lace(ua, ub, h, r=.0044):
        A, B2 = (L.S(q_, EYE(q_)) - L.n(q_, EYE(q_)) * .0016 for q_ in (ua, ub)); q = .5 - .5 * np.cos(np.linspace(0, math.pi, ns)); f = (A[1] - .050) / .038; nrm = np.array([0, .80 - .24 * f, .60 + .22 * f]); nrm /= np.linalg.norm(nrm); wid = np.linalg.norm(A - B2); X.append(tube(A + (B2 - A) * q[:, None] + nrm * ((h + .0040 + wid * .15) * (1 - np.abs(2 * q - 1) ** 2.8))[:, None], np.full(ns, r), sd, nrm, .24))
    for i in range(EYES): lace(*pairs(L, i), .0016)
    A, B2 = (L.S(q, .95) for q in pairs(L, EYES - 1)); kn = (A + B2) / 2 + np.array([0, .0112, .0135]); nrm = np.array([0, .50, .87])
    for s in (-1, 1):
        q = np.linspace(0, 2 * math.pi, 11 if hi else 6); c = kn + np.stack([s * (.0145 * (1 - np.cos(q)) + .001), -.0085 * (1 - np.cos(q)) + .0056 * np.sin(q), .0042 * (1 - np.cos(q)) + .001 * np.sin(q)], 1); X.append(tube(c, np.full(len(c), .0029), sd, nrm, .36)); q = np.linspace(0, 1, 4 if hi else 2); c = kn + np.stack([s * (.004 + .014 * q), -.021 * q, .011 * q - .001 * q ** 2], 1); X.append(tube(c, np.full(len(c), .0029), sd, nrm, .36))
    X.append(tube(kn + np.outer(np.linspace(-1, 1, 4), [.0042, 0, 0]) + nrm * .001, np.array([.0024, .0044, .0044, .0024]), sd, nrm, .8)); M['laces'] = cat(X)
    # the cupsole: a foxing layer in the upper's colour, a groove, a straight wall below it, and the outsole
    o = np.stack([P0[:, 0], P0[:, 2]], 1); z = o[:, 1]; N = np.stack([out[:, 0], out[:, 2]], 1); yt, yb = edge_y(z), ground(z); h = yt - yb; ring = lambda off, hh: np.stack([o[:, 0] + N[:, 0] * (off + .0016 * heel), yb + h * hh, z + N[:, 1] * (off + .0016 * heel)], 1)
    fx = [(.0012, .60), (.0036, .615), (.0042, .66), (.0042, 1.02), (.0034, 1.085), (.0012, 1.10), (-.0040, 1.06)]; sl = [(.0012, 0), (.0046, .012), (.0058, .055), (.0054, .14), (.0050, .35), (.0046, .555), (.0036, .595), (.0008, .605)]
    fx = [fx[i] for i in ((0, 1, 3, 4, 6) if hi else (0, 2, 3, 6))]; sl = [sl[i] for i in ((0, 1, 2, 5, 7) if hi else (0, 2, 5, 7))]
    for nm, pr in (('fox', fx), ('sole', sl)): M[nm] = grid(np.array([ring(*q) for q in pr]), np.tile(u, (len(pr), 1)), np.tile(np.array([q[1] / 1.10 for q in pr])[:, None], (1, n)))
    b_ = ring(*sl[0]); c = np.array([.077, 0, .062]); G = [b_, c + (b_ - c) * [.6, 0, .72], c + (b_ - c) * [0, 0, .3]]
    for q in G[1:]: q[:, 1] = ground(q[:, 2]) + .0002
    G = grid(np.array(G), np.tile(u, (3, 1)), np.tile(np.array([0, .4, 1])[:, None], (1, n))); G['U'] = np.stack([(G['P'][:, 0] - .02) / .32, (G['P'][:, 2] + .095) / .32], 1); M['tread'] = G
    for nm in ('moon_out', 'moon_in', 'tab', 'upper', 'fox', 'sole', 'rim', 'tread'):      # every part faces out
        g = M[nm]
        if nm == 'tread': q = -g['N'][:, 1].mean()
        elif nm == 'rim': j = n + 1; q = (g['N'][:j] * L.n(np.append(u, u[0] + 1), np.full(j, .98))).sum(1).mean()
        else: q = (g['N'] * np.c_[g['P'][:, 0] - .08, 0 * g['P'][:, 1] + .01, (g['P'][:, 2] - .06) * .4]).sum(1).mean()
        if q < 0: g['F'] = g['F'][:, ::-1]; g['N'] = -g['N']
    return M
ZONE = dict(upper=UPPER, fox=UPPER, tongue=UPPER, moon_out=SECOND, moon_in=SECOND, tab=SECOND, sole=SECOND, rim=LINER, tread=TREAD, laces=LIGHT, sock=LIGHT)
SLOT = dict(upper=(.004, .004, .992, .330), rim=(.004, .342, .992, .030), fox=(.004, .380, .992, .050), sole=(.004, .438, .992, .070), moon_out=(.004, .516, .60, .110), moon_in=(.004, .634, .60, .110), tab=(.612, .516, .110, .228), tongue=(.730, .516, .266, .228), sock=(.004, .752, .46, .150), laces=(.004, .910, .46, .086), tread=(.472, .752, .244, .244))
SOCK_LOW = .066
def uv_of(name, U):
    x, y, w, h = SLOT[name]; u, v = U[:, 0].copy(), U[:, 1].copy()
    if name == 'laces': u, v = v / .125, u
    if name == 'tongue': v = v / 1.08
    if name.startswith('moon'): u = (u - .2167) / (.8278 - .2167)      # (the arc's own share of a turn)
    return np.stack([x + np.clip(u, 0, 1) * w, y + (1 - np.clip(v, 0, 1)) * h], 1)
SOCK_TOP = .226
def free_sock(lod):
    """The free pair's ribbed sock, both legs, as it stands in the character's own file, on fewer rings and columns."""
    from cloth import components
    q = Glb(f'{APP}/public/models/players/hero-one/hero-one.glb').prim('Kit_shoes_hero_one'); P, F, W = q['p'], q['idx'].reshape(-1, 3), dense_w(q['j'], q['w']); w = weld_ids(P, 2e-5); lab = np.asarray(components(w[F], w.max() + 1)); lab = lab[w]; out = []; hi = lod > .7; n = 24 if hi else 12; ys = np.array([.070, .090, .110, .135, .160, .186, .2125] if hi else [.072, .110, .160, .2125])
    for c in np.unique(lab[F[:, 0]]):
        f = F[lab[F[:, 0]] == c]
        if P[f][..., 1].max() < .19: continue
        i = np.unique(f); r_ = np.full(len(P), -1); r_[i] = np.arange(len(i)); p, f = P[i], r_[f]; a = np.array([(x, y, 1 - x - y) for x in np.linspace(0, 1, 5) for y in np.linspace(0, 1, 5) if x + y <= 1.0001]); q_ = np.einsum('ck,fkx->fcx', a, p[f]).reshape(-1, 3); wq = np.einsum('ck,fkx->fcx', a, W[i][f]).reshape(-1, 22); rows, ws = [], []
        for y in ys:
            s = np.abs(q_[:, 1] - y) < .006; b, bw = q_[s], wq[s]; o = (b.min(0) + b.max(0)) / 2; th = np.arctan2(b[:, 0] - o[0], b[:, 2] - o[2]); R = np.hypot(b[:, 0] - o[0], b[:, 2] - o[2]); row, rw = [], []
            for t in np.arange(n) / n * 2 * math.pi: g = np.abs((th - t + math.pi) % (2 * math.pi) - math.pi); k = g < max(.10, np.sort(g)[4]); o_ = k & (R > np.max(R[k]) - .0035); row.append([o[0] + math.sin(t) * R[o_].mean(), y, o[2] + math.cos(t) * R[o_].mean()]); rw.append(bw[o_].mean(0))
            rows.append(row); ws.append(rw)
        # bare-legged, the skin's long triangles came through: a band higher (the calf widens a fifth of its height there), and looser towards the top, most on a phone's few columns
        rows = np.array(rows); ws = np.array(ws); c0 = rows.mean(1, keepdims=True); d = (rows - c0) * [1, 0, 1]; r = np.linalg.norm(d, axis=2, keepdims=True); rows = rows + d / r * (smoothstep(.12, .20, rows[..., 1]) * (.0026 if hi else .0044))[..., None]
        o = rows[-1].mean(0); d = (rows[-1] - o) * [1, 0, 1]; up = SOCK_TOP - ys[-1]; rows = np.concatenate([rows, (rows[-1] + d / np.linalg.norm(d, axis=1, keepdims=True) * .2 * up + [0, up, .18 * up])[None]]); ws = np.concatenate([ws, ws[-1:]]); ctr = rows[-1].mean(0); lip = rows[-1] + (ctr - rows[-1]) * [.10, 0, .10] - [0, .002, 0]; rows = np.concatenate([rows, lip[None]]); ws = np.concatenate([ws, ws[-1:]]); yy = np.r_[ys, SOCK_TOP, SOCK_TOP + .0055]; g = grid(rows, np.tile(np.arange(n) / n, (len(rows), 1)), np.tile(yy[:, None], (1, n))); ws = np.concatenate([ws, ws[:, :1]], 1).reshape(-1, 22)
        if (g['N'] * (g['P'] - ctr) * [1, 0, 1]).sum(1).mean() < 0: g['F'] = g['F'][:, ::-1]; g['N'] = -g['N']
        out.append(dict(p=g['P'], n=g['N'], W=ws, idx=g['F'], uv=np.stack([g['U'][:, 0], (g['U'][:, 1] - SOCK_LOW) / (SOCK_TOP + .0055 - SOCK_LOW)], 1)))
    return out
FLOOR, KNEEL = -.010, .10      # as the Low-Tops (lane/outfits lowtops.py `stood`): the pair pressed together under KNEEL so the sole ends just under the bare foot, where the game's floor is
def stood(p, n):
    k = (KNEEL - FLOOR) / (KNEEL + .028); lo = p[:, 1] < KNEEL; p, n = p.copy(), n.copy(); p[lo, 1] = KNEEL - (KNEEL - p[lo, 1]) * k; n[lo, 1] /= k; return p, n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
def weights(P):
    """The shoe bends at the ball of the foot with the toes; the padded collar gives a little with the shin."""
    W = np.zeros((len(P), 22)); f = smoothstep(.095, .140, P[:, 2]) * smoothstep(.080, .050, P[:, 1]); s = .30 * smoothstep(.080, .115, P[:, 1]) * smoothstep(.075, .045, P[:, 2]); W[:, B['LeftToeBase']] = f; W[:, B['LeftLeg']] = s * (1 - f); W[:, B['LeftFoot']] = 1 - W.sum(1); return W
def pair(lod):
    """Both shoes and both socks: the right shoe is the left in a mirror. The game draws every body mirrored left to right (hero-one/build.py), so the lettering is written reversed on both."""
    M = court(lod); out = []
    for right in (False, True):
        for nm, g in M.items():
            p, n, W, uv, F = g['P'].copy(), g['N'].copy(), weights(g['P']), uv_of(nm, g['U']), g['F']
            if right:
                p[:, 0] *= -1; n[:, 0] *= -1; W = W[:, SWAP]; F = F[:, ::-1]
            elif nm in ('tongue', 'tab'): uv[:, 0] = 2 * SLOT[nm][0] + SLOT[nm][2] - uv[:, 0]
            out.append(dict(p=p, n=n, W=W, uv=uv, idx=F, z=np.full(len(p), ZONE[nm])))
    x, y, w, h = SLOT['sock']
    for s in free_sock(lod):
        s['uv'] = np.stack([x + s['uv'][:, 0] * w, y + (1 - np.clip(s['uv'][:, 1], 0, 1)) * h], 1); s['z'] = np.full(len(s['p']), LIGHT); out.append(s)
    J = {q: np.concatenate([o[q] for o in out]) for q in ('p', 'n', 'W', 'uv', 'z')}; off = np.cumsum([0] + [len(o['p']) for o in out]); J['idx'] = np.concatenate([o['idx'] + a for o, a in zip(out, off)]); J['p'], J['n'] = stood(J['p'], J['n']); return J
def maps(size):
    """Shade, relief and gloss at their true size, painted on the parts of a fine shoe."""
    M = court(2.0); base = np.ones((size, size)); nrm = np.zeros((size, size, 3)); nrm[..., 2] = 1; orm = np.ones((size, size, 3)); orm[..., 1] = .6; orm[..., 2] = 0; hit = np.zeros((size, size), bool); tau = 2 * math.pi; L = Last()
    for name in SLOT:
        if name in ('laces', 'sock'):
            x, y, w, h = [int(round(q * size)) for q in SLOT[name]]; yy, xx = np.mgrid[y:y + h, x:x + w]; X, Y = (xx - x) / w, (yy - y) / h
            if name == 'laces': a, c = X * .125, Y * tau; wv = np.sin(a * tau / .0022 + c * 2) * np.sin(a * tau / .0022 - c * 2); base[yy, xx] = .93 + .07 * wv; nrm[yy, xx] = height_to_n(wv * 1.9e-4, .125 / w); orm[yy, xx, 1] = .85
            else: rb = np.cos(tau * X * 64); up = 1 - Y; hh = rb * .0005; welt = np.exp(-((up - .80) / .012) ** 2); base[yy, xx] = (.90 + .10 * rb) * (1 - .25 * welt) * (.55 + .45 * smoothstep(.10, .42, up)); nrm[yy, xx] = height_to_n(hh - welt * .0006, .27 / w); orm[yy, xx, 1] = .93
            hit[yy, xx] = True; continue
        g = M[name]; tr, bc = raster(uv_of(name, g['U']), g['F'], size); m = tr >= 0; U = lerp(g['U'], g['F'], tr, bc)[m]; P = lerp(g['P'], g['F'], tr, bc)[m]; u, v = U.T; x_, y, z = P.T; n = len(u); sh = np.ones(n); h = np.zeros(n); ro = np.full(n, .52); ao = np.ones(n)
        grain = cells3(P, 760, 5); grain = (grain[0] if isinstance(grain, tuple) else grain); grain = np.asarray(grain).reshape(n, -1)[:, 0]; fr = fbm(P, 90, 3, 3) - .5; X3 = np.full((size, size, 3), np.nan); X3[m] = P; dx = np.linalg.norm(np.diff(X3, axis=1, append=np.nan), axis=2); dy = np.linalg.norm(np.diff(X3, axis=0, append=np.nan), axis=2)
        aa = lambda d, s=.0004: np.clip(d / s + .5, 0, 1); bump = lambda d, r: np.exp(-(d / r) ** 2)
        def stitch(d, at, dist=.0021, pitch=.0030):
            """A row of thread beside an edge (d: metres inside it)."""
            nonlocal h, sh
            q = bump(d - dist, .00045); on = smoothstep(.10, .20, np.mod(at / pitch, 1)) * smoothstep(.95, .85, np.mod(at / pitch, 1)); h = h - q * .00035 + q * on * .00075; sh = sh * (1 - .20 * q * (1 - on))
        leather = lambda k_=1.: (1.1e-4 * (grain - grain.mean()) / (grain.std() + 1e-9) * .6 + fr * 2.2e-4) * k_
        if name == 'upper':
            k = u * 20; s = np.minimum(k, 20 - k); H = y - edge_y(z); h += leather(); sh *= 1 + .05 * fr
            def over(d, at, lift=.0010, rows=2):      # another piece of leather laid over this one where d > 0
                nonlocal h, sh, ao
                k_ = smoothstep(-.0002, .0005, d); h = h + lift * k_; ao = ao * (1 - .55 * bump(d + .0006, .0009)); [stitch(d, at, .0020 + .0024 * i) for i in range(rows)]
            top_d = (1 - v) * (.030 + .034 * smoothstep(5.2, 3, s)); along = u * L.per
            over(np.where(s > 4.2, .0145 - .0075 * smoothstep(7.4, 8.6, s) - top_d, -1), along)      # the eyestay
            toe_line = -.004 + .0215 * smoothstep(.075, .150, z) - H
            over(np.where(z > .070, toe_line, -1), along, .0011, 2)      # the toe guard, round the front
            # breathing holes over the toes, in arcs that follow the toe
            r_ = np.hypot((x_ - .077) * 1.0, (z - .118) * .92); ring = r_ / .0072; ri = np.round(ring); ang = np.arctan2(x_ - .077, z - .118) * np.maximum(ri, 1) * .0072 / .0064; dd = np.hypot((ring - ri) * .0072, (ang - np.round(ang)) * .0064); inside = (ri >= 1) & (toe_line < -.0030) & (top_d > .0095) & (z > .118) & (np.abs(x_ - .077) < .036); hole = np.where(inside, aa(.00105 - dd, .0005), 0); h -= hole * .0014; sh *= 1 - .78 * hole; ao *= 1 - .4 * hole
            for i in range(EYES):
                f = i / (EYES - 1)
                for q_ in (7.45 - 2.45 * f, 12.55 + 2.45 * f): de = np.hypot((k - q_) * .0165, top_d - .0072); r_ = bump(de - .0027, .0008); h += r_ * .0005; ho = aa(.0021 - de); h -= ho * .0016; sh *= 1 - .88 * ho
            # the mark: six dots that grow as they climb, pressed into the outer side inside the moon
            for i in range(6): f = i / 5; zc, yc, rr = .066 - .066 * f, .0215 + .0270 * f ** 1.15, .0013 + .0026 * f; d = np.where(k < 10, rr - np.hypot(z - zc, y - yc), -1); q = aa(d); h -= .0008 * smoothstep(-.0003, .0008, d); sh *= 1 - .42 * q; ro = ro - .10 * q
            ao *= 1 - .55 * np.exp(-np.maximum(0, H) / .0032); ro += .10 * smoothstep(.2, .9, fr + .5); crease = bump(z - .122 - .012 * np.cos((x_ - .077) * 60), .0016) * smoothstep(.018, .030, H); h -= crease * .0003
        elif name.startswith('moon'):
            t = v; h += leather(1.); d_in = t * .020; stitch(d_in, u * .42, .0024); stitch(d_in, u * .42, .0048); sh *= (1 + .05 * fr); ao = 1 - .30 * np.exp(-np.maximum(0, y - edge_y(z)) / .004); ro[:] = .48
        elif name == 'tab':
            e = np.minimum(u, 1 - u) * .030; h += leather(.8); stitch(e, y, .0024); q = stamp((u - .5) * .030, y - .062, 'FEL', 0, 0, .0085, size * .11 / .030, True); q = q * (v < .72); h -= .0007 * q; sh *= 1 - .55 * q; ro -= .12 * q; ao = .7 + .3 * smoothstep(.0, .15, v)
        elif name == 'fox':
            hh = v * 1.10; h += .00012 * np.sin(tau * u * L.per / .0016) * np.sin(tau * hh * 9); along = u * L.per; d = (1.02 - hh) * .036; q = bump(d - .0030, .0009); on = smoothstep(.08, .18, np.mod(along / .0048, 1)) * smoothstep(.92, .82, np.mod(along / .0048, 1)); h += -q * .0010 + q * on * .0012; sh *= 1 - .38 * q * (1 - on * .8); ro[:] = .66; ao = .60 + .40 * smoothstep(.60, .70, hh); front = smoothstep(.150, .180, z); ribs = np.sin(tau * along / .0042); h += .0004 * ribs * front * (hh < .9)
        elif name == 'sole':
            hh = v * 1.10; along = u * L.per; h += fr * 1.0e-4; tex_ = np.sin(tau * along / .0020) * np.sin(tau * hh * .036 / .0020); band = smoothstep(.10, .15, hh) * smoothstep(.52, .47, hh); h += .00016 * tex_ * band; g_ = bump(hh - .115, .018); h -= .0009 * g_; sh *= 1 - .40 * g_; ro[:] = .70; ao = (.72 + .28 * smoothstep(0, .20, hh)) * (1 - .55 * smoothstep(.55, .60, hh)); front = smoothstep(.160, .190, z); h += .0004 * np.sin(tau * along / .0042) * front * band
        elif name == 'rim': q = .0024; e = np.sin(tau * z / q) * np.sin(tau * (y + x_) / q); h += 1.6e-4 * e; sh *= (1 + .06 * e) * (1 - .55 * smoothstep(.45, 1, v)); ro[:] = .85; ao = 1 - .5 * smoothstep(.4, 1, v)
        elif name == 'tongue':
            e = np.minimum(u, 1 - u) * .050; h += leather(1.); stitch(e, v * .1, .0046); lab = np.minimum(.0135 - np.abs(u - .5) * .054, .0068 - np.abs(v - .885) * .098); k_ = aa(lab); h += .0009 * smoothstep(-.0002, .0007, lab); sh *= 1 - .25 * bump(lab, .0006); q = stamp((u - .5) * .054, (v - .885) * .098, 'FEL', 0, 0, .0076, size * .266 / .054, False); h -= .0006 * q; sh *= 1 - .80 * q; ao = .45 + .55 * smoothstep(.40, .80, v); ro[:] = .55
        elif name == 'tread': r1 = np.hypot(x_ - .080, z - .125); r2 = np.hypot(x_ - .078, z + .025); w_ = np.abs(np.mod(np.where(z > .055, r1, r2) / .0082, 1) - .5); g_ = smoothstep(.14, .22, w_); h += g_ * .0016; sh = .55 + .45 * g_; ro[:] = .78
        Hh = np.zeros((size, size)); Hh[m] = h; Hh = dilate(Hh, m); gy, gx = np.gradient(Hh); med = lambda d: np.where(np.isfinite(d) & (d > 0), d, np.nan); sx, sy = np.nanmedian(med(dx)), np.nanmedian(med(dy)); det = np.stack([-gx / sx, gy / sy, np.ones_like(Hh)], -1); det /= np.linalg.norm(det, axis=2, keepdims=True)
        nrm[m] = det[m]; base[m] = np.clip(sh * ao ** .7, .02, 1); orm[m] = np.stack([np.ones(n), np.clip(ro, .25, 1), 0 * ro], 1); hit |= m
    base3 = np.repeat(base[..., None], 3, 2); base3, nrm, orm = (dilate(q, hit, 6) for q in (base3, nrm, orm)); by = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); return by(srgb(base3)), by(encode_n(nrm)), by(orm)
webp = lambda a, q: (lambda f: (Image.fromarray(a).save(f, 'WEBP', quality=q, method=6), f.getvalue())[1])(io.BytesIO())
if __name__ == '__main__':
    out = opt('--out'); os.makedirs(out, exist_ok=True); rig = Rig(Glb(f'{APP}/public/models/players/hero-one/hero-one.glb').prim('Body')['ibm']); big = maps(int(opt('--size', 2048))); half = lambda a, s: np.asarray(Image.fromarray(a).resize((s, s), Image.LANCZOS))
    for tag, lod, px, q in (('', 1.0, 1024, 90), ('.mobile', .5, 512, 86)):
        J = pair(lod); o = np.argsort(J['z'], kind='stable'); back = np.empty(len(o), int); back[o] = np.arange(len(o)); zones = np.bincount(J['z'], minlength=6).tolist()
        mat = {'name': 'cloth.shoes', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': '@base', 'metallicRoughnessTexture': '@orm', 'metallicFactor': 0, 'roughnessFactor': 1}, 'normalTexture': '@normal', 'extras': {'felCloth': {'zones': zones, 'side': 1.0}}}
        n = write_glb(f'{out}/shoes_court{tag}.glb', [dict(name='Cloth_shoes_court', p=J['p'][o], n=J['n'][o], uv=J['uv'][o], idx=back[J['idx']], W=J['W'][o], mat='cloth.shoes')], [mat], {'base': webp(half(big[0], px), q), 'normal': webp(half(big[1], px), q), 'orm': webp(half(big[2], px // 2), 80)}, rig); print(f'{out}/shoes_court{tag}.glb', len(J['idx']), 'triangles', len(J['p']), 'points', os.path.getsize(f'{out}/shoes_court{tag}.glb') // 1024, 'kB', zones, 'lowest', J['p'][:, 1].min().round(4))
