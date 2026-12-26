# drizzle.py: THE DRIZZLE. A shower that moved into a shoe somebody left on the court: the shoe is its foot, its laces its arms, a small lost ball its
# warm light. Sculpted three times its size (SCALE), so one set of numbers serves the big and the small: here 1 = a third of a metre. +Z its face, +X its left.
import numpy as np
from sdf import *
import stuff, water, move
NAME = 'drizzle'; SCALE = 1 / 3; MAPS = (1024, 512); SHARE = .84
BALLC = np.array((.0, 1.20, .07)); EYES = [np.array((.19, 1.80, .17)), np.array((-.19, 1.80, .17))]
SPINE = smooth_path([(0, .84, -.36, .22), (0, 1.12, -.35, .31), (0, 1.42, -.32, .45), (0, 1.78, -.27, .485), (.03, 2.12, -.29, .37), (.11, 2.36, -.36, .17), (.25, 2.54, -.47, .035)], 6)
BONES = [('Root', None, (0, 0, 0)), ('Shoe', 'Root', (0, .02, -.05)), ('Ankle', 'Shoe', (0, .55, -.33)), ('Tongue', 'Shoe', (0, .62, -.02)), ('Drop1', 'Ankle', (0, 1.02, -.35)), ('Drop2', 'Drop1', (0, 1.55, -.30)), ('Drop3', 'Drop2', (.02, 2.10, -.29)), ('Tip', 'Drop3', (.12, 2.36, -.37)),
         ('EyeL', 'Drop2', (.19, 1.80, .10)), ('EyeR', 'Drop2', (-.19, 1.80, .10)), ('BrowL', 'Drop2', (.21, 2.05, .12)), ('BrowR', 'Drop2', (-.21, 2.05, .12)), ('Ball', 'Drop1', tuple(BALLC)),
         ('ArmL1', 'Ankle', (.24, .92, -.08)), ('ArmL2', 'ArmL1', (.50, 1.12, .02)), ('ArmL3', 'ArmL2', (.76, 1.06, .22)), ('ArmR1', 'Ankle', (-.24, .92, -.08)), ('ArmR2', 'ArmR1', (-.52, 1.06, .04)), ('ArmR3', 'ArmR2', (-.74, 1.22, .20)), ('Fx', 'Root', (0, 0, 0))]
