# body.py: the person. The kit male's body (public/models/candidates/fel-kit-male.glb: MakeHuman's base mesh, CC0, its weights and its
# 22 joints, untouched below the neck) with an original face, sculpted from MakeHuman's CC0 targets.
from hlib import *
import os

# Who a person is lives in specs/<id>.json (docs/CAST-ONE.md says what each field does); this file only knows how to build one.
# "Where on the body" is always asked of the reference body REF below (the kit male with hero-one's first face), vertex for vertex: every
# person here shares its vertex order, so a hem, a hairline or a brow cut for one lands on the same place of another (b['c']).
REF_RACE = {'african': 0.72, 'caucasian': 0.20, 'asian': 0.08}
REF_FACE = {
    'head/head-oval': 0.25, 'head/head-square': 0.22, 'head/head-fat-decr': 0.35, 'head/head-scale-depth-incr': 0.15,
    'cheek/l-cheek-bones-incr': 0.45, 'cheek/r-cheek-bones-incr': 0.45, 'cheek/l-cheek-inner-decr': 0.35, 'cheek/r-cheek-inner-decr': 0.35, 'cheek/l-cheek-volume-decr': 0.25, 'cheek/r-cheek-volume-decr': 0.25,
    'chin/chin-prominent-incr': 0.25, 'chin/chin-width-incr': 0.25, 'chin/chin-bones-incr': 0.45, 'chin/chin-height-incr': 0.12,
    'nose/nose-width1-decr': 0.25, 'nose/nose-width3-incr': 0.05, 'nose/nose-scale-depth-incr': 0.15, 'nose/nose-hump-incr': 0.12, 'nose/nose-point-width-incr': 0.1,
    'mouth/mouth-scale-horiz-incr': 0.12, 'mouth/mouth-lowerlip-volume-incr': 0.15, 'mouth/mouth-cupidsbow-incr': 0.35, 'mouth/mouth-angles-up': 0.12,
    'eyes/l-eye-height2-decr': 0.22, 'eyes/r-eye-height2-decr': 0.22, 'eyes/l-eye-height1-decr': 0.12, 'eyes/r-eye-height1-decr': 0.12,
    'eyes/l-eye-scale-incr': 0.10, 'eyes/r-eye-scale-incr': 0.10, 'eyes/l-eye-corner2-up': 0.2, 'eyes/r-eye-corner2-up': 0.2,
    'forehead/forehead-nubian-decr': 0.15, 'neck/neck-scale-horiz-incr': 0.25, 'neck/neck-scale-depth-incr': 0.15,
}

class Base:
    """MakeHuman's base mesh: positions, UVs, groups, and the CC0 targets, in the kit file's vertex order."""
    def __init__(s, data):
        s.data = data; V = []; VT = []; s.fv = []; s.ft = []; s.groups = {}; g = None
        for l in open(os.path.join(data, '3dobjs/base.obj')):
            t = l.split()
            if not t: continue
            if t[0] == 'v': V.append([float(x) for x in t[1:4]])
            elif t[0] == 'vt': VT.append([float(x) for x in t[1:3]])
            elif t[0] in ('g', 'o'): g = t[1]
            elif t[0] == 'f':
                a = [q.split('/') for q in t[1:]]; iv = [int(q[0]) - 1 for q in a]; s.fv.append(iv); s.ft.append([int(q[1]) - 1 for q in a if len(q) > 1 and q[1]]); s.groups.setdefault(g, set()).update(iv)
        s.V = np.array(V); s.VT = np.array(VT)
    def target(s, name):
        d = np.zeros_like(s.V)
        with gzip.open(os.path.join(s.data, 'targets', name + '.target.gz'), 'rt') as f:
            for l in f:
                if l[0] in '#\n': continue
                t = l.split(); d[int(t[0])] = [float(x) for x in t[1:4]]
        return d
    def to_kit(s, uv):
        """kit vertex → base vertex, by the UV the kit file kept (glTF's v runs down)."""
        body = [i for i, f in enumerate(s.fv) if s.ft[i] and all(v in s.groups['body'] for v in f)]
        pairs = np.unique(np.array([(t, v) for i in body for t, v in zip(s.ft[i], s.fv[i])]), axis=0)
        tr = cKDTree(s.VT[pairs[:, 0]]); d, i = tr.query(np.stack([uv[:, 0], 1 - uv[:, 1]], 1)); return pairs[i, 1], d

