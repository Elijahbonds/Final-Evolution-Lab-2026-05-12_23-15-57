# skitter.py: THE STORM SKITTER. A street lamp the wind broke off: its shade is the shell, its light is still on and looks out, six legs of bent fence
# pipe. In the story it hangs over the drop, held by the wind, paddling. Sculpted two and a half times its size (SCALE). +Z where it looks, +X its left.
import numpy as np, sys
from sdf import *
import stuff, water, move
NAME = 'skitter'; SCALE = .4; MAPS = (1024, 512); SHARE = .74
O = np.array((0, 1.50, 0)); LR = rot(-24); at = lambda x, y, z: O + LR @ np.array((x, y, z), float)
BALLC = at(0, -.12, .06); EYES = np.zeros((0, 3))
NECK = [(*at(0, .68, -.36), .145), (*at(.02, .98, -.72), .120), (*at(.06, 1.00, -1.12), .110), (*at(.14, .80, -1.38), .100)]
LEG = {}
for s, L in ((1, 'L'), (-1, 'R')):
    for i in range(3):
        a = np.radians(90 + (i - 1) * 33 + (4 if s > 0 else -5) * (i - 1)) * s; d = np.array((np.sin(a), 0, np.cos(a))); k = (1.06, .94, 1.0)[i] if s > 0 else (.95, 1.05, 1.02)[i]; LEG[L + str(i)] = [d * .52 + (0, 1.26, 0), d * 1.02 * k + (0, 1.72, 0), d * 1.34 * k + (0, .82, 0), d * 1.44 * k + (0, .06, 0)]
BONES = [('Root', None, (0, 0, 0)), ('Body', 'Root', (0, 1.35, 0)), ('Shade', 'Body', tuple(at(0, .30, -.20))), ('Neck1', 'Shade', NECK[0][:3]), ('Neck2', 'Neck1', NECK[1][:3]), ('Neck3', 'Neck2', NECK[2][:3]), ('Lamp', 'Body', tuple(BALLC)), ('EyeL', 'Lamp', tuple(at(.23, -.28, .58))), ('EyeR', 'Lamp', tuple(at(-.23, -.28, .58))),
         *[(f'Hip{k}', 'Body', tuple(v[0])) for k, v in LEG.items()], *[(f'Knee{k}', f'Hip{k}', tuple(v[1])) for k, v in LEG.items()], *[(f'Shin{k}', f'Knee{k}', tuple(v[2])) for k, v in LEG.items()], ('Fall', 'Body', tuple(at(0, -.36, -.66))), ('Fx', 'Root', (0, 0, 0))]