LOOSE = [('Drop2', 2.6, .22, 13), ('Drop3', 2.2, .20, 18), ('Tip', 2.0, .18, 22), ('ArmL2', 2.4, .22, 16), ('ArmL3', 2.0, .2, 20), ('ArmR2', 2.3, .22, 16), ('ArmR3', 2.1, .2, 20), ('Tongue', 3., .3, 8)]
def parts():
    P = []
    def S(n, m, b, tris, tint=0., fine=1., **kw): P.append(Part(n, m, b, tris=tris, tint=tint, fine=fine, **kw)); return P[-1]
    # the shoe: nobody's make. A cloth boot on a thick pale sole, worn down at the heel, its toe knocked open by the court
    sole = S('sole', 'rubber', 'Shoe', (900, 150)).path(smooth_path([(0, .12, -.52, .20), (0, .12, -.12, .19), (.035, .12, .34, .25), (.02, .13, .66, .19)]), k=.12, seed=4).add(BOX, (0, -.17, 0), (.9, .17, 1.4), op=1, k=.02).add(BOX, (0, .38, 0), (.9, .17, 1.4), op=1, k=.03).rock((.0, -.02, -.70), (.4, .09, .2), rot(-22), seed=9, op=1, k=.02)
    for i in range(6): sole.add(BOX, (0, .0, -.42 + .21 * i), (.5, .035, .022), rot(0, 9 * (-1) ** i), op=1, k=.01)      # its tread
    S('upper', 'canvas', 'Shoe', (1500, 230), 0., 1.3, blend=(1, [(.55, 'Shoe'), (.95, 'Ankle')])).path(smooth_path([(0, .30, -.42, .25), (0, .32, -.06, .26), (.03, .29, .34, .245), (.015, .26, .60, .17)]), k=.10, seed=21, warp=.02).path([(0, .38, -.30, .27), (0, .70, -.34, .285), (0, .98, -.36, .33)], k=.14).add(CAP, (0, .86, -.35), (.265, .6, .30), op=1, k=.04).add(BOX, (0, .02, 0), (1, .13, 1.4), op=1, k=.02).add(BOX, (0, .98, .02), (.10, .42, .28), rot(-16), op=1, k=.05).rock((.14, .22, .72), (.09, .055, .12), rot(0, 20), seed=31, op=1, k=.03, square=.5)
    S('collar', 'lace', 'Ankle', (520, 70), 1., 1.).path(smooth_path([(*np.array((np.sin(a) * .325, 1.0 + .05 * np.cos(a * 2 + .6), -.36 + np.cos(a) * .325)), .050) for a in np.linspace(.55, 2 * np.pi - .55, 14)], 3), k=.03, seed=23)
    S('tongue', 'lace', 'Tongue', (300, 36), 1.).add(BOX, (0, .86, .015), (.135, .30, .035), rot(-15), rd=.03, seed=25, warp=.03)
    S('patch', 'canvas', 'Shoe', (200, 24), 2.).add(BOX, (-.262, .46, -.16), (.03, .12, .15), rot(0, 4, 5), rd=.02, seed=27, warp=.03)       # somebody mended it
    l = S('laces', 'lace', 'Shoe', (900, 0), 1.)
    for i in range(4): y = .44 + .13 * i; q = .36 - .115 * i; l.path(smooth_path([(-.17, y, q - .02, .024), (0, y + .075, q + .055, .026), (.17, y + .02, q - .02, .024)], 4), k=.005, seed=28)
    for s, L, pts in ((1, 'L', [(.12, .84, .02), (.32, .95, -.02), (.50, 1.12, .02), (.66, 1.05, .12), (.76, 1.06, .22), (.86, 1.20, .30)]), (-1, 'R', [(-.12, .84, .02), (-.33, .93, -.02), (-.52, 1.06, .04), (-.66, 1.10, .10), (-.74, 1.22, .20), (-.90, 1.28, .30)])):
        S('arm' + L, 'lace', f'Arm{L}1', (560, 90), 1., along=(f'Arm{L}1', f'Arm{L}2', f'Arm{L}3')).path(smooth_path([(*p, .034) for p in pts], 5), k=.01, seed=29)
        a, b = np.array(pts[-1], float), np.array(pts[-2], float); d = (a - b) / np.linalg.norm(a - b); S('tip' + L, 'iron', f'Arm{L}3', (120, 16)).path([(*(a - d * .02), .040), (*(a + d * .13), .038)], seed=30)
    S('bow', 'lace', 'Tongue', (420, 40), 1.).path(smooth_path([(0, .92, .10, .03), (.13, 1.0, .13, .026), (.17, .90, .16, .026), (0, .90, .12, .03)], 5), k=.01, seed=33).path(smooth_path([(0, .92, .10, .03), (-.14, .98, .14, .026), (-.15, .87, .16, .026), (0, .90, .12, .03)], 5), k=.01)
    # its face: the storm's lamp eyes under two pebbles, as its big brother has
    for s, L in ((1, 'L'), (-1, 'R')):
        S('eye' + L, 'eye', 'Eye' + L, (220, 44), fine=2.).add(ELL, (s * .195, 1.80, .150), (.145, .180, .085), rot(-4, s * 20), seed=3)
        S('brow' + L, 'stone', 'Brow' + L, (300, 40), -1., 1.3).rock((s * .215, 2.05, .175), (.165, .050, .075), rot(0, s * 18, s * -7), seed=170 + s, square=.7, cuts=12, soft=.012)
    S('ball', 'ember', 'Ball', (420, 70), fine=1.4).add(ELL, BALLC, .150, rot(20, 30, 25), seed=190)
    S('blade', 'leaf', 'Shoe', (120, 18), fine=.6).path(smooth_path([(-.20, .16, .40, .016), (-.34, .22, .50, .020), (-.44, .16, .62, .005)]), k=.005, seed=195)
    return P
