# hoodie_net.py: the hoodie the game wears, from the two cloths hoodie.py simulated: one net for computers and one for phones, its pocket and cords, one sheet
# of pictures for both, in a file of its own that any finished body of that build puts on (lib/babylon/core/finishedClothes.ts).
#   <blender python> -P scripts/avatar/tailor/hoodie.py --who hero_one        (the drape, about four minutes)
#   <blender python> -P scripts/avatar/tailor/hoodie_net.py --who hero_one --out public/models/players/clothes
from hoodie import *; from sim import _q; from scipy.ndimage import gaussian_filter
R_, C_ = RIB, RIB_C
DESK_ROWS = {'hem': [(R_ + .007, R_ + .007, 0), (R_ + .001, R_ + .001, -.0004), (R_ - .002, R_ - .002, .0010), (R_ / 2, R_ / 2, .0014), (.0015, .0015, .0012), (0, -.0006, -.0004), (.0015, -.0028, -.0026), (.020, -.0215, -.0024)],
             'cuff': [(C_ + .007, C_ + .007, 0), (C_ + .001, C_ + .001, -.0004), (C_ - .002, C_ - .002, .0008), (C_ / 2, C_ / 2, .0011), (.0015, .0015, .0010), (0, -.0006, -.0004), (.0015, -.0028, -.0024), (.018, -.0195, -.0022)]}
PHONE_ROWS = {'hem': [(R_ + .002, R_ + .002, 0), (R_ - .002, R_ - .002, .0010), (.0004, 0, .0008), (.016, -.017, -.0022)], 'cuff': [(C_ + .002, C_ + .002, 0), (C_ - .002, C_ - .002, .0008), (.0004, 0, .0006), (.014, -.015, -.0020)]}
SIZE = {'desk': dict(top=.0190, hood=.0175, edge=dict(hem=.019, cuff=.015), rows=DESK_ROWS), 'phone': dict(top=.037, hood=.034, edge=dict(hem=.036, cuff=.030), rows=PHONE_ROWS)}
BODY, SLEEVE_, RIBS, LINING, CORD, METAL = range(6)      # what the player's colours go on by (the game's own list: finishedClothes.ts)
def clear_of(d, m, other, gap, most, where=None, smooth_=6, own=False):
    """In every pose this net is let out where another surface (points, faces, weights, all at rest) would come through it."""
    w = m['w']; f = np.unique(w, return_index=True)[1]; P, W, N = m['P'][f], m['W'][f], m['N'][f]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; A = adjacency(F, len(P)); need = np.zeros(len(P)); P2, F2, W2 = other
    for L in [clip_pose(k) for k in _q] + list(key_poses().values()):
        M = posed(d.b['rig'], L); q = skin(P2, W2, M); nq = vnormals(q, F2); p, np_ = skin(P, W, M, N); dd, i = cKDTree(q).query(p); a, b = q[i], nq[i]; h = ((p - a) * b).sum(1); need = np.maximum(need, np.where((dd < .035) & (np.abs(h) > dd * .6) & ((np_ * b).sum(1) > -.2) & (not own or np.minimum(W2[i], W).sum(1) > .25), gap - h, 0))
    if where is not None: need = need * where(P, f)
    o = np.clip(need, 0, most); o = np.maximum(smooth(o[:, None], A, smooth_, .6)[:, 0], o * .5); o = smooth(o[:, None], A, 2, .5)[:, 0]; nn = vnormals(smooth(P, A, 4), F); m['P'] = m['P'] + nn[w] * o[w][:, None]; shaded(d, m); print(f"  let out at {(o > .001).sum()} of {len(P)} points, most {o.max() * 1000:.0f} mm, {(need > most).sum()} wanted more", flush=True); return m