LOOSE = [('Neck2', 2.4, .16, 10), ('Neck3', 2.0, .14, 14), ('Fall', 1.4, .2, 26), ('Shade', 2.8, .2, 5)]
HR = np.eye(3)
def parts():
    P = []
    def S(n, m, b, tris, tint=0., fine=1., **kw): P.append(Part(n, m, b, tris=tris, tint=tint, fine=fine, **kw)); return P[-1]
    # the shade: a dented bell, bitten at the back, its rim rolled
    S('shade', 'enamel', 'Shade', (1900, 260), 0., 1.3).add(ELL, at(0, .24, -.05), (.86, .60, .95), LR, k=.04, warp=.05, seed=11).add(CYL, at(0, .74, -.24), (.27, .13, 0), LR @ rot(-14), k=.12, rd=.05).add(BOX, at(0, -.46, 0), (1.4, .42, 1.4), LR, op=1, k=.05).add(ELL, at(0, .04, .04), (.74, .50, .83), LR, op=1, k=.05).rock(at(-.62, -.02, -.66), (.26, .20, .24), LR @ rot(0, 40), seed=12, op=1, k=.03, square=.5, cuts=12).add(ELL, at(1.02, .62, .34), (.30, .22, .34), LR, op=1, k=.10)
    S('rim', 'iron', 'Shade', (900, 130), fine=.9).path(smooth_path([(*at(np.sin(a) * .845, -.045 + .02 * np.sin(a * 3), np.cos(a) * .935 - .05), .058) for a in np.linspace(-2.05, 3.75, 18)], 3), k=.02, seed=13)
    S('neck', 'iron', 'Neck1', (620, 80), fine=1., along=('Neck1', 'Neck2', 'Neck3')).path(smooth_path(NECK, 6), k=.02, seed=14)
    S('stump', 'stone', 'Neck3', (520, 66), .5, 1.1).rock(at(.15, .72, -1.46), (.24, .22, .23), LR @ rot(20, 30, 10), seed=15, square=.55, cuts=18, soft=.012, chip=.03)      # the bit of kerb it was planted in
    l = S('stem', 'leaf', 'Neck3', (130, 14), fine=.5)
    for i in range(4): a = i * 1.57 + .4; c = at(.15, .90, -1.50); l.path(smooth_path([(*c, .015), (*(c + (.10 * np.sin(a), .13, .10 * np.cos(a))), .020), (*(c + (.21 * np.sin(a), .12, .21 * np.cos(a))), .005)]), k=.005, seed=16)
    # the lamp: old glass over a warm light; the light has eyes
    S('lamp', 'glass', 'Lamp', (800, 120), fine=1.6).add(ELL, at(0, -.12, .06), (.62, .47, .70), LR, seed=17)
    S('cage', 'iron', 'Body', (900, 110), fine=.8).path(smooth_path([(*at(np.sin(a) * .60, -.40, np.cos(a) * .66 - .04), .036) for a in np.linspace(.95, 2 * np.pi - .95, 11)], 3), k=.01, seed=18).path(smooth_path([(*at(0, -.05, -.74), .034), (*at(0, -.50, -.52), .034), (*at(0, -.64, -.05), .034), (*at(0, -.62, .10), .026)], 4), k=.03).path(smooth_path([(*at(-.68, -.10, -.05), .034), (*at(-.44, -.52, -.05), .034), (*at(0, -.64, -.05), .034), (*at(.44, -.52, -.05), .034), (*at(.68, -.10, -.05), .034)], 4), k=.03)
    for s, L in ((1, 'L'), (-1, 'R')): S('eye' + L, 'pupil', 'Eye' + L, (200, 40), fine=1.6).add(ELL, at(s * .235, -.205, .600), (.110, .190, .085), LR @ rot(18, s * 22), seed=3)
    for k, v in LEG.items():
        S('leg' + k, 'iron', 'Hip' + k, (420, 56), fine=.85, along=('Hip' + k, 'Knee' + k, 'Shin' + k)).path(smooth_path([(*v[0], .070), (*(v[0] * .45 + v[1] * .55 + (0, .06, 0)), .066), (*v[1], .072), (*(v[1] * .5 + v[2] * .5), .060), (*v[2], .062), (*v[3], .026)], 5), k=.01, seed=20 + int(k[1]) + 5 * (k[0] == 'L')); S('nut' + k, 'iron', 'Knee' + k, (90, 0), fine=.6).add(ELL, v[1], (.098, .088, .098), seed=30)
    S('link', 'iron', 'HipR1', (420, 40), fine=.7).path(smooth_path([(-.60, 1.44, .02, .022), (-.74, 1.30, .10, .022), (-.62, 1.14, .16, .022), (-.76, 1.00, .10, .022), (-.64, .84, .04, .020)], 4), k=.01, seed=32).path(smooth_path([(-.76, 1.46, .06, .022), (-.62, 1.30, .02, .022), (-.76, 1.14, .02, .022), (-.62, 1.00, .10, .022), (-.74, .86, .16, .02)], 4), k=.01)      # a rag of the fence still caught on it
    return P
def flows(P, phone=False):
    w = water.Water()
    for x, wd, ln, sd in ((-.28, .50, .86, 1), (.30, .46, .70, 2)):
        a = at(x, -.10, -.84); w.sheet([a + (0, .10, .12), a, a + (0, -ln * .5, -.10), a + (0, -ln, -.14)], (-1, 0, 0), (wd, wd * 1.15), sd, nu=4 if phone else 9, nv=4 if phone else 9, fold=.03, thin=(.0, 1.), gap=.014, tag='fall')
    return w.done()
def wet_weights(D, ix, V, C, tag, w, chain, z):
    m = tag == 'fall'; chain(m, C[m][:, 1], [(1.25, 'Fall'), (1.65, 'Shade')])
