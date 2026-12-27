# rig_step.py (lane/rig-bar, 2026-12-25): the extended skeleton. The build (build.py) calls extend() last, for the desktop and the phone file,
# so every new character gets it from the one command. docs/RIG-BAR.md says why each joint is there and what it measured.
#
# The 22 joints stay as they are: names, order, parents, binds. Added, all optional (`extras.felRig` on the Armature names them):
#   30 finger joints ({S}Hand{Thumb,Index,Middle,Ring,Pinky}{1,2,3}), and helpers that share one joint's turn between them:
#   {S}ArmTwist      under {S}Arm, at the shoulder:     half the arm's swing and little of its roll, so the deltoid keeps its shape
#   {S}ArmElbow      under {S}Arm, at the elbow:        a third of the elbow's bend
#   {S}ForeArmElbow  under {S}ForeArm, at the elbow:    two thirds of it, and none of the forearm's roll
#   {S}ForeArmTwist, 2, 3  under {S}ForeArm: their shares of the roll from elbow to hand
#   {S}HandTurn      under {S}Hand, at the wrist:       the whole hand's skin (the fingers hang from it): it sets the palm on the ball or the rim
#   {S}UpLegTwist, {S}UpLegKnee, {S}LegKnee             the same at the hip and the knee
# THE RULE THAT MAKES IT SAFE: a helper only takes weight from its own parent. Left at rest it moves exactly as its parent does, so a body
# whose helpers nobody drives (the knob off, a far phone body, an older tool) is the 22-joint body, point for point.
from hlib import *
import os
SIDES = ('Left', 'Right'); FINGERS = ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'); VERSION = 1
HELPERS = {'ArmTwist': 'Arm', 'ArmElbow': 'Arm', 'ForeArmElbow': 'ForeArm', 'ForeArmTwist': 'ForeArm', 'ForeArmTwist2': 'ForeArm', 'ForeArmTwist3': 'ForeArm', 'HandTurn': 'Hand', 'UpLegTwist': 'UpLeg', 'UpLegKnee': 'UpLeg', 'LegKnee': 'Leg'}
# how far each helper goes. The game reads them from the file (extras.felRig.drive), so the body and its driver never disagree.
DRIVE = dict(shoulderSwing=.55, shoulderRoll=.30, elbowA=.34, elbowB=.67, armRoll=.05, elbowRollA=.05, elbowRollB=.08, foreA=.20, foreB=.45, foreC=.75, hipSwing=.55, hipRoll=.2, kneeA=.34, kneeB=.67, elbowPush=.010, kneePush=.014)
EXTRA = [S + h for S in SIDES for h in HELPERS] + [f'{S}Hand{f}{k}' for S in SIDES for f in FINGERS for k in (1, 2, 3)]
def parent_of(n):
    for h, p in HELPERS.items():
        if n in ('Left' + h, 'Right' + h): return n[:-len(h)] + p
    return n[:-1] + str(int(n[-1]) - 1) if n[-1] in '23' else ('Left' if n.startswith('Left') else 'Right') + 'HandTurn'
PALM_AT = .84
PLACE = dict(foreA=.30, foreB=.55, foreC=.80)      # where the forearm's three stand, as a share of its length
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)

# ── where the finger joints are ──
def hand_joints(b):
    """The ten fingers' joints where the build left them (body.py curl(), run on the joints alone), each with its axes: y along the bone, x the
    hinge (a positive turn closes the finger to the palm), z out of the palm. → side → (5, 4, 3) places, (5, 3, 3, 3) axes, degrees closed."""
    from body import CURL; k = b['who']['body'].get('curl', 1.0); out = {}
    for h in b['hands']:
        J = h['J']; palm = unit(np.cross(J[1, 0] - J[4, 0], J[2, 1] - J[2, 0])); palm = palm * np.sign(-palm[1]); Q = J.copy(); X = np.zeros((5, 3, 3, 3))
        for f in range(5):
            j = J[f].copy(); want = palm if f else unit(J[2, 0] - J[0, 0])
            for q in range(3):
                ax = unit(j[q + 1] - j[q]); hinge = unit(np.cross(ax, want)); M = axis_angle(hinge, np.radians(CURL[f, q] * k)); j[q + 1:] = (j[q + 1:] - j[q]) @ M.T + j[q]; y = unit(j[q + 1] - j[q]); X[f, q] = np.stack([hinge, y, np.cross(hinge, y)], 1)
            Q[f] = j
        out['Left' if h['side'] > 0 else 'Right'] = dict(at=Q, axes=X, curl=CURL * k, ids=h['ids'], who=h['who'], palm=palm)
    return out

