# game_locals.py: a dump of the running game's bones (walk.mts / wear.mts / poses.js) as turns against the bind pose, bone by bone, so they fit any body on these bones.
from pattern import *; from scipy.spatial.transform import Rotation as Rot
import json
def locals_of(*files):
    q = {k: v for f in files for k, v in json.loads(json.loads([l for l in open(f) if l.startswith('"{')][0])).items()}; rig = Rig(Glb(KIT['male']).prim('Body')['ibm']); own = {b: rig.bind[B[b]][:3, :3] for b in BONES}; L = {}
    for k, v in q.items():
        w = {}; o = {}
        for b in BONES: r = Rot.from_quat(v[b]).as_matrix(); w[b] = (w[PARENT[b]] if PARENT[b] else np.eye(3)) @ r; m = w[b] @ own[b].T; o[b] = (m, m if PARENT[b] is None else o[PARENT[b]][0].T @ m)
        L[k] = np.stack([o[b][1] for b in BONES])
    return L
