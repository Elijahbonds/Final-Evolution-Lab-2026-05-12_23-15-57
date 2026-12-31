# game_poses.py: out of the running game's dump (probes/cloth-bar/poses.js), the 112 poses the tailor sews for (poses.json): sixteen a player sees all the time, then always the
# one least like any chosen so far. Turns are kept as quaternions against the bind pose, bone by bone, so they fit any body on these bones.   <blender python> game_poses.py <dump> [<walk.mts DUMP file> ...]
# --add 72: the poses already there stay, and that many of the dump's follow them, each the one least like all before it: the other sports (probes/cloth-bar/wear.mts DUMP=).
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from game_locals import *
MUST = ['bball_idle_stand@0.2', 'bball_mc_run@0.2', 'bball_mc_run@0.5', 'bball_mc_run@0.8', 'run@0.2', 'run@0.5', 'run@0.8', 'bball_mc_dribble_run@0.5', 'bball_mc_dribble_idle@0.5', 'bball_mc_defend_stance@0.5', 'jumpshot@0.5', 'bball_mc_jumpshot@0.5', 'dunk_land_crouch@0.5', 'dunk_finish_tomahawk@0.5', 'dunk_mc_two_hand@0.5', 'bball_finger_roll@0.5']
A_ = sys.argv[1:]; ADD = int(A_[A_.index('--add') + 1]) if '--add' in A_ else 0; A_ = A_[:A_.index('--add')] if ADD else A_; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'poses.json')
def far(L, K): return np.stack([np.concatenate([L[k][B[s + b]].ravel() * a for s in ('Left', 'Right') for b, a in (('Arm', 1.3), ('ForeArm', .5), ('UpLeg', 1), ('Leg', .7))] + [L[k][B[b]].ravel() for b in ('Spine', 'Spine1')]) for k in K])
def kept(l): return {b: [round(float(x), 4) for x in Rot.from_matrix(l[B[b]]).as_quat()] for b in BONES}
L = locals_of(*A_); K = list(L); X = far(L, K)
if ADD:
    old = json.load(open(out)); O = {k: Rot.from_quat([v[b] for b in BONES]).as_matrix() for k, v in old.items()}; dd = np.min([np.linalg.norm(X - x, axis=1) for x in far(O, list(O))], 0); P = []
    for _ in range(ADD): i = int(dd.argmax()); P.append(i); print(K[i], round(float(dd[i]), 2), end='; '); dd = np.minimum(dd, np.linalg.norm(X - X[i], axis=1))
    json.dump({**old, **{K[i]: kept(L[K[i]]) for i in P}}, open(out, 'w'), separators=(',', ':')); print('\n', len(K), 'poses read,', len(P), 'added to', len(old), '; the least like any of them is now', round(float(dd.max()), 2), 'off'); sys.exit()
clip = np.array([not k.startswith('live_') for k in K]); P = [K.index(k) for k in MUST]; dd = np.min([np.linalg.norm(X - X[i], axis=1) for i in P], 0)
for n in range(len(P), 112):      # forty-eight more as the player stood in real play, with the lean and the reach the game adds on top
    i = int(np.where(clip == (n < 64), dd, -1).argmax()); P.append(i); dd = np.minimum(dd, np.linalg.norm(X - X[i], axis=1))
json.dump({K[i]: kept(L[K[i]]) for i in P}, open(out, 'w'), separators=(',', ':')); print(len(K), 'poses read,', len(P), 'kept')
