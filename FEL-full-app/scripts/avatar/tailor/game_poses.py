# game_poses.py: out of the running game's dump (probes/cloth-bar/poses.js), the 112 poses the tailor sews for (poses.json): sixteen a player sees all the time, then always the
# one least like any chosen so far. Turns are kept as quaternions against the bind pose, bone by bone, so they fit any body on these bones.   <blender python> game_poses.py <dump> [<walk.mts DUMP file> ...]
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pattern import *; from scipy.spatial.transform import Rotation as Rot
MUST = ['bball_idle_stand@0.2', 'bball_mc_run@0.2', 'bball_mc_run@0.5', 'bball_mc_run@0.8', 'run@0.2', 'run@0.5', 'run@0.8', 'bball_mc_dribble_run@0.5', 'bball_mc_dribble_idle@0.5', 'bball_mc_defend_stance@0.5', 'jumpshot@0.5', 'bball_mc_jumpshot@0.5', 'dunk_land_crouch@0.5', 'dunk_finish_tomahawk@0.5', 'dunk_mc_two_hand@0.5', 'bball_finger_roll@0.5']
q = {k: v for f in sys.argv[1:] for k, v in json.loads(json.loads([l for l in open(f) if l.startswith('"{')][0])).items()}; rig = Rig(Glb(KIT['male']).prim('Body')['ibm']); own = {b: rig.bind[B[b]][:3, :3] for b in BONES}; L = {}
for k, v in q.items():
    w = {}; o = {}
    for b in BONES: r = Rot.from_quat(v[b]).as_matrix(); w[b] = (w[PARENT[b]] if PARENT[b] else np.eye(3)) @ r; m = w[b] @ own[b].T; o[b] = (m, m if PARENT[b] is None else o[PARENT[b]][0].T @ m)
    L[k] = {b: Rot.from_matrix(o[b][1]) for b in BONES}
K = list(L); X = np.stack([np.concatenate([L[k][s + b].as_matrix().ravel() * a for s in ('Left', 'Right') for b, a in (('Arm', 1.3), ('ForeArm', .5), ('UpLeg', 1), ('Leg', .7))] + [L[k][b].as_matrix().ravel() for b in ('Spine', 'Spine1')]) for k in K]); clip = np.array([not k.startswith('live_') for k in K])
P = [K.index(k) for k in MUST]; dd = np.min([np.linalg.norm(X - X[i], axis=1) for i in P], 0)
for n in range(len(P), 112):      # forty-eight more as the player stood in real play, with the lean and the reach the game adds on top
    i = int(np.where(clip == (n < 64), dd, -1).argmax()); P.append(i); dd = np.minimum(dd, np.linalg.norm(X - X[i], axis=1))
json.dump({K[i]: {b: [round(float(x), 4) for x in L[K[i]][b].as_quat()] for b in BONES} for i in P}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'poses.json'), 'w'), separators=(',', ':')); print(len(K), 'poses read,', len(P), 'kept')