def extended_rig(rig, b):
    H = hand_joints(b); names = list(rig.names) + EXTRA; parent = {**rig.parent, **{n: parent_of(n) for n in EXTRA}}; bind = [*rig.bind]; at = {n: rig.at[i] for i, n in enumerate(rig.names)}
    for n in EXTRA:
        S = 'Left' if n.startswith('Left') else 'Right'; h = n[len(S):]; M = np.eye(4)
        if h in HELPERS:      # it stands in its parent's own axes, so at rest its local turn is none
            M[:3, :3] = rig.bind[B[S + HELPERS[h]]][:3, :3]; a, e = at[S + HELPERS[h]], at[S + {'Arm': 'ForeArm', 'ForeArm': 'Hand', 'UpLeg': 'Leg', 'Leg': 'Foot', 'Hand': 'Hand'}[HELPERS[h]]]
            M[:3, 3] = {'ArmTwist': a, 'ArmElbow': e, 'ForeArmElbow': a, 'HandTurn': a, 'ForeArmTwist': a + (e - a) * PLACE['foreA'], 'ForeArmTwist2': a + (e - a) * PLACE['foreB'], 'ForeArmTwist3': a + (e - a) * PLACE['foreC'], 'UpLegTwist': a, 'UpLegKnee': e, 'LegKnee': a}[h]
        else: f = FINGERS.index(h[4:-1]); q = int(h[-1]) - 1; M[:3, :3] = H[S]['axes'][f, q]; M[:3, 3] = H[S]['at'][f, q]
        bind.append(M)
    bind = np.stack(bind); out = Rig(np.linalg.inv(bind), names, parent); out.ibm[:22] = rig.ibm; out.hands = H; return out

# ── the weights ──
RADIUS = np.array([[.013, .011, .009], [.010, .010, .008], [.010, .010, .008], [.010, .010, .008], [.009, .009, .007]])      # half the length of skin that bends at each knuckle. assumption: by eye
def finger_field(b, H):
    """Per body point (this body's own mesh), how the hand's weight is split: (n, 2 sides, 1 + 15), the first is the hand itself."""
    n = len(b['p']); out = np.zeros((n, 2, 16)); out[:, :, 0] = 1; weld = b['weld']; A = adjacency(weld[b['idx']], weld.max() + 1)
    for si, S in enumerate(SIDES):
        h = H[S]; ids = h['ids']; P = b['p'][ids]; w = np.zeros((len(ids), 16)); w[:, 0] = 1
        for f in range(5):
            m = h['who'] == f; x = P[m]; s = []
            for q in range(3):
                j = h['at'][f]; before = unit(j[q] - (j[q - 1] if q else b['rig'].at[B[S + 'Hand']])); y = unit(before + h['axes'][f, q][:, 1]); t = (x - j[q]) @ y; r = RADIUS[f, q]; s.append(smoothstep(-r, r, t))
            s1, s2, s3 = s; s2 = s2 * s1; s3 = s3 * s2; w[np.ix_(m, [0, 1 + f * 3, 2 + f * 3, 3 + f * 3])] = np.stack([1 - s1, s1 - s2, s2 - s3, s3], 1)
        F = np.zeros((weld.max() + 1, 16)); F[:, 0] = 1; F[weld[ids]] = w; out[:, si] = smooth(F, A, 2, .5)[weld]      # the web between two fingers belongs to both
    return out
