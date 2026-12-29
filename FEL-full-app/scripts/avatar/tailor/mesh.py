# mesh.py: the garment the game wears, from the simulated cloth. (1) Skin weights learned from every simulated pose; (2) a coarser net of the
# same pattern whose edges are pieces of their own: a rib collar, a bound arm hole, a turned hem, each with an outside, a rolled edge and an
# inside; (3) the flat pattern as its chart, in metres.
from garment import *
from scipy.sparse.csgraph import connected_components

cross2 = lambda a, b: a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]
def learn(d, g, even_pose=8, sweeps=120, rounds=6, keep=2e-4):
    """Per cloth point the bones and shares that best put it where the simulation did, in all poses at once; and its place in the bind pose."""
    K = key_poses(); names = list(g['poses']); M = np.stack([posed(d.b['rig'], K[k]) for k in names]); A = adjacency(g['Fw'], g['n']); Y = np.stack([smooth(g['poses'][k], A, even_pose, .5) for k in names]); i0 = names.index('idle')
    hold = np.zeros((g['n'], 1))
    b0 = skin(d.Ps, d.W, M[i0]); arm = sum(d.W[:, B[s + b]] for s in ('Left', 'Right') for b in ('ForeArm', 'Hand', 'Foot', 'ToeBase')); ok = arm < .5
    if g['kind'] not in LEGS: ok &= (d.W[:, B['LeftArm']] + d.W[:, B['RightArm']]) < .75
    dd, j = cKDTree(b0[ok]).query(Y[i0], k=16); q = np.exp(-(dd / (dd[:, :1] + .012)) ** 2); W = np.einsum('nk,nkb->nb', q / q.sum(1, keepdims=True), d.W[ok][j]); 
    if g['kind'] in LEGS:      # each leg of the shorts goes with its own thigh, also on the inside where the other one is as near
        own = smoothstep(-.012, .012, g['X'][:, 3])
        for S_, k in (('Left', own), ('Right', 1 - own)):
            for b in ('UpLeg', 'Leg'): W[:, B[S_ + b]] *= k
        W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    sleeve = np.zeros(g['n']); sleeve[g['w'][np.isin(g['Id'], [i for i, p in enumerate(g['panels']) if p.kind == 'sleeve'])]] = 1
    if sleeve.any():      # a sleeve goes with the arm it was cut on (hanging, the ribs are as near); at the seam the two meet over a few centimetres
        Wc = g['X'][:, 6:28].copy(); side = np.sign(g['X'][:, 3]); [Wc.__setitem__((side * k < 0, slice(None)), np.where(np.isin(np.arange(22), [B[S_ + b] for b in ('Arm', 'ForeArm', 'Hand', 'Shoulder')]), 0, Wc[side * k < 0])) for S_, k in (('Left', 1), ('Right', -1))]; f = smooth(sleeve[:, None], A, 14, .5); W = W * (1 - f) + Wc / np.maximum(Wc.sum(1, keepdims=True), 1e-9) * f; hold = np.where(f > .02, 40. * smoothstep(.0, .55, f) ** 3 + .02, 0)
    W = smooth(W, A, 30 if not sleeve.any() else 14, .5); W[:, [B[s + b] for s in ('Left', 'Right') for b in ('Hand', 'Foot', 'ToeBase')]] = 0; W /= W.sum(1, keepdims=True)
    if g['kind'] not in LEGS:      # a collar and a bound arm hole ride on the skin beside them: there the cloth keeps that skin's own weights, so none of it comes through
        near = smoothstep(.085, .035, edge_dist(g, ('neck', 'arm')))[:, None]; hold = np.maximum(hold, 40. * near ** 3 * (sleeve[:, None] < .5))
    else: hold = np.maximum(hold, 40. * smoothstep(.12, .03, edge_dist(g, ('hem',)))[:, None] ** 2)      # the leg opening goes round with the thigh, the knee's share and all
    wt = np.ones(len(names)); wt[i0] = 3.; use = smooth(W, A, 40, .5) > .008; use[:, [B[b] for b in (('Hips', 'Spine', 'Spine1', 'Spine2') if g['kind'] not in LEGS else ('Hips', 'Spine', 'LeftUpLeg', 'RightUpLeg'))]] = True
    use |= W > 1e-3
    if sleeve.any(): use[np.ix_(sleeve > 0, [B[b] for b in ('Hips', 'Spine', 'Spine1')])] = False
    if g['kind'] in LEGS: side = smoothstep(-.02, .02, g['X'][:, 3]); use[:, B['LeftUpLeg']] &= side > .02; use[:, B['RightUpLeg']] &= side < .98
    W0 = W.copy(); P = unskin(Y[i0], W, M[i0]); err = lambda: np.linalg.norm(np.einsum('nb,mbij,nj->mni', W, M[:, :, :3], np.c_[P, np.ones(len(P))]) - Y, axis=2); e0 = err()
    for r in range(rounds):
        H = np.c_[P, np.ones(len(P))]; Q = np.einsum('mbij,nj->nmbi', M[:, :, :3], H) - Y.transpose(1, 0, 2)[:, :, None]; G = np.einsum('m,nmbi,nmci->nbc', wt / wt.sum(), Q, Q); L = np.linalg.eigvalsh(G * use[:, :, None] * use[:, None])[:, -1] + keep + hold[:, 0]; V, t_ = W, 1.
        for _ in range(sweeps):
            gr = np.einsum('nbc,nc->nb', G, V) + (keep + hold) * (V - W0); u = np.where(use, V - gr / L[:, None], -9); s = -np.sort(-u, 1); c = (np.cumsum(s, 1) - 1) / np.arange(1, 23); k = (s > c).sum(1) - 1; Wn = np.maximum(u - c[np.arange(len(u)), k][:, None], 0); tn = (1 + math.sqrt(1 + 4 * t_ * t_)) / 2; V = Wn + (t_ - 1) / tn * (Wn - W); W, t_ = Wn, tn
        W = smooth(W, A, 5 if r < rounds - 1 else 3, .5); j4, w4 = top4(W); W4 = dense_w(j4, w4); W = W4 if r == rounds - 1 else W
        T = np.einsum('nb,mbij->nmij', W, M); R, t = T[..., :3, :3], T[..., :3, 3]; N = np.einsum('m,nmij,nmik->njk', wt, R, R); rhs = np.einsum('m,nmij,nmi->nj', wt, R, Y.transpose(1, 0, 2) - t); P = np.linalg.solve(N, rhs[..., None])[..., 0]
    if sleeve.any() or g['kind'] in LONG_LEGS:      # below the arm hole a sleeve turns with the arm inside it, exactly: the captured runs turn the arm in its socket by 60 degrees and more, and a sleeve that shares a little of that with the chest is cut through by the arm. A trouser leg likewise
        legs = not sleeve.any(); t = smoothstep(.80, .66, g['X'][:, 4]) if legs else smoothstep(.185, .240, np.abs(g['X'][:, 3])) * (sleeve > 0); Wa = np.zeros_like(W)
        for S_, k in (('Left', 1), ('Right', -1)):
            c = np.flatnonzero((g['X'][:, 3] * k > 0) & (t > 0)); b = np.flatnonzero(d.W[:, [B[S_ + q] for q in (('UpLeg', 'Leg') if legs else ('Arm', 'ForeArm'))]].sum(1) > .55); dd, j = cKDTree(b0[b]).query(Y[i0][c], k=12); q = np.exp(-(dd / (dd[:, :1] + .010)) ** 2); Wa[c] = np.einsum('nk,nkb->nb', q / q.sum(1, keepdims=True), d.W[b][j])
        if g['kind'] in RIBBED or g['kind'] in ('gi', 'gipants'): Wa = smooth(Wa, A, 10, .5); Wa /= np.maximum(Wa.sum(1, keepdims=True), 1e-9)      # a long sleeve and a leg bend over a hand's breadth, not in a crease
        t = t[:, None]; W = dense_w(*top4(W * (1 - t) + Wa * t)); P = unskin(Y[i0], W, M[i0]) * (t > 0) + P * (t <= 0)
    e1 = err(); print(f"  weights: off the simulation, mean / p95 mm, {', '.join(f'{k} {a.mean() * 1000:.0f}/{np.quantile(a, .95) * 1000:.0f}>{b.mean() * 1000:.0f}/{np.quantile(b, .95) * 1000:.0f}' for k, a, b in zip(names, e0, e1))}", flush=True); g['Wl'] = W; g['Pl'] = P; g['sleeve'] = smooth(sleeve[:, None], A, 14, .5); return W

