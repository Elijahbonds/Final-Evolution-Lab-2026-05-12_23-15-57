# lowtops.py: the Evolution Low-Tops, a second pair for the finished bodies (docs/CAST-ONE.md "A second pair of shoes"). Not the free
# pair recoloured: a low collar with the ankle bare above a short sock, a dark knit upper with a sleek toe, crossed laces, and a deep carved sole that
# is thick at the heel, cut away at the arch and rolled up at the toe, with a moulded heel cup running up out of it. The player's colour is
# the sole, the heel cup and the small parts (the free pair wears it on its upper), so the two never look alike in any colour.
#   <blender python> -P lowtops.py --body <work>/<id>/body.npz --rig public/models/players/hero-one/hero-one.glb --out public/models/players/shoes
# One file for both bodies on a computer and one for a phone: below the shorts the two bodies are the same leg to 0.1 mm. `body.npz` is what
# build.py leaves of a bare body (docs/CAST-ONE.md). phone.mts turns the phone's maps into KTX2.
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from shoes import *; from skinfit import Skin; from head import join, refine; import chart
A = sys.argv[1:]; opt = lambda k, d=None: A[A.index(k) + 1] if k in A else d
ITEM = 'shoes_evo'; CUFF = .110      # where the short sock ends (m above the ankle's floor)
WHITE, INK, KEY = np.array([.76, .765, .77]), np.array([.016, .018, .024]), np.array([.010, .300, .360])      # the three painted colours (linear): what the player's colour takes (and laces and sock, which stay white); the upper; the heel loop, which goes with the shirt
# the outline where the upper meets the sole (x across, z along, the left foot), heel → outer side → toe → inner side, and the upper's top edge over each point
PLAN = np.array([[.081, -.0755], [.0985, -.068], [.1095, -.044], [.1145, -.010], [.1165, .030], [.1230, .070], [.1272, .105], [.1235, .140], [.1105, .174], [.0915, .199], [.0700, .2080], [.0500, .1965], [.0365, .172], [.0285, .140], [.0258, .108], [.0330, .070], [.0410, .030], [.0445, -.010], [.0508, -.044], [.0635, -.068]])
TOPS = np.array([[.0850, .0880, -.0690], [.1050, .0800, -.0580], [.1195, .0700, -.0300], [.1230, .0665, .0010], [.1170, .0750, .0300], [.1045, .0785, .0545], [.0985, .0615, .0830], [.0910, .0495, .1050], [.0830, .0452, .1135], [.0795, .0440, .1158], [.0775, .0440, .1160], [.0745, .0442, .1154], [.0710, .0455, .1125], [.0640, .0508, .1040], [.0585, .0630, .0830], [.0565, .0800, .0545], [.0475, .0770, .0300], [.0440, .0690, .0010], [.0495, .0720, -.0300], [.0645, .0815, -.0580]])
def edge_y(z):
    """The sole's top edge: high round the heel, low at the arch, up again at the toe."""
    return np.interp(z, _Z, _E)
_Z = np.linspace(-.09, .22, 400)
def _smooth(x, y, s=13): from scipy.ndimage import gaussian_filter1d; return gaussian_filter1d(np.interp(_Z, x, y), s, mode='nearest')
_E = _smooth([-.08, -.055, -.02, .03, .07, .13, .175, .21], [.0165, .0150, .0095, .0020, -.0010, -.0010, .0040, .0110])
_G = _smooth([-.085, -.052, -.045, .008, .040, .072, .140, .165, .190, .212], [.0125, .0010, 0, 0, .0085, 0, 0, .0022, .0092, .0185], 7); _G -= _G.min()
def ground(z): return -.028 + np.interp(z, _Z, _G)      # as the free pair's; stood() then sets the pair on the court
class Last:
    """The upper as one smooth surface: S(u, v), u once round the sole's edge from the heel by the outer side, v from the sole to the top edge."""
    def __init__(s):
        cs, t = closed(PLAN, 0); ct, t2 = closed(TOPS, 0); f = np.linspace(0, t[-1], 4001); p = cs(f); a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; s.per = a[-1]; s.u = a / a[-1]; k = np.interp(f, t, np.arange(21)); s.k = k; s.o = p; s.top = ct(np.interp(k, np.arange(21), t2)); d = cs(f, 1); N = np.stack([d[:, 1], -d[:, 0]], 1); s.N = N / np.linalg.norm(N, axis=1, keepdims=True)
    def at(s, u, X): u = np.mod(u, 1); return np.interp(u, s.u, X) if X.ndim == 1 else np.stack([np.interp(u, s.u, X[:, i]) for i in range(X.shape[1])], -1)
    def of_k(s, k): return np.interp(np.mod(k, 20), s.k, s.u) + np.floor(np.asarray(k) / 20)
    def frame(s, u):
        o, N, top, k = (s.at(u, x) for x in (s.o, s.N, s.top, s.k)); y = edge_y(o[..., 1]); z0 = 0 * y; P0 = np.stack([o[..., 0], y - .003, o[..., 1]], -1); out = np.stack([N[..., 0], z0, N[..., 1]], -1); toe = np.exp(-((k - 10) / 3.4) ** 2); m = np.minimum(k, 20 - k); heel = np.exp(-(m / 2.4) ** 2); return P0, out, top, k, toe, heel, smoothstep(4.7, 3.5, m)
    def S(s, u, v):
        P0, out, top, k, toe, heel, ank = s.frame(u); up = np.array([0, 1., 0]); H = np.linalg.norm(top - P0, axis=-1); E = lambda q: q[..., None]
        P1 = P0 + up * E(H * (.36 - .10 * toe)) + out * E(.0045 + .0030 * toe + .0042 * heel); inn = P0 - top; inn[..., 1] = 0; inn /= np.linalg.norm(inn, axis=-1, keepdims=True) + 1e-9
        P2 = top + inn * E(H * (.42 + .02 * toe) * (1 - ank)) - up * E(H * (.10 * (1 - toe) - .02 * toe) * (1 - ank)) - up * E(H * .34 * ank) + out * E(.0016 * ank * (1 - heel) - .0045 * heel); v = E(np.asarray(v) * np.ones(H.shape)); return (1 - v) ** 3 * P0 + 3 * (1 - v) ** 2 * v * P1 + 3 * (1 - v) * v ** 2 * P2 + v ** 3 * top
    def n(s, u, v, e=1e-3): a = s.S(u + e, v) - s.S(u - e, v); b = s.S(u, np.minimum(v + e, 1)) - s.S(u, np.maximum(v - e, 0)); n = np.cross(a, b); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12; return n * np.sign((n * s.frame(u)[1]).sum(-1, keepdims=True) + n[..., 1:2] * .5 + 1e-9)