def nearest_on(P0, F, Q):
    import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
    t = BVHTree.FromPolygons(P0.tolist(), F.tolist()); fi = np.array([t.find_nearest(Vector(x.tolist()))[2] for x in Q], int).reshape(-1); a, b_, c = (P0[F[fi, k]] for k in range(3)); v0, v1, v2 = b_ - a, c - a, Q - a
    d00, d01, d11, d20, d21 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1), (v2 * v0).sum(1), (v2 * v1).sum(1); den = d00 * d11 - d01 * d01 + 1e-18; y = np.clip((d11 * d20 - d01 * d21) / den, 0, 1); z = np.clip((d00 * d21 - d01 * d20) / den, 0, 1); bc = np.stack([np.clip(1 - y - z, 0, 1), y, z], 1); return F[fi], bc / bc.sum(1, keepdims=True)
def along(rig, P, a, e): p, q = rig.at[B[a]], rig.at[B[e]]; v = q - p; L = np.linalg.norm(v); return (P - p) @ v / L, L
ramp = lambda x, a, b_: np.clip((x - a) / (b_ - a), 0, 1)
def shoulders(rig, P, W):
    """The 22-joint fit let the spine hold on to a third of the arm 11 cm past the shoulder, the best plain joints can do for a raised arm. With a
    helper at the shoulder that is no longer needed, and it is what thinned the raised arm: past the joint the arm is all arm."""
    W = W.copy()
    for S in SIDES:
        t, _ = along(rig, P, S + 'Arm', S + 'ForeArm'); a = W[:, B[S + 'Arm']] + W[:, B[S + 'ForeArm']] + W[:, B[S + 'Hand']]; below = np.maximum(rig.at[B[S + 'Arm']][1] - P[:, 1] - .06, 0); new = np.where(a > .02, np.maximum(a, smoothstep(*SHOULDER, t - below)), a); r = (1 - new) / np.maximum(1 - a, 1e-9); arm = [B[S + x] for x in ('Arm', 'ForeArm', 'Hand')]
        O = W * np.where(a < 1 - 1e-6, r, 1)[:, None]; O[:, arm] = W[:, arm] * (new / np.maximum(a, 1e-9))[:, None]; m = a > 1e-6; W[m] = O[m]
        # the line from the neck out: with the collarbone, not with the ribs, or it stays down when the shoulder comes up
        t, L = along(rig, P, S + 'Shoulder', S + 'Arm'); high = P[:, 1] - (rig.at[B[S + 'Shoulder']][1] + (rig.at[B[S + 'Arm']][1] - rig.at[B[S + 'Shoulder']][1]) * np.clip(t / L, 0, 1)); g = RISE[0] * smoothstep(RISE[1], RISE[2], t) * smoothstep(-.06, .0, high) * (np.sign(P[:, 0]) == (1 if S == 'Left' else -1)); T = [B[x] for x in ('Spine1', 'Spine2', 'Neck', 'Head')]; W[:, B[S + 'Shoulder']] += W[:, T].sum(1) * g; W[:, T] *= (1 - g)[:, None]
    return W / W.sum(1, keepdims=True)