def yoke(d, g, x=(.03, .10), y=(1.02, 1.20), soft=.3, gap=.007, room=.013, end=None, rounds=2):
    """The shoulder, the arm pit and the sleeve, set with the arms OUT. Read off the hanging arm, a point under the arm is as near the ribs as the arm, and it went with the wrong one: fine for every hoops
    pose, torn open by a bat, a golf club or a punch across the chest. Here the cloth starts from the taut surface it was cut over (there nothing touches), takes a share of the drape, stands clear of the
    skin, and goes with the skin that then lies under it. Whole there, it is whole wherever the arm goes. (x, y: where it begins, metres of the kit male; soft: the drape's share; room: how much further off it stands under the arm; both by eye; end: where along the arm a wide sleeve is left as it was cut)"""
    from sim import STAND
    X = g['X']; A = adjacency(g['Fw'], g['n']); K = key_poses(); Mi = posed(d.b['rig'], K['idle']); k = smooth((smoothstep(*x, np.abs(X[:, 3])) * smoothstep(*y, X[:, 4]) * (1 if end is None else smoothstep(end[1], end[0], np.abs(X[:, 3]))))[:, None], A, 10, .5); side = np.sign(X[:, 3])
    def own(W):      # each half goes with its own arm
        W = W.copy(); [W.__setitem__(np.ix_(side * s < 0, [B[S_ + b] for b in ('Arm', 'ForeArm', 'Hand', 'Shoulder')]), 0) for S_, s in (('Left', 1), ('Right', -1))]; W[:, [B['LeftHand'], B['RightHand']]] = 0; return W / np.maximum(W.sum(1, keepdims=True), 1e-9)
    Wc = own(X[:, 6:28]); P0 = unskin(X[:, :3], Wc, posed(d.b['rig'], STAND)); Bp, Bf, Bw = subdivide(d.R, d.F, d.W); Bw = Bw / Bw.sum(1, keepdims=True); Bn = vnormals(Bp, Bf); tr = cKDTree(Bp); names = list(g['poses']); M = np.stack([posed(d.b['rig'], K[q]) for q in names]); Y = np.stack([smooth(g['poses'][q], A, 8, .5) for q in names]); wt = np.ones(len(names)); wt[names.index('idle')] = 3; W = dense_w(*top4(g['Wl'] * (1 - k) + Wc * k))
    near = lambda P, n, r: (lambda dd, i: (lambda w: (w / w.sum(1, keepdims=True), i))(np.exp(-(dd / (dd[:, :1] + r)) ** 2)))(*tr.query(P, k=n))
    for _ in range(rounds):
        T = np.einsum('nb,mbij->nmij', W, M); R, t = T[..., :3, :3], T[..., :3, 3]; P = np.linalg.solve(np.einsum('m,nmij,nmik->njk', wt, R, R), np.einsum('m,nmij,nmi->nj', wt, R, Y.transpose(1, 0, 2) - t)[..., None])[..., 0]; dv = smooth(P - P0, A, 6, .5); P = P0 + dv * np.minimum(1, .045 / np.maximum(np.linalg.norm(dv, axis=1, keepdims=True), 1e-9)) * soft
        for _ in range(6): w, i = near(P, 8, .006); q = (w[..., None] * Bp[i]).sum(1); n = (w[..., None] * Bn[i]).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True); push = np.clip(gap + room * smoothstep(.35, -.25, n[:, 1]) * smoothstep(.10, .17, np.abs(q[:, 0])) - ((P - q) * n).sum(1), 0, .05); P = P + n * np.maximum(smooth(push[:, None], A, 3, .5)[:, 0], push * .7)[:, None]
        P = smooth(P, A, 2, .5); w, i = near(P, 12, .012); W = dense_w(*top4(g['Wl'] * (1 - k) + smooth(own(np.einsum('nk,nkb->nb', w, Bw[i])), A, 4, .5) * k))
    on = k > 1e-4; g['Wl'] = W; g['Pl'] = np.where(on, unskin(skin(P, W, Mi) * k + g['poses']['idle'] * (1 - k), W, Mi), g['Pl']); g['cap'] = on * 1.; print(f'  the shoulder set with the arms out: {int((k > .5).sum())} of {g["n"]} points', flush=True)

