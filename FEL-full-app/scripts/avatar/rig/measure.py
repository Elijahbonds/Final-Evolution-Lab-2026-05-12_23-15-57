# measure.py (lane/rig-bar): does a body keep its shape at the joints? Poses the skin with plain skinning, as the game does, and measures
# each joint area against the same body at rest. No game, no Blender.
#   python -P measure.py <file.glb> [--fingers] [--plain] [--json out.json]      --plain: the added joints left at rest (what the knob at 0 draws)
# volume: what is left of the flesh round the joint (1 = all of it). girth: the ring of skin that shrinks most (1 = none does).
# stretch: the skin's worst stretch (95th of 100 edges). folds: skin triangles turned inside out, in cm2.
import sys, os, json; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../hero-one'))
from hlib import *; import rig_step as rs
X, Y, Z = np.eye(3); R = lambda ax, deg: axis_angle(ax, np.radians(deg))
def arm(side, a=None, f=None, h=None, sh=None): o = {}; [o.__setitem__(side + n, r) for n, r in (('Arm', a), ('ForeArm', f), ('Hand', h), ('Shoulder', sh)) if r is not None]; return o
# world turns about each joint from the T: the left side bends forward about -Y at the elbow
FOLD = lambda d: R(Y, -d); DOWN = R(Z, -72)
TESTS = {   # joint area: (pose name, pose, joint, bone it is measured along, reach in m)
    'elbow bent 90': (arm('Left', DOWN, FOLD(90)), 'LeftForeArm', .075), 'elbow bent 140': (arm('Left', DOWN, FOLD(140)), 'LeftForeArm', .075),
    'forearm turned 90 (hand)': (arm('Left', h=R(X, 90)), 'fore', .10), 'forearm turned 180 (hand)': (arm('Left', h=R(X, 175)), 'fore', .10),
    'forearm turned 90 (palm layer)': (arm('Left', f=FOLD(60) @ R(X, 90)), 'fore', .10), 'forearm turned 170 (palm layer)': (arm('Left', f=FOLD(60) @ R(X, 170)), 'fore', .10),
    'wrist back 70': (arm('Left', h=R(Z, 70)), 'LeftHand', .05), 'wrist forward 80': (arm('Left', h=R(Z, -80)), 'LeftHand', .05),
    'arm hanging': (arm('Left', R(Z, -80)), 'LeftArm', .10), 'shoulder up': (arm('Left', R(Z, -72), sh=R(Z, 22)), 'LeftArm', .10),
    'arm overhead (dunk)': (arm('Left', R(Z, 70), sh=R(Z, 18)), 'LeftArm', .10), 'arm forward': (arm('Left', R(Y, -88)), 'LeftArm', .10), 'arm rolled 80': (arm('Left', R(Z, -40) @ R(X, 80)), 'upper', .10),
    'knee bent 90': ({'LeftLeg': R(X, 90)}, 'LeftLeg', .10), 'knee bent 135 (deep)': ({'LeftUpLeg': R(X, -95), 'LeftLeg': R(X, 135)}, 'LeftLeg', .10),
    'hip bent 95': ({'LeftUpLeg': R(X, -95)}, 'LeftUpLeg', .13), 'hip opened 45': ({'LeftUpLeg': R(X, -30) @ R(Z, 45)}, 'LeftUpLeg', .13), 'ankle pointed 45': ({'LeftFoot': R(X, 45)}, 'LeftFoot', .06),
}
def ring(P, Q, t, m, step=.012):
    """The limb's girth where it is worst: rings of skin round it, each one's spread about its own middle, posed against rest (1 = as thick as it was)."""
    out = []
    for u in np.arange(t[m].min(), t[m].max(), step):
        i = m & (np.abs(t - u) < step * .75)
        if i.sum() < 8: continue
        f = lambda X: ((X[i] - X[i].mean(0)) ** 2).sum(1).mean(); out.append(f(Q) / f(P))
    return min(out) if out else np.nan