class OnNet:
    """A place on a piece's flat pattern, read off the finished net."""
    def __init__(s, m, piece): s.m = m; ok = (m['Id'][m['F']] == piece).all(1) & m['lift_ok'][m['F']].all(1); s.F = m['F'][ok]; s.U = m['UC']; s.t = cKDTree(s.U[s.F].mean(1))
    def __call__(s, u):
        _, c = s.t.query(u, k=min(24, len(s.F))); q = u[:, None]; a, b, d = (s.U[s.F[c][..., i]] for i in range(3)); den = cross2(b - a, d - a); den = np.where(np.abs(den) < 1e-14, 1e-14, den); w1 = cross2(q - a, d - a) / den; w2 = cross2(b - a, q - a) / den; W = np.stack([1 - w1 - w2, w1, w2], -1); i = W.min(-1).argmax(1); r = np.arange(len(u)); W = np.clip(W[r, i], 0, 1); W /= W.sum(1, keepdims=True); f = s.F[c[r, i]]; g = lambda x: np.einsum('nk,nkd->nd', W, s.m[x][f]); n = g('N'); return g('P'), n / np.linalg.norm(n, axis=1, keepdims=True), g('W')
def front_place(p):
    """The front piece's middle line: x of the middle, and the flat height of a height on the reference body."""
    c = np.abs(p.X[:, 0]) < .012; o = np.argsort(p.X[c, 4]); return p.U[c, 0].mean(), lambda y: float(np.interp(y, p.X[c, 4][o], p.U[c, 1][o]))
POCKET = dict(low=HEM_Y + RIB + .004, high=1.128 + (.122 if SHORT else 0), wide=.116 if SHORT else .128, top=.074 if SHORT else .078, turn=.16)      # metres on the reference body; the hand openings run from `turn` of the height up to the top corner
def pocket_half(t): return np.interp(t, [0, POCKET['turn'], 1], [POCKET['wide'], POCKET['wide'], POCKET['top']]) - .010 * np.sin(np.clip((t - POCKET['turn']) / (1 - POCKET['turn']), 0, 1) * math.pi)      # a soft hollow curve, as they are cut
def pocket(g, m, fine):
    p = g['panels'][0]; cx, Y = front_place(p); y0, y1 = Y(POCKET['low']), Y(POCKET['high']); H = y1 - y0; rd = OnNet(m, 0); nx, ny = (14, 10) if fine else (6, 5)
    ts = np.unique(np.r_[np.linspace(0, POCKET['turn'], 3 if fine else 2), np.linspace(POCKET['turn'], 1, ny - 2 if fine else ny - 1)]); s = np.linspace(-1, 1, nx + 1); e = .003
    rows = [(0., -.0010, 0)] + [(min(max(t, e / H), 1 - e / H), .0034, 0) for t in ts] + [(1., -.0010, 0)]; U, L, F, Uc = [], [], [], []
    for t, lift, _ in rows:
        hw = pocket_half(t); open_ = smoothstep(POCKET['turn'] - .02, POCKET['turn'] + .05, t) * smoothstep(1.0, .93, t); xs = np.r_[-1, s[0] + e / hw, s[1:-1], s[-1] - e / hw, 1] * hw; l = np.full(len(xs), lift); l[[0, -1]] = -.0010 * (1 - open_) + (.0068 * open_ if lift > 0 else 0); l[[1, -2]] = np.where(lift > 0, .0034 * (1 - open_) + .0072 * open_, lift); bow = np.exp(-((1 - np.abs(xs) / hw) * hw / .022) ** 2); l = np.where(lift > 0, np.maximum(l, .0034 + .0038 * open_ * bow) * (np.abs(xs) < hw - 1e-9) + l * (np.abs(xs) >= hw - 1e-9), l); U.append(np.stack([cx + xs, np.full(len(xs), y0 + t * H)], 1)); L.append(l)
    k, n = U[0].shape[0], len(U); U = np.concatenate(U); L = np.concatenate(L); Uc = U.copy(); id_ = np.arange(k * n).reshape(n, k); q = np.stack([id_[:-1, :-1], id_[:-1, 1:], id_[1:, 1:], id_[1:, :-1]], -1).reshape(-1, 4); F = [np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]]
    # the openings' turned-in lips: back under the cloth, in the dark
    rows_in = np.flatnonzero([POCKET['turn'] - .01 <= r[0] <= .999 and r[1] > 0 for r in rows]); base = len(U)
    for sd, col in ((-1, 0), (1, k - 1)): a = id_[rows_in, col]; u = U[a] - [sd * .013, 0]; b = len(U) + np.arange(len(a)); U = np.r_[U, u]; L = np.r_[L, np.full(len(a), .0012)]; Uc = np.r_[Uc, U[a] + [sd * .0035, 0]]; q = np.stack([a[:-1], a[1:], b[1:], b[:-1]], -1); F.append(np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]] if sd > 0 else np.r_[q[:, [0, 2, 1]], q[:, [0, 3, 2]]])
    P, N, W = rd(U); P = P + N * L[:, None]; F = np.concatenate(F); q = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); main = np.arange(len(F)) < len(F) - 0
    if (q[:len(id_.ravel())] * N[F[:len(id_.ravel()), 0]]).sum() < 0: F = F[:, ::-1]
    return dict(P=P, W=W, F=F, N=vnormals(P, F), UC=Uc, Id=np.zeros(len(P), int), zone=np.full(len(P), BODY))
