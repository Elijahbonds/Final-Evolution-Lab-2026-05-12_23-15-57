# sim.py: cloth on a body that moves. Position-based (XPBD), numba. The body is asked for its nearest skin point once a frame and that point
# is carried through the frame's small steps, so no distance grid is needed and the cloth can follow the body into a crouch or a jump.
from pattern import *
from scipy.spatial.transform import Rotation as Rot, Slerp

@njit(cache=True, fastmath=True)
def _step(P, V, inv, E, L, ka, kc, BP, BL, kb, q0, q1, n0, n1, gap, fr, ta, tk, t0, t1, pairs, rr, h, sub, g, damp, wind):
    n = len(P); X = np.empty_like(P)
    for s in range(sub):
        u = (s + 1) / sub; ub = s / sub
        for i in range(n):
            for k in range(3): V[i, k] += (wind[i, k] + (g if k == 1 else 0.)) * h; X[i, k] = P[i, k] + V[i, k] * h * (1. if inv[i] > 0 else 0.)
        for r in range(2):      # threads one way, then the other
            for q in range(len(E)):
                k = q if r == 0 else len(E) - 1 - q; a, b = E[k, 0], E[k, 1]; w = inv[a] + inv[b]
                if w == 0: continue
                dx = X[a, 0] - X[b, 0]; dy = X[a, 1] - X[b, 1]; dz = X[a, 2] - X[b, 2]; l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12; c = l - L[k]; d = -c / (w + (ka[k] if c > 0 else kc[k])) / l
                X[a, 0] += inv[a] * d * dx; X[a, 1] += inv[a] * d * dy; X[a, 2] += inv[a] * d * dz; X[b, 0] -= inv[b] * d * dx; X[b, 1] -= inv[b] * d * dy; X[b, 2] -= inv[b] * d * dz
        for k in range(len(BP)):
            a, b = BP[k, 0], BP[k, 1]; w = inv[a] + inv[b]
            if w == 0: continue
            dx = X[a, 0] - X[b, 0]; dy = X[a, 1] - X[b, 1]; dz = X[a, 2] - X[b, 2]; l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12; d = -(l - BL[k]) / (w + kb[k]) / l
            X[a, 0] += inv[a] * d * dx; X[a, 1] += inv[a] * d * dy; X[a, 2] += inv[a] * d * dz; X[b, 0] -= inv[b] * d * dx; X[b, 1] -= inv[b] * d * dy; X[b, 2] -= inv[b] * d * dz
        for k in range(len(pairs)):
            a, b = pairs[k, 0], pairs[k, 1]; dx = X[a, 0] - X[b, 0]; dy = X[a, 1] - X[b, 1]; dz = X[a, 2] - X[b, 2]; l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12
            if l < rr: d = (rr - l) / l * .25; X[a, 0] += d * dx; X[a, 1] += d * dy; X[a, 2] += d * dz; X[b, 0] -= d * dx; X[b, 1] -= d * dy; X[b, 2] -= d * dz
        for i in range(len(ta)):      # threads sewn to the body: a waistband, a shoulder's rest
            v = ta[i]
            for k in range(3): X[v, k] += ((t0[i, k] * (1 - u) + t1[i, k] * u) - X[v, k]) * tk[i]
        for i in range(n):
            for m in range(q0.shape[1]):      # the body's own skin, and the garment under this one
                sd = 0.; nx = n0[i, m, 0] * (1 - u) + n1[i, m, 0] * u; ny = n0[i, m, 1] * (1 - u) + n1[i, m, 1] * u; nz = n0[i, m, 2] * (1 - u) + n1[i, m, 2] * u
                px = q0[i, m, 0] * (1 - u) + q1[i, m, 0] * u; py = q0[i, m, 1] * (1 - u) + q1[i, m, 1] * u; pz = q0[i, m, 2] * (1 - u) + q1[i, m, 2] * u
                sd = (X[i, 0] - px) * nx + (X[i, 1] - py) * ny + (X[i, 2] - pz) * nz; c = gap[i, m] - sd
                if c > 0 and c < .05:
                    c = min(c, .004); X[i, 0] += nx * c; X[i, 1] += ny * c; X[i, 2] += nz * c
                    bx = (q1[i, m, 0] - q0[i, m, 0]) * (u - ub); by = (q1[i, m, 1] - q0[i, m, 1]) * (u - ub); bz = (q1[i, m, 2] - q0[i, m, 2]) * (u - ub)      # rubbed along by the skin it lies on
                    dx = X[i, 0] - P[i, 0] - bx; dy = X[i, 1] - P[i, 1] - by; dz = X[i, 2] - P[i, 2] - bz; t = dx * nx + dy * ny + dz * nz; X[i, 0] -= (dx - t * nx) * fr; X[i, 1] -= (dy - t * ny) * fr; X[i, 2] -= (dz - t * nz) * fr
            for k in range(3): V[i, k] = (X[i, k] - P[i, k]) / h * (1 - damp)
            v = np.sqrt(V[i, 0] ** 2 + V[i, 1] ** 2 + V[i, 2] ** 2)
            if v > 6.: V[i, 0] *= 6. / v; V[i, 1] *= 6. / v; V[i, 2] *= 6. / v
            for k in range(3): P[i, k] = X[i, k]

