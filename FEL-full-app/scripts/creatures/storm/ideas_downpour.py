# Three ideas for the Downpour, as blockouts. Each returns its parts; sizes in metres inside the shape the game hits (radius 1.1, height 3.2).
import numpy as np
from sdf import *

def hoop():
    """A: the old hoop got up. Court slabs for a body, the bent pole for a neck, the board for a face, rain for a net, the lost ball lit in it."""
    P = []; S = lambda n, m='stone', b=None: P.append(Part(n, m, b)) or P[-1]
    for s, L in ((1, 'L'), (-1, 'R')):
        S('foot' + L).rock((s * .46, .14, .1), (.3, .15, .4), rot(0, s * 14), seed=11 + s, square=.75)
        S('shin' + L).rock((s * .42, .42, -.02), (.24, .24, .27), rot(4, s * 8, s * 3), seed=21 + s)
        S('thigh' + L).rock((s * .33, .7, -.06), (.27, .22, .31), rot(-8, 0, s * -14), seed=31 + s)
        S('shoulder' + L).rock((s * .74, 1.55 + .05 * s, -.08), (.36, .33 + .03 * s, .4), rot(0, s * 10, s * -22), seed=41 + s * 3, square=.55, cuts=20)
        S('upper' + L).rock((s * .86, 1.18, .0), (.17, .22, .2), rot(0, 0, s * 8), seed=51 + s)
        S('fore' + L).rock((s * .85, .8, .14), (.25, .31, .29), rot(-14, 0, s * -4), seed=61 + s * 2, square=.65, cuts=18)
        S('fist' + L).rock((s * .83, .43, .28), (.26, .19, .24), rot(-10, s * -8), seed=71 + s, square=.8)
        for q in range(3): S(f'fing{L}{q}').rock((s * (.68 + .15 * q), .33, .47), (.085, .17, .1), rot(14, 0, 0), seed=81 + q + 5 * s, square=.8)
        S('thumb' + L).rock((s * .57, .47, .4), (.08, .14, .1), rot(10, 0, s * -30), seed=91 + s)
    S('hips').rock((0, .8, -.1), (.36, .2, .34), seed=101)
    S('core', 'dark').add(ELL, (0, 1.1, -.12), (.42, .5, .38), warp=.05)
    S('belly').rock((0, 1.06, .04), (.36, .2, .34), rot(6), seed=112)
    S('chestL').rock((.29, 1.42, .06), (.32, .32, .38), rot(0, 12, -8), seed=121); S('chestR').rock((-.3, 1.4, .05), (.33, .34, .38), rot(0, -10, 6), seed=124)
    for i, (x, y, z, a, b, r, m) in enumerate([(-.38, 1.6, -.46, .4, .32, 14, 'paint'), (.38, 1.66, -.45, .42, .3, -12, 'paint2'), (0, 1.32, -.56, .44, .32, 4, 'paint'), (-.3, 1.02, -.5, .3, .3, -9, 'paint2'), (.32, 1.04, -.48, .3, .28, 10, 'paint')]):
        S(f'slab{i}', m).rock((x, y, z), (a, b, .075), rot(30 if y > 1.5 else 12, 0, r), seed=131 + i, square=.96, cuts=6, soft=.015)
    S('pole', 'iron').path(smooth_path([(0, 1.4, -.4, .085), (.03, 2.0, -.62, .08), (-.02, 2.6, -.6, .075), (0, 2.86, -.3, .07), (0, 2.8, .1, .07)]), k=.02)
    S('collar').rock((0, 1.74, -.5), (.27, .13, .24), rot(-12), seed=151, square=.7)
    o = np.array((0, 2.76, .2)); h = rot(9, 0, -5); on = lambda x, y, z: o + h @ np.array((x, y, z), float)
    b = S('board', 'stone', 'head'); b.rock(o, (.76, .42, .1), h, seed=163, square=.985, cuts=4, soft=.02, planes=[(.62, .78, 0, .66), (-.5, -.9, 0, .7)])
    for s in (1, -1): b.add(ELL, on(s * .25, -.03, .13), (.155, .17, .11), h, op=1, k=.03)
    f = S('frame', 'white', 'head').add(BOX, on(0, -.02, .088), (.5, .31, .025), h, rd=.02).add(BOX, on(0, -.02, .1), (.445, .255, .1), h, op=1, k=.01, rd=.02)
    for s in (1, -1): f.add(ELL, on(s * .25, -.03, .13), (.155, .17, .11), h, op=1, k=.02)
    for s in (1, -1): S('eye' + str(s), 'eye', 'head').add(ELL, on(s * .25, -.04, .06), (.115, .13, .06), h)
    for s in (1, -1): S('lid' + str(s), 'stone', 'head').rock(on(s * .26, .13, .1), (.2, .065, .075), h @ rot(0, 0, s * -9), seed=170 + s, square=.9)
    r = np.array((.03, 2.27, .7)); t = rot(7, 0, -9)
    S('rim', 'rim', 'head').add(TOR, r, (.4, .04, 0), t).path([(.16, 2.36, .28, .045), (.14, 2.27, .36, .04)]).path([(-.14, 2.38, .28, .045), (-.11, 2.3, .36, .04)])
    S('net', 'water', 'head').add(NET, r, (.385, .74, .25), t, rd=.036, count=9, ex=1.5)
    S('ball', 'ember').add(ELL, (.08, 1.72, .74), .215)
    for i, p in enumerate([[(.2, 1.76, -.1, .05), (.28, 1.72, .2, .07), (.3, 1.42, .45, .08), (.24, 1.1, .42, .08), (.28, .75, .3, .09)], [(-.5, 1.85, -.1, .05), (-.76, 1.82, .16, .07), (-.88, 1.45, .28, .08), (-.9, 1.0, .36, .06), (-.84, .7, .44, .08)],
                           [(.62, 1.95, -.1, .05), (.98, 1.8, .04, .07), (1.04, 1.4, .1, .07), (1.04, .95, .2, .07), (1.0, .55, .3, .09)], [(-.2, 1.76, .05, .05), (-.22, 1.62, .36, .06), (-.26, 1.2, .42, .07), (-.28, .85, .3, .09), (-.36, .45, .25, .08)]]):
        S(f'run{i}', 'water').path(smooth_path(p), warp=.03, seed=200 + i)
    for i, (x, z) in enumerate([(-.3, -.56), (.04, -.64), (.36, -.55)]): S(f'fall{i}', 'water').add(SHEET, (x, .68, z - .02), (.22, .62, .045), rot(-3), k=.03, seed=210 + i)
    return P

