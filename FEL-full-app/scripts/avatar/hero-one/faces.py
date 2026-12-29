# faces.py: the 51 CC0 face shapes the game already has (public/models/players/face-cc0, same MakeHuman vertex order), put into this
# body's own file as morph targets, with the lashes and the mouth's inside that follow them.
from hlib import *
import json
class Pack:
    def __init__(s, app, b):
        s.b = b; d = app + '/public/models/players/face-cc0/face-rig'; s.m = json.load(open(d + '.json')); s.raw = open(d + '.bin', 'rb').read(); s.row = s.sec('bodyRow'); base = s.sec('basePos').reshape(-1, 3).astype(float); h = b['W'][:, B['Head']] > .99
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
        for n in NAMED:
            d = np.einsum('nk,nkd->nd', W, s.b['targets0'][n][I])
            if np.abs(d).max() > 3e-5: t[n] = d
        return dict(p=P, n=vnormals(P, F), uv=s.sec(name + '.uv').reshape(-1, 2).astype(float), idx=F, W=w), t
# the kit body's own shapes under its own names, so a saved face means the same on a finished body (lib/babylon/core/faceMorphs.ts)
SEVEN = ['faceLong', 'faceRound', 'faceSquare', 'faceHeart', 'faceDiamond', 'jawOpen', 'browRaise']
# one shape for each entry of the creator's feature menus that had nothing to drive (lib/closet/wearable-catalog.ts EYE_SHAPES, MOUTHS, NOSES;
# lib/babylon/core/faceMorphs.ts FEATURE_WEIGHTS), and six more. Each from the same CC0 sculpting sources as the face itself. assumption: how far each goes at 1, by eye
SCULPT = {
    'noseWide': {'nose/nose-scale-horiz-incr': .5, 'nose/nose-width3-incr': .6}, 'noseNarrow': {'nose/nose-scale-horiz-decr': .45, 'nose/nose-width1-decr': .4, 'nose/nose-width3-decr': .4},
    'noseRounded': {'nose/nose-point-width-incr': .7, 'nose/nose-volume-incr': .35}, 'noseButton': {'nose/nose-point-up': .6, 'nose/nose-scale-vert-decr': .5, 'nose/nose-curve-concave': .4}, 'noseAquiline': {'nose/nose-hump-incr': .8, 'nose/nose-point-down': .45, 'nose/nose-scale-depth-incr': .3},
    'lipsFull': {'mouth/mouth-lowerlip-volume-incr': .7, 'mouth/mouth-upperlip-volume-incr': .65, 'mouth/mouth-lowerlip-height-incr': .25, 'mouth/mouth-upperlip-height-incr': .25}, 'mouthWide': {'mouth/mouth-scale-horiz-incr': .6}, 'lipsDefined': {'mouth/mouth-cupidsbow-incr': .9, 'mouth/mouth-philtrum-volume-incr': .4},
    'eyesRound': {'eyes/*-eye-height2-incr': .45, 'eyes/*-eye-height1-incr': .2, 'eyes/*-eye-height3-incr': .2}, 'eyesHooded': {'eyes/*-eye-eyefold-down': .8, 'eyes/*-eye-eyefold-convex': .4}, 'eyesMonolid': {'eyes/*-eye-epicanthus-in': .7, 'eyes/*-eye-eyefold-convex': .8}, 'eyesUpturned': {'eyes/*-eye-corner1-up': 1.35}, 'eyesDownturned': {'eyes/*-eye-corner1-down': 1.2},      # the outer corner, 2.3 mm (3 at the slider's end, faces.ts SHAPE_ENDS); corner2 is the inner one
    'jawWide': {'chin/chin-width-incr': .5, 'chin/chin-bones-incr': .5}, 'chinLong': {'chin/chin-height-incr': .6}, 'chinStrong': {'chin/chin-prominent-incr': .7}, 'cheekbones': {'cheek/*-cheek-bones-incr': .8}, 'cheeksFull': {'cheek/*-cheek-volume-incr': .7}, 'earsLarge': {'ears/*-ear-scale-incr': .4},
    # asked for by docs/BUILDER-BAR.md: the mouth 4 mm up (at -1 down) between a still nose and a still chin; the upper lip's two peaks 2 mm up and the dip down (at -1 flat); both lips 4 mm less high from the outside in, the seam shut
    'mouthHigh': {'mouth/mouth-trans-up': .70}, 'lipsBow': {'mouth/mouth-cupidsbow-incr': .8}, 'lipsThin': {'mouth/mouth-upperlip-height-decr': .75, 'mouth/mouth-lowerlip-height-decr': .75, 'mouth/mouth-upperlip-volume-decr': .3, 'mouth/mouth-lowerlip-volume-decr': .3},
}
KEEP = {'mouthHigh': lambda c: smoothstep(1.5535, 1.5465, c[:, 1])}      # where a shape stops (places on the reference head): the crease under the nose, 1.553, and all above it stay
NAMED = [*SEVEN, *SCULPT]
def sculpted(b):
    """Every named shape on this body: the kit's seven at this head's size, and SCULPT's."""
    k = b.get('head_scale', 1.0); T = lambda t: b['base'].target(t)[b['k2b']]; r = b['targets']['faceLong']; q = T('head/head-rectangular'); m = float((r * q).sum() / (q * q).sum())
    out = {**{n: b['targets'][n] * k for n in SEVEN}, **{n: sum(w * T(t.replace('*', s)) for t, w in d.items() for s in (('l', 'r') if '*' in t else ('',))) * m * k * (KEEP[n](b['c'])[:, None] if n in KEEP else 1) for n, d in SCULPT.items()}}
    for n in ('eyesUpturned', 'eyesDownturned'):      # the lid slides over the eyeball, it does not press into it
        for (e, r) in b['eyes']:
            e = np.asarray(e); v = b['p'] - e; d = np.linalg.norm(v, axis=1); q = v + out[n]; l = np.linalg.norm(q, axis=1); push = np.maximum(0, np.minimum(d, r + .0008) - l) * (d < r + .012); out[n] = out[n] + q / l[:, None] * push[:, None]
    return out