def flows(P, phone=False):
    """The shower itself: a skin of running water from the tip down, pouring over the shoe's lip in a few strands."""
    w = water.Water(); n, m = (9, 9) if phone else (18, 18); q = SPINE[::-1]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q[:, :3], axis=0), axis=1))]; t = np.linspace(0, L[-1], m + 1); c = np.stack([np.interp(t, L, q[:, k]) for k in range(4)], -1); a = np.linspace(0, 2 * np.pi, n + 1)
    r = c[:, 3:4] * (1 + .035 * np.sin(a * 3 + t[:, None] * 2.3) + .02 * np.sin(a * 5 - t[:, None] * 5)); X = np.stack([c[:, 0:1] + np.sin(a) * r, np.broadcast_to(c[:, 1:2], r.shape), c[:, 2:3] - np.cos(a) * r], -1)
    w.grid(X, np.stack([np.broadcast_to(a * .32, r.shape), np.broadcast_to(t[:, None], r.shape), np.full(r.shape, 0.)], -1), 'drop')
    for i, (an, wd, ln) in enumerate(((1.25, .20, .62), (2.3, .16, .44), (-1.5, .17, .55), (-2.5, .22, .66), (3.1, .14, .5))[:3 if phone else 5]):
        d = np.array((np.sin(an), 0, np.cos(an))); o = np.array((0, 0, -.36)); w.sheet([o + d * .24 + (0, 1.10, 0), o + d * .385 + (0, 1.055, 0), o + d * .40 + (0, .90, 0), o + d * .385 + (0, 1.0 - ln, 0)], np.cross(d, (0, 1, 0)), (wd, wd * 1.1), 3 + i, nu=3 if phone else 6, nv=3 if phone else 8, fold=.012, thin=(-.1, .95), gap=.014, tag='spill')
    return w.done()
def wet_weights(D, ix, V, C, tag, w, chain, z):
    m = tag == 'drop'; chain(m, C[m][:, 1], [(.95, 'Ankle'), (1.15, 'Drop1'), (1.65, 'Drop2'), (2.12, 'Drop3'), (2.45, 'Tip')]); D[np.flatnonzero(tag == 'spill'), ix['Ankle']] = 1
