# pattern.py: the flat pieces. A garment is cut from a taut surface over the body along smooth curves (the same places on every body, asked of
# the kit male's own metres), each piece is laid flat, and then REDRAFTED flat the way a cutter would: side seams nearly straight, a real ease
# round the chest, waist and hem. The cloth's thread lengths come from the flat piece, never from the body, so it has to hang and fold.
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../hero-one'))
from garments import *
APP = os.path.abspath(os.path.join(HERE, '../../..')); KIT = {s: f'{APP}/public/models/candidates/fel-kit-{s}.glb' for s in ('male', 'female')}

def wearer(who, bodies=os.path.expanduser('~/fel-bodies')):
    """'male' | 'female' (the bodies players see today) or 'hero_one' | 'cast_one' (the finished ones, from body_only.py, never in git)."""
    ref = Glb(KIT['male']).prim('Body'); weld = weld_ids(ref['p'], 2e-5)
    if who in KIT: d = Glb(KIT[who]).prim('Body'); p, W, idx, rig = d['p'], dense_w(d['j'], d['w']), d['idx'], Rig(d['ibm'])
    else: z = np.load(f'{bodies}/{who}.body.npz'); p, W, idx, rig = z['p'], z['W'], z['idx'], Rig(ref['ibm'])
    b = dict(p=p, W=W, idx=idx, c=ref['p'], weld=weld, rig=rig, who={}); os.makedirs(bodies, exist_ok=True); d = Dress(b, f'{bodies}/{who}.field.npz'); d.name = who; d.woman = who in ('female', 'cast_one'); return d

def tape(d, ys, S=None, half=.010, arm=.35, extra=None):
    """The tape measure round the trunk at reference heights ys (the drape pose, arms left out). extra: other cloth under it (points, ref heights)."""
    from scipy.spatial import ConvexHull
    S = d.S if S is None else S; w = sum(d.W[:, B[s + b]] for s in ('Left', 'Right') for b in ('Arm', 'ForeArm', 'Hand')); trunk = w < arm; y = d.P[:, 1]; out = []
    for q in ys:
        m = trunk & (np.abs(y - q) < half); pts = S[m][:, [0, 2]]
        if extra is not None: e = np.abs(extra[1] - q) < half; pts = np.r_[pts, extra[0][e][:, [0, 2]]]
        out.append(ConvexHull(pts).area)
    return np.array(out)