PAIR = lambda t: [t] if '*' not in t else [t.replace('*', 'l'), t.replace('*', 'r')]      # 'arms/*-upperarm-muscle-incr' is both arms
JOINT = {'Hips': 'joint-pelvis', 'Spine': 'joint-spine-3', 'Spine1': 'joint-spine-2', 'Spine2': 'joint-spine-1', 'Neck': 'joint-neck', 'Head': 'joint-head',
         **{f'{S}{n}': f'joint-{s}-{g}' for S, s in (('Left', 'l'), ('Right', 'r')) for n, g in (('Shoulder', 'clavicle'), ('Arm', 'shoulder'), ('ForeArm', 'elbow'), ('Hand', 'hand'), ('UpLeg', 'upper-leg'), ('Leg', 'knee'), ('Foot', 'ankle'), ('ToeBase', 'foot-1'))}}
NEXT = {'Hips': 'Spine', 'Spine': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Neck', 'Neck': 'Head', **{S + a: S + b for S in ('Left', 'Right') for a, b in (('Shoulder', 'Arm'), ('Arm', 'ForeArm'), ('ForeArm', 'Hand'), ('UpLeg', 'Leg'), ('Leg', 'Foot'), ('Foot', 'ToeBase'))}}
def procrustes(a, b):
    ca, cb = a.mean(0), b.mean(0); u, s, v = np.linalg.svd((a - ca).T @ (b - cb)); f = np.array([1, 1, np.sign(np.linalg.det(v.T @ u.T))]); R = v.T @ np.diag(f) @ u.T; return R, (s * f).sum() / ((a - ca) ** 2).sum()

def build_body(app, data, who):
    """who: a spec (specs/*.json). → the person on the kit male's 22 joints, which do not move by a hair whoever is built."""
    d = Glb(app + '/public/models/candidates/fel-kit-male.glb').prim('Body'); rig = Rig(d['ibm']); base = Base(data); T = base.target
    k2b, e = base.to_kit(d['uv']); assert e.max() < 2e-3, e.max()
    P0 = d['p']; W = dense_w(d['j'], d['w']); weld = k2b; y = P0[:, 1]; n = len(base.V)
    macro = lambda race, sex, old=0.: sum(w * (T(f'macrodetails/{r}-{sex}-young') * (1 - old) + (T(f'macrodetails/{r}-{sex}-old') * old if old else 0)) for r, w in race.items()); morph = macro({'african': 1 / 3, 'caucasian': 1 / 3, 'asian': 1 / 3}, 'male')      # the kit's own recipe, found by fitting: every limb to 0.1-3.5 mm
    X = base.V + morph; h = W[:, B['Head']] > .99; body = who['body']
    # each limb's turn and scale from MakeHuman's stance to the kit's T
    R = np.zeros((22, 3, 3)); K = np.zeros(22)
    for bn in BONES:
        m = W[:, B[bn]] > .85
        if m.sum() < 12: m = W[:, B[bn]] > .5
        if m.sum() < 12: m = W[:, B['Spine2' if 'Shoulder' in bn else 'Hips']] > .85
        R[B[bn]], K[B[bn]] = procrustes(X[k2b][m], P0[m])
    scale = K[B['Head']]
    def onto(D):      # a move of MakeHuman's vertices, on the kit
        q = D[k2b]; return np.einsum('nb,bij,nj->ni', W * K, R, q)
    # ── the reference: hero-one's first body ──
    head = smoothstep(1.455, 1.53, y) * smoothstep(0.20, 0.12, np.abs(P0[:, 0])); ref = (head > .99) & (y < 1.56)
    Dr = macro(REF_RACE, 'male') - morph + sum(w * T(t) for t, w in REF_FACE.items()); dr = Dr[k2b] * scale; C = P0 + (dr - dr[ref].mean(0)) * head[:, None]
    # ── below the neck ──
    s = body.get('size', 1.0); D = s * (base.V + macro(who['race'], who['sex'], who['body'].get('old', 0.))) - X
    for m, w in body.get('macro', {}).items(): D = D + s * w * T(m)
    for t, w in body.get('shape', {}).items():
        for q in PAIR(t): D = D + s * w * T(q)
    J = {bn: np.mean([D[i] for i in base.groups[g]], 0) for bn, g in JOINT.items()}; dj = np.stack([R[B[bn]] @ J[bn] * K[B[bn]] for bn in BONES]); jp = rig.at; disp = np.zeros_like(P0)
    for bn in BONES:      # what the joints would have moved is taken back out, evenly along each bone
        i = B[bn]
        if bn in NEXT: a, b_ = jp[i], jp[B[NEXT[bn]]]; ax = b_ - a; t = smoothstep(0, 1, ((P0 - a) @ ax) / (ax @ ax))[:, None]; q = dj[i] * (1 - t) + dj[B[NEXT[bn]]] * t
        else: q = np.repeat(dj[i][None], len(P0), 0)
        disp += W[:, i:i + 1] * q
    raw = onto(D) - disp; sp = sum(W[:, B[x]] for x in ('Spine', 'Spine1', 'Spine2', 'Neck')); back = (vnormals(P0, d['idx'], weld)[:, 2] < -.3) & (np.abs(P0[:, 0]) < .11) & (sp > .6); ys = np.arange(.95, 1.56, .02)      # another build must not bring another stance: the line of the back stays the rig's, or a head on fixed joints stands in front of a hump
    line = np.array([raw[back][np.abs(y[back] - q) < .025][:, 2].mean() if (np.abs(y[back] - q) < .025).any() else np.nan for q in ys]); ok = np.isfinite(line); line = np.convolve(np.pad(np.interp(ys, ys[ok], line[ok]), 2, 'edge'), np.ones(5) / 5, 'valid'); print('back line moved', (line * 1000).round(0).astype(int).tolist(), 'mm; taken out')
    raw[:, 2] -= np.interp(y, ys, line) * smoothstep(1.00, 1.14, y) * sp
    A = adjacency(weld[d['idx']], n); low = raw; g = np.zeros((n, 3)); g[weld] = low; low = smooth(g, A, 3)[weld] * smoothstep(.20, .30, y)[:, None]      # the ankle stays the kit's: the sock and the shoe are made on it
    # ── the head: its own shape, no drift off its joint, a little smaller on an athlete ──
    H = macro(who['race'], who['sex'], who['body'].get('old', 0.)) - morph
    for t, w in who['face'].items():
        for q in PAIR(t): H = H + w * T(q)
    dh = H[k2b] * scale; dh = dh - dh[ref].mean(0); hs = body.get('head', 1.0); at = np.array([0, jp[B['Head']][1] + .02, jp[B['Head']][2]]); dh = (P0 + dh - at) * hs + at - P0
    k = head[:, None]; P = P0 + low * (1 - k) + dh * k
    mv = np.array(body.get('head_move', [0, 0, 0]), float); lift = smoothstep(1.415, 1.535, y) * smoothstep(.20, .12, np.abs(P0[:, 0])); P = P + mv * lift[:, None]      # a head carried higher or further forward than the kit's on the same joints: the neck stretches evenly to meet it
    cut = sculpt(who['sculpt'], C) if who.get('sculpt') else np.zeros_like(P); P = P + cut
    if who.get('cheek'): P = P + cheek_plane(P, C, d['idx'], weld, who['cheek'])
    ext = np.full((n, 3), np.nan); Q = np.linalg.lstsq(np.c_[X[k2b][h], np.ones(h.sum())], P0[h], rcond=None)[0]; eyes = []      # MakeHuman's helper parts of the head, moved with it
    head_at = lambda ids: (np.c_[X[ids], np.ones(len(ids))] @ Q + H[ids] * scale - (H[k2b] * scale)[ref].mean(0) - at) * hs + at
    for g_ in ('helper-l-eye', 'helper-r-eye'): q = head_at(np.array(sorted(base.groups[g_]))) + mv; c = np.linalg.lstsq(np.c_[2 * q, np.ones(len(q))], (q * q).sum(1), rcond=None)[0]; eyes.append((c[:3], float(np.sqrt(c[3] + c[:3] @ c[:3]))))
    for i_, (c_, r_) in enumerate(eyes):      # the eyeball goes with its lids
        near = np.linalg.norm(P - cut - c_, axis=1) < r_ + .003; eyes[i_] = (c_ + cut[near & h].mean(0), r_)
    if body.get('head_big'):      # the finished head larger or smaller by this much about the middle of its crown: the crown stays, so height, joints and reach do too; all above the jaw follows exactly (hair, hats and beards can use the same rule), and the neck eases back to its place by the collar
        big = float(body['head_big']); crown = np.array([0, P[head > .98][:, 1].max(), jp[B['Head']][2]]); P = P + (crown + big * (P - crown) - P) * (smoothstep(1.415, 1.488, P[:, 1]) * smoothstep(.20, .12, np.abs(P0[:, 0])))[:, None]; eyes = [(crown + big * (c_ - crown), r_ * big) for c_, r_ in eyes]; print('head', big, 'about', crown.round(4).tolist())
    P = lobes(P, C)
    # ── the hands: fingers let go a little (the kit's are flat as a board) ──
    hands = finger_sets(base, k2b, W, X, P0, low, R, K); P = curl(P, hands, body.get('curl', 1.0))
    print('body', who['id'], 'height', round(P[:, 1].max() - P[:, 1].min(), 3), 'moved below the neck: mean', (np.linalg.norm(low, axis=1)[head < .01].mean() * 1000).round(1), 'max', (np.linalg.norm(low, axis=1)[head < .01].max() * 1000).round(1), 'mm; eyes', [(c.round(4).tolist(), round(r, 4)) for c, r in eyes])
    return dict(p=P, c=C, p0=P0, idx=d['idx'], uv=d['uv'], W=W, weld=weld, rig=rig, eyes=eyes, targets=d['targets'], base=base, k2b=k2b, who=who, hands=hands, head_scale=hs)

def lobes(P, C):
    """The kit's earlobe ends in a flat shelf with a web of skin across to the jaw: from the front the face flares out under each ear. The lobe is rounded
    off, and below it the line from the cheek falls straight to the jaw."""
    z, y = C[:, 2] - .037, C[:, 1] - 1.584; u, v = z * .97 + y * .24, y * .97 - z * .24; ear = (np.abs(C[:, 0]) > .062) & (np.hypot(u / .0225, v / .0350) < 1.15); P = P.copy(); most = 0
    for s in (1, -1):
        x = P[:, 0] * s; lobe = ear & (x > 0) & (np.abs(C[:, 0]) > .074); yb = np.percentile(P[lobe][:, 1], 1); zc = P[lobe & (P[:, 1] < yb + .010)][:, 2].mean(); wide = lambda h: x[~ear & (x > 0) & (x < .12) & (np.abs(P[:, 1] - h) < .004)].max()
        h1, h0 = yb + .036, yb - .014; a, b_ = wide(h1), wide(h0); line = np.interp(P[:, 1], [h0 - .02, h0, h1], [0, b_, a]); line = np.where(P[:, 1] < h0, 9, line); over = np.maximum(0, x - line) * (x > 0) * (np.abs(P[:, 2] - zc) < .034) * (P[:, 1] < h1)
        k = np.sqrt(np.clip(1 - ((yb + .0145 - np.minimum(P[:, 1], yb + .0145)) / .0148) ** 2, 0, 1)); d = over * (1 - k); P[:, 0] -= s * d; most = max(most, d.max())
    print('earlobes rounded: most', round(float(most * 1000), 1), 'mm'); return P

def sculpt(pts, C):
    """A face brought to measured points: each row is a place on the reference head and how far the skin moves there (mm), the same on both sides.
    Between the points the skin follows smoothly (a thin plate), and it stays as it is where no point is near."""
    A = np.array(pts, float); c, v = A[:, :3], A[:, 3:6] / 1000; off = np.abs(c[:, 0]) > 1e-4; c = np.r_[c, c[off] * [-1, 1, 1]]; v = np.r_[v, v[off] * [-1, 1, 1]]; g = lambda a: np.sqrt(((a[:, None] - c[None]) ** 2).sum(2) + .009 ** 2)
    w = np.linalg.solve(np.block([[-g(c) + 1e-4 * np.eye(len(c)), np.ones((len(c), 1))], [np.ones((1, len(c))), np.zeros((1, 1))]]), np.r_[v, np.zeros((1, 3))]); out = np.zeros_like(C); near = C[:, 1] > 1.40
    out[near] = -g(C[near]) @ w[:-1] + w[-1]; return out

def cheek_plane(P, C, F, weld, rounds):
    """The small creases between nose and jaw eased into one plane: neighbours averaged, then pushed back out (Taubin), so the cheek does not sink."""
    n = weld.max() + 1; Q = np.zeros((n, 3)); Q[weld] = P; R = np.zeros((n, 3)); R[weld] = C; G = weld[F]; e = np.unique(np.sort(np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]), 1), axis=0); e = e[e[:, 0] != e[:, 1]]; e = np.r_[e, e[:, ::-1]]; k = np.maximum(np.bincount(e[:, 0], minlength=n), 1)[:, None]
    x = np.abs(R[:, 0]); y, z = R[:, 1], R[:, 2]; N = np.zeros((n, 3)); N[weld] = vnormals(P, F, weld); out = np.sign(R[:, 0]) * N[:, 0] + .6 * N[:, 2] > .15
    m = (smoothstep(.034, .046, x) * smoothstep(1.510, 1.526, y) * smoothstep(1.596, 1.582, y) * smoothstep(.030, .050, z) * out)[:, None]; S = Q.copy()
    for i in range(rounds):
        for lam in (.6, -.52): S = S + lam * m * (np.stack([np.bincount(e[:, 0], S[e[:, 1], j], n) for j in range(3)], 1) / k - S)
    d = S - Q; print('cheek eased: mean', (np.linalg.norm(d, axis=1)[m[:, 0] > .5].mean() * 1000).round(2), 'most', (np.linalg.norm(d, axis=1).max() * 1000).round(2), 'mm'); return d[weld]

