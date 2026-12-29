# garments.py: the jersey (hanging over the waistband) and the shorts, draped on whoever wears them. Where a panel is cut is asked of the
# reference body (Dress.P, the kit male's metres): the same vertices, so the same place, on every body. The cloth lies on the wearer (Dress.R).
from cloth import *
import math
deg = math.radians
SIM = {'LeftArm': axis_angle((0, 0, 1), deg(-52)), 'RightArm': axis_angle((0, 0, 1), deg(52)), 'LeftUpLeg': axis_angle((0, 0, 1), deg(9)), 'RightUpLeg': axis_angle((0, 0, 1), deg(-9))}
BELT_TOP, BELT_LOW, HEM, TAIL = 1.036, 0.998, 0.572, 0.925         # the waistband's edges, the shorts' hem (the knee joint is at 0.488), the jersey's hem
curve = lambda x, xs, ys: np.interp(x, xs, ys)
from scipy.interpolate import PchipInterpolator
def pch(xs, ys): f = PchipInterpolator(xs, ys); return lambda x: f(np.clip(x, xs[0], xs[-1]))
ARMHOLE = pch([1.23, 1.268, 1.282, 1.302, 1.335, 1.37, 1.41, 1.45, 1.50], [.34, .30, .182, .163, .150, .1425, .1395, .141, .146])      # |x| of the armhole's edge by height
SEAM_Z = pch([.40, .60, .90, 1.0, 1.2, 1.32, 1.42, 1.47], [.035, .035, .030, .035, .034, .012, -.004, -.010])                      # where front meets back
def neck_field(p):
    """0 on the collar: a round scoop, deeper in front."""
    c = np.array([0, 1.468, .004]); v = p - c; a = np.arctan2(np.abs(v[:, 0]), v[:, 2]) / math.pi                                    # 0 = front, 1 = back
    r = pch([0, .18, .34, .5, .7, 1.0], [.113, .104, .085, .0745, .069, .064])(a); return np.linalg.norm(v * [1, 1, .95], axis=1) - r

class Dress:
    def __init__(s, body, cache=None):
        s.b = body; w = body['weld']; F, u, P, W, C = compact(w[body['idx']], *s._welded(w)); s.F, s.P, s.W, s.R = F, C, W, P; s.M = body['rig'].pose(SIM); s.loose = body['who'].get('kit', {}).get('loose', {})
        # the body the cloth lies on: its small bumps evened out (cloth bridges them)
        A = adjacency(F, len(P)); y, ax = C[:, 1], np.abs(C[:, 0]); N = vnormals(P, F); Q = taubin(P, A, 14)
        k = smoothstep(1.17, 1.22, y) * smoothstep(1.34, 1.29, y) * smoothstep(.13, .11, ax); s.Ps = P + (Q - P) * k[:, None]                                     # the chest
        c = smoothstep(.74, .80, y) * smoothstep(1.0, .93, y) * smoothstep(.13, .06, ax); fr = smoothstep(.02, .06, P[:, 2]); s.Ps = s.Ps + (smooth(s.Ps, A, 30) - s.Ps) * (c * fr)[:, None]
        for _ in range(40): s.Ps = s.Ps + N * (np.maximum(((smooth(s.Ps, A, 1, 1.0) - s.Ps) * N).sum(1), 0) * c * (1 - fr))[:, None]                   # behind: only filled, never flattened
        s.S = skin(s.Ps, W, s.M)
        import os
        if cache and os.path.exists(cache): z = np.load(cache); f = Field.__new__(Field); f.d, f.lo, f.h, f.n = z['d'], z['lo'], float(z['h']), z['n']; s.field = f
        else:
            s.field = Field(s.S, F, (-.50, .36, -.30), (.50, 1.56, .32))
            if cache: np.savez(cache, d=s.field.d, lo=s.field.lo, h=s.field.h, n=s.field.n)
    def _welded(s, w):
        n = w.max() + 1; P = np.zeros((n, 3)); W = np.zeros((n, 22)); C = np.zeros((n, 3)); P[w] = s.b['p']; W[w] = s.b['W']; C[w] = s.b['c']; return P, W, C
    def surface(s, keep, offset, it=60, field=None):
        """A taut cloth surface over the kept faces: (sim place 3, bind place 3, weights 22) per vertex."""
        m = keep(s.P)[s.F].all(1); F, u, X, p, W = compact(s.F[m], s.S, s.P, s.W); 
        for _ in range(2): X, F, p, W = subdivide(X, F, p, W)
        A = adjacency(F, len(X)); L = [i for l in boundary_loop(F) for i in l]; fix = np.zeros(len(X), bool); fix[L] = True; off = offset(p)
        for _ in range(it): X = smooth(X, A, 2, .5, fix); X = push_out(field or s.field, X, off, 1)
        return F, np.c_[X, p, W]