from scipy.ndimage import gaussian_filter1d
LEGS, LONG_LEGS, RIBBED = ('shorts', 'joggers', 'gipants'), ('joggers', 'gipants'), ('sweat', 'joggers')      # what goes on the legs; what ends in a deep knit rib at wrist, waist or ankle
BAND = {'neck': .018, 'arm': .012, 'hem': .020, 'waist': .036, 'cuff': .018}; RIB = .050      # how deep each edge's own piece is, metres
GI_BAND = {'neck': .046, 'arm': .012, 'hem': .026, 'waist': .036, 'cuff': .030}      # a gi's lapel is a deep, stitched band
SEWN = ('seam', 'centre', 'set', 'top')
def mates(panels):
    """Which outline curves are sewn to each other: the same ends, run the other way."""
    C = [(pi, ci, nm, p.X[ids, :3]) for pi, p in enumerate(panels) for ci, (nm, ids) in enumerate(p.curves) if nm in SEWN]; M = {}
    for i, (pi, ci, nm, a) in enumerate(C):
        best = min(((max(np.linalg.norm(a[0] - b[-1]), np.linalg.norm(a[-1] - b[0])) + np.linalg.norm(a[len(a) // 2] - b[len(b) // 2]), pj, cj) for j, (pj, cj, n2, b) in enumerate(C) if j != i and n2 == nm), default=None)
        if best and best[0] < .06: M[(pi, ci)] = best[1:]
    for k, v in M.items(): assert M.get(v) == k, (k, v, panels[k[0]].name, panels[v[0]].name)
    return M

def band_of(kind): return {**BAND, 'hem': RIB, 'cuff': RIB} if kind in RIBBED else GI_BAND if kind == 'gi' else BAND
# ── where to cut (metres of the kit male; the same skin on everybody) ──
TANK = ARMHOLE
SET_IN = pch([1.20, 1.262, 1.285, 1.31, 1.35, 1.40, 1.50], [.30, .225, .196, .184, .179, .178, .186])      # a tee's arm hole: over the shoulder's point, under the arm
CREW = pch([0, .2, .4, .6, .8, 1.0], [.092, .088, .079, .073, .069, .066])
def round_neck(r):
    def f(p): c = np.array([0, 1.468, .004]); v = p - c; a = np.arctan2(np.abs(v[:, 0]), v[:, 2]) / math.pi; return np.linalg.norm(v * [1, 1, .95], axis=1) - r(a)
    return f
V_LOW = {False: 1.165, True: 1.335}      # where a gi's lapels meet: low on a man's breastbone, just under a woman's collarbones (never lower: she wears nothing under it)
def wrap_neck(p, low):
    """0 on a gi's collar: close round the back of the neck, and two straight lapels that meet at this height."""
    back = round_neck(CREW)(p); v = (np.abs(p[:, 0]) - np.interp(p[:, 1], [low, 1.49], [0, .082])) * .97; v = np.where(p[:, 2] > -.01, v, 1.); h = np.clip(.5 + .5 * (v - back) / .02, 0, 1); return v * (1 - h) + back * h - .02 * h * (1 - h)
SLEEVE = {'tee': .325, 'sweat': .668, 'gi': .575}      # to the wrist for a sweatshirt; a tee's: |x| of a short sleeve's cuff (the shoulder joint is at .175, the elbow at .423)
def split(p, d):
    """Front from back: the side seam on the trunk, the middle of the arm on a sleeve."""
    x = np.abs(p[:, 0]); k = smoothstep(.155, .20, x); arm = np.interp(x, [.17, .42], [.003, -.029]); return p[:, 2] - (SEAM_Z(p[:, 1]) * (1 - k) + arm * k)
def biggest(F, X): c = components(F, len(X)); k = np.bincount(c[F[:, 0]]).argmax(); F, _, X = compact(F[c[F[:, 0]] == k], X); return F, X

def cut_top(d, kind):
    """kind: 'jersey' (no sleeves, a scoop neck) or 'tee' (set-in short sleeves, a crew neck) or 'sweat' (the tee, longer in the arm, easier all over, ribs at wrist and hem)."""; cuff = SLEEVE.get(kind, .325)
    tee = kind != 'jersey'; hem = {'tee': .905, 'sweat': .900, 'jersey': .918, 'gi': .850}[kind]; neck = (lambda p: wrap_neck(p, V_LOW[d.woman])) if kind == 'gi' else round_neck(CREW) if tee else neck_field; hole = SET_IN if tee else TANK; off = lambda p: .0045 + .006 * smoothstep(1.24, 1.08, p[:, 1])
    keep = lambda P: (P[:, 1] > (.79 if kind == 'gi' else .86)) & (P[:, 1] < 1.56) & (np.abs(P[:, 0]) < (cuff + .075 if tee else .27)) & ((P[:, 1] > 1.20) | (np.abs(P[:, 0]) < .27))
    F, X = d.surface(keep, off, field=None); x_, y_, z_ = X[:, 0], X[:, 4], X[:, 2]; c_ = (np.abs(x_) < .062) & (z_ < 0) & (y_ < 1.04); s_ = (np.abs(np.abs(x_) - .068) < .012) & (z_ < 0) & (y_ < 1.06); k_ = smoothstep(1.04, 1.00, y_[c_])
    i_ = cKDTree(y_[s_, None]).query(y_[c_, None], k=12)[1]; X[c_, 2] += (z_[s_][i_].mean(1) - z_[c_]) * k_                # straight across the seat, not into it
    F, X, _ = clip(F, X, X[:, 4] - hem); F, X, _ = clip(F, X, neck(X[:, 3:6])); armf = lambda q: hole(q[:, 1]) - np.abs(q[:, 0]); X = np.c_[X, smooth(split(X[:, 3:6], d)[:, None], adjacency(F, len(X)), 25), smooth(armf(X[:, 3:6])[:, None], adjacency(F, len(X)), 14) if tee else armf(X[:, 3:6])]; panels = []
    Fb, Xb, _ = clip(F, X, X[:, -1]); Fb, Xb = biggest(Fb, Xb); hole_name = 'set' if tee else 'arm'
    for sgn, nm in ((1, 'front'), (-1, 'back')):
        f, x, _ = clip(Fb, Xb, sgn * Xb[:, -2]); f, x = biggest(f, x); q = x[:, 3:6]
        p = Panel(nm, f, x, {'hem': q[:, 1] - hem, 'neck': neck(q), hole_name: x[:, -1], 'seam': x[:, -2]}, ('hem', 'neck', hole_name, 'seam')); p.kind = 'body'; panels.append(p)
    if tee:
        for sx, sn in ((1, 'L'), (-1, 'R')):
            Fs, Xs, _ = clip(F, X, -X[:, -1]); Fs, _, Xs = compact(Fs[(Xs[Fs][:, :, 3] * sx > .10).all(1)], Xs); Fs, Xs, _ = clip(Fs, Xs, cuff - np.abs(Xs[:, 3])); Fs, Xs = biggest(Fs, Xs)
            for sgn, nm in ((1, 'front'), (-1, 'back')):
                f, x, _ = clip(Fs, Xs, sgn * Xs[:, -2]); f, x = biggest(f, x); q = x[:, 3:6]
                p = Panel(f'sleeve_{nm}_{sn}', f, x, {'cuff': cuff - np.abs(q[:, 0]), 'set': x[:, -1], 'seam': x[:, -2]}, ('cuff', 'set', 'seam')); p.kind = 'sleeve'; p.cuff = cuff; panels.append(p)
    return panels

# ── the redraft: what a cutter does to the flat piece ──
def redraft_top(d, panels, under, ease):
    """Each body piece widened or narrowed row by row so the garment measures what a real one does; the seams stay where they are sewn."""
    ys = np.array([.92, .95, .98, 1.01, 1.04, 1.07, 1.10, 1.14, 1.18, 1.22, 1.26]); t = tape(d, ys, extra=under); body = pch(ys, t); fr, bk = panels[0], panels[1]
    chest = body(np.array([1.18, 1.20, 1.22, 1.24, 1.26])).max() * (1 + ease['chest']); hem = max(body(np.array([.92, .95, .98])).max() * (1 + ease['hem']), chest * .90)
    line = lambda y: np.interp(y, [.95, 1.20], [hem, chest]); close = lambda y: body(y) * (1 + ease['waist']); shape = ease.get('shape', .5)      # half way between a straight side seam and the body's own line
    G = lambda y: np.maximum(line(y) * (1 - shape * np.exp(-((y - 1.07) / .075) ** 2) * np.clip(1 - close(y) / line(y), 0, 1)), body(y) * 1.03)
    from scipy.ndimage import gaussian_filter1d; seams = {}
    for p in (fr, bk):      # the piece's two side edges by flat height
        U = p.U; e = []
        for nm, ids in p.curves:
            if nm == 'seam' and p.X[ids, 4].mean() < 1.30: q = U[ids]; o = np.argsort(q[:, 1]); e.append((np.mean(q[:, 0]), q[o, 1], q[o, 0], p.X[ids, 4][o]))
        e.sort(key=lambda a: a[0]); assert len(e) == 2, [n for n, _ in p.curves]; seams[p.name] = e
    def width(p, y):      # its width at the reference height y
        w = [np.interp(y, a[3], a[2]) for a in seams[p.name]]; return w[1] - w[0]
    yy = np.linspace(.90, 1.27, 60); wf, wb = width(fr, yy), width(bk, yy); gy = gaussian_filter1d(G(yy), 5, mode='nearest'); more = gaussian_filter1d((wf - wb) / 2, 16, mode='nearest') * .6; s = gy / (wf + wb); scale = {fr.name: (gy / 2 + more) / wf, bk.name: (gy / 2 - more) / wb}      # front and back share it evenly but for a slow difference print('tape', dict(zip(ys.round(2), (t * 100).round(0))), 'garment', {round(float(y), 2): round(float(G(y)) * 100, 1) for y in (.93, 1.0, 1.07, 1.14, 1.22)}, 'widened by', s[[0, 25, 45, 59]].round(2))
    for p in (fr, bk):      # a side seam is cut in one clean sweep
        e = seams[p.name]; vv = np.linspace(max(a[1][0] for a in e), min(a[1][-1] for a in e), 300); step = vv[1] - vv[0]; dx = [(lambda q: gaussian_filter1d(np.pad(2 * q[0] - q[1:80][::-1], (0, 0)).tolist() + q.tolist() + (2 * q[-1] - q[-80:-1][::-1]).tolist(), .035 / step)[79:379] - q)(np.interp(vv, a[1], a[2])) for a in e]; x0, x1 = np.interp(p.U[:, 1], e[0][1], e[0][2]), np.interp(p.U[:, 1], e[1][1], e[1][2])
        t = np.clip((p.U[:, 0] - x0) / (x1 - x0), 0, 1); low = smoothstep(e[0][1][-1] + .02, e[0][1][-1] - .06, p.U[:, 1]); p.U = p.U + np.stack([(np.interp(p.U[:, 1], vv, dx[0]) * smoothstep(.45, 0, t) + np.interp(p.U[:, 1], vv, dx[1]) * smoothstep(.55, 1, t)) * low, 0 * t], 1)
        for k_, (a, d_) in enumerate(zip(e, dx)): e[k_] = (a[0], a[1], a[2] + np.interp(a[1], vv, d_) * smoothstep(e[0][1][-1] + .02, e[0][1][-1] - .06, a[1]), a[3])
    for p in (fr, bk):
        a, b = seams[p.name]; v = p.U[:, 1]; y = (np.interp(v, a[1], a[3]) + np.interp(v, b[1], b[3])) / 2; y = np.where(v > a[1][-1], a[3][-1] + (v - a[1][-1]), y); mid = p.U[np.abs(p.X[:, 0]) < .004][:, 0].mean()
        sc = scale[p.name]; k = np.where(y < 1.27, np.interp(y, yy, sc), 1 + (sc[-1] - 1) * smoothstep(1.42, 1.27, y)); p.U0 = p.U.copy(); p.U = np.stack([mid + (p.U[:, 0] - mid) * k, p.U[:, 1]], 1); p.tree = None
def redraft_sleeve(p, ease=(.05, .10)):
    x = np.abs(p.X[:, 3]); A = np.c_[p.U, np.ones(len(x))]; g = np.linalg.lstsq(A, x, rcond=None)[0][:2]; g /= np.linalg.norm(g); n = np.array([-g[1], g[0]]); c = p.U.mean(0); a, b = (p.U - c) @ g, (p.U - c) @ n; k = 1 + np.interp(x, [.19, p.cuff], ease); p.U0 = p.U.copy(); p.U = c + a[:, None] * g + (b * k)[:, None] * n; p.tree = None

ANKLE = .118
def cut_shorts(d, hem=HEM):
    long = hem < .4; off = (lambda p: curve(p[:, 1], [.10, .20, .33, .49, .60, .75, .90, 1.04], [.006, .008, .010, .014, .015, .013, .007, .006])) if long else (lambda p: curve(p[:, 1], [.50, .57, .70, .84, .93, 1.04], [.022, .020, .015, .010, .006, .006])); keep = lambda P: (P[:, 1] > hem - .07) & (P[:, 1] < 1.09) & (np.abs(P[:, 0]) < .27)
    F, X = d.surface(keep, off, it=50); F, X, _ = clip(F, X, BELT_TOP - X[:, 4]); 
    lev = X[:, 4] - hem
    if long:      # an ankle is no reference height: the leg is cut off level, as it stands
        lo, z = X[:, 3] > 0, np.abs(X[:, 4] - hem) < .02; lev = X[:, 1] - np.where(lo, np.median(X[z & lo, 1]), np.median(X[z & ~lo, 1])); lev = np.where(X[:, 4] < .3, lev - .045, 1.)      # above where the taut surface itself ends
    F, X, _ = clip(F, np.c_[X, lev], lev); A = adjacency(F, len(X)); cut_ = X[:, 5:6] - SEAM_Z(X[:, 4])[:, None]; side = smooth(cut_, A, 45)
    if long:      # a trouser leg's side seams run down the middle of the leg as it stands
        half = np.zeros(len(X))
        for lo in (X[:, 3] > 0, X[:, 3] <= 0): h = np.arange(X[lo, 1].min(), X[lo, 1].max(), .02); near = [X[lo & (np.abs(X[:, 1] - q) < .015), 2] for q in h]; half[lo] = X[lo, 2] - np.interp(X[lo, 1], h, gaussian_filter1d([(q.min() + q.max()) / 2 for q in near], 1.5, mode='nearest'))
        k = smoothstep(.34, .52, X[:, 4:5]); side = side * k + smooth(half[:, None], A, 3) * (1 - k)
    X = np.c_[X, smooth(X[:, :1], A, 20), side]; panels = []
    for sx, sn in ((1, 'L'), (-1, 'R')):
        f0, x0, _ = clip(F, X, sx * X[:, -2])
        for sgn, nm in ((1, 'front'), (-1, 'back')):
            f, x, _ = clip(f0, x0, sgn * x0[:, -1]); f, x = biggest(f, x); q = x[:, 3:6]
            p = Panel(f'{nm}_{sn}', f, x, {'waist': q[:, 1] - BELT_TOP, 'hem': x[:, -3], 'centre': x[:, -2], 'seam': x[:, -1]}, ('waist', 'hem', 'centre', 'seam')); p.kind = 'leg'; panels.append(p)
    return panels
def redraft_shorts(d, panels, seat=.03, leg=.04, wide=False):
    for p in panels: uncurl(p)
    for p in panels: y = p.X[:, 4]; c = np.average(p.U[:, 0]); k = 1 + np.interp(y, [.13, .19, .33, .57, .80, .95, 1.03], ([.30, .28, .24, .17, .08, seat, 0] if wide else [-.14, -.10, 0, leg, seat, seat, 0]) if y.min() < .4 else [leg, leg, leg, leg, seat, seat, 0]); p.U0 = p.U.copy(); p.U = np.stack([c + (p.U[:, 0] - c) * k, p.U[:, 1]], 1); p.tree = None

def uncurl(p, reach=.055):
    """The point where a leg's inseam meets the centre seam is a saddle, and laid flat it can curl over itself. The last few centimetres of both seams are drawn as
    a cutter draws them, straight on to one point, and the cloth between is laid evenly inside."""
    n = len(p.curves); j = next(i for i in range(n) if {p.curves[i][0], p.curves[(i + 1) % n][0]} == {'centre', 'seam'}); a, b = p.curves[j][1], p.curves[(j + 1) % n][1][:]; c = p.X[a[-1], :3]
    la = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p.X[a[::-1], :3], axis=0), axis=1))]; lb = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p.X[b, :3], axis=0), axis=1))]; ka, kb = np.searchsorted(la, reach), np.searchsorted(lb, reach); A_, B_ = a[::-1][:ka + 1], b[:kb + 1]
    def on(ids, l, k): q = p.U[ids[k:]]; m = min(len(q) - 1, max(3, np.searchsorted(l[k:] - l[k], .03))); t = q[0] - q[m]; return q[0], t / np.linalg.norm(t)
    (pa, ta), (pb, tb) = on(a[::-1], la, ka), on(b, lb, kb); tip = (pa + ta * la[ka] + pb + tb * lb[kb]) / 2; U = p.U.copy()
    for ids, l, k, q, t in ((A_, la, ka, pa, ta), (B_, lb, kb, pb, tb)):
        f = (1 - l[:k + 1] / l[k])[:, None]; m = q + t * l[k] * .5; U[ids] = q * (1 - f) ** 2 + 2 * m * f * (1 - f) + tip * f ** 2
    near = np.linalg.norm(p.X[:, :3] - c, axis=1) < reach * 1.25; edge = np.zeros(len(U), bool); edge[p.loop] = True; free = np.flatnonzero(near & ~edge); Adj = adjacency(p.F, len(U)); D = np.asarray(Adj.sum(1)).ravel(); idx = np.full(len(U), -1); idx[free] = np.arange(len(free)); from scipy.sparse import diags
    L = (diags(D) - Adj).tocsr()[free]; fix = np.flatnonzero(idx < 0); U[free] = np.stack([spsolve(L[:, free].tocsc(), -(L[:, fix] @ U[fix, k])) for k in (0, 1)], 1); p.U = U; p.tree = None