CORDS = dict(x=.034, top=1.432, low=(1.232, 1.246), r=.0030)
def cords(g, m, fine):
    """Two flat-knit cords out from under the hood's crossing, down the chest, with metal ends."""
    p = g['panels'][0]; cx, Y = front_place(p); rd = OnNet(m, 0); out = []; sides, ns = (6, 17) if fine else (3, 7); fake = len(g['panels'])
    for sd, low in zip((1, -1), CORDS['low']):
        t = np.linspace(0, 1, ns); a, b = Y(CORDS['top']), Y(low); u = np.stack([cx + sd * (CORDS['x'] + .012 * t + .004 * np.sin(t * 5 + sd)), a + (b - a) * t], 1); P, N, W = rd(u); from scipy.ndimage import gaussian_filter1d as gf
        hang = gf(P, ns / 9, axis=0, mode='nearest'); lift = np.maximum(((P - hang) * N).sum(1), 0); lift = np.maximum(gf(lift, 1.), lift); C = hang + N * (lift + CORDS['r'] + .0006)[:, None]; W = gf(W, ns / 6, axis=0, mode='nearest'); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); S = np.cross(T, N); S /= np.linalg.norm(S, axis=1, keepdims=True); Nn = np.cross(S, T)
        r = np.full(ns, CORDS['r']); tip = t > 1 - .022 / (a - b); an = np.arange(sides + 1) / sides * 2 * math.pi; ring = lambda c, s_, n_, rr_: c + rr_ * (np.cos(an)[:, None] * s_ + np.sin(an)[:, None] * n_); rows = [(i, r[i], CORD) for i in range(ns) if not tip[i]] + [(-2, .0036, METAL), (-1, .0036, METAL), (-1, .0004, METAL)]
        c2 = lambda i: C[i]; V = np.concatenate([ring(C[i], S[i], Nn[i], q) for i, q, _ in rows]); Wv = np.concatenate([np.repeat(W[i][None], sides + 1, 0) for i, _, _ in rows]); z = np.concatenate([np.full(sides + 1, z_) for _, _, z_ in rows]); nr = len(rows); id_ = np.arange(nr * (sides + 1)).reshape(nr, -1); first = next(i for i, x in enumerate(rows) if x[2] == METAL); fs = []
        for i in range(nr - 1):
            if i == first - 1: continue
            q = np.stack([id_[i, :-1], id_[i, 1:], id_[i + 1, 1:], id_[i + 1, :-1]], -1); fs.append(np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        F = np.concatenate(fs); w = np.arange(len(V)).reshape(nr, -1); w[:, -1] = w[:, 0]; w = w.ravel(); N_ = vnormals(V, F, w); mid = np.repeat(np.stack([C[i] for i, _, _ in rows]), sides + 1, 0)
        if ((V - mid) * N_).sum() < 0: F = F[:, ::-1]; N_ = -N_
        vv = np.concatenate([np.full(sides + 1, i / (nr - 1) * (a - b)) for i in range(nr)]); uc = np.stack([.004 + np.tile(an / (2 * math.pi) * .019, nr) + (0 if sd > 0 else .028), vv + .004], 1); out.append(dict(P=V, W=Wv, F=F, N=N_, UC=uc, Id=np.full(len(V), fake), zone=z))
    return out
COLS = ('P', 'N', 'W', 'Id', 'UC', 'zone', 'P0', 'N0')
def merged(parts):
    off = 0; F = []
    for m in parts: F.append(m['F'] + off); off += len(m['P'])
    return dict({k: np.concatenate([m[k] for m in parts]) for k in m if k in COLS and all(k in q for q in parts)}, F=np.concatenate(F))
class Cord: """The cords' own place on the sheet."""; name = 'cords'; kind = 'cord'; curves = []; U = np.array([[0., 0], [.055, .24]]); X = np.zeros((2, 28))
def together(g, hd):
    """Both cloths as one garment for the pictures."""
    n, v, k = g['n'], len(g['U']), len(g['panels']); return dict(panels=g['panels'] + hd['panels'] + [Cord()], U=np.r_[g['U'], hd['U']], Id=np.r_[g['Id'], hd['Id'] + k], F=np.r_[g['F'], hd['F'] + v], w=np.r_[g['w'], hd['w'] + n], n=n + hd['n'], Fw=np.r_[g['Fw'], hd['Fw'] + n], poses={q: np.r_[g['poses'][q], hd['poses'][q]] for q in g['poses']}, shape=np.r_[g['shape'], hd['shape']], kind='hoodie')
SOLVE = {'idle': 1.4, 'up': 1.3, 'dunk': 1., 'shot': 1., 'guard': .8, 'crouch': .8, 'run_a': .7, 'run_b': .7, 'twist_a': .5, 'twist_b': .5}
def about_the_shoulder(d, g):
    """Round the shoulder and under the arm the cloth keeps the shares of the skin it was cut on, which raises cleanly (given to the arm alone, what hangs under the arm swung out beside a
    raised one like a wing); and its shape at rest is the one that serves every simulated pose best (least squares), held near the shape it was cut in."""
    n = g['n']; K = key_poses(); X = g['X'][:, 3:6]; x = np.abs(X[:, 0]); A_ = adjacency(g['Fw'], n); Mi = posed(d.b['rig'], K['idle']); raw = g['poses']['idle']
    r = smoothstep(.105, .165, x) * smoothstep(1.00, 1.14, X[:, 1]) * smoothstep(.40, .29, x); r = smooth(r[:, None], A_, 8, .5)[:, 0]
    Wc = g['X'][:, 6:28].copy(); side = np.sign(X[:, 0])
    for S_, k in (('Left', 1), ('Right', -1)):
        for b in ('Arm', 'ForeArm', 'Hand', 'Shoulder'): Wc[side * k < 0, B[S_ + b]] = 0
    Wc = smooth(Wc / np.maximum(Wc.sum(1, keepdims=True), 1e-9), A_, 6, .5); W = dense_w(*top4(g['Wl'] * (1 - r[:, None]) + Wc * r[:, None])); lam = .25 + 2.2 * r; A = lam[:, None, None] * np.eye(3); cut_ = X + vnormals(X, g['Fw']) * .006; b = lam[:, None] * cut_
    for k, o in SOLVE.items():
        if k not in g['poses']: continue      # (a quick look at a few poses)
        T = np.einsum('nb,bij->nij', W, posed(d.b['rig'], K[k])); R = T[:, :3, :3]; A = A + o * np.einsum('nji,njk->nik', R, R); b = b + o * np.einsum('nji,nj->ni', R, g['poses'][k] - T[:, :3, 3])
    P = np.linalg.solve(A, b[..., None])[..., 0]; Bs, G, _ = subdivide(d.R, d.F, d.W); Nb = vnormals(Bs, G); dd, i = cKDTree(Bs).query(P); h = ((P - Bs[i]) * Nb[i]).sum(1); P = P + Nb[i] * smooth(np.maximum(.0085 - h, 0)[:, None], A_, 3, .5) * (dd < .05)[:, None]      # never nearer the skin than a thick cloth lies
    shift = smooth((skin(P, W, Mi) - raw) * r[:, None], A_, 4, .5); g['poses']['idle'] = raw + shift; g['Wl'] = W; g['Pl'] = unskin(g['poses']['idle'], W, Mi); m = np.linalg.norm(shift, axis=1) * 1000; print(f'  about the shoulder: moved {m[r > .5].mean():.0f} mm standing, most {m.max():.0f}')
def on_the_seat(d, g, who):
    """A tail lies on the seat and goes where it goes (make.py ride): its lowest hand's breadth takes the shares of the trousers (or, until they are made, the shorts) under it. Hung from the
    spine alone it was cut through by the seat whenever the body arched back: every dunk, up to 4 % of what was seen of the hoodie (made_holds.py)."""
    Mi = posed(d.b['rig'], key_poses()['idle']); f = f'{APP}/public/models/players/clothes/trousers.{ {"hero_one": "him", "cast_one": "her"}[who]}.glb'; u = Worn(d, f, 'Cloth_trousers') if os.path.exists(f) else Worn(d, FILE(who), f'Kit_shorts_{who}'); ride(g, dict(poses={'idle': skin(u.P, u.W, Mi)}, Wl=u.W)); g['Pl'] = unskin(g['poses']['idle'], g['Wl'], Mi)
def let_down(d, m, by):
    """The waist-length hem, a little longer: it has to lie over the trousers' waistband with the arms up too. Measured in eleven poses: on a phone the front of the hem stood 8 to 23 mm above the band and the skin showed."""
    y = m['P'][:, 1]; lo = y[np.abs(m['P'][:, 0]) < .25].min(); m['P'] = m['P'].copy(); m['P'][:, 1] -= by * smoothstep(lo + .16, lo + RIB, y) * (np.abs(m['P'][:, 0]) < .27); shaded(d, m)
def dress(d, g, hd, who, tier):
    S = SIZE[tier]; fine = tier == 'desk'; k = len(g['panels']); u = Worn(d, FILE(who), f'Kit_shorts_{who}'); a = net(g, S['top'], dict(S['edge'], seam=S['top']), S['rows']); wear(d, g, a, 2 if fine else 5); a['lift_ok'] = np.array([ch >= 0 for ch in a['chart']]); a['zone'] = np.array([SLEEVE_ if g['panels'][i].kind == 'sleeve' else BODY for i in a['Id']]); rows = np.array([r if nm in S['rows'] else -1 for nm, r in a['row']]); a['rib'] = rows >= (2 if fine else 1)
    if SHORT: let_down(d, a, .014 if fine else .028)
    sk_ = subdivide(d.R, d.F, d.W); off_the_skin(d, a, gap=.0036, most=.010); clear_of(d, a, sk_, .0036 if fine else .0060, .012 if fine else .016, own=True)      # (the skin under it is drawn in places: nowhere may it come through)
    clear_of(d, a, (u.P[:], u.F, u.W), .0034, .008, where=lambda P, f: smoothstep(1.075, 1.045, P[:, 1]))
    h = net(hd, S['hood'], dict(seam=S['hood']), {}); wear(d, hd, h, 2 if fine else 4); h['lift_ok'] = np.ones(len(h['Id']), bool); lin = np.array([hd['panels'][i].kind == 'lining' for i in h['Id']]); h['zone'] = np.where(lin, LINING, BODY); head = [B['Neck'], B['Head']]; over_ = np.maximum(h['W'][:, head].sum(1, keepdims=True) - .25, 0); h['W'][:, head] *= 1 - over_ / np.maximum(h['W'][:, head].sum(1, keepdims=True), 1e-9); h['W'][:, B['Spine2']] += over_[:, 0]
    aw, ai = a['w'], np.unique(a['w'], return_index=True)[1]; fa = aw[a['F'][a['lift_ok'][a['F']].all(1)]]; keep = (fa[:, 0] != fa[:, 1]) & (fa[:, 1] != fa[:, 2]) & (fa[:, 0] != fa[:, 2]); clear_of(d, h, (a['P'][ai], fa[keep], a['W'][ai]), .0030, .012, smooth_=3)
    # a rib's line and the colour change on it: faces of the rib take their own copies of the points
    fr = a['rib'][a['F']].all(1); used = np.unique(a['F'][fr]); new = np.arange(len(a['P'])); new[used] = len(a['P']) + np.arange(len(used)); F = a['F'].copy(); F[fr] = new[F[fr]]; src = np.r_[np.arange(len(a['P'])), used]; q = {x: a[x][src] for x in COLS}; q['zone'][len(a['P']):] = RIBS; q['F'] = F
    left = np.flatnonzero(np.bincount(F.ravel(), minlength=len(src)) > 0); back = np.full(len(src), -1); back[left] = np.arange(len(left)); q = dict({x: q[x][left] for x in COLS}, F=back[F])
    h2 = {x: h[x] for x in (*COLS, 'F') if x != 'Id'}; h2['Id'] = h['Id'] + k; g2 = dict(g, panels=g['panels'] + hd['panels']); m = merged([q, h2, pocket(g, a, fine)] + cords(g2 | {'panels': g['panels'] + hd['panels']}, a, fine)); m['w'] = weld_ids(m['P'], 2e-6); cloth = merged([q, h2]); cloth['w'] = weld_ids(cloth['P'], 2e-6); return m, cloth

def sewing(g, sh, hood_near):
    """What the needle and the knitting machine leave, at their true size: height (metres), and how dark it is."""
    px = sh.px; Id, U = flat_places(sh, g); H = np.zeros(px * px); S = np.ones(px * px); texel = sh.side / px; soft = max(texel * .6, .0004); fine = texel < .0011; bump = lambda x, c, r: np.exp(-((x - c) / r) ** 2)
    for i, p in enumerate(g['panels']):
        if p.kind == 'cord': continue
        inward = np.sign(sum(cross2(p.U[ids[:-1]], p.U[ids[1:]]).sum() for _, ids in p.curves)); m = np.flatnonzero(Id.ravel() == i); u = U.reshape(-1, 2)[m]; h = np.zeros(len(m)); sh_ = np.ones(len(m)); ribbed = np.zeros(len(m), bool)
        for nm, ids in sorted(p.curves, key=lambda c: c[0] not in ('hem', 'cuff')):
            if nm in ('neck', 'under', 'front') or (nm == 'seam' and p.kind == 'sleeve' and p.X[ids, 4].mean() > ARM_Y): continue      # (over the arm the two halves are one piece of cloth)
            L = p.U[ids]; l = arc(L); pts = resample(L, max(3, int(l / .0008)), L)[0]; s = np.linspace(0, l, len(pts)); dd, j = cKDTree(pts).query(u, distance_upper_bound=.095); k = np.flatnonzero(np.isfinite(dd)); dd, j = dd[k], j[k]; t = np.gradient(pts, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); x = dd * np.sign(cross2(t[j], u[k] - pts[j])) * inward; at = s[j]
            stitch = lambda c, a=.00045, w=.0006: a * bump(x, c, max(w, soft)) * (.35 + .65 * (np.mod(at, .0038) < .0027) if fine else .7)
            if nm in ('hem', 'cuff'):
                D = RIB if nm == 'hem' else RIB_C; pitch = .0052; inn = smoothstep(D + texel * .5, D - texel * .5, x); c = np.cos(at * 2 * math.pi / pitch); h[k] += inn * (.00055 * c + .0002 * np.cos(x * 2 * math.pi / .0030) * (c > 0)); sh_[k] *= 1 - inn * (.13 - .13 * c); ribbed[k] |= x < D
                w = max(.0010, soft); h[k] -= .0010 * bump(x, D, w); sh_[k] *= 1 - .42 * bump(x, D, w * 1.5); wob = np.sin(at / .0068) * .6 + np.sin(at / .0041 + 1.7) * .4; up = np.maximum(x - D, 0); h[k] += .0011 * wob * np.exp(-up / .011) * smoothstep(0, .004, up); sh_[k] *= 1 - .10 * (.5 - .5 * wob) * np.exp(-up / .010) * (x > D)
            elif nm == 'top': h[k] += stitch(.0225) + stitch(.0275); sh_[k] *= 1 - .16 * bump(x, .025, max(.0030, soft * 1.5)); h[k] += .0005 * smoothstep(.0225, .019, x)
            else:
                w = max(.0009, soft); on = np.where(ribbed[k], .45, 1.); h[k] += on * (-.0009 * bump(x, 0, w) + .0004 * smoothstep(.0085, .007, np.abs(x)) + stitch(.0042) + stitch(.0070)); sh_[k] *= 1 - .30 * on * bump(x, 0, w * 1.3)
        if p.name == 'front':      # the pocket: stitched down, its openings bound, the shade it throws
            cx, Y = front_place(p); y0, y1 = Y(POCKET['low']), Y(POCKET['high']); q = np.linspace(0, 1, 60); hw = pocket_half(q); right = np.stack([cx + hw, y0 + q * (y1 - y0)], 1); ring = np.r_[right, (right * [-1, 1] + [2 * cx, 0])[::-1]]; ring = np.r_[ring, ring[:1]]; near = np.abs(u - [cx, (y0 + y1) / 2]).max(1) < .16; k = np.flatnonzero(near); e = resample(ring, 1500, ring)[0]; dd, j = cKDTree(e).query(u[k]); ins = points_in_poly(u[k], ring[:-1]); x = np.where(ins, dd, -dd); at = j / 1500 * arc(ring); ty = (e[j][:, 1] - y0) / (y1 - y0); op = smoothstep(POCKET['turn'] - .01, POCKET['turn'] + .03, ty) * smoothstep(1.0, .97, ty); st = lambda c: .00045 * bump(x, c, max(.0006, soft)) * (.35 + .65 * (np.mod(at, .0038) < .0027) if fine else .7)
            h[k] += (st(.0035) + st(.0095)) * (1 - op) + (st(.0030) + st(.0220)) * op; sh_[k] *= 1 - .14 * bump(x, .0065, .005) * (1 - op) - .12 * bump(x, .0125, .010) * op; sh_[k] *= np.where(x < 0, 1 - (.30 + .38 * op) * np.exp(x / (.0045 + .004 * op)), 1)
        H[m] += h; S[m] = sh_
    cd = Id.ravel() == len(g['panels']) - 1; u = U.reshape(-1, 2)[cd]; H[cd] = .00035 * np.sin(u[:, 0] * 2 * math.pi / .0048 + u[:, 1] * 2 * math.pi / .0052) * np.sin(-u[:, 0] * 2 * math.pi / .0048 + u[:, 1] * 2 * math.pi / .0052); S[cd] = 1 + H[cd] / .00035 * .10
    return H.reshape(px, px), S.reshape(px, px) * hood_near
def nearness(g, n_top, sh):
    """Shade where the hood lies on the top (measured standing): a soft shadow beside its edge."""
    P = g['poses']['idle']; dd, _ = cKDTree(P[n_top:]).query(P[:n_top]); v = np.r_[1 - .42 * np.exp(-(np.maximum(dd - .004, 0) / .014) ** 1.2), np.ones(len(P) - n_top)]; low = P[n_top:, 1]; tri, bc = raster(sh.uv(g['Id'], g['U']), g['F'], sh.px); return np.where(tri >= 0, lerp(v[:, None], g['w'][g['F']], tri, bc)[..., 0], 1.)
def in_the_hood(hd):
    """The lining darkens down into the hood."""
    return smoothstep(-.005, .045, edge_dist(hd, ('under',)))
def fold_sheet(d, g, full, m, px=512):
    small = Sheet(g, [full], 1024); o, _, hit, _ = bake(d, g, m, small, ('idle', 'up', 'crouch')); n = lambda v: v / np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-9); soft = lambda v: gaussian_filter(np.where(hit[..., None], v, 0), (1.2, 1.2, 0)); a = np.concatenate([soft(n(o['up']) - n(o['idle']))[..., :2], soft(n(o['crouch']) - n(o['idle']))[..., :2]], 2); a = shrink(np.clip(dilate(a, hit), -1, 1), 1024 // px); return np.clip(np.round((a * .5 + .5) * 255), 1, 254).astype(np.uint8)
def picture(d, g, hd, full, cloth, tier):
    px = 2048; n_top = g['n']; al = together(g, hd); sh = Sheet(al, [full], px); n, shade, hit, _ = bake(d, al, cloth, sh, ('idle',)); near = nearness(al, n_top, sh); lin = np.r_[np.ones(n_top), np.where(np.isin(np.arange(hd['n']), hd['w'][np.isin(hd['Id'], [i for i, p in enumerate(hd['panels']) if p.kind == 'lining'])]), .45 + .55 * in_the_hood(hd), 1.)]; tri, bc = raster(sh.uv(al['Id'], al['U']), al['F'], px); near = near * np.where(tri >= 0, lerp(lin[:, None], al['w'][al['F']], tri, bc)[..., 0], 1.)
    H, S = sewing(al, sh, near); nn = finish(n['idle'], H, sh); nn = nn / np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-9); base = np.clip(shade * S, 0, 1); hit = hit | (raster(sh.uv(full['Id'], full['UC']), full['F'], px)[0] >= 0) | (tri >= 0)
    if tier == 'phone': nn, base, hit = shrink(np.where(hit[..., None], nn, [0, 0, 1.]), 2), shrink(np.where(hit, base, 1.), 2), shrink(hit.astype(float), 2) > .5
    q = (90, 88) if tier == 'desk' else (84, 82); pn, pb = pictures(nn, base, hit, q); return sh, pn, pb, (fold_picture_bytes(fold_sheet(d, al, full, cloth)) if tier == 'desk' else None)