def cols(L, n):
    """Columns closer together where the outline turns (toe and heel)."""
    d = np.gradient(L.N, axis=0); w = .55 + .45 * np.clip(np.linalg.norm(d, axis=1) / np.linalg.norm(d, axis=1).mean(), 0, 2.5); c = np.r_[0, np.cumsum(w[1:])]; return np.interp(np.arange(n) / n, c / c[-1], L.u)
CUP = lambda s: np.interp(np.abs(s), _CS, _CV)
_CS = np.linspace(0, 1, 60)
def _cup(): from scipy.interpolate import PchipInterpolator; return PchipInterpolator([0, .10, .30, .55, .80, 1], [.86, .84, .60, .37, .17, .015])(_CS)
_CV = _cup(); CUP_K = (5.3, 4.3)      # how far round the cup's two arms reach: outer, inner side
def shell(L, s, t, lift): k = np.where(s > 0, s * CUP_K[0], s * CUP_K[1]); u = L.of_k(k); v = -.02 + (CUP(s) + .02) * t; return L.S(u, np.maximum(v, 0)) + L.n(u, np.clip(v, .01, .99)) * lift[..., None], u, v
def pairs(L, i, n=4): f = i / n; return L.of_k(7.35 - 2.55 * f), L.of_k(12.65 + 2.55 * f)
def shoe(lod=1.0):
    """The left shoe's parts: name → mesh with part coordinates U."""
    L = Last(); M = {}; hi = lod > .7; n = 56 if hi else 32; nv = 9 if hi else 6; u = cols(L, n); P0, out, top, k, toe, heel, ank = L.frame(u); up = np.array([0, 1., 0]); v = np.linspace(0, 1, nv); R = np.stack([L.S(u, q) for q in v]); M['upper'] = grid(R, np.tile(u, (nv, 1)), np.tile(v[:, None], (1, n)))
    g = M['upper']; q = np.interp(np.mod(g['U'][:, 0], 1), L.u, L.k); q = np.where(q > 10, q - 20, q); q = q / np.where(q > 0, CUP_K[0], CUP_K[1]); deep = (g['U'][:, 1] < np.minimum(CUP(np.clip(q, -1, 1)) - .06, .60)) & (np.abs(q) < .84); F_, _, g['P'], g['U'], g['N'] = compact(g['F'][~deep[g['F']].all(1)], g['P'], g['U'], g['N']); g['F'] = F_      # what the heel cup hides is left out, or a coarse shoe's knit comes through it
    Tn = L.S(u, 1.0) - L.S(u, .97); Tn /= np.linalg.norm(Tn, axis=1, keepdims=True) + 1e-12; nn = L.n(u, .98); pad = (.0013 + .0040 * ank)[:, None]
    rim = [top, top + Tn * pad * .60 - nn * pad * .5, top + Tn * pad * .55 - nn * pad * 1.4, top - Tn * pad * .4 - nn * pad * 2.0, top - up * (.004 + .018 * ank)[:, None] - nn * pad * 1.6]; rim = [rim[i] for i in (0, 1, 3, 4)]; M['rim'] = grid(np.array(rim), np.tile(u, (len(rim), 1)), np.tile(np.linspace(0, 1, len(rim))[:, None], (1, n)))
    # the heel cup: a moulded shell standing 2.4 mm off the knit, two arms running forward to nothing
    a = np.r_[-1, -.97, np.linspace(-.9, .9, 19 if hi else 11), .97, 1]; T = [0, .16, .55, .85, .97, 1.0, 1.004] if hi else [0, .17, .6, .93, 1.0]; H = [-.0012, .0024, .0024, .0024, .0021, .0008, -.0010] if hi else [-.0012, .0032, .0034, .0030, -.0008]      # it starts under the sole's lip
    fade = smoothstep(1.0, .90, np.abs(a)); G = np.stack([shell(L, a, np.full(len(a), t), (h + .0010) * fade - .0010)[0] for t, h in zip(T, H)]); M['cup'] = grid(G, np.tile(a * .5 + .5, (len(T), 1)), np.tile(np.array(T)[:, None], (1, len(a))), close=False)
    # a pull loop on the heel, in the shoe's colour
    q = np.array([.72, .80, .90, .98]); H_ = L.S(np.zeros(4), q) + L.n(np.full(4, 1e-6), np.minimum(q, .97)) * np.array([.0022, .0040, .0044, .0050])[:, None]; t_ = L.S(np.zeros(1), 1.)[0]; from scipy.interpolate import CubicSpline
    C = np.concatenate([H_, t_ + np.array([[0, .0085, -.0035], [0, .0118, .0015], [0, .0070, .0062], [0, -.0040, .0078], [0, -.0120, .0070]])]); C[:, 0] = t_[0]; C = CubicSpline(np.arange(len(C)), C)(np.linspace(0, len(C) - 1, 15 if hi else 8)); M['loop'] = tube(C, np.full(len(C), .0058), 6 if hi else 4, np.array([0, .7, -.7]), .17)
    # the tongue: padded, lower than the free pair's, lined down its back
    m, w = max(6, int(9 * lod)), max(5, int(8 * lod)); t = np.linspace(0, 1, m); q = [0, .25, .5, .75, .92, 1]; C = np.stack([np.interp(t, [0, .5, 1], [.0785, .0815, .0840]), _along(t, q, [.0390, .0545, .0700, .0860, .0975, .1010]), _along(t, q, [.1185, .0940, .0745, .0600, .0528, .0512])], 1); hw = np.interp(t, [0, .15, .3, .6, .85, .95, 1], [.015, .020, .0245, .0265, .0250, .0215, .0165]); a = np.linspace(-1, 1, w)
    d = np.gradient(C, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); nr = np.cross(d, [1., 0, 0]); nr *= np.where(nr[:, 1:2] < 0, -1, 1); rows = [C[i] + np.outer(a * hw[i], [1, 0, 0]) - np.outer(np.abs(a) ** 2.2 * hw[i] * .60, nr[i]) - np.outer(np.abs(a) ** 3 * .0050 * max(0., t[i] - .5) * 2, d[i]) for i in range(m)]; th = .0055
    rows += [rows[-1] + d[-1] * .0025 - nr[-1] * th * .4, rows[-1] + d[-1] * .001 - nr[-1] * th, rows[-3] - nr[-1] * th * .8, rows[1] - nr[1] * th * .8]; M['tongue'] = grid(np.array(rows), np.tile(a[None] * .5 + .5, (len(rows), 1)), np.tile(np.r_[t, 1.02, 1.05, 1.08, 1.08][:, None], (1, w)), close=False); g = M['tongue']
    if (g['N'] * np.array([0, .6, .8])).sum(1).mean() < 0: g['F'] = g['F'][:, ::-1]; g['N'] = -g['N']
    # laces: a bar at the bottom, then crossed, and a small tied bow
    X = []; EYE = lambda q_: 1 - .0066 / (.030 + .030 * smoothstep(5.2, 3, np.minimum(L.at(q_, L.k), 20 - L.at(q_, L.k)))); sd = 4; ns = 7 if hi else 4; nt = 4
    def lace(ua, ub, h, side=0):
        A_, B_ = (L.S(q_, EYE(q_)) - L.n(q_, EYE(q_)) * .0012 for q_ in (ua, ub)); q = .5 - .5 * np.cos(np.linspace(0, math.pi, ns)); f = (A_[1] - .045) / .035; nrm = np.array([0, .78 - .22 * f, .62 + .20 * f]); nrm /= np.linalg.norm(nrm); wid = np.linalg.norm(A_ - B_); X.append(tube(A_ + (B_ - A_) * q[:, None] + nrm * ((h + .0034 + wid * .15) * (1 - np.abs(2 * q - 1) ** 2.6))[:, None], np.full(ns, .0043), sd, nrm, .26))
    a0, b0 = pairs(L, 0); lace(a0, b0, .0014)
    for i in range(nt): (a0, b0), (a1, b1) = pairs(L, i), pairs(L, i + 1); lace(a0, b1, .0010); lace(b0, a1, .0026)
    A_, B_ = (L.S(q, .93) for q in pairs(L, nt)); kn = (A_ + B_) / 2 + np.array([0, .0125, .0105]); nrm = np.array([0, .50, .87])
    for s in (-1, 1):
        q = np.linspace(0, 2 * math.pi, 11 if hi else 7); c = kn + np.stack([s * (.0135 * (1 - np.cos(q)) + .001), -.0085 * (1 - np.cos(q)) + .0052 * np.sin(q), .0050 * (1 - np.cos(q)) + .001 * np.sin(q)], 1); X.append(tube(c, np.full(len(c), .0025), sd, nrm, .42)); q = np.linspace(0, 1, 4 if hi else 3); c = kn + np.stack([s * (.004 + .013 * q), -.019 * q, .011 * q - .001 * q ** 2], 1); X.append(tube(c, np.full(len(c), .0025), sd, nrm, .42))
    X.append(tube(kn + np.outer(np.linspace(-1, 1, 4), [.0036, 0, 0]) + nrm * .001, np.array([.002, .0038, .0038, .002]), sd, nrm, .8)); M['laces'] = cat(X)
    # the sole: a lip over the knit, a foxing band, the deep carved wall, a thin outsole. Its rings run at their own share of the height
    o = np.stack([P0[:, 0], P0[:, 2]], 1); z = o[:, 1]; N = np.stack([out[:, 0], out[:, 2]], 1); yt, yb = edge_y(z), ground(z); h = yt - yb; arch = np.exp(-((z - .040) / .034) ** 2); fl = .0045 * heel + .0030 * smoothstep(.06, .11, z) * (1 - toe) - .0030 * arch; kick = .0060 * heel ** 2; band = fox(z) / h
    prof = [(-.0030, 0, 1.12), (.0008, 0, 1.12), (.0022, 0, 1.06), (.0026, 0, None), (.0014, .25, 'a'), (.0050, .85, 'b'), (.0062, 1, .52), (.0056, 1, .30), (.0044, .9, 'c'), (.0052, .9, 'd'), (.0044, .8, .035), (.0008, .6, 0)]; prof = [q for i, q in enumerate(prof) if i not in (1, 7)] if hi else [prof[i] for i in (0, 2, 3, 5, 7, 9, 11)]
    lvl = lambda c: {None: 1 - band, 'a': 1 - band - .055, 'b': 1 - band - .17, 'c': .0052 / h, 'd': .0040 / h}.get(c, None) if not isinstance(c, float) and c != 0 else np.full(n, c)
    ring = []; hs = []
    for a_, f_, c in prof: hh = lvl(c); hs.append(hh); off = a_ + fl * f_ + kick * np.interp(hh, [0, .30, .62, 1], [.35, 1, .55, 0]); ring.append(np.stack([o[:, 0] + N[:, 0] * off, yb + h * hh, z + N[:, 1] * off], 1))
    M['sole'] = grid(np.array(ring)[::-1], np.tile(u, (len(prof), 1)), np.array(hs)[::-1] / 1.12); M['sole']['h'] = None
    b_ = ring[-1]; c = np.array([.077, 0, .062]); G = [b_, c + (b_ - c) * [.6, 0, .72], c + (b_ - c) * [0, 0, .3]]
    for q in G[1:]: q[:, 1] = ground(q[:, 2]) + .0004
    G = grid(np.array(G), np.tile(u, (3, 1)), np.tile(np.array([0, .4, 1])[:, None], (1, n))); G['U'] = np.stack([(G['P'][:, 0] - .02) / .32, (G['P'][:, 2] + .095) / .32], 1); M['tread'] = G
    for n_, g in M.items():      # every part faces out
        if n_ in ('tongue', 'laces', 'loop'): continue
        ref = {'tread': np.tile([0, -1., 0], (len(g['P']), 1))}.get(n_, g['P'] - [.08, .03, .06])
        if n_ == 'rim': j = n + 1; q = (g['N'][:j] * L.n(np.append(u, u[0] + 1), np.full(j, .98))).sum(1).mean()
        elif n_ == 'cup': q = (g['N'] * shell(L, g['U'][:, 0] * 2 - 1, g['U'][:, 1], np.full(len(g['P']), 1.))[0] - g['N'] * shell(L, g['U'][:, 0] * 2 - 1, g['U'][:, 1], np.zeros(len(g['P'])))[0]).sum(1).mean()
        else: q = (g['N'] * ref).sum(1).mean()
        if q < 0: g['F'] = g['F'][:, ::-1]; g['N'] = -g['N']
    return M