# rows across a bound edge: (depth into the cloth where it is read, depth on the chart, height off the cloth), metres
FINE = {'neck': [(.018, .018, 0), (.0172, .0172, .0011), (.009, .009, .0016), (.0014, .0014, .0012), (0, -.0006, -.0002), (.0014, -.0026, -.0018), (.012, -.0135, -.0016)],
        'arm': [(.012, .012, 0), (.0112, .0112, .0010), (.006, .006, .0014), (.0012, .0012, .0010), (0, -.0006, -.0003), (.0012, -.0026, -.0017), (.009, -.0105, -.0015)],
        'cuff': [(.018, .018, 0), (.009, .009, .0003), (.0010, .0010, .0004), (0, -.0006, -.0005), (.0010, -.0024, -.0016), (.016, -.0175, -.0013)],
        'hem': [(.020, .020, 0), (.010, .010, .0003), (.0010, .0010, .0004), (0, -.0006, -.0005), (.0010, -.0024, -.0016), (.018, -.0195, -.0013)],
        'waist': [(.036, .036, 0), (.035, .035, .0012), (.018, .018, .0016), (.0015, .0015, .0012), (0, -.0006, -.0004), (.0015, -.0026, -.0018), (.012, -.0135, -.0016)]}
PHONE = {'neck': [(.018, .018, 0), (.008, .008, .0016), (.0004, 0, .0006), (.009, -.010, -.0018)], 'arm': [(.012, .012, 0), (.005, .005, .0014), (.0004, 0, .0005), (.008, -.009, -.0017)],
         'cuff': [(.012, .012, 0), (.0003, 0, .0002), (.012, -.013, -.0015)], 'hem': [(.016, .016, 0), (.0003, 0, .0002), (.014, -.015, -.0015)], 'waist': [(.036, .036, 0), (.0004, 0, .0010), (.010, -.011, -.0016)]}