def coat():
    """B: a big kid's raincoat with nobody's face in it: slate shingles, a hood that pours, a street lamp held in both hands."""
    P = []; S = lambda n, m='stone', b=None: P.append(Part(n, m, b)) or P[-1]
    for s, L in ((1, 'L'), (-1, 'R')): S('boot' + L, 'dark').rock((s * .34, .16, .18), (.24, .17, .36), rot(0, s * 10), seed=11 + s, square=.6)
    S('under', 'dark').add(CAP, (0, .85, -.05), (.62, 1.0, .42), k=.1)
    g = np.random.default_rng(5)
    for row in range(6):             # the coat: rows of slate, each hanging over the next
        y = .52 + row * .27; R = .98 - row * .085; n = 11 - row
        for i in range(n):
            a = 2 * np.pi * (i + .5 * (row % 2)) / n; c = np.array((np.sin(a) * R, y, np.cos(a) * R * .86 - .08))
            S(f'slate{row}_{i}', 'stone' if (i * 7 + row) % 5 else 'slate2').rock(c, (R * 3.3 / n, .23 + .03 * g.random(), .055), rot(0, np.degrees(a), 0) @ rot(-15, 0, g.uniform(-6, 6)), seed=300 + row * 20 + i, square=.9, cuts=7, soft=.015)
    for s, L in ((1, 'L'), (-1, 'R')):
        S('sleeve' + L).rock((s * .8, 1.52, .18), (.27, .42, .3), rot(-38, s * -10, s * 10), seed=41 + s, square=.6, cuts=18); S('cuff' + L).rock((s * .55, 1.3, .62), (.24, .2, .28), rot(-60, s * -35, 0), seed=45 + s, square=.6)
        S('hand' + L, 'dark').rock((s * .27, 1.28, .82), (.13, .15, .14), seed=47 + s, square=.5)
    h = S('hood'); h.add(ELL, (0, 2.45, 0), (.74, .74, .74), warp=.05, seed=6).add(CAP, (0, 2.7, -.25), (.42, .6, .05), rot(-62), k=.25).add(ELL, (0, 2.32, .42), (.54, .56, .6), op=1, k=.08)
    S('brim').path(smooth_path([(-.6, 2.0, .4, .07), (-.62, 2.4, .5, .08), (-.4, 2.8, .54, .09), (0, 2.95, .56, .1), (.4, 2.8, .54, .09), (.62, 2.4, .5, .08), (.6, 2.0, .4, .07)]), warp=.03)
    for s in (1, -1): S(f'eye{s}', 'eye').add(ELL, (s * .2, 2.38, .2), (.09, .12, .05))
    S('face', 'dark').add(ELL, (0, 2.36, -.02), (.5, .52, .22))
    for i, x in enumerate((-.42, .42)): S(f'veil{i}', 'water').add(SHEET, (x, 2.2, .56), (.13, .58, .04), seed=70 + i)
    S('veiltop', 'water').add(SHEET, (0, 2.72, .62), (.42, .2, .035), seed=75)
    S('lamp', 'iron').add(TOR, (0, 1.02, .9), (.19, .03, 0)).add(TOR, (0, 1.42, .9), (.19, .03, 0)).add(CAP, (0, 1.42, .9), (.18, .16, .04)).path([(0, 1.55, .9, .03), (0, 1.75, .88, .03)])
    S('light', 'ember').add(ELL, (0, 1.22, .9), (.16, .2, .16))
    return P