def _along(t, q, y): from scipy.interpolate import PchipInterpolator; return PchipInterpolator(q, y)(t)
def fox(z): return np.interp(z, [-.075, -.03, .04, .12, .20], [.0100, .0080, .0055, .0055, .0065])      # the white band's height under the lip
SLOT = dict(upper=(.005, .005, .99, .300), rim=(.005, .315, .99, .035), sole=(.005, .362, .99, .190), cup=(.005, .565, .60, .165), sock=(.005, .745, .42, .130), tongue=(.435, .745, .165, .250), tread=(.625, .565, .37, .37), laces=(.005, .885, .42, .110), loop=(.625, .950, .37, .045))
ZONES = [{'part': 'shoes', 'rect': [0, .356, 1, .5585], 'sat': 'trim'}, {'part': 'shoes', 'rect': [0, .5585, .61, .7375], 'sat': 'trim'}, {'part': 'shoes', 'rect': [.612, .5585, 1, 1], 'sat': 'trim'}]      # what takes the player's colour: sole, heel cup, tread and loop. All else stays as painted, so the pair reads as itself in any colour
def uv_of(name, U):
    x, y, w, h = SLOT[name]; u, v = U[:, 0].copy(), U[:, 1].copy()
    if name == 'sock': v = (v - _SOCK0) / (CUFF + .006 - _SOCK0)
    if name == 'tongue': v = v / 1.08
    if name == 'laces': u, v = v / .115, u
    if name == 'loop': u, v = v / .075, u
    return np.stack([x + np.clip(u, 0, 1) * w, y + (1 - np.clip(v, 0, 1)) * h], 1)