def taubin(X, A, n):
    for _ in range(n): X = smooth(smooth(X, A, 1, .5), A, 1, -.53)
    return X
def rest_from(D, fx, fy):
    """Rest lengths from the taut surface D, eased by fx round the body and fy along it (functions of height)."""
    def r(e):
        a, b = D[e[:, 0]], D[e[:, 1]]; v = b - a; y = (a[:, 1] + b[:, 1]) / 2; return np.sqrt((fx(y) ** 2) * (v[:, 0] ** 2 + v[:, 2] ** 2) + (fy(y) * v[:, 1]) ** 2)
    return r

def over(d, H):
    """The body the jersey lies on: this one, grown out to the shorts it hangs over."""
    N = vnormals(d.S, d.F); dd, i = cKDTree(H['P']).query(d.S, k=6); t = ((H['P'][i] - d.S[:, None]) * N[:, None]).sum(-1).max(1); y = d.P[:, 1]; t = np.clip(t, 0, .034) * (dd[:, 0] < .05) * smoothstep(.80, .86, y) * smoothstep(1.075, 1.035, y) * (np.abs(d.P[:, 0]) < .27)
    A = adjacency(d.F, len(t)); S = d.S + N * smooth(t[:, None], A, 6); c = smoothstep(.80, .85, y) * smoothstep(1.10, 1.05, y) * (np.abs(d.P[:, 0]) < .27)
    for _ in range(90): S = S + N * (np.maximum(((smooth(S, A, 1, 1.0) - S) * N).sum(1), 0) * c)[:, None]      # hollows filled: cloth bridges the seat and the thighs
    return Field(S, d.F, (-.50, .70, -.30), (.50, 1.56, .32))
def jersey(d, H, h=0.0055, log='jersey'):
    b = d.b; lx = d.loose; field = over(d, H); off = lambda p: .0055 + .010 * smoothstep(1.24, 1.08, p[:, 1])
    keep = lambda P: (P[:, 1] > .87) & (P[:, 1] < 1.56) & (np.abs(P[:, 0]) < .27)
    F, X = d.surface(keep, off, field=field); x_, y_, z_ = X[:, 0], X[:, 4], X[:, 2]; c_ = (np.abs(x_) < .062) & (z_ < 0) & (y_ < 1.04); s_ = (np.abs(np.abs(x_) - .068) < .012) & (z_ < 0) & (y_ < 1.06); k_ = smoothstep(1.04, 1.00, y_[c_])
    i_ = cKDTree(y_[s_, None]).query(y_[c_, None], k=12)[1]; X[c_, 2] += (z_[s_][i_].mean(1) - z_[c_]) * k_; p = X[:, 3:6]                # straight across the seat, not into it
    F, X, _ = clip(F, X, p[:, 1] - TAIL); F, X, _ = clip(F, X, neck_field(X[:, 3:6]))
    F, X, _ = clip(F, X, ARMHOLE(X[:, 4]) - np.abs(X[:, 3]))
    c = components(F, len(X)); k = np.bincount(c).argmax(); F, u, X = compact(F[c[F[:, 0]] == k], X)
    panels = []
    for sgn, nm in ((1, 'front'), (-1, 'back')):
        f, x, _ = clip(F, X, sgn * (X[:, 5] - SEAM_Z(X[:, 4]))); c = components(f, len(x)); k = np.bincount(c).argmax(); f, u, x = compact(f[c[f[:, 0]] == k], x); q = x[:, 3:6]
        panels.append(Panel('jersey_' + nm, f, x, {'hem': q[:, 1] - TAIL, 'neck': neck_field(q), 'arm': ARMHOLE(q[:, 1]) - np.abs(q[:, 0]), 'seam': (q[:, 2] - SEAM_Z(q[:, 1]))}, ('hem', 'neck', 'arm', 'seam')))
        print('panel', panels[-1].name, 'tris', len(f), 'curves', [(a, len(i)) for a, i in panels[-1].curves], 'size', np.ptp(panels[-1].U, axis=0).round(3))
    X, U, Id, F, w, on = triangulate(panels, h)
    Fw, _, Xw = compact(w[F], first_of(w, X)); D = Xw[:, :3]; bind = Xw[:, 3:6]
    edge = np.zeros(w.max() + 1); 
    for i, o in enumerate(on):
        if 'neck' in o or 'arm' in o: edge[w[i]] = 1
    A = adjacency(Fw, len(D)); near = np.zeros(len(D)); near[edge > 0] = 1
    for _ in range(3): near = np.maximum(near, 0.8 * (np.asarray((A > 0) @ (near > 0)).ravel() > 0))
    base = rest_from(D, pch([.92, 1.0, 1.10, 1.22, 1.32, 1.42], np.array([1.0, 1.0, 1.0, 1.0, 1.0, 1.0]) + lx.get('jersey', 1.6) * np.array([.075, .07, .06, .035, .015, 0])), pch([.92, 1.10, 1.25, 1.35, 1.45], [1.0, 1.015, 1.015, 1.010, 1.0]))
    rest = lambda e: base(e) * np.where((near[e[:, 0]] > .7) & (near[e[:, 1]] > .7), .93, 1.0)      # the binding draws the neck and armholes in
    pin = (bind[:, 1] > 1.440) & (np.abs(bind[:, 2] - SEAM_Z(bind[:, 1])) < .022)                                     # it hangs from the shoulder seams
    P = drape(D, Fw, rest, field, gap=lambda P: np.where(P[:, 1] < BELT_TOP + .02, .0060, .0040), pin=(pin, push_out(field, D[pin].copy(), np.full(pin.sum(), .0045), 6)), g=-5.0, sub=20, steps=360, bend=lx.get('bend', 1.2e-3), wind=stir(D, lx.get('stir', 1.0)), log=log)
    return dict(panels=panels, U=U, Id=Id, F=F, w=w, on=on, P=P, Fw=Fw, bind=bind, W=Xw[:, 6:28], name='jersey', D=D, over=H)