def finger_sets(base, k2b, W, X, P0, low, R, K):
    """The joints of all ten fingers in the kit's place, and how much of each joint every skin point takes."""
    out = []
    for S, s in (('Left', 'l'), ('Right', 'r')):
        i = B[S + 'Hand']; m = W[:, i] > .85; c = X[k2b][m].mean(0); c1 = P0[m].mean(0); to = lambda q: K[i] * (q - c) @ R[i].T + c1; hand = np.flatnonzero(W[:, i] > .02); d = cKDTree(P0[hand])
        J = np.array([[to(X[sorted(base.groups[f'joint-{s}-finger-{f}-{k}'])].mean(0)[None])[0] for k in range(1, 5)] for f in range(1, 6)]); J = J + low[hand][d.query(J.reshape(-1, 3))[1]].reshape(J.shape)
        P = P0[hand] + low[hand]; own = np.stack([np.min([np.linalg.norm(P - (J[f, k] + np.clip(((P - J[f, k]) @ (J[f, k + 1] - J[f, k])) / ((J[f, k + 1] - J[f, k]) ** 2).sum(), 0, 1)[:, None] * (J[f, k + 1] - J[f, k])), axis=1) for k in range(3)], 0) for f in range(5)], 1); out.append(dict(ids=hand, J=J, who=own.argmin(1), side=1 if S == 'Left' else -1, bone=i))
    return out
