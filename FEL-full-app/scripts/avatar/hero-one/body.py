# body.py: the person. The kit male's body (public/models/candidates/fel-kit-male.glb: MakeHuman's base mesh, CC0, its weights and its
# 22 joints, untouched below the neck) with an original face, sculpted from MakeHuman's CC0 targets.
from hlib import *
import os

# the face: MakeHuman target → weight. An invented person: nobody's likeness.
RACE = {'african': 0.72, 'caucasian': 0.20, 'asian': 0.08}
FACE = {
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

def build_body(app, data):
    d = Glb(app + '/public/models/candidates/fel-kit-male.glb').prim('Body'); rig = Rig(d['ibm']); base = Base(data)
    k2b, e = base.to_kit(d['uv']); assert e.max() < 2e-3, e.max()
    P0 = d['p']; W = dense_w(d['j'], d['w']); weld = k2b
    # the kit was built from the same base at some scale: units of the targets in kit metres, read off two far landmarks
    morph = (base.target('macrodetails/caucasian-male-young') + base.target('macrodetails/african-male-young') + base.target('macrodetails/asian-male-young')) / 3
    X = base.V[k2b] + morph[k2b]; h = W[:, B['Head']] > 0.99; a, b_ = X[h] - X[h].mean(0), P0[h] - P0[h].mean(0); scale = (a * b_).sum() / (a * a).sum()
    D = sum((w - 1 / 3) * base.target(f'macrodetails/{r}-male-young') for r, w in RACE.items())
    D = D + sum(w * base.target(t) for t, w in FACE.items())
    # only the head changes: full on the skull, fading out down the neck so the collar and every joint stay the kit's
    y = P0[:, 1]; m = smoothstep(1.455, 1.53, y) * smoothstep(0.20, 0.12, np.abs(P0[:, 0]))
    dk = D[k2b] * scale; ref = (m > 0.99) & (y < 1.56) ; dk = dk - dk[ref].mean(0)      # no drift of the head off its joint
    P = P0 + dk * m[:, None]
    eyes = []
    for g in ('helper-l-eye', 'helper-r-eye'):
        ids = np.array(sorted(base.groups[g])); q = base.V[ids] + morph[ids] ; 
        A, *_ = np.linalg.lstsq(np.c_[X[h], np.ones(h.sum())], P0[h], rcond=None); q = np.c_[q, np.ones(len(q))] @ A + (D[ids] * scale - (D[k2b] * scale)[ref].mean(0))
        c = np.linalg.lstsq(np.c_[2 * q, np.ones(len(q))], (q * q).sum(1), rcond=None)[0]; eyes.append((c[:3], float(np.sqrt(c[3] + c[:3] @ c[:3]))))
    print('body', 'scale', round(scale, 4), 'eyes', [(c.round(4).tolist(), round(r, 4)) for c, r in eyes])
    return dict(p=P, p0=P0, idx=d['idx'], uv=d['uv'], W=W, weld=weld, rig=rig, eyes=eyes, targets=d['targets'], base=base, k2b=k2b)
