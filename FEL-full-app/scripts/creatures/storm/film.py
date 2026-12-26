# film.py <module> <stem of a built body> <out.jpg> <clip> [n frames] [view]: a strip of a clip on the built body, on the ground.
import sys, os, importlib, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
import quick, look, move, hang
M = importlib.import_module(sys.argv[1]); stem = sys.argv[2]; rig = move.Rig(M.BONES); z = np.load(stem + '.npz'); J, W = hang.weights(M, z)
names = sys.argv[4].split(','); k = int(sys.argv[5]) if len(sys.argv) > 5 else 6; vw = sys.argv[6] if len(sys.argv) > 6 else 'three'; rows = []; C = M.clips()
ground = (np.array([[-4, 0, -4], [4, 0, -4], [4, 0, 4], [-4, 0, 4.]]), np.array([[0, 2, 1], [0, 3, 2]]))
for nm in names:
    T, tr, lp = C[nm]; R, X, S = M.pose(rig, T, tr, lp, nm == 'hit'); n = len(R); fs = [int(float(a) * 30) for a in sys.argv[7].split(',')] if len(sys.argv) > 7 else np.linspace(0, n - 1, k).round().astype(int); ims = []
    for f in fs:
        V, N = hang.skin(rig, R[f], X[f], S[f], z['V'], z['N'], J, W); P = list(quick.baked(stem, V, N)); g = X[f][rig.ix['Fx']]; P[7] = P[7] + np.c_[np.zeros((len(V), 2)), np.where(P[7][:, 2] >= 0, max(g[2], -.3), 0)] if len(P[7]) else P[7]
        eye = {**look.VIEWS, 'low': (3.2, 1.0, 8.4)}[vw]; ims.append(quick.shot(tuple(P), np.array(eye) * 1.12, w=330, h=400, now=f / 30, ss=1)); print(nm, f, 'feet', V[:, 1].min().round(3), flush=True)
    rows.append(np.hstack(ims))
w = max(r.shape[1] for r in rows); Image.fromarray(np.vstack([np.pad(r, ((0, 0), (0, w - r.shape[1]), (0, 0))) for r in rows])).save(sys.argv[3], quality=88)