# ── poses: turns of each bone against its parent, so any pose can be walked to from any other, on any body's own joints ──
def local(M):
    R = M[:, :3, :3]; o = np.empty((22, 3, 3))
    for b in BONES: o[B[b]] = R[B[b]] if PARENT[b] is None else R[B[PARENT[b]]].T @ R[B[b]]
    u, _, v = np.linalg.svd(o); return u @ v
def posed(rig, L): return rig.pose({b: L[B[b]] for b in BONES})
def between(L0, L1, t): d = Rot.from_matrix(np.einsum('bji,bjk->bik', L0, L1)).as_rotvec(); return np.einsum('bij,bjk->bik', L0, Rot.from_rotvec(d * t).as_matrix())
_q = json.load(open(os.path.join(HERE, 'poses.json')))      # 64 poses of the clips 1v1 plays, read off the running game (how: probes/cloth-bar/poses.js, game_poses.py): the captured runs turn the arm in its socket far more than the older recording in hero-one/poses.json
def clip_pose(k): return Rot.from_quat([_q[k][b] for b in BONES]).as_matrix()
def turn(**k): L = np.repeat(np.eye(3)[None], 22, 0); [L.__setitem__(B[b], v) for b, v in k.items()]; return L
X_, Y_, Z_ = (1, 0, 0), (0, 1, 0), (0, 0, 1); rr = lambda ax, a: axis_angle(ax, deg(a))
def by_hand(L, **k): L = L.copy(); [L.__setitem__(B[b], v @ L[B[b]]) for b, v in k.items()]; return L
STAND = local(Rig(np.repeat(np.eye(4)[None], 22, 0)).pose(SIM))
def key_poses():
    idle = clip_pose('bball_idle_stand@0.2'); up = turn(LeftArm=rr(Z_, 66) @ rr(Y_, -14), RightArm=rr(Z_, -66) @ rr(Y_, 14), LeftShoulder=rr(Z_, 16), RightShoulder=rr(Z_, -16), LeftUpLeg=rr(Z_, 5), RightUpLeg=rr(Z_, -5))
    crouch = turn(Spine=rr(X_, 16), Spine1=rr(X_, 10), LeftUpLeg=rr(Z_, 10) @ rr(X_, -92), RightUpLeg=rr(Z_, -10) @ rr(X_, -92), LeftLeg=rr(X_, 104), RightLeg=rr(X_, 104), LeftArm=rr(Y_, -58) @ rr(Z_, -38), RightArm=rr(Y_, 58) @ rr(Z_, 38), LeftForeArm=rr(Y_, -40), RightForeArm=rr(Y_, 40))
    tw = by_hand(STAND, Spine=rr(Y_, 14), Spine1=rr(Y_, 16), Spine2=rr(Y_, 8)); tw2 = by_hand(STAND, Spine=rr(Y_, -14), Spine1=rr(Y_, -16), Spine2=rr(Y_, -8))
    return {'idle': idle, 'up': up, 'crouch': crouch, 'run_a': clip_pose('bball_mc_run@0.2'), 'run_b': clip_pose('bball_mc_run@0.8'), 'twist_a': tw, 'twist_b': tw2, 'shot': clip_pose('bball_mc_jumpshot@0.5'), 'guard': clip_pose('bball_mc_defend_stance@0.5'), 'dunk': clip_pose('dunk_finish_tomahawk@0.5'), 'layup': clip_pose('bball_finger_roll@0.5')}