def stir(D, k, seed=41):
    """What makes a worn shirt fold: he has turned and leaned in it. A slow push that swings round him and dies away, so the cloth settles where
    it was left instead of hanging like a sheet on a line."""
    n = np.stack([fbm(D + s, 7, seed + s, 2) - .5 for s in range(3)], 1) * 2; low = smoothstep(1.36, 1.10, D[:, 1])[:, None]
    def f(P, it): a = min(1, it / 40) * max(0, 1 - it / 230); t = it / 26; r = np.stack([P[:, 2], 0 * P[:, 0], -P[:, 0]], 1); return k * a * low * (14 * r * math.sin(t) / .15 + 5 * n * [1, .4, 1] + np.array([0, 2.4 * math.sin(t * .7), 0]))
    return f
def first_of(w, X): o = np.empty((w.max() + 1, X.shape[1])); o[w[::-1]] = X[::-1]; return o
def tight(f, P, m):
    """Onto the surface m off the body, sideways only (a belt does not lift the cloth)."""
    for _ in range(12):
        sd, g = query(f, P); g = g * [1, 0, 1]; g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9); P = P + g * (m - sd)[:, None] * .7
    return P

def shorts(d, h=0.0055, log='shorts'):
    off = lambda p: curve(p[:, 1], [.50, .57, .70, .84, .93, 1.04], [.034, .031, .023, .014, .009, .008])
    keep = lambda P: (P[:, 1] > .47) & (P[:, 1] < 1.09) & (np.abs(P[:, 0]) < .27)
    F, X = d.surface(keep, off, it=50); F, X, _ = clip(F, X, BELT_TOP - X[:, 4]); F, X, _ = clip(F, X, X[:, 4] - HEM)
    X = np.c_[X, smooth(X[:, :1], adjacency(F, len(X)), 12)]; panels = []
    for sx, sn in ((1, 'L'), (-1, 'R')):
        f0, x0, _ = clip(F, X, sx * X[:, -1])
        for sgn, nm in ((1, 'front'), (-1, 'back')):
            q = x0[:, 3:6]; f, x, _ = clip(f0, x0, sgn * (q[:, 2] - SEAM_Z(q[:, 1]))); c = components(f, len(x)); k = np.bincount(c).argmax(); f, u, x = compact(f[c[f[:, 0]] == k], x); q = x[:, 3:6]
            panels.append(Panel(f'shorts_{nm}_{sn}', f, x, {'waist': q[:, 1] - BELT_TOP, 'hem': q[:, 1] - HEM, 'centre': x[:, -1], 'seam': q[:, 2] - SEAM_Z(q[:, 1])}, ('waist', 'hem', 'centre', 'seam')))
            print('panel', panels[-1].name, 'tris', len(f), 'curves', [(a, len(i)) for a, i in panels[-1].curves], 'size', np.ptp(panels[-1].U, axis=0).round(3))
    X, U, Id, F, w, on = triangulate(panels, h); Fw, _, Xw = compact(w[F], first_of(w, X)); D = Xw[:, :3]; bind = Xw[:, 3:6]
    base = rest_from(D, pch([.5, .7, .9, 1.0, 1.05], [1.045, 1.05, 1.065, 1.08, 1.0]), pch([.5, .7, .9, .98, 1.05], [1.03, 1.045, 1.045, 1.04, 1.0]))
    pin = bind[:, 1] > BELT_LOW; t = tight(d.field, D[pin].copy(), .0095)
    P = drape(D, Fw, base, d.field, gap=lambda P: np.full(len(P), .0045), pin=(pin, t), steps=300, bend=d.loose.get('bend', 1.2e-3) * 1.5, log=log)
    return dict(panels=panels, U=U, Id=Id, F=F, w=w, on=on, P=P, Fw=Fw, bind=bind, W=Xw[:, 6:28], name='shorts', D=D)