RISE = (.80, -.005, .075); SHOULDER = (-.01, .07)
def split(rig, P, W, loose=False):
    """The 22 joints' weights shared with the helpers, each from its own parent only, by where on the limb the point is. (metres along the bone)
    loose: clothes, which hang from the shoulder and the hip and do not bend with the elbow and the knee."""
    N = len(rig.names); at = {n: i for i, n in enumerate(rig.names)}; O = np.zeros((len(P), N)); O[:, :22] = W
    def give(par, shares):
        w = O[:, at[par]].copy(); 
        for h, s in shares: O[:, at[h]] += w * s; O[:, at[par]] -= w * s
    for S in SIDES:
        t, L = along(rig, P, S + 'Arm', S + 'ForeArm'); top = 1 - ramp(t, .02, .72 * L); low = smoothstep(L - .085, L + .012, t) * (not loose); give(S + 'Arm', [(S + 'ArmTwist', top * (1 - low)), (S + 'ArmElbow', low)])
        t, L = along(rig, P, S + 'ForeArm', S + 'Hand'); near = 1 - smoothstep(-.004, PLACE['foreA'] * L, t); q = ramp(t, PLACE['foreA'] * L, PLACE['foreB'] * L); far = ramp(t, PLACE['foreB'] * L, PLACE['foreC'] * L); give(S + 'ForeArm', [(S + 'ForeArmElbow', near), (S + 'ForeArmTwist3', far), (S + 'ForeArmTwist2', q - far), (S + 'ForeArmTwist', 1 - near - q)])
        t, L = along(rig, P, S + 'UpLeg', S + 'Leg'); top = 1 - ramp(t, .0, .60 * L); low = smoothstep(L - .085, L + .015, t) * (not loose); give(S + 'UpLeg', [(S + 'UpLegTwist', top * (1 - low)), (S + 'UpLegKnee', low)])
        t, L = along(rig, P, S + 'Leg', S + 'Foot'); near = (1 - smoothstep(-.010, .095, t)) * (not loose); give(S + 'Leg', [(S + 'LegKnee', near)])
    return O
def fingers_on(rig, b, pr, O, field):
    i = {n: k for k, n in enumerate(rig.names)}; hw = O[:, [B['LeftHand'], B['RightHand']]]; m = np.flatnonzero(hw.max(1) > 1e-4)
    if not len(m) or np.linalg.norm(pr['p'][m] - rig.at[B['LeftHand']], axis=1).min() > .3 and np.linalg.norm(pr['p'][m] - rig.at[B['RightHand']], axis=1).min() > .3: return O
    f, bc = nearest_on(b['p'], b['idx'], pr['p'][m])
    for si, S in enumerate(SIDES):
        G = np.einsum('nk,nkd->nd', bc, field[f, si]); w = O[m, B[S + 'Hand']] + O[m, i[S + 'HandTurn']]; cols = [i[S + 'HandTurn']] + [i[f'{S}Hand{g}{k}'] for g in FINGERS for k in (1, 2, 3)]; O[np.ix_(m, cols)] = 0; O[m, B[S + 'Hand']] = 0; O[np.ix_(m, cols)] += w[:, None] * G
    return O
def _up(rig, n):
    while n: yield n; n = rig.parent[n]
def four(O, home):
    """Four joints a point, fading out like hlib.top4, except that what a joint gives up goes to another joint of the SAME limb: folded back onto
    the 22 the point keeps the shares it came with, unless five limbs meet there (the armpit), where the least of them fades out."""
    w5 = -np.sort(-O, 1)[:, 4:5]; T = np.maximum(O - w5, 0); S = np.zeros((len(O), 22)); K = S.copy()
    for i, h in enumerate(home): S[:, h] += O[:, i]; K[:, h] += T[:, i]
    f = np.minimum(1, 2 * K / np.maximum(S, 1e-12)) * S / np.maximum(K, 1e-12); T = T * f[:, home]; return T / T.sum(1, keepdims=True)
def fold(rig, W):
    """The added joints' weights back on the 22: the body the knob at 0 draws."""
    i = {n: k for k, n in enumerate(rig.names)}; O = W[:, :22].copy()
    for n in rig.names[22:]:
        q = n
        while q not in B: q = rig.parent[q]
        O[:, B[q]] += W[:, i[n]]
    return O