_SOCK0 = .058
class Leg(Skin):
    def __init__(s, b): super().__init__(b); w = b['weld']; P = np.zeros((w.max() + 1, 3)); P[w] = b['p']; F = w[b['idx']]; P, F = subdivide(P, F)[:2]; s.F = subdivide(P, F)[1]
def mirrored(k): m = Mirrored(k); m.F = k.F; return m
def section(sk, y):
    """Where the left leg's skin crosses a height."""
    q = sk.P[sk.F]; q = q[(q[..., 0].min(1) > 0) & (q[..., 1].min(1) < y) & (q[..., 1].max(1) > y)]; o = []
    for a, b in ((0, 1), (1, 2), (2, 0)): h, g = q[:, a, 1] - y, q[:, b, 1] - y; m = h * g < 0; t = (h[m] / (h[m] - g[m]))[:, None]; o.append(q[m, a] * (1 - t) + q[m, b] * t)
    return np.concatenate(o)
def held(rr, th, a, r, room):
    """Let a ring out until the straight lines between its points clear the skin."""
    n = len(th); rr = rr.copy(); st = 2 * math.pi / n; i = (np.floor(np.mod(a, 2 * math.pi) / st).astype(int)) % n; j = (i + 1) % n; f = np.mod(a, 2 * math.pi) - i * st
    for _ in range(6):
        A_, B_ = rr[i], rr[j]; line = A_ * B_ * math.sin(st) / (A_ * np.sin(f) + B_ * np.sin(st - f)); k = np.maximum(1, (r + room) / line); g = np.ones(n); np.maximum.at(g, i, k); np.maximum.at(g, j, k); rr *= g
    return rr