class Skin:
    """The body as something cloth can lie on: its points twice as fine, evened out as the taut surface was, in any pose."""
    def __init__(s, d, use):
        m = use(d)[d.F].all(1); F, u, P, W = compact(d.F[m], d.Ps, d.W); Pr = d.R[u]; A = adjacency(F, len(P)); N = vnormals(P, F)      # where the body stands proud of its evened self (a bump), the evened surface swells smoothly over it
        for _ in range(3): out = np.maximum(((Pr - P) * N).sum(1), 0); wide = out.copy(); [wide.__iadd__(np.maximum(smooth(wide[:, None], A, 1, 1.0)[:, 0] - wide, 0)) for _ in range(6)]; P = P + N * np.maximum(smooth(wide[:, None], A, 4, .5)[:, 0], out * .8)[:, None]
        P, F, W = subdivide(P, F, W); s.F, s.P, s.W, s.rig = F, P, W / W.sum(1, keepdims=True), d.b['rig']; s.A = adjacency(F, len(P))
    def at(s, L): p = skin(s.P, s.W, posed(s.rig, L)); return p, vnormals(p, s.F)
class Under:
    """A garment already simulated along the same path, as something the next one lies on."""
    def __init__(s, g, run): s.F, s.run = g['Fw'], run
    def at(s, L, key): p = s.run[key]; return p, vnormals(p, s.F)
def nearest(P, q, n):
    d, i = cKDTree(q).query(P, k=1, workers=4); return d, i