def cloud():
    """C: a cloudburst with fists. All head: a heavy thundercloud on a standing column of rain, two boulders for hands, the ember deep in the rain."""
    P = []; S = lambda n, m='stone', b=None: P.append(Part(n, m, b)) or P[-1]
    c = S('cloud', 'cloud'); g = np.random.default_rng(12)
    c.add(ELL, (0, 2.35, 0), (.95, .45, .72), k=.1)
    for i in range(34):
        a = g.uniform(0, 2 * np.pi); u = g.uniform(0, 1); y = 2.2 + .7 * u; R = (1.0 - .5 * u ** 1.6); q = g.uniform(.2, .36) * (1 - .25 * u)
        c.add(ELL, (np.sin(a) * R * (1.0 - q * .7), y, np.cos(a) * R * .8 * (1 - q * .7)), (q, q * .9, q), k=.07, warp=.05, seed=i)
    c.add(BOX, (0, 1.72, 0), (1.3, .28, 1.2), op=2 if False else 1, k=.12)
    c.add(BOX, (0, 2.38, .82), (.42, .17, .16), op=1, k=.08, rd=.1)
    for s in (1, -1): S(f'eye{s}', 'eye').add(ELL, (s * .2, 2.36, .62), (.11, .12, .08))
    S('brow', 'cloud').add(CAP, (-.42, 2.6, .72), (.13, .84, .13), rot(0, 0, -90), k=.05, warp=.08)
    for i in range(16):
        a = 2 * np.pi * i / 16; r = .5 + .12 * (i % 3); S(f'rain{i}', 'water').path(smooth_path([(np.sin(a) * r * 1.2, 2.1, np.cos(a) * r, .06), (np.sin(a + .2) * r, 1.5, np.cos(a + .2) * r * .85, .07), (np.sin(a + .45) * r * .7, .9, np.cos(a + .45) * r * .62, .06), (np.sin(a + .8) * r * .85, .35, np.cos(a + .8) * r * .8, .08), (np.sin(a + 1.1) * r * 1.5, .06, np.cos(a + 1.1) * r * 1.4, .11)]), warp=.04, seed=i)
    S('ember', 'ember').add(ELL, (0, 1.4, .1), (.24, .28, .24)); S('spine', 'dark').rock((0, 1.0, 0), (.2, .9, .2), seed=9, square=.4)
    S('puddle', 'water').add(ELL, (0, .02, 0), (.95, .06, .9), warp=.08)
    for s, L in ((1, 'L'), (-1, 'R')):
        S('fist' + L).rock((s * .82, 1.12, .34), (.29, .27, .3), rot(-8, s * 12, s * 8), seed=50 + s, square=.6, cuts=18)
        for q in range(3): S(f'fing{L}{q}').rock((s * (.66 + .17 * q), .98, .58), (.09, .19, .11), rot(16), seed=60 + q + 4 * s, square=.7)
        S('wrist' + L, 'water').path(smooth_path([(s * .6, 2.0, .1, .1), (s * .86, 1.7, .2, .09), (s * .84, 1.3, .3, .12)]), warp=.05)
    return P
IDEAS = {'A': hoop, 'B': coat, 'C': cloud}
WORDS = {'A': ('The old hoop got up', 'The storm stood the court up. The board is its face, the bent pole its neck, falling rain its net, and the lost ball burns in it. Draw it: a hoop with eyes on a pile of court stones.'),
         'B': ('The raincoat nobody is in', 'A big kid in a coat of roof slates, rain pouring off the hood, holding the last street lamp in both hands. Draw it: a hood, a waterfall, a lamp.'),
         'C': ('The cloudburst with fists', 'All head: a thundercloud standing on its own rain, two boulders for hands, an ember deep in the water. Draw it: a cloud with fists.')}