def load(path):
    g = Glb(path); parts = {}
    for name in ('Body', 'Body_under'):
        try: n = g.node(name)
        except StopIteration: continue
        ns = [g.j['nodes'][q]['name'] for q in g.j['skins'][n['skin']]['joints']]; pr = g.j['meshes'][n['mesh']]['primitives'][0]; A = pr['attributes']; j = g.acc(A['JOINTS_0']).astype(int); w = g.acc(A['WEIGHTS_0']).astype(float); W = np.zeros((len(j), len(ns))); np.add.at(W, (np.arange(len(j))[:, None], j), w / w.sum(1, keepdims=True)); Mw = g.worlds(); ibm = g.acc(g.j['skins'][n['skin']]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); J = np.stack([Mw[x] for x in ns]); q = np.median(J @ ibm, 0); P = g.acc(A['POSITION']).astype(float) @ q[:3, :3].T + q[:3, 3]
        parts[name] = (P, g.acc(pr['indices']).reshape(-1, 3).astype(int), W); names = ns; bind = J
    P, F, W = parts['Body']
    if 'Body_under' in parts: q = parts['Body_under']; F = np.r_[F, q[1] + len(P)]; P = np.r_[P, q[0]]; W = np.r_[W, q[2]]
    o = [names.index(x) for x in BONES] + [i for i, x in enumerate(names) if x not in BONES]; names = [names[i] for i in o]; W = W[:, o]; bind = bind[o]; idx = {i: x for i, x in enumerate(names)}; par = {}
    for n in g.j['nodes']:
        for c in n.get('children', []): par[g.j['nodes'][c].get('name')] = n.get('name')
    rig = Rig(np.linalg.inv(bind), names, {x: par.get(x) if par.get(x) in names else None for x in names}); ex = next((n['extras'].get('felRig') for n in g.j['nodes'] if 'felRig' in n.get('extras', {})), None)
    rig.ex = ex
    if ex: rig.hands = {S: dict(curl=np.array(ex['hands'][S]['curl']), axes=np.array([[bind[names.index(f'{S}Hand{f}{k}')][:3, :3] for k in (1, 2, 3)] for f in rs.FINGERS])) for S in rs.SIDES}
    return P, F, W, rig
def pose22(rig, rot):
    r = Rig(rig.ibm[:22]); return r.pose(rot)
def measure(path, plain=False):
    P, F, W, rig = load(path) if isinstance(path, str) else path; w = weld_ids(P, 2e-5); at = {n: i for i, n in enumerate(rig.names)}; ext = len(rig.names) > 22; out = {}
    for name, (rot, area_, reach) in TESTS.items():
        M22 = pose22(rig, rot); M = rs.drive(rig, M22, None, not plain) if ext else M22; Q = skin(P, W, M)
        mid = {'fore': ('LeftForeArm', 'LeftHand', .72), 'upper': ('LeftArm', 'LeftForeArm', .45)}.get(area_); a = rig.at[at[mid[0]]] * (1 - mid[2]) + rig.at[at[mid[1]]] * mid[2] if mid else rig.at[at[area_]]; bone = mid[0] if mid else area_
        near = np.linalg.norm(P[F].mean(1) - a, axis=1) < reach; f = F[near]; apex = a if not mid else a; Ma = M[at[bone]]; ap = Ma[:3, :3] @ apex + Ma[:3, 3]
        vol = lambda X, o: np.abs(np.einsum('ni,ni->', np.cross(X[f[:, 0]] - o, X[f[:, 1]] - o), X[f[:, 2]] - o)) / 6; e = edges_of(f); L0 = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1); L1 = np.linalg.norm(Q[e[:, 0]] - Q[e[:, 1]], axis=1); s = np.where(L0 > 5e-4, L1 / np.maximum(L0, 1e-9), 1)
        n0 = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); n1 = np.cross(Q[f[:, 1]] - Q[f[:, 0]], Q[f[:, 2]] - Q[f[:, 0]]); T = np.einsum('vb,bij->vij', W[f].mean(1), M)[:, :3, :3]; nx = np.einsum('nij,nj->ni', T, n0); bad = (nx * n1).sum(1) < 0
        v = rig.at[at[{'ForeArm': 'LeftHand', 'Hand': 'LeftHand', 'Arm': 'LeftForeArm', 'Leg': 'LeftFoot', 'UpLeg': 'LeftLeg', 'Foot': 'LeftFoot'}[bone[4:]]]]; o0 = rig.at[at[{'LeftHand': 'LeftForeArm', 'LeftFoot': 'LeftLeg'}.get(bone, bone)]]; ax = unit(v - o0); t = (P - a) @ ax; grp = [i for i, n in enumerate(rig.names) if n.startswith('Left') and (('Arm' in n or 'Hand' in n) if 'Arm' in bone or 'Hand' in bone else 'Leg' in n or 'Foot' in n)]; r2 = np.linalg.norm(P - a - t[:, None] * ax, axis=1)
        lo, hi = {'LeftArm': (.03, .12), 'LeftUpLeg': (.03, .14), 'fore': (-.16, .10), 'upper': (-.10, .13)}.get(area_, (-reach * .8, reach * .8)); m = (W[:, grp].sum(1) > .5) & (t > lo) & (t < hi) & (r2 < .16); thin = ring(P, Q, t, m) if m.sum() > 20 else np.nan
        if len(f) < 20: continue
        out[name] = dict(volume=round(float(vol(Q, ap) / vol(P, apex)), 3), girth=round(float(thin), 3), stretch=round(float(np.percentile(s, 95)), 2), squash=round(float(np.percentile(s, 5)), 2), folds=round(float(np.linalg.norm(n1[bad], axis=1).sum() / 2 * 1e4), 1))
    return out
unit = rs.unit
if __name__ == '__main__':
    A = sys.argv[1:]; r = measure(A[0], '--plain' in A)
    print(A[0]); [print(f'  {k:34}', '  '.join(f'{a} {b:>6}' for a, b in v.items())) for k, v in r.items()]
    if '--json' in A: json.dump(r, open(A[A.index('--json') + 1], 'w'), indent=1)