# ── the game mesh: the same pattern at a wider spacing, laid on the draped cloth, its edges turned in to the skin ─────────────────
def calm(W, bind):
    """Below the strap a tank hangs from the chest, not from the arm: the arm's pull is handed to the spine there."""
    W = W.copy(); k = smoothstep(1.27, 1.36, bind[:, 1])
    for S_ in ('Left', 'Right'):
        for bn, lo in (('Arm', .10), ('Shoulder', .55)): q = W[:, B[S_ + bn]]; f = lo + (1 - lo) * k; W[:, B['Spine2']] += q * (1 - f); W[:, B[S_ + bn]] = q * f
    return W
def fair_edges(g, A, it=170):
    """A bound edge runs in one clean line: the open edges (and the cloth just inside them) are evened out along themselves."""
    F = g['Fw']; e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); E = u[c == 1]; n = len(g['P']); L = coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr()
    P = g['P'].copy(); on = np.zeros(n, bool); on[E] = True; Q = smooth(P, L, it, .5, ~on); hem = np.zeros(n, bool)
    for i, o in enumerate(g['on']): hem[g['w'][i]] |= 'hem' in o
    Q[hem] = smooth(P, L, it // (10 if g['name'] == 'shorts' else 2), .5, ~on)[hem]      # a long smoothing draws a ring in: the bound edges are laid out again on the skin (lay_edge), a hem is not
    D = np.where(on[:, None], Q - P, 0); w = on.astype(float); M = D.copy(); f = w.copy()
    for _ in range(4): f = np.maximum(f, .7 * np.asarray(A.multiply(f[None, :]).max(1).todense()).ravel()); M = np.where(on[:, None], D, smooth(M, A, 1, 1.0))
    return P + M * np.where(on, 1, f)[:, None]
def hang_hem(g, reach=.085, low=.060):
    """The jersey's tail hangs: its lower edge is one level sweep and falls straight from the cloth above. The drape let the last few
    centimetres ride up and roll in where they lay on the shorts, which read as a balloon."""
    P = g['P'].copy(); hem = np.unique([g['w'][i] for i, o in enumerate(g['on']) if 'hem' in o]); c = P[hem][:, [0, 2]].mean(0); q = P[:, [0, 2]] - c; ang = np.arctan2(q[:, 1], q[:, 0]); r = np.linalg.norm(q, axis=1); n = 96; at = (np.arange(n) + .5) / n * 2 * math.pi - math.pi
    def ring(v, m):      # a value round the body, by angle, evened over a few centimetres
        x = np.array([np.average(v[m], weights=np.exp(-((np.angle(np.exp(1j * (ang[m] - t)))) / .10) ** 2) + 1e-9) for t in at]); return lambda a: np.interp(a, np.r_[at - 2 * math.pi, at, at + 2 * math.pi], np.tile(x, 3))
    m = np.zeros(len(P), bool); m[hem] = True; now = ring(P[:, 1], m); basis = lambda a: np.stack([np.ones_like(a), np.cos(a), np.sin(a), np.cos(2 * a), np.sin(2 * a)], 1); k = np.linalg.lstsq(basis(at), now(at), rcond=None)[0]; want = lambda a: basis(a) @ k
    h = P[:, 1] - now(ang); P[:, 1] += (want(ang) - now(ang)) * smoothstep(reach, 0, h); h = P[:, 1] - want(ang); band = (h > low - .012) & (h < low + .012); out = ring(r, band)(ang) + .004; grow = np.maximum(0, out - r) * smoothstep(low, .022, h); P[:, [0, 2]] += q / np.maximum(r, 1e-6)[:, None] * grow[:, None]; return P
class Hi:
    """The draped cloth, read at any pattern point."""
    def __init__(s, d, g, relax):
        A = adjacency(g['Fw'], len(g['P'])); s.g = g; W0 = calm(g['W'], g['bind']); g['Ws'] = smooth(W0, A, 25); y_ = g['bind'][:, 1]; k = (smoothstep(.70, .80, y_) if g['name'] == 'shorts' else smoothstep(1.08, 1.0, y_))[:, None]; g['Ws'] = g['Ws'] * (1 - k) + smooth(W0, A, 110) * k; 
        if g['name'] == 'jersey':
            y_ = g['bind'][:, 1]; k = smoothstep(1.30, 1.38, y_)[:, None]; near = lambda T, X, W: (lambda dd, i: np.einsum('nk,nkd->nd', (1 / (dd + 1e-3)) / (1 / (dd + 1e-3)).sum(1, keepdims=True), W[i]))(*cKDTree(X).query(T, k=4)); g['Ws'] = g['Ws'] * (1 - k) + smooth(near(g['P'], d.S, d.W), A, 14) * k; q = g['over']; k = smoothstep(1.085, 1.02, g['P'][:, 1])[:, None]; g['Ws'] = g['Ws'] * (1 - k) + near(g['P'], q['P'], q['Ws']) * k      # read where the cloth lies, not where it was cut
        if g['name'] == 'jersey':      # the armhole lies on him: hanging open under the arm it showed the jersey's dark inside (check.py found it)
            on = np.zeros(len(g['P']), bool)
            for v, o in enumerate(g['on']): on[g['w'][v]] |= 'arm' in o
            dist = cKDTree(g['bind'][on]).query(g['bind'])[0]; k = smoothstep(.055, .008, dist)[:, None]; n = vnormals(d.S, d.F); dd, i = cKDTree(d.S).query(g['P'], k=4); q = 1 / (dd + 1e-3); q /= q.sum(1, keepdims=True); base = np.einsum('nk,nkd->nd', q, d.S[i]); nn = np.einsum('nk,nkd->nd', q, n[i]); nn /= np.linalg.norm(nn, axis=1, keepdims=True); off = ((g['P'] - base) * nn).sum(1, keepdims=True)
            g['P'] = g['P'] - nn * np.maximum(off - .0065, 0) * k; g['Ws'] = g['Ws'] * (1 - k) + np.einsum('nk,nkb->nb', q, d.W[i]) * k; g['Ws'] = smooth(g['Ws'], A, 6)
        if g['name'] == 'jersey':      # the tail hangs across the seat: no sharp fold drawn into the crease (sideways and depth only, its height kept)
            P = g['P']; k = (np.exp(-(P[:, 0] / .050) ** 2) * smoothstep(1.10, 1.02, P[:, 1]) * (P[:, 2] < 0))[:, None]; Q = smooth(P, A, 220); Q[:, 1] = P[:, 1]; g['P'] = P * (1 - k) + Q * k
        if g['name'] == 'jersey': g['P'] = hang_hem(g)
        g['P'] = fair_edges(g, A); g['Pb'] = unskin(g['P'], g['Ws'], d.M); g['Pb'] = fair_edges({**g, 'P': g['Pb']}, A, 60); g['Pr'] = smooth(g['Pb'], A, relax); s.t = {}
        for pi in range(len(g['panels'])): f = g['F'][(g['Id'][g['F'][:, 0]] == pi)]; s.t[pi] = (f, cKDTree(g['U'][f].mean(1)))
    def at(s, pi, u, *X):
        f, t = s.t[pi]; U = s.g['U']; _, c = t.query(u, k=16); q = u[:, None]; a, b, d = (U[f[c][..., i]] for i in range(3)); den = (b[..., 0] - a[..., 0]) * (d[..., 1] - a[..., 1]) - (d[..., 0] - a[..., 0]) * (b[..., 1] - a[..., 1])
        w1 = ((q[..., 0] - a[..., 0]) * (d[..., 1] - a[..., 1]) - (d[..., 0] - a[..., 0]) * (q[..., 1] - a[..., 1])) / den; w2 = ((b[..., 0] - a[..., 0]) * (q[..., 1] - a[..., 1]) - (q[..., 0] - a[..., 0]) * (b[..., 1] - a[..., 1])) / den
        W = np.stack([1 - w1 - w2, w1, w2], -1); i = W.min(-1).argmax(1); r = np.arange(len(u)); W = np.clip(W[r, i], 0, 1); W /= W.sum(1, keepdims=True); v = s.g['w'][f[c[r, i]]]
        return [np.einsum('nk,nkd->nd', W, x[v]) for x in X]
def game_mesh(d, g, h, hb, relax):
    hi = Hi(d, g, relax); X, U, Id, F, w, on = triangulate(g['panels'], h, hb); P = np.zeros((len(U), 3)); W = np.zeros((len(U), 22))
    for pi in range(len(g['panels'])): m = Id == pi; P[m], W[m] = hi.at(pi, U[m], g['Pr'], g['Ws'])
    n = np.bincount(w); 
    for a in (P, W): t = np.zeros((len(n), a.shape[1])); np.add.at(t, w, a); a[:] = (t / n[:, None])[w]
    tags = [set() for _ in n]; 
    for i, o in enumerate(on): tags[w[i]] |= o
    return dict(P=P, W=W / W.sum(1, keepdims=True), U=U, Id=Id, F=F, w=w, on=on, tags=tags)
def loops_of(m, tag):
    """The open edges of the sewn mesh that run along a named curve, as ordered directed edges (a, b) of split vertices."""
    F, w = m['F'], m['w']; e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); k = set(map(tuple, w[e])); E = [(a, b) for a, b in e if (w[b], w[a]) not in k and tag in m['tags'][w[a]] and tag in m['tags'][w[b]]]; return np.array(E)