# ── the fit: each point's shares chosen over the poses the game plays, so a joint bends the way softened skin would ──
def poses(R, f):
    """The recorded game poses and a few harder ones, on both sides → (pose, joint, 4, 4)."""
    q = json.load(open(f)); M = [np.stack([np.array(v[x][:12] + [0, 0, 0, 1], float).reshape(4, 4) for x in BONES]) for v in q.values()]; r = lambda ax, d: axis_angle(ax, np.radians(d)); X, Y, Z = np.eye(3); base = Rig(R.ibm[:22])
    for arm, sh, fold_, leg, knee in ((-80, 0, 0, 0, 0), (-72, 22, 60, -30, 40), (70, 18, 30, -60, 80), (40, 10, 100, -95, 135), (-40, 0, 140, -95, 60), (-70, 0, 120, 20, 20)):
        o = {}
        for S, k in (('Left', 1), ('Right', -1)): o.update({S + 'Arm': r(Z, arm * k), S + 'Shoulder': r(Z, sh * k), S + 'ForeArm': r(Y, -fold_ * k), S + 'UpLeg': r(X, leg), S + 'Leg': r(X, knee)})
        M.append(base.pose(o))
    for d in (-88, -45): M.append(base.pose({'LeftArm': r(Y, d), 'RightArm': r(Y, -d)}))
    return np.stack([drive(R, m) for m in M])
AREAS = {'shoulder': (('Spine1', 'Spine2', 'Neck', '*Shoulder', '*Arm', '*ArmTwist'), '*Arm', (-.10, -.05, .10, .16), 1.14)}      # (the elbow and the knee were tried too: the softened target is thinner there than the plain split, 0.70 of the flesh against 0.81)
def fit(R, P, F, W, Ms, pre=6, it=24, keep=2e-3, sweeps=250):
    from weights import soften; A = adjacency(F, len(P)); at = {n: i for i, n in enumerate(R.names)}; out = W.copy(); nxt = {'Arm': 'ForeArm', 'ForeArm': 'Hand', 'Leg': 'Foot'}; said = []; mask = np.zeros(len(P)); todo = []
    for S in SIDES:
        for (js, j0, (a, b_, c, d), low) in AREAS.values():
            j0 = j0.replace('*', S); J = [at[x.replace('*', S)] for x in js]; t, _ = along(R, P, j0, S + nxt[j0[len(S):]]); m = smoothstep(a, b_, t) * smoothstep(d, c, t) * (P[:, 1] > low) * (np.sign(P[:, 0]) == (1 if S == 'Left' else -1)); m = m * smoothstep(.90, .98, W[:, J].sum(1)); r = np.linalg.norm(P - R.at[at[j0]], axis=1); m = m * (r < .22); mask = np.maximum(mask, m); todo.append((J, m))
    k = mask[:, None]; W1 = W * (1 - k) + smooth(W, A, pre, .5) * k; T = soften(P, F, W1, Ms, it)
    for J, m in todo:
        v = np.flatnonzero(m > .01); H = np.c_[P[v], np.ones(len(v))]; Y = np.einsum('mbij,nj->nmbi', Ms[:, J][:, :, :3], H); t = T[:, v].transpose(1, 0, 2); G = np.einsum('nmbi,nmci->nbc', Y - t[:, :, None], Y - t[:, :, None]) / len(Ms); a = W1[v][:, J]; a = a / a.sum(1, keepdims=True); use = smooth(W, A, 12, .5)[v][:, J] > .01
        for pass_ in range(2):      # the second time only on the four it liked best
            w = np.where(use, a, 0); w /= w.sum(1, keepdims=True); L = np.einsum('nbb->n', G * use[:, :, None]) + keep; r = np.arange(len(v))
            for _ in range(sweeps): g = np.einsum('nbc,nc->nb', G, w) + keep * (w - a); u = np.where(use, w - g / L[:, None], -9); s = -np.sort(-u, 1); c = (np.cumsum(s, 1) - 1) / np.arange(1, len(J) + 1); q = (s > c).sum(1) - 1; w = np.maximum(u - c[r, q][:, None], 0)
            use = use & (np.argsort(np.argsort(-w, 1, kind='stable'), 1) < 4)
        e = lambda x: np.sqrt(np.maximum(np.einsum('nb,nbc,nc->n', x, G, x), 0)).mean() * 1000; said.append(f'{e(a):.1f}>{e(w):.1f}'); q = out[v]; own = q[:, J].sum(1, keepdims=True); f = np.zeros_like(q); f[:, J] = w; out[v] = q * (1 - m[v][:, None]) + f * m[v][:, None]
    print('joints fitted, mm off the soft shape:', ' '.join(said)); return out / out.sum(1, keepdims=True), mask
