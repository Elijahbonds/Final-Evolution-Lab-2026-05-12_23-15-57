# measure.py: what a garment in a game file is made of, in numbers: triangles, how rough its open edges are, whether they have thickness, how far
# it stands off the body, how it follows the body in. Rest pose, no pictures.
#   <python with numpy, scipy, numba> -P scripts/avatar/tailor/measure.py <body file.glb> <garment file.glb>=<node> ...
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../hero-one'))
from hlib import *
def loops(F):
    d = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); s = set(map(tuple, d)); nx = {a: b for a, b in d if (b, a) not in s}; out = []; left = set(nx)
    while left:
        a = min(left); L = [a]; left.discard(a); b = nx[a]
        while b != a and b in left: L.append(b); left.discard(b); b = nx[b]
        out.append(L)
    return sorted(out, key=len, reverse=True)
def hull_girth(P, y, half=.006):
    from scipy.spatial import ConvexHull
    q = P[np.abs(P[:, 1] - y) < half][:, [0, 2]]; q = q[np.abs(q[:, 0]) < .23]; return ConvexHull(q).area if len(q) > 8 else float('nan')
body = Glb(sys.argv[1]); parts = [n['name'] for n in body.j['nodes'] if 'mesh' in n and n.get('name') in ('Body', 'Body_under')]; BP = np.concatenate([body.prim(n)['p'] for n in parts])
for a in sys.argv[2:]:
    f, node = a.split('=', 1); d = Glb(f).prim(node); w = weld_ids(d['p'], 2e-5); F = w[d['idx']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; n = w.max() + 1; P = np.zeros((n, 3)); P[w] = d['p']
    e = edges_of(F); L = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1); print(f'\n{os.path.basename(f)} {node}: {len(F)} triangles, edge {L.mean() * 1000:.1f} mm on average, bind error {d["bindErr"]:.1e}')
    for l in loops(F)[:6]:
        q = P[l]; 
        if len(q) < 8: continue
        t = np.diff(np.r_[q, q[:1]], axis=0); s = np.linalg.norm(t, axis=1); u = t / s[:, None]; turn = np.degrees(np.arccos(np.clip((u * np.roll(u, 1, 0)).sum(1), -1, 1)))
        far = q - (np.roll(q, 2, 0) + np.roll(q, 1, 0) + q + np.roll(q, -1, 0) + np.roll(q, -2, 0)) / 5
        print(f'  open edge {s.sum() * 100:5.1f} cm at y {q[:, 1].mean():.2f} x {q[:, 0].mean():+.2f}: {len(q)} points, turns {np.mean(turn):.0f} deg a point (worst {turn.max():.0f}), strays {np.sqrt((far ** 2).sum(1).mean()) * 1000:.1f} mm off its own smooth line')
    dd, _ = cKDTree(BP).query(P); print('  distance to the nearest skin point: middle', round(np.median(dd) * 1000, 1), 'mm, p5', round(np.quantile(dd, .05) * 1000, 1), 'p95', round(np.quantile(dd, .95) * 1000, 1))
    lo, hi = P[:, 1].min(), P[:, 1].max(); ys = [y for y in (1.30, 1.22, 1.14, 1.06, 1.00, .94, .86) if lo + .01 < y < hi - .01]
    print('  tape round it against the body:', ', '.join(f'{y:.2f} m {hull_girth(P, y, .012) * 100:.0f}/{hull_girth(BP, y, .012) * 100:.0f} cm' for y in ys))