# ── how it moves: it hops. The shoe is planted, or it is in the air; the shower is always a little late ──────────────────────────
# the swarm's nip (combat/monsters/defs.ts): wind-up, hit, end of the strike, end
MARKS = {'attack': (.40, .60, .90, 1.34)}; STRIDE = 3.0; MOVE = .56      # one hop: a metre in the world
HR = np.eye(3)
def clips():
    C = {}; b = 2 * np.pi * np.linspace(0, 1, 61); s = np.sin
    C['idle'] = (2.4, {'Drop1.py': .02 * s(2 * b), 'Drop2.py': .035 * s(2 * b - .7), 'Drop2.rz': 4 * s(b), 'Drop3.rz': 6 * s(b - .6), 'Drop2.ry': [(0, 0), (.5, 16), (1.1, 14), (1.5, -15), (2.0, -12), (2.4, 0)], 'Shoe.rx': [(0, 0), (1.55, 0), (1.66, -9, 'o'), (1.78, 0, 'i'), (1.90, -8, 'o'), (2.02, 0, 'i'), (2.4, 0)], 'ArmL1.rz': 7 * s(2 * b), 'ArmR1.rz': -7 * s(2 * b - .8), 'ArmL2.ry': 10 * s(b), 'ArmR2.ry': 10 * s(b + 1), 'brow.r': 7, 'eye': .92, 'ball': 1 + .12 * s(2 * b)}, True)      # it taps its toe
    T = MOVE; g = .20; v = STRIDE / T; n = int(round(T * 30)) + 1; t = np.linspace(0, T, n); air = np.clip((t - g) / (T - g), 0, 1); on = t <= g; z0 = v * g / 2
    y = np.where(on, 0, .62 * np.sin(np.pi * air) ** .85); z = np.where(on, z0 - v * t, -z0 + 2 * z0 * air ** 1.3); sq = np.where(on, np.sin(np.pi * np.clip(t / g, 0, 1)), 0)
    C['move'] = (T, {'Shoe.py': y, 'Shoe.pz': z, 'Shoe.rx': np.where(on, 20 * np.clip((t / g - .72) / .28, 0, 1), 24 - 52 * air + 28 * air ** 3), 'Ankle.py': -.10 * sq, 'Drop1.py': -.10 * sq + .05 * np.sin(np.pi * air), 'Drop2.py': -.12 * sq + .10 * np.sin(np.pi * air), 'Drop2.rx': 9 - 16 * sq, 'ArmL1.rz': 34 * np.sin(np.pi * air) - 8, 'ArmR1.rz': -34 * np.sin(np.pi * air) + 8, 'brow.r': -6, 'eye': .92}, True)
    a, l, e, z = MARKS['attack']                                          # it rocks back on its heel, the laces fly up, and the whole shoe kicks
    C['attack'] = (z, {'Shoe.rx': [(0, 0), (a * .7, -34, 'o'), (a, -38), (l - .08, 20, 'i'), (l, -30, 'o'), (e, -12), (z - .15, 0), (z, 0)], 'Shoe.pz': [(0, 0), (a, -.42, 'o'), (l, .95, 'i'), (e, .75), (z, 0)], 'Shoe.py': [(0, 0), (a, .06), (a + .1, .34, 'o'), (l, .24), (e, 0, 'i'), (e + .2, .16), (z, 0, 'i')], 'Ankle.py': [(0, 0), (a, -.14), (l, .06, 'i'), (z, 0)], 'Drop1.py': [(0, 0), (a, -.18), (l, .08, 'i'), (e, -.08), (z, 0)], 'Drop2.rx': [(0, 0), (a, -18, 'o'), (l, 20, 'i'), (e, 8), (z, 0)], 'Drop3.rx': [(0, 0), (a, -22), (l, 28, 'i'), (z, 0)],
        'ArmL1.rz': [(0, 0), (a, 52, 'o'), (l, -20, 'i'), (z, 0)], 'ArmR1.rz': [(0, 0), (a, -52, 'o'), (l, 20, 'i'), (z, 0)], 'brow.r': [(0, 3), (a * .5, -22, 'o'), (l + .1, -20), (e + .1, 8), (z, 3)], 'brow.y': [(0, 0), (a * .5, -.03, 'o'), (l, -.03), (z, 0)], 'eye': [(0, .92), (a * .5, .78), (l, .62), (e, 1.0), (z, .92)], 'eyes': [(0, .9), (a, 1.3), (l, 1.3), (e, .8), (z, .9)], 'ball': [(0, 1), (a, .6), (l, 1.6), (z, 1)]}, False)
    C['hit'] = (.4, {'Shoe.pz': [(0, 0), (.06, -.22, 'o'), (.4, 0)], 'Shoe.rx': [(0, 0), (.06, -16, 'o'), (.4, 0)], 'Drop1.py': [(0, 0), (.07, -.22, 'o'), (.2, .08), (.4, 0)], 'Drop2.rx': [(0, 0), (.07, -26, 'o'), (.22, 10), (.4, 0)], 'ArmL1.rz': [(0, 0), (.08, 40, 'o'), (.4, 0)], 'ArmR1.rz': [(0, 0), (.08, -40, 'o'), (.4, 0)], 'brow.r': [(0, 0), (.04, 14, 'o'), (.25, 14), (.4, 0)], 'brow.y': [(0, 0), (.04, .05, 'o'), (.4, 0)], 'eye': [(0, 0), (.05, -.6, 'o'), (.2, -.6), (.4, 0)], 'eyes': 0, 'ball': [(0, 0), (.05, .8, 'o'), (.4, 0)], 'flow': [(0, 0), (.05, .28, 'o'), (.4, 0)]}, False)
    C['open'] = (1.2, {'Drop2.rz': 15 * s(b), 'Drop2.rx': 10 * np.cos(b), 'Drop3.rz': 15 * s(b - .7), 'Drop1.py': -.12, 'Shoe.rz': 5 * s(b), 'ArmL1.rz': -14, 'ArmR1.rz': 14, 'brow.r': 16, 'eye': .5, 'eyes': .4, 'ball': 1.9 + .2 * s(2 * b), 'flow': .15}, True)
    low = {'Drop1.py': -.42, 'Drop2.py': -.62, 'Drop3.py': -.50, 'Tip.py': -.2}
    C['wake'] = (1.1, {**{k: [(0, v), (.25, v), (.62, .12, 'o'), (.85, -.04), (1.1, 0)] for k, v in low.items()}, 'Shoe.rx': [(0, 0), (.2, 0), (.3, -14), (.4, 0), (1.1, 0)], 'ArmL1.rz': [(0, -40), (.4, -40), (.7, 46, 'o'), (1.1, 0)], 'ArmR1.rz': [(0, 40), (.45, 40), (.75, -46, 'o'), (1.1, 0)], 'eye': [(0, .04), (.5, .04), (.62, 1.1, 'o'), (1.1, .92)], 'eyes': [(0, 0), (.45, 0), (.65, 1.1), (1.1, .9)], 'ball': [(0, .1), (.3, 1.3, 'o'), (1.1, 1)], 'flow': [(0, .9), (.3, .8), (.7, 0), (1.1, 0)], 'brow.r': [(0, 0), (.8, -14), (1.1, 3)]}, False)
    C['defeat'] = (1.9, {**{k: [(0, 0), (.16, .10, 'o'), (.75, v * 1.15, 'i'), (1.9, v * 1.2)] for k, v in low.items()}, 'Shoe.rz': [(0, 0), (.45, 0), (.72, -78, 'i'), (.82, -68, 'o'), (.95, -80, 'i'), (1.9, -80)], 'Shoe.py': [(0, 0), (.45, 0), (.72, .26, 'i'), (1.9, .26)], 'Shoe.px': [(0, 0), (.45, 0), (.72, .10), (1.9, .10)], 'ArmL1.rz': [(0, 0), (.2, 50, 'o'), (.8, -46), (1.9, -50)], 'ArmR1.rz': [(0, 0), (.2, -50, 'o'), (.8, 46), (1.9, 50)], 'brow.r': [(0, 3), (.1, 16, 'o'), (1.9, 16)], 'eye': [(0, .9), (.1, .5, 'o'), (.5, .75), (.9, .04), (1.9, .04)], 'eyes': [(0, .9), (.5, .8), (.95, 0), (1.9, 0)],
        'Ball.pz': [(0, 0), (.62, 0), (.80, .42, 'l'), (1.35, .85, 'o'), (1.9, .88)], 'Ball.py': [(0, 0), (1.9, 0)], 'ball': [(0, 1.8), (.9, 1.5), (1.4, 1.2), (1.85, .06), (1.9, .06)], 'flow': [(0, 0), (.3, .15), (.9, .75), (1.3, 1.2), (1.9, 1.3)]}, False)
    return C
def pose(rig, seconds, tracks, loops, additive=False): import sys; return move.soft(sys.modules[__name__], rig, seconds, tracks, loops, additive)