def body_field(R, b):
    """The whole body's shares on the build's own body mesh, with the fingers: (plain split, fitted)."""
    w = b['weld']; n = w.max() + 1; P = np.zeros((n, 3)); W = np.zeros((n, 22)); P[w] = b['p']; W[w] = b['W']; F = w[b['idx']]; used = np.unique(F); F2, u, P2, W2 = compact(F, P, W); O = split(R, P2, shoulders(R, P2, W2)); Q, mask = fit(R, P2, F2, O, poses(R, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'poses.json'))); A = adjacency(F2, len(P2)); k = .6 * mask[:, None]; Q = Q * (1 - k) + smooth(Q, A, 2, .5) * k
    full = lambda X: (lambda Z: (Z.__setitem__(u, X), Z[w])[1])(np.zeros((n, X.shape[1]))); return full(O), full(Q)
def extend(prims, rig, b, who, phone):
    """build.py's last step. FEL_RIG22=1 (or "rig": 22 in the spec) keeps the plain 22 joints."""
    if os.environ.get('FEL_RIG22') or who.get('rig') == 22: return prims, rig
    if 'rigField' not in b: R = extended_rig(rig, b); fld = finger_field(b, R.hands); b['rigField'] = (R, fld, *body_field(R, b)); R.grip = grip_facts(R, b, fingers_on(R, b, dict(p=b['p']), split(R, b['p'], b['W']), fld))
    R, field, O0, O1 = b['rigField']; home = [next(B[q] for q in _up(R, n) if q in B) for n in R.names]; out = []; t = cKDTree(b['p'])
    for pr in prims:
        O = split(R, pr['p'], shoulders(R, pr['p'], pr['W']), pr.get('name', '').startswith('Kit_')); d, i = t.query(pr['p'], k=6); k = 1 / (d + 5e-4) ** 2; k /= k.sum(1, keepdims=True)
        # what the fit changed on the skin nearest to it: all of it on the skin, less and less on cloth that hangs away from it. assumption: gone at 5 cm
        O = np.maximum(O + np.einsum('nk,nkd->nd', k, (O1 - O0)[i]) * smoothstep(.05, .008, d[:, :1]), 0); O /= O.sum(1, keepdims=True); O = fingers_on(R, b, pr, O, field); out.append({**pr, 'W': four(O, home)})
    b['felRig'] = felrig(R, who); return out, R
