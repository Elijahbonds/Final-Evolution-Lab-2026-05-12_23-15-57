# gust.py: THE GUST. An umbrella that got away: its ribs beat like a ray's wings, one panel is torn off over its face, its handle is the tail.
# Sculpted two and a half times its size (SCALE). +Z where it looks, +X its left. The shape the game hits: 0.6 round, 1.0 tall.
import numpy as np, sys
from sdf import *
from sdf import canopy
import stuff, water, move
NAME = 'gust'; SCALE = .4; MAPS = (1024, 512); SHARE = .62
HUB = np.array((0, 1.62, 0)); TILT = rot(12); N = 8; ANG = [2 * np.pi * (i + .5) / N for i in range(N)]
WIDE = {0: 1.50, 7: 1.46, 1: 2.35, 6: 2.42, 2: 2.28, 5: 2.10, 3: 1.62, 4: 1.70}; LIFT = {0: .02, 7: .02, 1: .72, 6: .80, 2: .55, 5: .48, 3: -.10, 4: -.06}
LEFT = {(7, 0): (.30, .26), (2, 3): (.98, .74), (4, 5): (.80, .60)}          # the panels the storm tore: how much is left at each rib
def rib(i, t): return HUB + TILT @ np.array((np.sin(ANG[i]) * WIDE[i] * t, canopy(t, LIFT[i]) - .045, np.cos(ANG[i]) * WIDE[i] * t))
HEAD = np.array((0, 1.20, .58)); BALLC = np.array((0, .92, .30)); EYES = [np.array((.23, 1.24, 1.06)), np.array((-.23, 1.24, 1.06))]
TAIL = [(0, 1.70, 0), (0, 1.02, -.24), (0, .62, -.82), (.02, .46, -1.50), (.03, .46, -1.98)]
BONES = [('Root', None, (0, 0, 0)), ('Body', 'Root', tuple(HUB)), *[(f'Rib{i}', 'Body', tuple(HUB)) for i in range(N)], *[(f'Tip{i}', f'Rib{i}', tuple(rib(i, .55))) for i in range(N)],
         ('Head', 'Body', (0, 1.40, .15)), ('EyeL', 'Head', (.23, 1.24, .98)), ('EyeR', 'Head', (-.23, 1.24, .98)), ('BrowL', 'Head', (.22, 1.455, 1.10)), ('BrowR', 'Head', (-.22, 1.455, 1.10)), ('Ball', 'Head', tuple(BALLC)),
         *[(f'Tail{i}', f'Tail{i - 1}' if i else 'Body', TAIL[i]) for i in range(5)], ('Fx', 'Root', (0, 0, 0))]
