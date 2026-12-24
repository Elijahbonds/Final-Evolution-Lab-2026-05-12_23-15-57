# faces.py: the 51 CC0 face shapes the game already has (public/models/players/face-cc0, same MakeHuman vertex order), put into this
# body's own file as morph targets, with the lashes and the mouth's inside that follow them.
from hlib import *
import json
class Pack:
    def __init__(s, app, b):
        d = app + '/public/models/players/face-cc0/face-rig'; s.m = json.load(open(d + '.json')); s.raw = open(d + '.bin', 'rb').read(); s.row = s.sec('bodyRow'); base = s.sec('basePos').reshape(-1, 3).astype(float); h = b['W'][:, B['Head']] > .99
        A, *_ = np.linalg.lstsq(np.c_[base[h], np.ones(h.sum())], b['p0'][h], rcond=None); s.A = A; s.scale = np.linalg.norm(A[:3], axis=1).mean(); s.move = b['p'] - np.c_[base, np.ones(len(base))] @ A; s.k = b.get('head_scale', 1.0); s.fit = float(np.abs((np.c_[base, np.ones(len(base))] @ A - b['p0'])[h]).max())
    def sec(s, n):
        o, l, t = s.m['sections'][n]; return np.frombuffer(s.raw, {'f32': np.float32, 'i32': np.int32, 'u16': np.uint16, 'i16': np.int16, 'i8': np.int8, 'u32': np.uint32}[t], l // {'f32': 4, 'i32': 4, 'u16': 2, 'i16': 2, 'i8': 1, 'u32': 4}[t], o)
    def names(s): return [t['name'] for t in s.m['targets']]
    def rows(s, name):
        """How far shape `name` moves every row of the pack (metres)."""
        i = s.names().index(name); D = np.zeros((s.m['rows'], 3)); D[s.sec(f't{i}.rows')] = s.sec(f't{i}.pos').reshape(-1, 3) * s.m['targets'][i]['pq']; return D @ s.A[:3] * s.k
    def body(s, name): D = s.rows(name); out = np.zeros((len(s.row), 3)); m = s.row >= 0; out[m] = D[s.row[m]]; return out
    def part(s, name, shapes):
        """A fitted part on this head: mesh + its own rows of each shape."""
        p = next(q for q in s.m['parts'] if q['name'] == name); k = s.m['idwK']; q = s.sec(name + '.pos').reshape(-1, 3).astype(float); P = np.c_[q, np.ones(len(q))] @ s.A; I = s.sec(name + '.idwI').reshape(-1, k); W = s.sec(name + '.idwW').reshape(-1, k); P = P + np.einsum('nk,nkd->nd', W, s.move[I]); F = s.sec(name + '.idx').reshape(-1, 3).astype(int); o = p['rowOffset']
        w = np.zeros((len(P), 22)); w[:, B['Head']] = 1; t = {}
        for n in shapes:
            d = s.rows(n)[o:o + len(P)]
            if np.abs(d).max() > 1e-6: t[n] = d
        return dict(p=P, n=vnormals(P, F), uv=s.sec(name + '.uv').reshape(-1, 2).astype(float), idx=F, W=w), t
DESK = ['eyeBlinkLeft', 'eyeBlinkRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'jawDrop', 'mouthFunnel', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthPressLeft', 'mouthPressRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'noseSneerLeft', 'noseSneerRight', 'cheekSquintLeft', 'cheekSquintRight', 'cheekPuff']
PHONE = ['eyeBlinkLeft', 'eyeBlinkRight', 'eyeSquintLeft', 'eyeSquintRight', 'browDownLeft', 'browDownRight', 'mouthSmileLeft', 'mouthSmileRight', 'mouthPressLeft', 'mouthPressRight', 'mouthStretchLeft', 'mouthStretchRight']