def sock(sk, lod=1.0):
    """A short sock: a ribbed cuff just above the ankle bone, its lower end inside the shoe."""
    n = 24 if lod > .7 else 16; ys = np.array([_SOCK0, .067, .080, .090, .100, CUFF] if lod > .7 else [_SOCK0, .068, .081, CUFF]); th = np.arange(n) / n * 2 * math.pi; rows = []
    for y in ys:
        s = section(sk, y); c = np.array([(s[:, 0].min() + s[:, 0].max()) / 2, y, min((s[:, 2].min() + s[:, 2].max()) / 2, .002)]); a = np.arctan2(s[:, 0] - c[0], s[:, 2] - c[2]); r = np.hypot(s[:, 0] - c[0], s[:, 2] - c[2]); g = np.abs((a[None] - th[:, None] + math.pi) % (2 * math.pi) - math.pi); w = np.exp(-(g / .11) ** 2) + 1e-12; rr = (w * r).sum(1) / w.sum(1); rr = np.maximum(rr, np.where(g < .13, r[None], 0).max(1)); rr = (np.roll(rr, 1) + 2 * rr + np.roll(rr, -1)) / 4 + (.0022 if lod > .7 else .0032) - .0080 * smoothstep(.075, .061, y); rr = held(rr, th, a, r, .0014) if y > .074 else rr; rows.append(np.stack([c[0] + np.sin(th) * rr, np.full(n, y), c[2] + np.cos(th) * rr], 1))
    top = rows[-1]; c = top.mean(0); d = (top - c) / np.linalg.norm(top - c, axis=1, keepdims=True); rows += [top + [0, .0018, 0] - d * .0006, top + [0, .0016, 0] - d * .0018, sk.on(top - [0, .003, 0], .0015)[0]]; yy = np.r_[ys, CUFF + .002, CUFF + .003, CUFF + .006]
    g = grid(np.array(rows), np.tile(th / (2 * math.pi), (len(rows), 1)), np.tile(yy[:, None], (1, n))); q = g['P'] - np.array([.085, 0, 0]); q[:, 1] = 0
    if (g['N'] * q).sum(1).mean() < 0: g['F'] = g['F'][:, ::-1]; g['N'] = -g['N']
    d, i = sk.t.query(g['P'], k=5); k = 1 / (d + 1e-3) ** 2; k /= k.sum(1, keepdims=True); g['W'] = np.einsum('nk,nkd->nd', k, sk.W[i]); return g
FLOOR, KNEEL = -.010, .10
def stood(p, n):
    """The pair set on the court. The game keeps a finished body's root on the floor (the 1 on 1 puts it back there after the spawn's snap), so a sole modelled at
    -.028, as the free pair's is, stands inside the court and is never seen. Everything under KNEEL is pressed together so the sole ends at FLOOR, just under the bare foot."""
    k = (KNEEL - FLOOR) / (KNEEL + .028); lo = p[:, 1] < KNEEL; p, n = p.copy(), n.copy(); p[lo, 1] = KNEEL - (KNEEL - p[lo, 1]) * k; n[lo, 1] /= k; return p, n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
def weights(P):
    """The shoe bends at the ball of the foot with the toes, and nowhere else: a low collar has no shin to follow."""
    W = np.zeros((len(P), 22)); f = smoothstep(.095, .140, P[:, 2]) * smoothstep(.075, .045, P[:, 1]); W[:, B['LeftToeBase']] = f; W[:, B['LeftFoot']] = 1 - f; return W
def pair(sk, lod=1.0):
    """Both shoes and socks as one mesh. The right one is the left in a mirror; the sock is measured on its own leg."""
    M = shoe(lod); M['sock'] = sock(sk, lod); s2 = sock(mirrored(sk), lod); out = []; right = []
    for name, g in M.items():
        W = g.get('W'); W = weights(g['P']) if W is None else W; q = dict(p=g['P'], n=g['N'], uv=uv_of(name, g['U']), idx=g['F'], W=W); out.append(q); r = {k: v.copy() for k, v in (q if name != 'sock' else dict(p=s2['P'], n=s2['N'], uv=q['uv'], idx=s2['F'], W=s2['W'])).items()}
        if name in ('tongue', 'cup'): r['uv'][:, 0] = 2 * SLOT[name][0] + SLOT[name][2] - r['uv'][:, 0]      # the lettering reads the right way on both feet
        right.append(r)
    L, R = join(out), join(right); R['p'][:, 0] *= -1; R['n'][:, 0] *= -1; R['idx'] = R['idx'][:, ::-1]; R['W'] = R['W'][:, SWAP]; J_ = join([L, R]); J_['p'], J_['n'] = stood(J_['p'], J_['n']); return J_