def felrig(R, who): return {'v': VERSION, 'drive': DRIVE, 'hands': R.grip}
def grip_facts(R, b, W):
    """What the game needs to lay this hand on a ball: in the Hand joint's own frame, the way the palm faces, the line of the forearm, points on
    the palm's skin, each finger bone's half thickness on the palm side and the last bone's length."""
    out = {}; i = {n: k for k, n in enumerate(R.names)}
    for S in SIDES:
        h = R.hands[S]; Hi = np.linalg.inv(R.bind[i[S + 'Hand']]); q = Hi[:3, :3]; at = lambda x: x @ q.T + Hi[:3, 3]; P = b['p']; me = P[:, 0] * (1 if S == 'Left' else -1) > 0; wrist = R.at[i[S + 'Hand']]; fore = unit(wrist - R.at[i[S + 'ForeArm']]); K = h['at'][1:, 0].mean(0); pads = np.zeros((5, 3)); tip = np.zeros(5)
        w = W[:, i[S + 'HandTurn']] * me; m = w > .6; across = unit(np.cross(fore, h['palm'])); flat = unit(np.cross(h['at'][4, 0] - h['at'][1, 0], K - wrist)); flat = flat * np.sign(flat @ h['palm']); u = (P - wrist) @ unit(K - wrist); v = (P - K) @ across; L = np.linalg.norm(K - wrist); pts = []
        for lo, hi in ((.15, .4), (.4, .65), (.65, .9), (.9, 1.12)):
            for a, c in ((-.045, -.012), (-.012, .012), (.012, .045)):
                c_ = np.flatnonzero(m & (u > lo * L) & (u < hi * L) & (v > a) & (v < c))
                if len(c_): pts.append(P[c_[(P[c_] @ flat).argmax()]])
        for f, g in enumerate(FINGERS):
            for k in range(3):
                o = h['at'][f, k]; X = h['axes'][f, k]; n = i[f'{S}Hand{g}{k + 1}']; c_ = np.flatnonzero(me & (W[:, n] > .55)); d = P[c_] - o; y = d @ X[:, 1]
                if k == 2: tip[f] = y.max() - .006      # the middle of the fingertip's round end
                pads[f, k] = min(np.percentile(d @ X[:, 2], 96), .018)      # (the thumb's root bone is the ball of the thumb: that belongs to the palm)
        # where a basketball (r 0.12) rides in this palm: under the front of it, .84 of the way to the knuckles, so the fingers lie along it (nearer the
        # wrist the heel of the hand holds the knuckles off and the fingers stand on it like a claw), 3 mm off the skin, on the side of the hand the game has always carried it
        pts = np.array(pts); old = R.bind[i[S + 'Hand']] @ np.r_[-.12 if S == 'Left' else .12, -.04, -.08, 1]; best = None; l = unit(K - wrist); lift = unit(flat - l * (flat @ l))
        for far in np.linspace(.10, .18, 81):
            c_ = wrist + l * np.linalg.norm(K - wrist) * PALM_AT + lift * far
            if np.linalg.norm(pts - c_, axis=1).min() >= .123: break
        for a in range(-90, 91, 2): x = axis_angle(fore, np.radians(a)) @ (c_ - wrist) + wrist; e = np.linalg.norm(x - old[:3]); best = (e, x) if best is None or e < best[0] else best
        out[S] = dict(ball=np.round(at(best[1]), 4).tolist(), under=np.round(at(c_), 4).tolist(), knuckles=np.round(at(K), 4).tolist(), palm=np.round(q @ flat, 4).tolist(), fore=np.round(q @ fore, 4).tolist(), pts=np.round(at(np.array(pts)), 4).tolist(), pads=np.round(pads, 4).tolist(), tip=np.round(tip, 4).tolist(), curl=np.round(h['curl'], 2).tolist())
    return out

# ── how the game drives them (lib/babylon/anim/rigExtras.ts does the same sum; scripts/avatar/rig/measure.py uses this one) ──
def quat(R):
    from scipy.spatial.transform import Rotation; return Rotation.from_matrix(R)
def swing_twist(R, ax):
    """R = swing · twist, the twist about ax first. → swing's turn vector, twist's angle (radians, -π..π)."""
    from scipy.spatial.transform import Rotation
    q = quat(R).as_quat(); a = 2 * np.arctan2(q[:3] @ ax, q[3]); a = (a + np.pi) % (2 * np.pi) - np.pi; s = quat(R) * Rotation.from_rotvec(ax * -a); return s.as_rotvec(), a