def true_edges(p, names, width=.03, reach=.07):
    """An open edge is cut in one clean curve on the flat piece; the cloth just inside it moves along. Its two ends stay: they are sewn."""
    from scipy.ndimage import gaussian_filter1d
    for nm, ids in p.curves:
        if nm not in names: continue
        L = p.U[ids]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; n = 200; t = np.linspace(0, l[-1], n); q = np.stack([np.interp(t, l, L[:, k]) for k in (0, 1)], 1); ext = np.r_[2 * q[0] - q[1:80][::-1], q, 2 * q[-1] - q[-80:-1][::-1]]; sm = gaussian_filter1d(ext, width / (l[-1] / (n - 1)), axis=0)[79:79 + n]; e = smoothstep(0, .02, np.minimum(t, l[-1] - t))[:, None]; D = (sm - q) * e
        d, i = cKDTree(q).query(p.U); p.U = p.U + D[i] * smoothstep(reach, 0, d)[:, None]; p.tree = None

# ── the sewn cloth at any spacing ──
def sew(panels, h, hb=None):
    """garments.triangulate, with this file's seams, and the rest length of every thread read off the FLAT piece."""
    import cloth; keep = cloth.mates; cloth.mates = mates
    try: X, U, Id, F, w, on = triangulate(panels, h, hb)
    finally: cloth.mates = keep
    Fw, _, Xw = compact(w[F], first_of(w, X)); n = w.max() + 1; e = {}
    for f in F:
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            i, j = w[a], w[b]; k = (i, j) if i < j else (j, i); e.setdefault(k, []).append(np.hypot(*(U[a] - U[b])))
    E = np.array(list(e)); L = np.array([np.mean(v) for v in e.values()]); on_w = [set() for _ in range(n)]
    for i, o in enumerate(on): on_w[w[i]] |= o
    # bending: the two far corners of each inner edge, their flat distance when both triangles are of one piece, else as cut
    opp = {}; bp, bl = [], []
    for f in F:
        for k in range(3):
            a, b, c = f[k], f[(k + 1) % 3], f[(k + 2) % 3]; q = (min(w[a], w[b]), max(w[a], w[b]))
            if q in opp:
                a2, b2, c2 = opp.pop(q); ua = U[a] - U[b]; L0 = np.hypot(*ua); ua /= L0
                h1 = np.array([(U[c] - U[b]) @ ua, abs((U[c] - U[b])[0] * ua[1] - (U[c] - U[b])[1] * ua[0])]); vb = b2 if w[b2] == w[b] else a2; va = a2 if vb == b2 else b2; u2 = U[va] - U[vb]; u2 /= np.hypot(*u2); h2 = np.array([(U[c2] - U[vb]) @ u2, abs((U[c2] - U[vb])[0] * u2[1] - (U[c2] - U[vb])[1] * u2[0])])
                if w[c] != w[c2]: bp.append((w[c], w[c2])); bl.append(np.hypot(h1[0] - h2[0], h1[1] + h2[1]))
            else: opp[q] = (a, b, c)
    return dict(panels=panels, X=Xw, U=U, Id=Id, F=F, w=w, on=on, on_w=on_w, Fw=Fw, E=E, L=L, BP=np.array(bp), BL=np.array(bl), n=n)