CURL = np.array([[8, 14, 12], [14, 24, 14], [18, 28, 16], [22, 30, 18], [26, 32, 20]])      # degrees at each knuckle, thumb to little finger: a hand hanging loose. assumption: by eye
def curl(P, hands, k):
    P = P.copy()
    for h in hands:
        J = h['J']; palm = np.cross(J[1, 0] - J[4, 0], J[2, 1] - J[2, 0]); palm /= np.linalg.norm(palm); palm = palm * np.sign(-palm[1]); q = P[h['ids']]      # the palm looks down in a T
        for f in range(5):
            m = h['who'] == f; j = J[f].copy(); x = q[m]
            for b_ in range(3):
                ax = j[b_ + 1] - j[b_]; L = np.linalg.norm(ax); t = ((x - j[b_]) @ ax) / L; w = smoothstep(-.007, .007, t)
                want = palm if f else (J[2, 0] - J[0, 0]) / np.linalg.norm(J[2, 0] - J[0, 0]); axis = np.cross(ax / L, want); axis /= np.linalg.norm(axis) + 1e-9; M = axis_angle(axis, np.radians(CURL[f, b_] * k)); turned = (x - j[b_]) @ M.T + j[b_]; x = x * (1 - w[:, None]) + turned * w[:, None]; j[b_ + 1:] = (j[b_ + 1:] - j[b_]) @ M.T + j[b_]
            q[m] = x
        P[h['ids']] = q
    return P