def rows_of(kind, fine):
    R = FINE if fine else PHONE
    if kind == 'gi': b = GI_BAND; return {**R, 'neck': [(b['neck'], b['neck'], 0), (b['neck'] - .001, b['neck'] - .001, .0016), (.023, .023, .0026), (.0014, .0014, .0020), (0, -.0006, -.0002), (.0014, -.0026, -.0022), (.014, -.0155, -.0020)] if fine else [(b['neck'], b['neck'], 0), (.020, .020, .0026), (.0004, 0, .0008), (.012, -.013, -.0020)]}
    if kind not in RIBBED: return R
    d = RIB; deep = [(d, d, 0), (d - .001, d - .001, .0010), (d * .5, d * .5, .0022), (.0014, .0014, .0014), (0, -.0006, -.0002), (.0014, -.0026, -.0020), (.014, -.0155, -.0018)] if fine else [(d, d, 0), (d * .45, d * .45, .0022), (.0004, 0, .0006), (.012, -.013, -.0018)]; return {**R, 'hem': deep, 'cuff': deep}
class Line:
    """One outline curve of a piece, read by arc length of the CUT cloth (the same on both sides of a seam)."""
    def __init__(s, p, ids): X = p.X[ids, :3]; s.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; s.L = s.s[-1]; s.U = p.U[ids]
    def at(s, f): t = np.asarray(f) * s.L; return np.stack([np.interp(t, s.s, s.U[:, k]) for k in range(2)], 1)