class Cloth:
    def __init__(s, d, g, skin_, under=None, gap=.0032, over=.0026, sub=14, bend=1.2e-3, stretch=2e-7, give=.6, tight=None, sewn=None, damp=.03, friction=.22, thick=.004):
        s.d, s.g, s.sk, s.un, s.sub, s.damp, s.fr, s.thick = d, g, skin_, under, sub, damp, friction, thick; n = g['n']; s.P = g['X'][:, :3].copy(); s.V = np.zeros((n, 3)); s.h = 1 / 60 / sub; rng = np.random.default_rng(3)
        o = rng.permutation(len(g['E'])); s.E = g['E'][o].astype(np.int64); s.L = g['L'][o] * (1 if tight is None else tight(g, g['E'])[o]); s.ka = np.full(len(o), stretch * 1e-3 / s.h ** 2); s.kc = np.full(len(o), give)
        o = rng.permutation(len(g['BP'])); s.BP = g['BP'][o].astype(np.int64); s.BL = g['BL'][o]; stiff = np.ones(n) if 'stiff' not in g else g['stiff']; s.kb = bend * 1e-3 / s.h ** 2 / np.maximum(stiff[s.BP[:, 0]], stiff[s.BP[:, 1]])
        A = adjacency(g['Fw'], n); s.A2 = (A + A @ A).tocsr(); s.A = A; s.gap = np.full((n, 2 if under else 1), gap); s.L_now = None; s.runs = {}
        if under: s.gap[:, 1] = over
        s.sewn = sewn; s.inv = np.ones(n)
    def go(s, path, name, wind=None, hold=0, keep=True):
        """path: list of local poses, one a frame. Records the cloth of every frame (for the garment over it)."""
        rec = []; lay = [s.sk.at(path[0])] + ([s.un.at(path[0], (name, 0))] if s.un else [])
        for f in range(len(path)):
            L = path[f]; new = [s.sk.at(L)] + ([s.un.at(L, (name, f))] if s.un else []); n = len(s.P); q0 = np.empty((n, len(lay), 3)); q1, n0, n1 = q0.copy(), q0.copy(), q0.copy()
            for m, (a, b) in enumerate(zip(lay, new)):
                dd, i = nearest(s.P, *a); q0[:, m], n0[:, m], q1[:, m], n1[:, m] = a[0][i], a[1][i], b[0][i], b[1][i]
                if m: far = dd > .04; q0[far, m], n0[far, m], q1[far, m], n1[far, m] = q0[far, 0], n0[far, 0], q1[far, 0], n1[far, 0]      # what is worn under it holds the cloth only where it is: for a chest the nearest of it is a waistband far below, whose flat plane carried upwards is a board (found by lane outfits)
            if s.sewn is not None:      # each tied point goes with the skin under it, by that skin's own weights (evened out over a few centimetres)
                T = s.sewn
                if 'p' not in T: v = T['v']; x = s.P[v]; _, i = nearest(x, *lay[0]); x = x + lay[0][1][i] * (T['off'] - ((x - lay[0][0][i]) * lay[0][1][i]).sum(1))[:, None]; dd, j = cKDTree(lay[0][0]).query(x, k=24); q = np.exp(-(dd / .02) ** 2) + 1e-9; T['W'] = np.einsum('nk,nkb->nb', q / q.sum(1, keepdims=True), s.sk.W[j]); T['p'] = unskin(x, T['W'], posed(s.sk.rig, path[0]))
                t0 = T['last'] if 'last' in T and f else skin(T['p'], T['W'], posed(s.sk.rig, path[0])); t1 = skin(T['p'], T['W'], posed(s.sk.rig, L)); T['last'] = t1; ta, tk = T['v'].astype(np.int64), T['k']
            else: ta, tk, t0, t1 = np.zeros(0, np.int64), np.zeros(0), np.zeros((0, 3)), np.zeros((0, 3))
            if f % 2 == 0:
                pr = cKDTree(s.P).query_pairs(s.thick * 1.5, output_type='ndarray')
                if len(pr): pr = pr[np.asarray(s.A2[pr[:, 0], pr[:, 1]]).ravel() == 0]
                pr = pr.astype(np.int64).reshape(-1, 2)
            w = np.zeros_like(s.P) if wind is None else wind(s.P, f)
            _step(s.P, s.V, s.inv, s.E, s.L, s.ka, s.kc, s.BP, s.BL, s.kb, q0, q1, n0, n1, s.gap, s.fr, ta, tk, t0, t1, pr, s.thick, s.h, s.sub, -9.81, s.damp, w); lay = new
            if keep: rec.append(s.P.astype(np.float32).copy())
        for f, p in enumerate(rec): s.runs[(name, f)] = p.astype(float)
        l = np.linalg.norm(s.P[s.E[:, 0]] - s.P[s.E[:, 1]], axis=1) / s.L; print(f'  {name}: v {np.linalg.norm(s.V, axis=1).mean():.3f} stretch {l.mean():.3f} p99 {np.quantile(l, .99):.3f}', flush=True); return s.P.copy()
SETTLE, WALK, HOLD = 150, 40, 26
def path_to(L0, L1, walk=WALK, hold=HOLD): return [between(L0, L1, float(smoothstep(0, 1, (f + 1) / walk))) for f in range(walk)] + [L1] * hold
