# hood.py: a hood that lies down, as a second cloth over a finished top: the lined opening stands round the neck, crosses at the throat, and the bag hangs
# down the back. It is drawn as a cross-section that changes round the neck, laid flat, then left to hang by the same cloth simulation in every pose.
from garment import *
from cloth import lscm
# round the neck from the throat (0) to the nape (180): how far out over the shoulders (cm, along the cloth under it) and how high off it each fold of the section is
TURN = [-16, 0, 45, 90, 135, 180, 225]      # (past the nape: the other side, so it runs level through the middle)
OUT = np.array([[.05, .15, .35, .6, .9, 1.2, 1.5, 1.2], [.1, .4, 1.0, 1.6, 2.3, 3.0, 3.5, 2.9], [.1, .7, 1.9, 3.0, 4.2, 5.3, 6.0, 5.1], [.1, .9, 2.7, 4.4, 6.2, 7.8, 8.6, 7.4], [.1, .9, 2.5, 5.0, 8.4, 11.8, 13.4, 11.8], [.1, .6, 1.5, 4.6, 9.2, 14.6, 17.8, 16.0]]) / 100
HIGH = np.array([[.35, .5, .75, .8, .75, .6, .45, .4], [.35, .9, 1.6, 1.75, 1.5, 1.0, .5, .4], [.35, 1.7, 3.0, 3.1, 2.6, 1.6, .6, .4], [.35, 2.3, 4.3, 4.3, 3.6, 2.2, .7, .4], [.35, 2.4, 4.9, 5.5, 5.1, 3.8, 1.4, .45], [.35, 2.6, 5.6, 6.3, 6.0, 4.8, 1.9, .5]]) / 100
RIM = 2      # which fold is the opening's edge
def flatten(P, F, U, it=120):
    """As rigid as can be, from a drawn start (a collar has no plane to start from)."""
    from scipy.sparse.linalg import splu
    n = len(P); e1 = P[F[:, 1]] - P[F[:, 0]]; e2 = P[F[:, 2]] - P[F[:, 0]]; x1 = np.linalg.norm(e1, axis=1); ux = e1 / x1[:, None]; nn = np.cross(e1, e2); uy = np.cross(nn / np.linalg.norm(nn, axis=1)[:, None], ux); q = np.stack([np.zeros((len(F), 2)), np.stack([x1, 0 * x1], 1), np.stack([(e2 * ux).sum(1), (e2 * uy).sum(1)], 1)], 1)
    d = U[F]; s = np.sign(((d[:, 1, 0] - d[:, 0, 0]) * (d[:, 2, 1] - d[:, 0, 1]) - (d[:, 2, 0] - d[:, 0, 0]) * (d[:, 1, 1] - d[:, 0, 1])).sum()); q[..., 1] *= s; I, J, V, w = [], [], [], []
    for k in range(3):
        a, b, c = q[:, k], q[:, (k + 1) % 3], q[:, (k + 2) % 3]; u, v = b - a, c - a; cw = np.maximum((u * v).sum(1) / np.maximum(np.abs(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]), 1e-12), .05) / 2; w.append(cw); i, j = F[:, (k + 1) % 3], F[:, (k + 2) % 3]; I += [i, j, i, j]; J += [j, i, i, j]; V += [-cw, -cw, cw, cw]
    lu = splu((csr_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (n, n)) + csr_matrix(([1e-6], ([0], [0])), (n, n))).tocsc()); U = U.copy()
    for _ in range(it):
        S = sum(w[k][:, None, None] * np.einsum('fa,fb->fab', U[F[:, (k + 1) % 3]] - U[F[:, (k + 2) % 3]], q[:, (k + 1) % 3] - q[:, (k + 2) % 3]) for k in range(3)); a, b = S[:, 0, 0] + S[:, 1, 1], S[:, 1, 0] - S[:, 0, 1]; r = np.maximum(np.hypot(a, b), 1e-15); R = np.stack([np.stack([a, -b], 1), np.stack([b, a], 1)], 1) / r[:, None, None]; rhs = np.zeros((n, 2))
        for k in range(3): t = np.einsum('fab,fb->fa', R, q[:, (k + 1) % 3] - q[:, (k + 2) % 3]) * w[k][:, None]; np.add.at(rhs, F[:, (k + 1) % 3], t); np.add.at(rhs, F[:, (k + 2) % 3], -t)
        U = np.stack([lu.solve(rhs[:, 0]), lu.solve(rhs[:, 1])], 1)
    return U