def ride(P, skin_P, F, D):
    """How far each point of something worn on the head goes with the skin right under it, for every shape in D: {name: per skin point}."""
    from mathutils.bvhtree import BVHTree; from mathutils import Vector
    t = BVHTree.FromPolygons(skin_P.tolist(), F.tolist()); hit = [t.find_nearest(Vector(p.tolist())) for p in P]; f = F[[h[2] for h in hit]]; q = np.array([tuple(h[0]) for h in hit]); a, b, c = (skin_P[f[:, k]] for k in range(3)); u, v, w = b - a, c - a, q - a
    d00, d01, d11, d20, d21 = (u * u).sum(1), (u * v).sum(1), (v * v).sum(1), (w * u).sum(1), (w * v).sum(1); den = d00 * d11 - d01 * d01 + 1e-18; y = np.clip((d11 * d20 - d01 * d21) / den, 0, 1); z = np.clip((d00 * d21 - d01 * d20) / den, 0, 1); o = {n: x[f[:, 0]] * (1 - y - z)[:, None] + x[f[:, 1]] * y[:, None] + x[f[:, 2]] * z[:, None] for n, x in D.items()}; return {n: x for n, x in o.items() if np.abs(x).max() > 3e-4}
DESK = ['eyeBlinkLeft', 'eyeBlinkRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'jawDrop', 'mouthFunnel', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthPressLeft', 'mouthPressRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'noseSneerLeft', 'noseSneerRight', 'cheekSquintLeft', 'cheekSquintRight', 'cheekPuff']
PHONE = ['eyeBlinkLeft', 'eyeBlinkRight', 'eyeSquintLeft', 'eyeSquintRight', 'browDownLeft', 'browDownRight', 'mouthSmileLeft', 'mouthSmileRight', 'mouthPressLeft', 'mouthPressRight', 'mouthStretchLeft', 'mouthStretchRight']