def ankle(b, phone):
    """The skin a tall sock hid, from inside the short one up to where the body's own begins: the body's own faces there, on its own chart, cut and rounded as build.py cuts them, so the two meet.
    A little of it runs on under the body's skin: a phone's body is coarser, and its edge does not lie on this one."""
    P, F, W = b['p'], b['idx'], b['W']; weld = weld_ids(P); N = vnormals(P, F, weld); cf, cuv = chart.read(b); Fs, uv, at = chart.split(F[cf], cuv); y = P[at][:, 1]; low = (y[Fs] < .200).all(1); near = (y[Fs].max(1) > CUFF - .030) & (y[Fs].min(1) < .200); own = low & near; lap = ~low & near
    q = P[at]; e = np.max([np.linalg.norm(q[Fs[:, i]] - q[Fs[:, (i + 1) % 3]], axis=1) for i in range(3)], 0) > .0135; see = own | lap; p, f, (n, u, w) = refine(q, Fs[see], N[at], [N[at], uv, W[at]], e[see] if not phone else np.zeros(see.sum(), bool)); n = n / np.linalg.norm(n, axis=1, keepdims=True)
    f = f[p[f][..., 1].max(1) > CUFF - .020]; p = p - n * (.0006 * smoothstep(.1995, .2005, p[:, 1]) + .0070 * smoothstep(CUFF - .004, CUFF - .022, p[:, 1]))[:, None];      # under the sock it goes in, out of the cloth's way
    f, _, p, n, u, w = compact(f, p, n, u, w); w = w / w.sum(1, keepdims=True); return dict(p=p, n=n, uv=u, idx=f, W=w)