def design(gs, nu=56):
    """The section round the neck: points (2 sides, nu round, rows), on the top as it was cut. Row 0 lies on the neck inside, the last is tucked under the bag."""
    P, F = gs['X'][:, :3], gs['Fw']; A = adjacency(F, len(P)); N = vnormals(smooth(P, A, 12), F); Ns = vnormals(smooth(P, A, 60), F); body = np.isin(np.arange(len(P)), gs['w'][np.array([gs['panels'][i].kind == 'body' for i in gs['Id']])]); t = cKDTree(P); neck = np.array([i for i, o in enumerate(gs['on_w']) if 'neck' in o]); c = P[neck].mean(0)
    a = np.degrees(np.arctan2(np.abs(P[neck, 0] - c[0]), P[neck, 2] - c[2])); turn = np.linspace(-16, 180, nu); fine = np.linspace(0, 1, 25); at = np.interp(np.arange(8), [0, 1, 2, 3, 4, 5, 6, 7], np.array([0, 5, 9, 12, 15, 19, 22, 24]) / 24); out = PchipInterpolator(at, PchipInterpolator(TURN, np.r_[OUT, OUT[4:5]])(turn), axis=1)(fine); high = PchipInterpolator(at, PchipInterpolator(TURN, np.r_[HIGH, HIGH[4:5]])(turn), axis=1)(fine); X = np.zeros((2, nu, 25, 3)); foot = np.zeros((2, nu, 25), int)
    for si, sx in enumerate((1, -1)):
        side = neck[(P[neck, 0] - c[0]) * sx > -.004]; an = np.degrees(np.arctan2((P[side, 0] - c[0]) * sx, P[side, 2] - c[2])); o = np.argsort(an); r = np.interp(np.abs(turn), an[o], np.linalg.norm(P[side][:, [0, 2]] - c[[0, 2]], axis=1)[o]); y = np.interp(np.abs(turn), an[o], P[side][o, 1]); th = np.radians(turn); p = np.stack([c[0] + sx * np.sin(th) * r, y, c[2] + np.cos(th) * r], 1)
        ph = np.radians(np.interp(turn, [-16, 0, 45, 90, 135, 180], [2, 4, 50, 98, 160, 180])); go = np.stack([sx * np.sin(ph), 0 * ph - .35, np.cos(ph)], 1); q = p.copy(); walk = [q]; step = .004
        for _ in range(60):
            _, i = t.query(q, k=8); n = Ns[i].mean(1); n /= np.linalg.norm(n, axis=1, keepdims=True); v = go - n * (go * n).sum(1, keepdims=True); v /= np.linalg.norm(v, axis=1, keepdims=True); q = q + v * step; _, i = t.query(q, k=8); q = q - n * ((q - P[i].mean(1)) * n).sum(1, keepdims=True); walk.append(q)
        walk = np.stack(walk, 1); from scipy.ndimage import gaussian_filter1d; walk = gaussian_filter1d(walk, 1.5, axis=0, mode='nearest'); d = np.arange(61) * step
        for j in range(nu):
            b = np.stack([np.interp(out[j], d, walk[j, :, k]) for k in range(3)], 1); _, i = t.query(b, k=6); n = Ns[i].mean(1); n = n + np.array([0, 1., 0]) * (.5 * math.sin(math.radians(max(0, turn[j]))) + 2.6 * smoothstep(100, 175, turn[j]) * smoothstep(.10, .015, out[j]))[:, None]; n /= np.linalg.norm(n, axis=1, keepdims=True); X[si, j] = b + n * (high[j] + (.004 if si == 0 else 0) * smoothstep(30, 0, turn[j]) * smoothstep(0, 9, np.arange(25)))[:, None]; foot[si, j] = i[:, 0]
    for k in (0, 1, 2): X[:, -1, :, k] = X[:, -1, :, k].mean(0)      # the two halves meet down the middle of the back
    return X, foot, turn