def follow(m, fine):
    """The phone's cloth near a bound edge stands where the finished desktop cloth does (same pattern point), so the one painted stripe is
    even on both."""
    hi = object.__new__(Hi); nf = fine['nf']; F = fine['F'][:nf]; hi.g = dict(U=fine['U'], w=fine['w']); hi.t = {}; X = first_of(fine['w'], fine['P'])
    for pi in np.unique(fine['Id']): f = F[fine['Id'][F[:, 0]] == pi]; hi.t[pi] = (f, cKDTree(fine['U'][f].mean(1)))
    Q = np.zeros_like(m['P'])
    for pi in hi.t: i = m['Id'] == pi; Q[i] = hi.at(pi, m['U'][i], X)[0]
    n = np.bincount(m['w']); t = np.zeros((len(n), 3)); np.add.at(t, m['w'], Q); Q = (t / n[:, None])[m['w']]; line = np.concatenate([c for L in fine['line'].values() for c in L]); k = smoothstep(.040, .020, cKDTree(line).query(m['P'])[0])[:, None]; m['P'] = m['P'] * (1 - k) + Q * k; return m
def lay_edge(m, tag, S, lift, reach=.030, soft=.022):
    """A bound edge on the mesh that ships: one even line, held `lift` over the skin that ships (S: that skin as a BVH), the cloth within
    `reach` moving with it. The draped edge was even, but a coarse mesh samples it unevenly and a thinned skin came up through it."""
    from mathutils import Vector
    w = m['w']; E = w[loops_of(m, tag)]; nxt = {int(a): int(b) for a, b in E}; n = w.max() + 1; P = np.zeros((n, 3)); P[w] = m['P']; left = set(nxt); D = np.zeros((n, 3)); line = []
    near = lambda q: (lambda r: (np.array(r[0]), np.array(r[1])))(S.find_nearest(Vector(q.tolist())))
    while left:
        a = next(iter(left)); L = [a]; left.discard(a)
        while nxt[L[-1]] in left: L.append(nxt[L[-1]]); left.discard(L[-1])
        X = P[L]; s = np.r_[0, np.cumsum(np.linalg.norm(np.roll(X, -1, 0) - X, axis=1))]; T = s[-1]; s = s[:-1]; ds = np.abs(s[:, None] - s[None]); ds = np.minimum(ds, T - ds); seg = (np.roll(np.r_[s[1:], T], 0) - s + np.roll(np.r_[s[1:], T] - s, 1)) / 2
        gk = lambda r: (lambda k: k / k.sum(1, keepdims=True))(np.exp(-(ds / r) ** 2 / 2) * seg); K, k1 = gk(soft), gk(.010); low = K @ X; Y = low + K @ (X - low)      # the low pass, its shrinking given back once
        for it in range(40):      # level and even in turn: every correction is itself smooth along the line, so no point is pushed alone
            on = [near(q) for q in Y]; p = np.array([o[0] for o in on]); k = k1 @ np.array([o[1] for o in on]); k /= np.linalg.norm(k, axis=1, keepdims=True); hgt = ((Y - p) * k).sum(1); Y = Y + k * (k1 @ np.where(hgt < lift, (lift - hgt) * 1.3, (lift - hgt) * .5))[:, None]
            if it < 34: low = k1 @ Y; Y = low + .55 * (k1 @ (Y - low))
        D[L] = Y - X; line += L; m.setdefault('line', {}).setdefault(tag, []).append(np.r_[Y, Y[:1]])
    t = cKDTree(P[line]); d, i = t.query(P, k=4); q = 1 / (d + 1e-3) ** 2; q /= q.sum(1, keepdims=True); f = smoothstep(reach, 0, d[:, 0])[:, None]; P2 = P + np.einsum('nk,nkd->nd', q, D[line][i]) * f; P2[line] = P[line] + D[line]
    for v in np.flatnonzero((d[:, 0] < reach) & (d[:, 0] > 0)): p, k = near(P2[v]); P2[v] += k * max(0, .85 * lift - (P2[v] - p) @ k)
    m['P'] = P2[w]; return m