def net(g, h, hb, rows):
    """The game's net: verts (piece, flat place read, chart place, height off the cloth), faces, welds, which edge row."""
    panels = g['panels']; M = mates(panels); LN = {(pi, ci): Line(p, ids) for pi, p in enumerate(panels) for ci, (nm, ids) in enumerate(p.curves)}; mean = lambda k: round((LN[k].L + LN[M[k]].L) / 2, 6) if k in M else LN[k].L
    name = lambda pi, ci: panels[pi].curves[ci % len(panels[pi].curves)][0]; deep = lambda nm: rows[nm][0][0] if nm in rows else 0.
    V, UR, UC, LIFT, ROW, FS, pair, off = [], [], [], [], [], [], [], 0; seam_v = {}; CH = []
    def put(pi, ur, uc, lift, row, ch=0.):
        nonlocal off
        i = off + np.arange(len(ur)); V.append(np.full(len(ur), pi)); UR.append(ur); UC.append(uc); LIFT.append(np.full(len(ur), lift)); ROW.append([row] * len(ur)); CH.append(np.full(len(ur), ch)); off += len(ur); return i
    for pi, p in enumerate(panels):
        n = len(p.curves); ring = []; area = sum(cross2(p.U[ids[:-1]], p.U[ids[1:]]).sum() for _, ids in p.curves); inward = np.sign(area); first = None
        # bands: rows of the same count, their two ends running along the neighbouring seams
        ends = {}; strips = {}
        for ci, (nm, ids) in enumerate(p.curves):
            if nm not in rows: continue
            ln = LN[(pi, ci)]; q = max(3, int(round(ln.L / (hb[nm] if nm in hb else h)))); f = np.linspace(0, 1, q + 1); base = ln.at(f); a, b = LN[(pi, (ci - 1) % n)], LN[(pi, (ci + 1) % n)]; la, lb = mean((pi, (ci - 1) % n)), mean((pi, (ci + 1) % n))
            fine = ln.at(np.linspace(0, 1, 400)); t = np.gradient(gaussian(fine, 16), axis=0); nr = np.stack([-t[:, 1], t[:, 0]], 1) * inward; nr /= np.linalg.norm(nr, axis=1, keepdims=True); nr = np.stack([np.interp(f, np.linspace(0, 1, 400), nr[:, k]) for k in range(2)], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True); arc_ = f * ln.L
            def row(dp):
                e0 = a.at([1 - abs(dp) / la])[0]; e1 = b.at([abs(dp) / lb])[0]
                if dp < 0: e0, e1 = 2 * base[0] - e0, 2 * base[-1] - e1
                x = base + nr * dp; r0, r1 = (.030 + 2.5 * np.hypot(*(e - q)) for e, q in ((e0, x[0]), (e1, x[-1]))); k0 = np.exp(-(arc_ / r0) ** 2)[:, None]; k1 = np.exp(-((ln.L - arc_) / r1) ** 2)[:, None]; k1[0], k0[-1] = 0, 0; return x + (e0 - x[0]) * k0 + (e1 - x[-1]) * k1
            idx = []
            for r, (rd, ch, lift) in enumerate(rows[nm]): i = put(pi, row(rd), row(ch), lift, (nm, r), ch); idx.append(i); seam_v.setdefault((pi, (ci - 1) % n), []).append((1 - rd / la, i[0], r)); seam_v.setdefault((pi, (ci + 1) % n), []).append((rd / lb, i[-1], r))
            for r in range(len(idx) - 1): x, y = idx[r], idx[r + 1]; FS.append(np.r_[np.stack([x[:-1], x[1:], y[1:]], 1), np.stack([x[:-1], y[1:], y[:-1]], 1)] if inward < 0 else np.r_[np.stack([x[:-1], y[1:], x[1:]], 1), np.stack([x[:-1], y[:-1], y[1:]], 1)])
            strips[ci] = idx[0]
        for ci, (nm, ids) in enumerate(p.curves):
            if ci in strips: ring.append(strips[ci]); continue
            k = (pi, ci); pv, nx = (ci - 1) % n, (ci + 1) % n; f0, f1 = deep(name(pi, pv)) / mean(k), 1 - deep(name(pi, nx)) / mean(k); q = max(1, int(round((f1 - f0) * mean(k) / hb.get('seam', h)))); f = np.linspace(f0, f1, q + 1)[(1 if pv in strips else 0):-1]
            i = put(pi, LN[k].at(f), LN[k].at(f), 0., ('seam', 0)); ring.append(i); ends[ci] = i; seam_v.setdefault(k, []).extend((float(a_), int(v), 0) for a_, v in zip(f, i))
        ring = np.concatenate(ring)
        for ci in ends:      # the far end of a sewn curve is the next curve's first point
            if (ci + 1) % n in ends: seam_v[(pi, ci)].append((1., int(ends[(ci + 1) % n][0]), 0))
        Uall = np.concatenate(UR); bu = Uall[ring]; lo_, hi_ = bu.min(0) - h, bu.max(0) + h; gy = np.arange(lo_[1], hi_[1], h * math.sqrt(3) / 2); G = np.concatenate([np.stack([np.arange(lo_[0] + (i % 2) * h / 2, hi_[0], h), np.full(len(np.arange(lo_[0] + (i % 2) * h / 2, hi_[0], h)), y)], 1) for i, y in enumerate(gy)])
        G = G[points_in_poly(G, bu)]; cl = np.r_[bu, bu[:1]]; G = G[cKDTree(resample(cl, int(arc(cl) / .002), cl)[0]).query(G)[0] > .55 * h]; gi = put(pi, G, G, 0., ('in', 0)); u = np.r_[bu, G]; ix = np.r_[ring, gi]; T = inside(u, len(ring)); ar = cross2(u[T[:, 1]] - u[T[:, 0]], u[T[:, 2]] - u[T[:, 0]]);  q = p.U[p.F]; sg = np.sign(cross2(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]).sum()); T[ar * sg < 0] = T[ar * sg < 0][:, ::-1]; FS.append(ix[T])
        p.sg = sg; p.inward = inward
    for k, v in M.items():
        if k > v: continue
        a, b = seam_v[k], seam_v[v]; fb = np.array([1 - x[0] for x in b]); rb = np.array([x[2] for x in b])
        for f, i, r in a:
            c = np.abs(fb - f) + 10 * (rb != r); j = c.argmin(); assert c[j] < .004, (k, v, f, r, c[j]); pair.append((i, b[j][1]))
    V = np.concatenate(V); UR = np.concatenate(UR); UC = np.concatenate(UC); LIFT = np.concatenate(LIFT); ROW = sum(ROW, []); F = np.concatenate(FS); pr = np.array(pair); w = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), (len(V), len(V))), directed=False)[1]
    F = F[(w[F[:, 0]] != w[F[:, 1]]) & (w[F[:, 1]] != w[F[:, 2]]) & (w[F[:, 0]] != w[F[:, 2]])]; return dict(Id=V, UR=UR, UC=UC, lift=LIFT, chart=np.concatenate(CH), row=ROW, F=F, w=w)