def shoe_maps(size, sk, mirror=True):
    """Two knits, a fused toe guard and eyestay, a carved sole, ribs: painted on the parts' own coordinates of a fine shoe."""
    M = shoe(2.0); M['sock'] = sock(sk, 2.0); base = np.full((size, size, 3), .5); nrm = np.zeros((size, size, 3)); nrm[..., 2] = 1; orm = np.ones((size, size, 3)); orm[..., 1] = .7; orm[..., 2] = 0; hit = np.zeros((size, size), bool); tau = 2 * math.pi
    DARK = INK * 1.0; FILM = INK * .55; FLECK = np.array([.060, .066, .080]); GREY = np.array([.42, .43, .45])
    for name, g in M.items():
        if name in ('laces', 'loop'):
            x, y, w, h = [int(round(q * size)) for q in SLOT[name]]; yy, xx = np.mgrid[y:y + h, x:x + w]; L_ = .115 if name == 'laces' else .075; a = (xx - x) * (L_ / w); c = (yy - y) / h * tau; wv = np.sin(a * tau / .0021 + c * 2) * np.sin(a * tau / .0021 - c * 2); edge = np.cos(c * 2); C_ = WHITE * .98 if name == 'laces' else KEY; base[yy, xx] = C_[None, None] * (1 + .09 * wv + .05 * edge)[..., None]; nrm[yy, xx] = height_to_n(wv * 1.7e-4, L_ / w); orm[yy, xx, 1] = .82; hit[yy, xx] = True; continue
        uv = uv_of(name, g['U']); tr, bc = raster(uv, g['F'], size); m = tr >= 0; U = lerp(g['U'], g['F'], tr, bc)[m]; P = lerp(g['P'], g['F'], tr, bc)[m]; u, v = U.T; n = len(u); col = np.tile(WHITE, (n, 1)); ro = np.full(n, .55); h = np.zeros(n); ao = np.ones(n); x_, y, z = P.T; fr = fbm(P, 220, 5, 3) - .5
        X = np.full((size, size, 3), np.nan); X[m] = P; dx = np.linalg.norm(np.diff(X, axis=1, append=np.nan), axis=2); dy = np.linalg.norm(np.diff(X, axis=0, append=np.nan), axis=2)
        aa = lambda d, s=.0004: np.clip(d / s + .5, 0, 1); mix = lambda c, k_: col * (1 - k_[:, None]) + c * k_[:, None]
        if name == 'upper':
            k = u * 20; s = np.minimum(k, 20 - k); H = y - edge_y(z)
            # engineered knit: fine ribs that run up from the arch and swing forward to the toe, tight at the heel, opening over the toes
            run = (z + .55 * y + .012 * np.sin((y - .01) * 60)) / .0034; rib = np.cos(tau * run); st = np.cos(tau * (y * .8 + np.abs(x_ - .077) * .6) / .0030 + math.pi * np.floor(run)); vamp = smoothstep(.105, .135, z) * smoothstep(.030, .024, np.abs(x_ - .077)); knit = (.5 + .5 * rib) * (.6 + .4 * st); h += .00042 * knit; col = np.tile(DARK, (n, 1)) + (FLECK - DARK) * (np.clip(knit, 0, 1) ** 3 * (.30 + .45 * smoothstep(.020, .055, H) * smoothstep(-.03, .03, z)))[:, None]; ro[:] = .86
            gx, gz = (x_ - .077) / .0062, (z - .12) / .0054; gx = gx + .5 * (np.floor(gz) % 2); dd = np.hypot((gx - np.floor(gx) - .5) * .0062, (gz - np.floor(gz) - .5) * .0054); hole = np.exp(-(dd / .0011) ** 4) * vamp * (H > .012); h -= hole * .0010; col = col * (1 - .75 * hole)[:, None]; ao = 1 - .5 * hole
            def film(d, c, rough, lift=.0008):
                nonlocal col, ro, h, ao
                k_ = aa(d); h = h * (1 - k_) + lift * smoothstep(-.0003, .0009, d); col = mix(c, k_); ro = ro * (1 - k_) + rough * k_; ao = ao * (1 - k_) + k_; col = col * (1 - .4 * np.exp(-((d + .0003) / .0006) ** 2))[:, None]; edge = np.exp(-((d - .0012) / .0006) ** 2); col = col + (edge * .018)[:, None]
            toe = .0125 + .0085 * smoothstep(.135, .195, z) - H; film(np.minimum(toe, (z - .070) * .5), FILM, .36)
            top_d = (1 - v) * (.030 + .030 * smoothstep(5.2, 3, s)); stay = np.where(s > 4.45, .0125 - top_d, -.01); film(stay, FILM * 1.3, .42)
            for i in range(5):
                f = i / 4
                for q_ in (7.35 - 2.55 * f, 12.65 + 2.55 * f): de = np.hypot((k - q_) * .0165, top_d - .0066); r_ = aa(.00075 - np.abs(de - .0024), .0005); h += r_ * .0006; col = mix(GREY, r_ * .85); ro = ro * (1 - r_) + .35 * r_; ho = aa(.0018 - de); col = mix(INK * .3, ho); h -= ho * .0014
            # the mark: six dots that grow as they climb to the collar, silver, on the outer side only
            for i in range(6): f = i / 5; zc, yc, rr = .078 - .098 * f, .0135 + .0300 * f ** 1.25 + .004 * math.sin(math.pi * f), .0014 + .0031 * f; d = np.where(k < 10, rr - np.hypot(z - zc, (y - yc) * 1.05), -.01); k_ = aa(d); col = mix(GREY * 1.35, k_); ro = ro * (1 - k_) + .30 * k_; h = h * (1 - k_) + .0006 * smoothstep(-.0002, .0006, d)
            ao = ao * (1 - .5 * np.exp(-np.maximum(0, H) / .0035)); h += fr * 1.0e-4
        elif name == 'sole':
            hh = v * 1.12; col = np.tile(WHITE, (n, 1)); ro[:] = .58; q = u * 20; toe = np.exp(-((q - 10) / 3.4) ** 2)
            out_ = aa((.150 - hh) * .036); groove = np.exp(-((hh - .150) / .022) ** 2); h -= groove * .0012; ao *= 1 - .45 * groove; col = mix(INK * 1.3, out_); ro = ro * (1 - out_) + .78 * out_; h += out_ * .0007 * np.sin(tau * u * .66 / .0060)
            # carved: long waves that run the length of the wall, deep at the heel, gone at the ball of the foot; a fine stipple in front
            deep = smoothstep(.075, -.01, z); wave = hh + .070 * np.sin(z * 62 + .7) * deep; fl = sum(np.exp(-((wave - c) / .030) ** 2) for c in (.36, .55, .74)) * (.25 + .75 * deep) * smoothstep(.145, .085, z); h -= .0019 * fl; ao *= 1 - .38 * fl; tex_ = np.sin(tau * (z + y) / .0024) * np.sin(tau * (z - y) / .0024); h += .00022 * tex_ * smoothstep(.09, .13, z) * smoothstep(.24, .30, hh) * smoothstep(.80, .72, hh)
            seam = np.exp(-((hh - .955) / .020) ** 2); h -= .0007 * seam; ao *= 1 - .3 * seam; ao *= .70 + .30 * smoothstep(0, .30, hh); col = col * (1 + .04 * fr - .16 * fl - .10 * seam)[:, None]; h += fr * 1.4e-4
        elif name == 'tread': w_ = np.abs(np.mod(z / .010 + np.abs(np.mod(x_ / .026, 1) - .5) * 1.5, 1) - .5); g_ = smoothstep(.13, .21, w_); col = np.tile(INK * 1.3, (n, 1)) * (.5 + .5 * g_)[:, None]; mid_ = aa(.0165 - np.hypot(x_ - .078, (z - .040) * .42)); col = mix(WHITE * .95, mid_); h += g_ * .0018 * (1 - mid_); ro[:] = .75; ao = .5 + .5 * np.maximum(g_, mid_)
        elif name == 'cup':
            a = np.abs(u - .5) * 2; col = np.tile(WHITE, (n, 1)); ro[:] = .40; up = v; rl = np.exp(-((up - .80) / .035) ** 2) * smoothstep(.95, .75, a); h -= .0008 * rl; r2 = np.exp(-((up - .30) / .05) ** 2) * smoothstep(.85, .55, a) * smoothstep(.16, .30, a); h -= .0008 * r2; q = stamp((u - .5) * .205, y - .0385, 'FEL', 0, 0, .0125, size * .60 / .205, not mirror); col = mix(INK, q); h += .0004 * q; ao = (.70 + .30 * smoothstep(0, .18, up)) * (1 - .3 * np.maximum(rl, r2)); h += fr * .8e-4
        elif name == 'rim': s = np.minimum(u, 1 - u) * 20; c_ = smoothstep(5.0, 4.4, s); col = np.tile(DARK * 1.5, (n, 1)); ro = .88 * c_ + .5 * (1 - c_); q = .0026; e = np.sin(tau * z / q) * np.sin(tau * y / q); h += c_ * 2.2e-4 * e; col = col * (1 + .25 * e * c_)[:, None]; ao = 1 - .65 * smoothstep(.35, 1, v)
        elif name == 'tongue':
            col = np.tile(DARK * 1.2, (n, 1)); ro[:] = .86; q = .0030; e = np.sin(tau * x_ / q) * np.sin(tau * v * .095 / q); h += e * 2.6e-4; col = col * (1 + .25 * e)[:, None]; e2 = np.minimum(u, 1 - u) * .045; h -= .0008 * np.exp(-((e2 - .005) / .0008) ** 2); lab = np.minimum(.0120 - np.abs(u - .5) * .043, .0062 - np.abs(v - .900) * .095); k_ = aa(lab); col = mix(WHITE, k_); ro = ro * (1 - k_) + .5 * k_; h = h * (1 - k_) + .0008 * smoothstep(-.0002, .0007, lab); t = stamp((u - .5) * .043, (v - .900) * .095, 'FEL', 0, 0, .0068, size * .165 / .043, mirror); col = mix(INK, t); ao = .45 + .55 * smoothstep(.45, .85, v)
        elif name == 'sock': rb = np.cos(tau * u * 56); h += rb * .00045; col = np.tile(WHITE, (n, 1)) * (1 + .05 * rb)[:, None]; ro[:] = .92; h += 1.0e-4 * np.sin(tau * v / .0016); b1 = aa(.0014 - np.abs(v - .1005)); col = mix(INK * 1.3, b1); h += .0004 * fr; ao = .45 + .55 * smoothstep(.070, .092, y)
        Hh = np.zeros((size, size)); Hh[m] = h; Hh = dilate(Hh, m); gy, gx = np.gradient(Hh); med = lambda d: np.where(np.isfinite(d) & (d > 0), d, np.nan)
        sx, sy = np.nanmedian(med(dx)), np.nanmedian(med(dy)); det = np.stack([-gx / sx, gy / sy, np.ones_like(Hh)], -1); det /= np.linalg.norm(det, axis=2, keepdims=True); nrm[m] = det[m]; base[m] = np.clip(col, 0, 1); orm[m] = np.stack([ao, np.clip(ro, .25, 1), 0 * ao], 1); hit |= m
    base, nrm, orm = (dilate(q, hit, 6) for q in (base, nrm, orm)); by = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); return dict(base=by(srgb(base)), normal=by(encode_n(nrm)), orm=by(orm))