LOOSE = [('Tail2', 1.9, .22, 9), ('Tail3', 1.7, .2, 12), ('Ball', 1.8, .16, 26), ('Head', 2.4, .3, 6)]
HR = np.eye(3)
def parts():
    P = []
    def S(n, m, b, tris, tint=0., fine=1., **kw): P.append(Part(n, m, b, tris=tris, tint=tint, fine=fine, **kw)); return P[-1]
    for i in range(N):                  # the cloth, a panel at a time, red and slate in turn as somebody bought it
        j = (i + 1) % N; a = ANG[i]; b = a + 2 * np.pi / N; l = LEFT.get((i, j), (1., 1.)); torn = l[0] < .5
        S(f'cloth{i}', 'nylon', f'Rib{i}', (620 if not torn else 200, 84 if not torn else 30), 2. if i % 2 else 3., .85, cloth=(i, j)).add(CLOTH, HUB, (1, .030, .15), TILT, T=[(a, WIDE[i], LIFT[i], l[0]), (b, WIDE[j], LIFT[j], l[1])], seed=40 + i)
    for i in range(N): S(f'rib{i}', 'iron', f'Rib{i}', (150, 20), fine=.8, along=(f'Rib{i}', f'Tip{i}')).path(smooth_path([(*rib(i, t), .030 - .010 * t) for t in np.linspace(.03, 1.05, 7)], 3), k=.005, seed=60 + i)
    S('cap', 'iron', 'Body', (260, 30)).add(ELL, HUB + TILT @ (0, .06, 0), (.15, .10, .15), seed=70).path([(*(HUB + TILT @ (0, .1, 0)), .055), (*(HUB + TILT @ (0, .42, -.03)), .018)], k=.04)
    S('shaft', 'iron', 'Tail0', (520, 60), along=tuple(f'Tail{i}' for i in range(5))).path(smooth_path([(*p, .045) for p in TAIL], 6), k=.005, seed=71)
    S('crook', 'rubber', 'Tail3', (640, 80), 0., 1.2, along=('Tail3', 'Tail4')).path(smooth_path([(.02, .46, -1.42, .075), (.03, .43, -1.80, .080), (.03, .55, -2.16, .080), (.02, .84, -2.20, .076), (.0, .98, -1.96, .068), (.0, .88, -1.78, .060)], 6), k=.02, seed=72)
    # the head: the strap and the spare cloth, rolled into a hood. Two lamps look out of it
    h = S('hood', 'canvas', 'Head', (1500, 220), 4., 1.3).path(smooth_path([(0, 1.44, .10, .20), (0, 1.34, .40, .36), (0, 1.27, .72, .44), (0, 1.30, .92, .40)]), k=.10, seed=80, warp=.03).add(ELL, (0, 1.24, 1.20), (.40, .30, .34), op=1, k=.05).add(ELL, (0, 1.72, .62), (.06, .22, .5), rot(-10), k=.10)
    S('lip', 'nylon', 'Head', (620, 90), 2., 1.).path(smooth_path([(np.sin(a) * .425, 1.27 + np.cos(a) * .335, .985 - .10 * abs(np.sin(a)) + .05 * np.cos(a), .052) for a in np.linspace(0, 2 * np.pi, 17)], 3), k=.03, seed=81)
    S('dark', 'dark', 'Head', (160, 24), fine=.5).add(ELL, (0, 1.24, .72), (.38, .29, .22), seed=82)
    for s, L in ((1, 'L'), (-1, 'R')):
        S('eye' + L, 'eye', 'Eye' + L, (220, 44), fine=2.).add(ELL, (s * .185, 1.23, .955), (.150, .165, .085), rot(0, s * 14), seed=3)
        S('brow' + L, 'stone', 'Brow' + L, (300, 40), -1., 1.3).rock((s * .215, 1.455, 1.10), (.175, .055, .075), rot(-10, s * 14, s * -8), seed=270 + s, square=.7, cuts=12, soft=.012)
    S('ball', 'ember', 'Ball', (420, 70), fine=1.4).add(ELL, BALLC, .17, rot(20, 30, 25), seed=190); S('string', 'lace', 'Ball', (120, 14), fine=.6).path([(0, 1.30, .28, .016), (0, 1.06, .30, .016)], seed=191)
    S('strap', 'nylon', 'Tail1', (160, 20), 2.).path(smooth_path([(0, .96, -.30, .05), (.10, .80, -.36, .045), (.04, .62, -.30, .040), (.12, .48, -.34, .02)]), seed=83)
    return P
def flows(P, phone=False):
    """Rain still running off the two long corners and the back."""
    w = water.Water()
    for q, (i, ln, wd) in enumerate(((1, .95, .30), (6, 1.05, .30), (3, .8, .26), (4, .7, .24))[:2 if phone else 4]):
        a = rib(i, .97); d = np.array((np.sin(ANG[i]), 0, np.cos(ANG[i]))) * .22 + (0, -.12, -.55); c = a - d * .12; w.sheet([c + (0, .03, .08), a + (0, .015, -.02), a + d * ln * .5 + (0, -.10, 0), a + d * ln + (0, -.34, 0)], np.cross(d, (0, 1., 0)), (wd, wd * .7), 5 + q, nu=3 if phone else 6, nv=4 if phone else 10, fold=.03, thin=(.05, 1.0), gap=.012, tag=f'fall{i}')
    return w.done()
def wet_weights(D, ix, V, C, tag, w, chain, z):
    for i in range(N): D[np.flatnonzero(tag == f'fall{i}'), ix[f'Tip{i}']] = 1
def hang_part(p, V, ix):
    """The cloth follows the two ribs it is sewn to, each bending past its middle."""
    if 'cloth' not in p.kw: return None
    i, j = p.kw['cloth']; q = (V - HUB) @ TILT; an = np.arctan2(q[:, 0], q[:, 2]); u = np.clip(((an - ANG[i] + 3 * np.pi) % (2 * np.pi) - np.pi) / (2 * np.pi / N), 0, 1); r = np.hypot(q[:, 0], q[:, 2]); D = np.zeros((len(V), len(ix)), np.float32)
    for k, s in ((i, 1 - u), (j, u)): b = np.clip((r / WIDE[k] - .35) / .4, 0, 1); D[:, ix[f'Rib{k}']] += s * (1 - b); D[:, ix[f'Tip{k}']] += s * b
    return D