def inside(u, n):
    """Triangles of the outline (the first n points, in order) with the points in it: every outline edge is kept, or a band beside it would gape."""
    import bpy; from mathutils.geometry import delaunay_2d_cdt; from mathutils import Vector
    v, _, f, ov, _, _ = delaunay_2d_cdt([Vector(q) for q in (u * 100).tolist()], [], [list(range(n))], 1, 1e-6); assert len(v) == len(u), ('the outline crosses itself near', [tuple(q) for q in v[len(u):]], len(v), len(u)); back = np.array([o[0] for o in ov]); return back[np.array(f)]
def sewn_right(m, name):
    """No edge with three faces, and one open ring per opening."""
    F = m['w'][m['F']]; e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); one = u[c == 1]; n = m['w'].max() + 1; L = connected_components(coo_matrix((np.ones(len(one)), (one[:, 0], one[:, 1])), (n, n)), directed=False)[1]; k = len(np.unique(L[one[:, 0]])); want = 3 if name in LEGS else 4
    if (c > 2).any() or k != want: print(f'  NOT SEWN RIGHT: {name} {(c > 2).sum()} edges with three faces, {k} openings (want {want})')
def gaussian(x, s): from scipy.ndimage import gaussian_filter1d; return gaussian_filter1d(x, s, axis=0, mode='nearest')
class Read:
    """The simulated cloth, read at flat places of a piece."""
    def __init__(s, g): s.g = g; s.t = {}; [s.t.__setitem__(pi, (lambda f: (f, cKDTree(g['U'][f].mean(1))))(g['F'][g['Id'][g['F'][:, 0]] == pi])) for pi in range(len(g['panels']))]
    def where(s, Id, u): f = np.zeros((len(u), 3), int); W = np.zeros((len(u), 3)); [(lambda m: (lambda r: (f.__setitem__(m, r[0]), W.__setitem__(m, r[1])))(s._one(pi, u[m])))(np.flatnonzero(Id == pi)) for pi in s.t if (Id == pi).any()]; return s.g['w'][f], W
    def _one(s, pi, u):
        f, t = s.t[pi]; U = s.g['U']; _, c = t.query(u, k=16); q = u[:, None]; a, b, d = (U[f[c][..., i]] for i in range(3)); den = cross2(b - a, d - a); w1 = cross2(q - a, d - a) / den; w2 = cross2(b - a, q - a) / den; W = np.stack([1 - w1 - w2, w1, w2], -1); i = W.min(-1).argmax(1); r = np.arange(len(u)); W = np.clip(W[r, i], 0, 1); return f[c[r, i]], W / W.sum(1, keepdims=True)
