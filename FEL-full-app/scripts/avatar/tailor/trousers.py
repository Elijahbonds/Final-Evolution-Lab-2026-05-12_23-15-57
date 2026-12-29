# trousers.py: the Closet's long trousers on the finished bodies (lane/closet-clothes), made with the tailor: a straight athletic leg in a firm cotton twill, close at
# the seat and thigh, a little room at the knee, falling on the shoe. The leg is cut down to the shin on the body and drawn on straight below it, the way a
# leg is drafted, and draped over the shoe itself: the hem breaks on the instep and hangs clear of the heel.
#   <blender python> -P scripts/avatar/tailor/trousers.py --who hero_one [--h .0095]      → ~/fel-tailor/<who>.trousers.sim      (about four minutes)
from hoodie import *
from scipy.spatial import ConvexHull
SHIN = .205      # below this height (metres, as it stands) the leg is no longer cut on the body but drawn on
GIRTH = pch([.20, .30, .40, .49, .58, .68, .78, .86], [.374, .382, .402, .440, .495, .555, .600, .640])      # how wide the leg is round (metres), where the body leaves room for it
EASE_T = pch([.20, .40, .49, .60, .72, .82, .90, 1.04], [.090, .030, .052, .042, .040, .040, .030, .012])      # and how much wider than the leg inside it at least
HEM_T = dict(at=.050, rise=.16)      # the hem's height at the leg's middle line, and how much higher at the front than behind (per metre)
BACK_RISE = .012      # how much higher the waistband stands at the back
def leg_rings(P, ys, half=.006):
    """Round the leg at each height: its girth and its middle."""
    out = []
    for y in ys: q = P[np.abs(P[:, 1] - y) < half][:, [0, 2]]; h = ConvexHull(q); v = q[h.vertices]; out.append((h.area, *(v.min(0) + v.max(0)) / 2))
    return np.array(out).T
def leg_field(d, bodies=os.path.expanduser('~/fel-bodies')):
    """The body's distance field down to the floor (the tailor's own stops above the knee), kept beside the body, outside the repo."""
    f = f'{bodies}/{d.name}.legs.npz'
    if os.path.exists(f): z = np.load(f); o = Field.__new__(Field); o.d, o.lo, o.h, o.n = z['d'].astype(float), z['lo'], float(z['h']), z['n']; return o
    o = Field(d.S, d.F, (-.32, -.03, -.24), (.32, 1.14, .30), h=.0055); np.savez_compressed(f, d=o.d.astype(np.float32), lo=o.lo, h=o.h, n=o.n); return o