def turn_in(m, tag, rings, uvstep):
    """Turn an edge in: rings = functions (P, N, W) → (P, W) of the next row; the pattern coordinates run back into the cloth."""
    E = loops_of(m, tag); v = np.unique(E); Nw = vnormals(m['P'], m['F'], m['w']); prev = v; at = {a: i for i, a in enumerate(v)}; ids = v
    # the way into the cloth, on the pattern: off the edge's own direction
    dr = np.zeros((len(v), 2)); U = m['U']; third = {}
    for f in m['F']:
        for k in range(3): third[(f[k], f[(k + 1) % 3])] = f[(k + 2) % 3]
    for a, b in E:
        t = U[b] - U[a]; q = np.array([-t[1], t[0]]); q = q * np.sign(q @ (U[third[(a, b)]] - U[a])); q /= np.linalg.norm(q) + 1e-12; dr[at[a]] += q; dr[at[b]] += q
    dr /= np.linalg.norm(dr, axis=1, keepdims=True); 
    for r, st in zip(rings, uvstep):
        P2, W2 = r(m['P'][v], Nw[v], m['W'][v]); new = len(m['P']) + np.arange(len(v)); m['P'] = np.r_[m['P'], P2]; m['W'] = np.r_[m['W'], W2]; m['U'] = np.r_[m['U'], U[v] + dr * st]; m['Id'] = np.r_[m['Id'], m['Id'][v]]
        nw = m['w'].max() + 1; uq, inv = np.unique(m['w'][v], return_inverse=True); m['w'] = np.r_[m['w'], nw + inv]; m['on'] = m['on'] + [set() for _ in v]; m['tags'] = m['tags'] + [set() for _ in uq]
        a, b = np.array([at[x] for x in E[:, 0]]), np.array([at[x] for x in E[:, 1]]); m['F'] = np.r_[m['F'], np.stack([ids[b], ids[a], new[a]], 1), np.stack([ids[b], new[a], new[b]], 1)]; ids = new
        # both sides of a seam stay one place
        for x in (m['P'], m['W']): t = np.zeros((len(uq), x.shape[1])); np.add.at(t, inv, x[new]); x[new] = (t / np.bincount(inv)[:, None])[inv]
    return m