MARKS = {}; STRIDE = 2.
def paddle(n, amp, cycles=1, lift=1.):
    b = 2 * np.pi * cycles * np.linspace(0, 1, n); o = {}
    for s, L in ((1, 'L'), (-1, 'R')):
        for i in range(3): p = b - i * 1.1 - (0 if s > 0 else 2.4); o[f'Hip{L}{i}.ry'] = amp * np.sin(p); o[f'Hip{L}{i}.rz'] = s * amp * .7 * lift * np.maximum(np.cos(p), -.2); o[f'Knee{L}{i}.rz'] = -s * amp * .8 * np.sin(p + .8); o[f'Shin{L}{i}.rz'] = -s * amp * .5 * np.sin(p + .2)
    return o, b
def clips():
    C = {}; s = np.sin; o, b = paddle(121, 15, 2); w = b / 2
    C['idle'] = (3.2, {**o, 'Body.py': .07 * s(w), 'Body.rz': 5 * s(w - .7), 'Body.rx': 4 * s(w + .8), 'Shade.rz': 2.5 * s(w - 1.4), 'Lamp.ry': [(0, 0), (.6, 16), (1.4, 14), (1.9, -16), (2.7, -14), (3.2, 0)], 'Neck1.rx': 4 * s(w - 1), 'eye': .95, 'ball': 1 + .10 * s(w) + .05 * s(3 * w), 'eyes': 1.}, True)
    o, b = paddle(41, 30); C['move'] = (.64, {**o, 'Body.py': .05 * s(2 * b), 'Body.rz': 5 * s(b), 'Body.rx': 6, 'eye': .85, 'ball': 1.05}, True)
    curl = lambda k: {**{f'Hip{L}{i}.rz': (1 if L == 'L' else -1) * -34 * k for L in 'LR' for i in range(3)}, **{f'Knee{L}{i}.rz': (1 if L == 'L' else -1) * -46 * k for L in 'LR' for i in range(3)}, **{f'Shin{L}{i}.rz': (1 if L == 'L' else -1) * -30 * k for L in 'LR' for i in range(3)}}
    c = curl(1.); C['wake'] = (1.2, {**{k: [(0, v), (.35, v), (.7, -v * .35, 'o'), (1.2, 0)] for k, v in c.items()}, 'Body.py': [(0, -.2), (.35, -.25), (.7, .12, 'o'), (1.2, 0)], 'ball': [(0, .05), (.2, .05), (.24, 1.2), (.30, .1), (.42, .1), (.46, 1.7), (.8, 1.2), (1.2, 1)], 'eye': [(0, .05), (.44, .05), (.55, 1.1, 'o'), (1.2, .95)], 'eyes': 1.}, False)
    C['hit'] = (.45, {**{k: [(0, 0), (.07, v * .5, 'o'), (.45, 0)] for k, v in c.items()}, 'Body.pz': [(0, 0), (.07, -.2, 'o'), (.45, 0)], 'Body.rx': [(0, 0), (.07, -16, 'o'), (.2, 7), (.45, 0)], 'Shade.rx': [(0, 0), (.09, 14, 'o'), (.45, 0)], 'eye': [(0, 0), (.05, -.7, 'o'), (.25, -.6), (.45, 0)], 'ball': [(0, 0), (.04, -.7), (.10, .9), (.16, -.5), (.24, .4), (.45, 0)], 'eyes': 0}, False)
    o, b = paddle(41, 8); C['open'] = (1.3, {**o, 'Body.rz': 16 * s(b), 'Shade.rz': 9 * s(b - .8), 'eye': .4, 'ball': 1.7, 'eyes': .6}, True)
    C['defeat'] = (1.7, {**{k: [(0, 0), (.15, -v * .4, 'o'), (.9, v, 's'), (1.7, v)] for k, v in c.items()}, 'Body.rz': [(0, 0), (.3, 12), (.9, -16), (1.4, -12), (1.7, -12)], 'Body.py': [(0, 0), (.2, .12, 'o'), (1.2, -.75, 'i'), (1.7, -.78)], 'eye': [(0, .9), (.1, .4, 'o'), (.5, .7), (1.0, .05), (1.7, .05)], 'ball': [(0, 1.6), (.5, 1.2), (.58, .3), (.66, 1.1), (1.0, .9), (1.6, .05), (1.7, .05)], 'eyes': 1., 'flow': [(0, 0), (1.1, 1.3), (1.7, 1.3)]}, False)
    return C
def pose(rig, seconds, tracks, loops, additive=False): return move.soft(sys.modules[__name__], rig, seconds, tracks, loops, additive)