def main():
    z = np.load(opt('--body')); b = dict(p=z['p'], W=z['W'], idx=z['idx'], weld=weld_ids(z['p'])); sk = Leg(b); out = opt('--out'); os.makedirs(out, exist_ok=True); size = int(opt('--size', 1024)); mp = shoe_maps(size, sk); rig = Rig(Glb(opt('--rig')).prim('Body')['ibm'])
    note = {'felDress': {'keys': {'main': WHITE.tolist(), 'panel': (INK * 1.3).round(4).tolist(), 'trim': KEY.tolist()}, 'zones': ZONES}}
    M = [{'name': f'shoes.{ITEM}', 'pbrMetallicRoughness': {'baseColorTexture': '@shoe', 'metallicRoughnessTexture': '@shoe_orm', 'roughnessFactor': 1, 'metallicFactor': 0}, 'normalTexture': '@shoe_n', 'occlusionTexture': '@shoe_orm', 'extras': note}, {'name': 'skin.ankle', 'pbrMetallicRoughness': {'roughnessFactor': .6, 'metallicFactor': 0}}]
    for tag, lod in (('', 1.0), ('.phone', .5)):
        a = ankle(b, bool(tag)); a['uv'] = a['uv'] * .5 + [.5, 0] if tag else a['uv']      # a phone's skin map holds the body's chart in its upper right quarter (build.py BP)
        p = pair(sk, lod); path = f'{out}/{ITEM}{tag}.glb'; n = write_glb(path, [dict(name=f'Kit_shoes_{ITEM}', **p, mat=M[0]['name']), dict(name=f'Skin_ankle_{ITEM}', **a, mat='skin.ankle')], M, {'shoe': mp['base'], 'shoe_n': mp['normal'], 'shoe_orm': np.asarray(Image.fromarray(mp['orm']).resize((size // 2, size // 2), Image.LANCZOS))}, rig, quality={'shoe': 90, 'shoe_n': 90, 'shoe_orm': 80} if not tag else dict.fromkeys(('shoe', 'shoe_n', 'shoe_orm'), 100)); print(path, 'triangles', len(p['idx']), '+', len(a['idx']), 'skin; points', len(p['p']), len(a['p']), 'lowest', p['p'][:, 1].min().round(4), os.path.getsize(path) // 1024, 'KB')
if __name__ == '__main__': main()