def shaded(d, m):
    """The normals the file carries: those of the garment as it is worn standing, taken back through its skin. The file's own pose has the arms straight out and the cloth
    beside the shoulder folds over itself there, so normals read off it were wrong on the body."""
    M = posed(d.b['rig'], key_poses()['idle']); T = np.einsum('nb,bij->nij', m['W'], M)[:, :3, :3]; N = vnormals(skin(m['P'], m['W'], M), m['F'], m['w']); n = np.linalg.solve(T, N[..., None])[..., 0]; m['N'] = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); return m
def wear(d, g, m, relax=2):
    """The net laid on the simulated cloth: bind places, weights (four a point), normals, all pieces welded where they are sewn."""
    A = adjacency(g['Fw'], g['n']); at, wt = Read(g).where(m['Id'], m['UR']); w = m['w']; n = w.max() + 1; cnt = np.bincount(w)[:, None]
    def even(x): t = np.zeros((n, x.shape[1])); np.add.at(t, w, x); return (t / cnt)[w]
    get = lambda X: even(np.einsum('nk,nkd->nd', wt, X[at])); K = key_poses(); Mi = posed(d.b['rig'], K['idle'])
    raw = g['poses']['idle']; Q = smooth(raw, A, relax, .5); g['shape'] = raw
    if g['sleeve'].any(): shift = (skin(g['Pl'], g['Wl'], Mi) - Q) * np.clip((np.abs(g['X'][:, 3:4]) - .185) / (SLEEVE[g['kind']] - .185), 0, 1) * (g['sleeve'] > .3) * .5; shift = smooth(shift, A, 4, .5); Q = Q + shift; g['shape'] = raw + shift      # a sleeve's shape is the one that suits the arm hanging AND raised, taken up evenly from the shoulder to the cuff
    if 'cap' in g: shift = smooth((skin(g['Pl'], g['Wl'], Mi) - Q) * g['cap'], A, 2, .5); Q = Q + shift; g['shape'] = g['shape'] + shift      # round the shoulder and under the arm the place that suits every pose, not the hanging arm's
    Q = fair(g, Q); N = vnormals(smooth(Q, A, 4, .5), g['Fw']); X = get(Q); Nn = get(N); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True); X = X + Nn * m['lift'][:, None]
    j, ww = top4(get(g['Wl'])); W = dense_w(j, ww); m.update(W=W, P=unskin(X, W, Mi), idle=X); shaded(d, m); m['sleeve'] = np.array([g['panels'][i].kind == 'sleeve' for i in m['Id']], float); m['P0'], m['N0'], m['shape'] = m['P'].copy(), m['N'].copy(), g['shape']; return m
def fair(g, P, it=30):
    """A bound edge runs in one clean line."""
    e = np.sort(np.concatenate([g['Fw'][:, [0, 1]], g['Fw'][:, [1, 2]], g['Fw'][:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); E = u[c == 1]; n = len(P); L = coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); on = np.zeros(n, bool); on[E] = True; Q = P.copy()
    for _ in range(it): Q = smooth(Q, L, 1, .5, ~on); Q = smooth(Q, L, 1, -.52, ~on)
    A = adjacency(g['Fw'], n); D = np.where(on[:, None], Q - P, 0); S = D.copy(); f = on.astype(float)
    for _ in range(3): f = np.maximum(f, .65 * np.asarray(A.multiply(f[None, :]).max(1).todense()).ravel()); S = np.where(on[:, None], D, smooth(S, A, 1, 1.0))
    return P + S * np.where(on, 1, f)[:, None]