def fold_picture_bytes(a): f = io.BytesIO(); Image.fromarray(a, 'RGBA').save(f, 'WEBP', quality=88, alpha_quality=80, method=6, exact=True); return f.getvalue()
def write(path, m, sh, pics, rig, name=TAG, rough=.88, note={}):
    """Points in the order of their colour zones; the file says how many there are of each (extras.felCloth)."""
    o = np.argsort(m['zone'], kind='stable'); back = np.empty(len(o), int); back[o] = np.arange(len(o)); uv = sh.uv(m['Id'], m['UC'])[o]; pn, pb, pf = pics; mat = {'name': f'cloth.{name}', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': '@base', 'metallicFactor': 0, 'roughnessFactor': rough}, 'normalTexture': '@normal', 'extras': {'felCloth': {'zones': np.bincount(m['zone'], minlength=6).tolist(), 'side': round(sh.side, 4), **note}}}; im = {'base': pb, 'normal': pn}
    if pf: mat['occlusionTexture'] = '@folds'; im['folds'] = pf      # (not a shade: the game takes the fold picture from here and clears the slot)
    n = write_glb(path, [dict(name=f'Cloth_{name}', p=m['P'][o], n=m['N'][o], uv=uv, idx=back[m['F']], W=m['W'][o], mat=f'cloth.{name}')], [mat], im, rig); print(path, len(m['F']), 'triangles', len(m['P']), 'points', os.path.getsize(path) // 1024, 'kB', f'{sh.side:.2f} m', np.bincount(m['zone']).tolist(), flush=True)
if __name__ == '__main__':
    who = opt('--who'); work = opt('--work', os.path.expanduser('~/fel-tailor')); out = opt('--out'); os.makedirs(out, exist_ok=True); d = wearer(who); g, hd = pickle.load(open(f'{work}/{who}.{TAG}.sim', 'rb')); learn(d, g); about_the_shoulder(d, g); on_the_seat(d, g, who); learn(d, hd); name = {'hero_one': 'him', 'cast_one': 'her'}[who]
    for tier, tag in (('desk', ''), ('phone', '.mobile')):
        if opt('--tier', tier) != tier: continue
        full, cloth = dress(d, g, hd, who, tier); pickle.dump((full, cloth), open(f'{work}/{who}.{TAG}.{tier}.net', 'wb'), -1); sh, *pics = picture(d, g, hd, full, cloth, tier); write(f'{out}/{TAG}.{name}{tag}.glb', full, sh, pics, d.b['rig'])