def cut_trousers(d):
    keep = lambda P: (P[:, 1] > .10) & (P[:, 1] < 1.09) & (np.abs(P[:, 0]) < .27); fl = leg_field(d); F, X = d.surface(keep, lambda p: curve(p[:, 1], [.20, .50, .84, .93, 1.04], [.004, .006, .008, .006, .005]), it=40, field=fl)
    ys = np.arange(SHIN, .80, .02); arm = X[:, 6:28][:, [B[s + b] for s in ('Left', 'Right') for b in ('Arm', 'ForeArm', 'Hand')]].sum(1); R = [leg_rings(X[(X[:, 0] * k > .002) & (arm < .3), :3], ys) for k in (1, -1)]      # the leg's own girth and middle line
    for k, (g_, cx, cz) in zip((1, -1), R):
        m = np.flatnonzero((X[:, 3] * k > 0) & (X[:, 1] < .82)); y = X[m, 1]; w = np.maximum(GIRTH(np.clip(y, .20, .86)), np.interp(y, ys, gaussian_filter1d(g_, 1.2, mode='nearest')) + EASE_T(np.clip(y, .20, 1.04))); c = np.stack([np.interp(y, ys, gaussian_filter1d(cx, 2, mode='nearest')), np.interp(y, ys, gaussian_filter1d(cz, 2, mode='nearest'))], 1); v = X[m][:, [0, 2]] - c; own = np.interp(y, ys, gaussian_filter1d(g_, 1.2, mode='nearest')); r = np.linalg.norm(v, axis=1, keepdims=True)
        out = ((w - own) / (2 * math.pi))[:, None] * smoothstep(.82, .66, y)[:, None] * np.maximum(smoothstep(.004, .055, X[m, 0] * k), smoothstep(.66, .56, y))[:, None]; low = smoothstep(.34, .22, y)[:, None]; r2 = (r + out) * (1 - low) + (w / (2 * math.pi))[:, None] * (.55 + .45 * (r + out) / (w / (2 * math.pi))[:, None]) * low; X[m[:, None], [0, 2]] = c + v / np.maximum(r, 1e-6) * r2; X[m, 0] = np.where((X[m, 0] * k < .003) & (y < .72), .003 * k, X[m, 0])      # wider all round by the ease; down the shin the shape turns towards a round tube
    top = np.abs(X[:, 4] - BELT_TOP) < .008; y0, z0 = np.median(X[top, 1]), (X[top, 2].min() + X[top, 2].max()) / 2; level = BELT_TOP + X[:, 1] - y0 - BACK_RISE * smoothstep(-.02, .09, z0 - X[:, 2]); k = smoothstep(.92, .985, X[:, 4]); X[:, 4] += (level - X[:, 4]) * k      # the waist runs level round this body, a little higher behind: the reference body's height dips into a V at the spine
    F, X, _ = clip(F, X, BELT_TOP - X[:, 4]); F, X, _ = clip(F, X, X[:, 1] - SHIN); F, X = biggest(F, X); add, rows = [], int(round((SHIN - .004) / .009)); n0 = len(X); off = n0; Fs = [F]
    for L in boundary_loop(F):      # the leg drawn on from the shin: straight down, leaning forward to the shoe
        if X[L, 1].mean() > .4: continue
        L = np.array(L); ring = X[L]; prev = L
        for r in range(1, rows + 1): q = ring.copy(); t = r / rows; q[:, 1] = SHIN - t * (SHIN - .004); q[:, 4] = ring[:, 4] - t * (SHIN - .004); q[:, 2] += .010 * t; now = off + np.arange(len(L)); off += len(L); add.append(q); a, b, c, e = prev, np.roll(prev, -1), np.roll(now, -1), now; Fs += [np.stack([b, a, e], 1), np.stack([b, e, c], 1)]; prev = now
    F, X = np.concatenate(Fs), np.r_[X, np.concatenate(add)]; half = np.zeros(len(X))
    for lo in (X[:, 3] > 0, X[:, 3] <= 0): h = np.arange(X[lo, 1].min(), X[lo, 1].max(), .02); near = [X[lo & (np.abs(X[:, 1] - q) < .015), 2] for q in h]; half[lo] = X[lo, 2] - np.interp(X[lo, 1], h, gaussian_filter1d([(q.min() + q.max()) / 2 for q in near], 1.5, mode='nearest'))
    lev = X[:, 1] - HEM_T['at'] - HEM_T['rise'] * half; F, X, _ = clip(F, np.c_[X, half, lev], lev); A = adjacency(F, len(X)); side = smooth((X[:, 5] - SEAM_Z(X[:, 4]))[:, None], A, 45); k = smoothstep(.34, .52, X[:, 4:5]); side = side * k + smooth(X[:, -2:-1], A, 3) * (1 - k); X = np.c_[X, smooth(X[:, :1], A, 20), side]; panels = []
    for sx, sn in ((1, 'L'), (-1, 'R')):
        f0, x0, _ = clip(F, X, sx * X[:, -2])
        for sgn, nm in ((1, 'front'), (-1, 'back')):
            f, x, _ = clip(f0, x0, sgn * x0[:, -1]); f, x = biggest(f, x); q = x[:, 3:6]; p = Panel(f'{nm}_{sn}', f, x, {'waist': q[:, 1] - BELT_TOP, 'hem': x[:, -3], 'centre': x[:, -2], 'seam': x[:, -1]}, ('waist', 'hem', 'centre', 'seam')); p.kind = 'leg'; panels.append(p)
    return panels