def hood_panels(gs):
    X, foot, turn = design(gs); nu = X.shape[1]; r0 = 9; panels = []
    for lining, (a, b) in ((False, (r0, 25)), (True, (0, r0 + 1))):
        for si, sn in enumerate('LR'):
            G = X[si][:, a:b]; m = b - a; att = gs['X'][foot[si][:, a:b].ravel()][:, 3:28]; V = np.c_[G.reshape(-1, 3), att]; id_ = np.arange(nu * m).reshape(nu, m); q = np.stack([id_[:-1, :-1], id_[1:, :-1], id_[1:, 1:], id_[:-1, 1:]], -1).reshape(-1, 4); F = np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
            n = vnormals(V[:, :3], F); out = V[:, :3] - np.median(V[:, :3], 0); want = (n[:, 1] * 1.0).sum()      # the outside of the bag looks up and away; the lining looks up at the neck
            if want < 0: F = F[:, ::-1]
            along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G[:, m // 2], axis=0), axis=1))]; across = np.c_[np.zeros(nu), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), axis=1)]; U0 = np.stack([np.repeat(along, m), across.ravel()], 1)
            if (cross2_(U0, F) < 0): U0 = U0 * [-1, 1]
            U = flatten(V[:, :3], F, U0); i, j = np.divmod(np.arange(nu * m), m); p = object.__new__(Panel); keep = pattern_lscm(U); 
            try: p.__init__(('lining_' if lining else 'hood_') + sn, F, V, {'top': (j - (m - 1) if lining else j).astype(float), 'centre': (nu - 1 - i).astype(float), 'under': (j if lining else m - 1 - j).astype(float), 'front': i.astype(float)}, ('top', 'centre', 'under', 'front'))
            finally: keep()
            p.kind = 'lining' if lining else 'hood'; panels.append(p)
    return panels
def cross2_(U, F): d = U[F]; return ((d[:, 1, 0] - d[:, 0, 0]) * (d[:, 2, 1] - d[:, 0, 1]) - (d[:, 2, 0] - d[:, 0, 0]) * (d[:, 1, 1] - d[:, 0, 1])).sum()
def pattern_lscm(U):
    """Panel lays its piece flat itself; here it is given the flat piece."""
    import cloth; was = cloth.lscm; cloth.lscm = lambda P, F: U.copy()
    def back(): cloth.lscm = was
    return back
def run_hood(d, gs, h=.0065, poses=None):
    """Hung over the top it was cut on, along the same paths; its own shape is remembered weakly, so the bag keeps its room."""
    ps = hood_panels(gs); g = sew(ps, h); X = g['X']; n = g['n']; base = edge_dist(g, ('under',)); lining = np.zeros(n, bool); lining[g['w'][np.isin(g['Id'], [i for i, p in enumerate(ps) if p.kind == 'lining'])]] = True; rim = edge_dist(g, ('top',)); front = edge_dist(g, ('front',))
    k = np.full(n, .006); k = np.maximum(k, .20 * smoothstep(.012, .002, np.where(lining, base, 9))); k = np.maximum(k, .05 * smoothstep(.012, .0, np.where(lining, 9, base))); k = np.maximum(k, .10 * smoothstep(.03, .005, front)); g['stiff'] = 1 + 4 * smoothstep(.026, .018, rim)
    A = adjacency(g['Fw'], n); W = smooth(X[:, 6:28] / X[:, 6:28].sum(1, keepdims=True), A, 30, .5); arm = [B[s + b] for s in ('Left', 'Right') for b in ('Arm', 'ForeArm', 'Hand')]; W[:, B['Spine2']] += W[:, arm].sum(1); W[:, arm] = 0; M = posed(d.b['rig'], STAND); tie = dict(v=np.arange(n), k=k, off=np.zeros(n), W=W, p=unskin(X[:, :3], W, M)); sk = Skin(d, lambda d: use_top(d, False))
    c = Cloth(d, g, sk, under=Under(gs, gs['runs']), sewn=tie, gap=.0040, over=.0045, bend=9e-3, thick=.0065); K = key_poses(); idle = K['idle']; out = {}; c.go([STAND] * 60 + path_to(STAND, idle, 40, 50), 'settle'); out['idle'] = c.P.copy(); P0, V0 = c.P.copy(), c.V.copy()
    for q in ([q for q in gs['poses'] if q != 'idle'] if poses is None else poses): c.P, c.V = P0.copy(), V0 * 0; out[q] = c.go(path_to(idle, K[q]), q)
    g['poses'] = out; g['kind'] = 'hood'; g['who'] = d.name; return g