def drive(R, M22, hand=None, on=True):
    """M22: the 22 joints' bind-to-posed matrices → all of R.names'. hand: side → {'flex': (5, 3) degrees closed, 0 = a flat open hand, 'spread': (5,)}; None = as built."""
    from scipy.spatial.transform import Rotation as Ro; D = DRIVE; at = {n: i for i, n in enumerate(R.names)}; M = np.zeros((len(R.names), 4, 4)); M[:22] = M22; rot = lambda v: Ro.from_rotvec(v).as_matrix()
    def push(ax_, sw, m): d = ax_ - rot(sw) @ ax_; c = np.linalg.norm(d); return d / max(c, 1e-6) * m * min(1, c * c / 2)      # the point of the elbow and the kneecap: away from the fold, growing with the bend (all of it from 90 degrees)
    def put(n, Rw, base, move=0): p = R.at[at[n]]; q = M[at[base]] @ np.r_[p, 1] + np.r_[np.zeros(3) + move, 0]; T = np.eye(4); T[:3, :3] = Rw; T[:3, 3] = q[:3] - Rw @ p; M[at[n]] = T
    turn = {S: np.asarray((hand or {}).get(S, {}).get('turn', np.eye(3))) for S in SIDES}      # hand[side]['turn']: the hand's own turn on the ball, in the rest pose's axes
    for S in SIDES:
        r = lambda n: M[at[n]][:3, :3]; ax = lambda a, e: unit(R.at[at[S + e]] - R.at[at[S + a]])
        for h in HELPERS: M[at[S + h]] = M[at[S + HELPERS[h]]]
        if on:
            x = ax('Arm', 'ForeArm'); s, t = swing_twist(r(S + 'Shoulder').T @ r(S + 'Arm'), x); y = ax('ForeArm', 'Hand'); s2, t2 = swing_twist(r(S + 'Arm').T @ r(S + 'ForeArm'), y); _, th = swing_twist(r(S + 'ForeArm').T @ r(S + 'Hand') @ turn[S], y); th = t2 + th; put(S + 'ArmTwist', r(S + 'Shoulder') @ rot(s * D['shoulderSwing']) @ rot(x * (t * D['shoulderRoll'] + th * D['armRoll'])), S + 'Arm')
            s = s2; a = r(S + 'Arm'); o = a @ push(y, s, D['elbowPush']); put(S + 'ArmElbow', a @ rot(s * D['elbowA']) @ rot(x * th * D['elbowRollA']), S + 'Arm', o); put(S + 'ForeArmElbow', a @ rot(s * D['elbowB']) @ rot(y * th * D['elbowRollB']), S + 'ForeArm', o); [put(S + h, a @ rot(s) @ rot(y * th * D[k]), S + 'ForeArm') for h, k in (('ForeArmTwist', 'foreA'), ('ForeArmTwist2', 'foreB'), ('ForeArmTwist3', 'foreC'))]; put(S + 'HandTurn', r(S + 'Hand') @ turn[S], S + 'Hand')
            z = ax('UpLeg', 'Leg'); s, t = swing_twist(r('Hips').T @ r(S + 'UpLeg'), z); put(S + 'UpLegTwist', r('Hips') @ rot(s * D['hipSwing']) @ rot(z * t * D['hipRoll']), S + 'UpLeg')
            z = ax('Leg', 'Foot'); s, t = swing_twist(r(S + 'UpLeg').T @ r(S + 'Leg'), z); a = r(S + 'UpLeg'); o = a @ push(z, s, D['kneePush']); put(S + 'UpLegKnee', a @ rot(s * D['kneeA']), S + 'UpLeg', o); put(S + 'LegKnee', a @ rot(s * D['kneeB']) @ rot(z * t), S + 'Leg', o)
        for f, g in enumerate(FINGERS):
            for k in range(3):
                n = f'{S}Hand{g}{k + 1}'; p = R.parent[n]; x_ = R.hands[S]['axes'][f, k]; q = np.eye(3)
                if hand and S in hand and on: q = rot(x_[:, 0] * -np.radians(R.hands[S]['curl'][f, k])) @ rot(x_[:, 2] * np.radians(hand[S]['spread'][f] * (1 if S == 'Left' else -1)) * (k == 0)) @ rot(x_[:, 0] * np.radians(hand[S]['flex'][f][k]))
                put(n, r(p) @ q, p)
    return M