SEAT = ([.58, .70, .84, .95, 1.03], [0, .035, .040, .025, 0])      # the last of the ease, drawn on the flat piece: at the top of the thigh and the seat the two legs leave no room for it on the body
def draft(p): uncurl(p); c = np.average(p.U[:, 0]); k = 1 + np.interp(p.X[:, 4], *SEAT); p.U0 = p.U.copy(); p.U = np.stack([c + (p.U[:, 0] - c) * k, p.U[:, 1]], 1); p.tree = None; true_edges(p, ('waist', 'hem'))
class Shoes:
    """The shoe as something the leg falls on: a smooth last round the collar and the instep, not every lace. Laid round all the shoes that are worn with it."""
    def __init__(s, d, prims):
        P = np.concatenate([q['p'] for q in prims]); W = np.concatenate([dense_w(q['j'], q['w']) for q in prims]); s.rig = d.b['rig']; ys = np.arange(-.02, .117, .006); th = np.linspace(0, 2 * math.pi, 65)[:-1]; Vs, Fs, off = [], [], 0
        for k in (1, -1):
            c = np.array([.083 * k, -.004]); rows = []
            for y in ys:
                q = P[(P[:, 0] * k > 0) & (np.abs(P[:, 1] - y) < .006)][:, [0, 2]] - c; v = q[ConvexHull(q).vertices]; a, b = v, np.roll(v, -1, 0); dv = np.stack([np.cos(th), np.sin(th)], 1); e = b - a; den = dv[:, None, 0] * e[None, :, 1] - dv[:, None, 1] * e[None, :, 0]; t = (a[None, :, 0] * e[None, :, 1] - a[None, :, 1] * e[None, :, 0]) / np.where(np.abs(den) < 1e-12, 1e-12, den); u = (a[None, :, 0] * dv[:, None, 1] - a[None, :, 1] * dv[:, None, 0]) / np.where(np.abs(den) < 1e-12, 1e-12, den); rows.append(np.where((t > 0) & (u >= -1e-6) & (u <= 1 + 1e-6), t, 0).max(1))
            r = np.minimum.accumulate(np.array(rows), 0); r = np.stack([gaussian_filter1d(r[:, i], 1.0, mode='nearest') for i in range(64)], 1); r = gaussian_filter1d(r, 1.5, axis=1, mode='wrap'); V = np.stack([c[0] + r * np.cos(th), np.repeat(ys[:, None], 64, 1), c[1] + r * np.sin(th)], -1).reshape(-1, 3); i = np.arange(len(ys) * 64).reshape(-1, 64); a, b, cc, e = i[:-1], np.roll(i, -1, 1)[:-1], np.roll(i, -1, 1)[1:], i[1:]; Fs.append(np.concatenate([np.stack([a, cc, b], -1).reshape(-1, 3), np.stack([a, e, cc], -1).reshape(-1, 3)]) + off); Vs.append(V); off += len(V)
        s.P, s.F = np.concatenate(Vs), np.concatenate(Fs); N = vnormals(s.P, s.F); c = np.where(s.P[:, :1] > 0, 1, -1) * [[.083, 0, 0]]; s.F = s.F if ((s.P - c) * N * [1, 0, 1]).sum() > 0 else s.F[:, ::-1]
        dd, i = cKDTree(P).query(s.P, k=8); q = np.exp(-(dd / .01) ** 2) + 1e-9; s.W = np.einsum('nk,nkb->nb', q / q.sum(1, keepdims=True), W[i]); s.W = dense_w(*top4(s.W))
    def at(s, L, key=None): p = skin(s.P, s.W, posed(s.rig, L)); return p, vnormals(p, s.F)
def run_trousers(d, ps, h, under, poses=None, settle=60):
    g = sew(ps, h); X = g['X']; y = X[:, 4]; band = np.minimum(edge_dist(g, ('waist',)) / .036, edge_dist(g, ('hem',)) / .028); g['stiff'] = 1 + 3 * smoothstep(1.05, .85, band); v = np.flatnonzero(y > BELT_LOW); tie = dict(v=v, k=np.full(len(v), .5), off=np.full(len(v), .0045))
    tight = lambda g, E: np.where((y[E[:, 0]] > BELT_LOW) & (y[E[:, 1]] > BELT_LOW), .96, 1.); c = Cloth(d, g, Skin(d, lambda d: use_legs(d, .03)), under=under, sewn=tie, tight=tight, gap=.0040, over=.0035, bend=2.6e-3, thick=.0048); K = key_poses(); idle = K['idle']; out = {}
    c.go([STAND] * settle + path_to(STAND, idle, 40, 50), 'settle', wind=stir_wind(X[:, :3])); out['idle'] = c.P.copy(); P0, V0 = c.P.copy(), c.V.copy()
    for k in [k for k in K if k != 'idle'] if poses is None else poses: c.P, c.V = P0.copy(), V0 * 0; out[k] = c.go(path_to(idle, K[k]), k)
    g['poses'] = out; g['kind'] = 'joggers'; g['who'] = d.name; return g      # (the tailor's name for a long leg: it turns with the limb inside it)
def shoes_of(d, who, more=()): return Shoes(d, [Glb(FILE(who)).prim(f'Kit_shoes_{who}')] + [Glb(f).prim(n) for f, n in more])
LOW_TOP = os.path.expanduser('~/fel-tailor/shoes_evo.glb')      # the Evolution Low-Top (lane/outfits), when it is there: the hem is made to clear both shoes
def worn_shoes(d, who): return shoes_of(d, who, [(LOW_TOP, 'Kit_shoes_shoes_evo')] if os.path.exists(LOW_TOP) else [])
if __name__ == '__main__':
    who = opt('--who'); h = float(opt('--h', .0095)); work = opt('--work', os.path.expanduser('~/fel-tailor')); t0 = time.time(); d = wearer(who); ps = cut_trousers(d)
    [draft(p) for p in ps]
    g = run_trousers(d, ps, h, worn_shoes(d, who), None if '--poses' not in A_ else opt('--poses').split(',')); pickle.dump(g, open(opt('--keep', f'{work}/{who}.trousers.sim'), 'wb'), -1); print(round(time.time() - t0), 's', g['n'], 'points')
