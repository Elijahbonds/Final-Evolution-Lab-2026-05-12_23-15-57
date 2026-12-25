# fixture.py (lane/rig-bar): what the Python driver does to a real body in a dozen poses, for the game's test to match (lib/babylon/anim/rigExtras.test.ts).
#   python -P fixture.py <extended file.glb> <out.json>
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from measure import *; import grip as gr
from scipy.spatial.transform import Rotation as Ro
HERE = os.path.dirname(os.path.abspath(__file__)); P, F, W, rig = load(sys.argv[1]); SH = json.load(open(os.path.join(HERE, '../../../lib/babylon/config/handShapes.json')))['shapes']; at = {n: i for i, n in enumerate(rig.names)}; q = lambda M: np.round(Ro.from_matrix(M).as_quat(), 6).tolist()
def local(M):      # bind-to-posed -> each joint's own turn and place under its parent
    G = np.stack([M[i] @ rig.bind[i] for i in range(len(rig.names))]); o = {}
    for i, n in enumerate(rig.names): L = np.linalg.inv(G[at[rig.parent[n]]]) @ G[i] if rig.parent[n] else G[i]; o[n] = q(L[:3, :3]) + np.round(L[:3, 3], 6).tolist()
    return o
rng = np.random.default_rng(7); cases = []; ball = lambda S, d: np.array(rig.ex['hands'][S]['ball']) + d
todo = [(n, t[0], None) for n, t in TESTS.items()] + [(f'mixed {i}', {S + j: Ro.from_rotvec(rng.normal(size=3) * s).as_matrix() for S in rs.SIDES for j, s in (('Shoulder', .15), ('Arm', .6), ('ForeArm', .6), ('Hand', .4), ('UpLeg', .5), ('Leg', .5))}, k) for i, k in enumerate(('hold', 'dribble', 'palm', 'fist', 'open'))]
for n, pose, k in todo:
    M22 = pose22(rig, pose); h = None; g = None
    if k in ('fist', 'open'): h = {S: SH[k] for S in rs.SIDES}
    elif k: d = rng.normal(size=3) * .006; g = {S: ball(S, d).round(5).tolist() for S in rs.SIDES}; h = {S: gr.grip(rig, rig.ex, S, gr.ball(np.array(g[S]), .12), SH[k])[0] for S in rs.SIDES}
    L = local(rs.drive(rig, M22, h)); cases.append(dict(name=n, shape=k, ball=g, joints={x: L[x] for x in BONES}, extras={x: L[x] for x in rs.EXTRA}, **({'flex': {S: np.round(h[S]['flex'], 3).tolist() for S in rs.SIDES}} if g else {})))
json.dump(dict(file=os.path.basename(sys.argv[1]), cases=cases), open(sys.argv[2], 'w'), separators=(',', ':')); print(len(cases), 'cases')