# ── how it moves: it is never still. The two long pairs of ribs beat, the tips late; it folds shut to dive (the flyer's dive, combat/monsters/defs.ts) ──
MARKS = {'attack': (.50, .72, .95, 1.75)}; STRIDE = 4.4
WING = {1: 1., 2: .85, 5: .85, 6: 1., 0: .25, 7: .25, 3: .3, 4: .3}
def beat(n, deg, late=.9, cycles=1):
    b = 2 * np.pi * cycles * np.linspace(0, 1, n); up = lambda p: deg * (np.sin(b - p) + .28 * np.sin(2 * (b - p) + .6)); return up(0.), 1.3 * up(late), b
def clips():
    C = {}; n = 121; f, g, b = beat(n, 17, cycles=2); s = np.sin; w = 2 * np.pi * np.linspace(0, 1, n)
    C['idle'] = (2.2, {'flap': f, 'curl': g, 'Body.py': -.10 * s(b - .9) + .05 * s(w), 'Body.rx': 3 * s(b - 1.3), 'Body.rz': 6 * s(w), 'Body.px': .10 * s(w - .8), 'Head.ry': [(0, 0), (.4, 20), (.9, 22), (1.3, -18), (1.8, -20), (2.2, 0)], 'Head.rx': 3 * s(w), 'Tail1.rx': 6 * s(b - 1.6), 'Tail2.rx': 9 * s(b - 2.3), 'Tail3.ry': 10 * s(w), 'brow.r': 5, 'eye': .9, 'ball': 1 + .1 * s(b)}, True)
    f, g, b = beat(61, 26); C['move'] = (.72, {'flap': f + 4, 'curl': g, 'Body.py': -.16 * s(b - .9), 'Body.rx': 17 + 5 * s(b - 1.3), 'Head.rx': -13 - 3 * s(b - 1.3), 'Tail1.rx': -8 + 8 * s(b - 1.6), 'Tail2.rx': -6 + 12 * s(b - 2.3), 'brow.r': -7, 'eye': .85}, True)
    a, l, e, z = MARKS['attack']                 # it throws itself open and rears; shuts like a spear; goes down point first; bursts open again
    C['attack'] = (z, {'flap': [(0, 0), (a * .7, 40, 'o'), (a, 34), (a + .14, -66, 'i'), (l, -70), (e, -62), (e + .22, 30, 'o'), (z - .2, -8), (z, 0)], 'curl': [(0, 0), (a * .75, 26, 'o'), (a, 20), (a + .16, -14, 'i'), (e, -12), (e + .26, 26, 'o'), (z, 0)], 'Body.rx': [(0, 0), (a * .8, -40, 'o'), (a, -38), (l, 84, 'i'), (e, 78), (e + .28, -16, 'o'), (z, 0)], 'Body.py': [(0, 0), (a, .45, 'o'), (l, -.25, 'i'), (e, -.2), (e + .3, .30, 'o'), (z, 0)], 'Body.pz': [(0, 0), (a, -.40, 'o'), (l, .55, 'i'), (e, .4), (z, 0)],
        'Head.rx': [(0, 0), (a, 34, 'o'), (l, -48, 'i'), (e, -40), (e + .3, 10), (z, 0)], 'Tail1.rx': [(0, 0), (a, 24), (l, -34, 'i'), (z, 0)], 'Tail2.rx': [(0, 0), (a, 26), (l, -20, 'i'), (z, 0)], 'brow.r': [(0, 3), (a * .4, -22, 'o'), (l, -20), (e + .2, 12), (z, 3)], 'brow.y': [(0, 0), (a * .4, -.03, 'o'), (l, -.03), (z, 0)], 'eye': [(0, .9), (a * .5, .8), (l, .62), (e + .2, 1.), (z, .9)], 'eyes': [(0, .9), (a, 1.35), (l, 1.35), (e + .2, .7), (z, .9)], 'ball': [(0, 1), (a, .6), (l, 1.7), (z, 1)]}, False)
    C['hit'] = (.45, {'flap': [(0, 0), (.07, 34, 'o'), (.22, -12), (.45, 0)], 'curl': [(0, 0), (.09, 40, 'o'), (.45, 0)], 'Body.pz': [(0, 0), (.07, -.25, 'o'), (.45, 0)], 'Body.rx': [(0, 0), (.07, -18, 'o'), (.45, 0)], 'Head.rx': [(0, 0), (.08, -16, 'o'), (.45, 0)], 'brow.r': [(0, 0), (.04, 14, 'o'), (.45, 0)], 'brow.y': [(0, 0), (.04, .04, 'o'), (.45, 0)], 'eye': [(0, 0), (.05, -.6, 'o'), (.24, -.6), (.45, 0)], 'eyes': 0, 'ball': [(0, 0), (.05, .9, 'o'), (.45, 0)]}, False)
    f, g, b = beat(61, 9, cycles=2); C['open'] = (1.4, {'flap': f + 24 * s(b / 2) * 0 + 30, 'curl': 34 + g, 'Body.rz': 16 * s(b / 2), 'Body.rx': -8 + 8 * np.cos(b / 2), 'Head.rz': -14 * s(b / 2 - .6), 'Tail1.rx': 12 * s(b / 2), 'brow.r': 16, 'eye': .5, 'eyes': .4, 'ball': 1.9}, True)      # blown inside out
    C['wake'] = (1.2, {'flap': [(0, -72), (.35, -74), (.55, 42, 'o'), (.8, -14), (1.2, 0)], 'curl': [(0, -8), (.35, -10), (.6, 34, 'o'), (1.2, 0)], 'Body.py': [(0, -.5), (.35, -.6), (.6, .25, 'o'), (1.2, 0)], 'Body.rx': [(0, 10), (.5, -20, 'o'), (1.2, 0)], 'Body.ry': [(0, -200), (.7, 0, 'o'), (1.2, 0)], 'eye': [(0, .05), (.4, .05), (.55, 1.1, 'o'), (1.2, .9)], 'eyes': [(0, 0), (.4, 0), (.6, 1.3), (1.2, .9)], 'ball': [(0, .2), (.4, 1.5), (1.2, 1)], 'brow.r': [(0, 0), (.8, -14), (1.2, 3)], 'flow': [(0, .8), (.6, 0), (1.2, 0)]}, False)
    C['defeat'] = (1.8, {'flap': [(0, 0), (.15, 44, 'o'), (.6, 20), (1.1, -30), (1.5, -44), (1.8, -44)], 'curl': [(0, 0), (.18, 50, 'o'), (.9, 6), (1.5, -20), (1.8, -20)], 'Body.rz': [(0, 0), (.3, 26), (.65, -20), (1.0, 14), (1.4, 0), (1.8, 0)], 'Body.px': [(0, 0), (.3, .35), (.65, -.25), (1.0, .10), (1.4, 0), (1.8, 0)], 'Body.py': [(0, 0), (.2, .15, 'o'), (1.2, -.62, 'i'), (1.8, -.66)], 'Head.rx': [(0, 0), (1.2, 26), (1.8, 30)], 'Tail1.rx': [(0, 0), (1.2, 18), (1.8, 20)], 'Tail2.rx': [(0, 0), (1.2, 22), (1.8, 22)], 'brow.r': [(0, 3), (.1, 16, 'o'), (1.8, 16)], 'eye': [(0, .9), (.1, .4, 'o'), (.6, .7), (1.2, .04), (1.8, .04)], 'eyes': [(0, .9), (.7, .8), (1.25, 0), (1.8, 0)], 'ball': [(0, 1.8), (.9, 1.5), (1.3, 1.1), (1.75, .06), (1.8, .06)], 'flow': [(0, 0), (.6, .5), (1.2, 1.3), (1.8, 1.3)]}, False)
    return C
def pose(rig, seconds, tracks, loops, additive=False):
    R, T, S = move.soft(sys.modules[__name__], rig, seconds, tracks, loops, additive); n = len(R); t = np.arange(n) / move.FPS; get = lambda k: np.zeros(n) if k not in tracks else np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(tracks[k])), tracks[k]) if isinstance(tracks[k], np.ndarray) else move.track(tracks[k], t); f, c = get('flap'), get('curl')
    for i in range(N):
        d = TILT @ np.array((np.sin(ANG[i]), 0, np.cos(ANG[i]))); up = TILT @ np.array((0, 1., 0)); ax = np.cross(d, up); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); turn = lambda q: np.eye(3) + np.sin(q) * K + (1 - np.cos(q)) * K @ K
        for k in range(n): sh = f[k] < -30; w = 1. if sh else WING[i] + (1 - WING[i]) * np.clip((-f[k] - 10) / 20, 0, 1); R[k, rig.ix[f'Rib{i}']] = turn(np.radians(f[k] * w)); R[k, rig.ix[f'Tip{i}']] = turn(np.radians(c[k] * w))
    return R, T, S
