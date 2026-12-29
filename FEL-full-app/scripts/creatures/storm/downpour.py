# downpour.py: THE DOWNPOUR. The storm stood an old street court up: its board is the face, its bent pole the neck, falling rain the net, and the
# lost ball burns in it. The body is broken court stone. Metres, +Y up, facing +Z, feet on y = 0; its left is +X. Rest shape inside radius 1.1, height 3.2.
import numpy as np
from sdf import *
import stuff, water
NAME = 'downpour'; SCALE = 1.05
# ── the bones: name, parent, where (rest) ─────────────────────────────────────────────────────────────────
HEAD = np.array((.10, 2.72, .20)); HR = rot(9, 0, -6); on = lambda x, y, z: HEAD + HR @ np.array((x, y, z), float)
RIMC = on(-.02, -.47, .60); RR = HR @ rot(-1, 0, -4); BALLC = np.array((.13, 1.70, .80)); EYES = [on(.25, -.04, .10), on(-.25, -.04, .10)]
BONES = [('Root', None, (0, 0, 0)), ('Hips', 'Root', (0, .76, -.06)), ('Chest', 'Hips', (-.02, 1.02, -.04)),
         ('ShoulderR', 'Chest', (-.52, 1.44, -.06)), ('UpperR', 'ShoulderR', (-.72, 1.36, -.04)), ('ForeR', 'UpperR', (-.76, 1.08, .0)), ('FistR', 'ForeR', (-.75, .60, .14)), ('GripR', 'FistR', (-.75, .42, .36)),
         ('ShoulderL', 'Chest', (.46, 1.44, -.06)), ('UpperL', 'ShoulderL', (.68, 1.38, -.04)), ('ForeL', 'UpperL', (.78, 1.02, .0)), ('FistL', 'ForeL', (.80, .60, .12)), ('GripL', 'FistL', (.80, .44, .3)),
         ('ThighR', 'Hips', (-.28, .74, -.02)), ('ShinR', 'ThighR', (-.35, .50, .06)), ('FootR', 'ShinR', (-.40, .20, .06)), ('ThighL', 'Hips', (.28, .74, -.08)), ('ShinL', 'ThighL', (.36, .50, -.08)), ('FootL', 'ShinL', (.42, .20, -.1)),
         ('Neck1', 'Chest', (0, 1.56, -.44)), ('Neck2', 'Neck1', (.03, 2.10, -.74)), ('Neck3', 'Neck2', (.05, 2.72, -.72)), ('Head', 'Neck3', (.09, 2.92, -.10)), ('BrowR', 'Head', tuple(on(-.25, .14, .12))), ('BrowL', 'Head', tuple(on(.25, .14, .12))),
         ('EyeR', 'Head', tuple(on(-.25, -.03, .07))), ('EyeL', 'Head', tuple(on(.25, -.03, .07))), ('Rim', 'Head', tuple(on(-.02, -.42, .12))), ('Net1', 'Rim', tuple(RIMC)), ('Net2', 'Net1', tuple(RIMC + (0, -.3, 0))), ('Net3', 'Net2', tuple(RIMC + (0, -.62, 0))), ('Ball', 'Net2', tuple(BALLC)),
         ('SlabA', 'Chest', (-.3, 1.62, -.3)), ('SlabB', 'Chest', (.34, 1.6, -.3)), ('SlabC', 'Chest', (0, 1.3, -.42)), ('Fall1', 'Chest', (0, 1.02, -.62)), ('Fall2', 'Fall1', (0, .68, -.66)), ('Fall3', 'Fall2', (0, .34, -.68)), ('Sprig', 'ShoulderL', (.62, 1.68, -.02))]
def parts():
    """name, stuff, bone; tris = (computer, phone); tint warms a stone; fine = how much of the map it gets."""
    P = []
    def S(n, m, b, tris, tint=0.0, fine=1.0, **kw): P.append(Part(n, m, b, tris=tris, tint=tint, fine=fine, **kw)); return P[-1]
    # the legs: planted wide, the right one forward, the weight on it
    S('footR', 'stone', 'FootR', (700, 160), .5).rock((-.42, .13, .16), (.31, .14, .40), rot(0, -14), seed=10, square=.8, cuts=16, soft=.011)
    S('footL', 'stone', 'FootL', (700, 160)).rock((.45, .13, -.02), (.28, .14, .38), rot(0, 24), seed=12, square=.7, cuts=16, soft=.011)
    S('toeR', 'stone', 'FootR', (260, 30)).rock((-.60, .08, .46), (.12, .09, .13), rot(0, 20), seed=13, square=.6, cuts=12, soft=.009); S('toeL', 'stone', 'FootL', (220, 0), .8).rock((.50, .07, .36), (.11, .08, .12), rot(0, 40), seed=14, square=.5, cuts=12, soft=.009)
    S('shinR', 'stone', 'ShinR', (620, 100)).rock((-.38, .37, .05), (.25, .20, .27), rot(5, -8, -4), seed=20, cuts=18, soft=.011); S('shinL', 'stone', 'ShinL', (560, 90), .7).rock((.41, .37, -.1), (.22, .20, .24), rot(0, 14, 6), seed=22, cuts=18, soft=.011)
    S('thighR', 'stone', 'ThighR', (560, 70), .3).rock((-.30, .63, .0), (.26, .20, .30), rot(-8, 0, 12), seed=30, soft=.011); S('thighL', 'stone', 'ThighL', (520, 60)).rock((.30, .63, -.08), (.24, .19, .28), rot(4, 0, -12), seed=32, soft=.011)
    # the trunk: one great stone over small ones
    S('hips', 'stone', 'Hips', (620, 70)).rock((.0, .77, -.08), (.38, .16, .32), rot(0, 8, 3), seed=101, soft=.011)
    c = S('core', 'dark', 'Chest', (900, 90), fine=.6).add(ELL, (0, 1.02, -.08), (.42, .36, .36), warp=.05, seed=5); g = np.random.default_rng(8)
    for i in range(26):
        a = g.uniform(0, 2 * np.pi); y = g.uniform(.84, 1.12); q = g.uniform(.05, .115); c.rock((np.sin(a) * .40, y, np.cos(a) * .35 - .08), (q, q * .8, q), rot(g.uniform(0, 90), g.uniform(0, 90)), seed=400 + i, square=.5, cuts=9, soft=.01, chip=0, warp=.01, k=.01)
    S('belly', 'stone', 'Hips', (420, 50), .9).rock((.10, .99, .20), (.24, .13, .15), rot(-6, 12, -6), seed=112, soft=.009); S('belly2', 'stone', 'Hips', (300, 0)).rock((-.24, .97, .18), (.15, .12, .14), rot(0, -24, 8), seed=114, square=.5, soft=.009)
    S('chest', 'stone', 'Chest', (2200, 300), fine=1.25).rock((-.03, 1.34, .0), (.56, .33, .43), rot(7, 4, 5), seed=127, square=.62, cuts=26, soft=.013, chip=.03).rock((.30, 1.22, .30), (.22, .20, .18), rot(0, 20, -12), seed=128, square=.6, k=.02, soft=.011)
    S('plate0', 'slab', 'Chest', (620, 70), .8, 1.4).rock((-.07, 1.25, .415), (.36, .27, .062), rot(-5, -5, 9), seed=139, square=.95, cuts=9, soft=.012, chip=.025)      # a painted piece of the court on its breast: somewhere for the eye to rest
    # the heavy arm, and the piece of the court it carries
    S('shoulderR', 'stone', 'ShoulderR', (1500, 170), .25, 1.15).rock((-.68, 1.45, -.06), (.38, .33, .40), rot(4, -12, 20), seed=44, square=.55, cuts=26, soft=.013, chip=.03)
    S('upperR', 'stone', 'UpperR', (320, 0)).rock((-.72, 1.12, -.0), (.18, .16, .2), seed=50, soft=.011)
    S('foreR', 'stone', 'ForeR', (1200, 140), fine=1.1).rock((-.70, .84, .06), (.27, .30, .31), rot(-14, 0, 4), seed=60, square=.68, cuts=22, soft=.013, chip=.03)
    S('fistR', 'stone', 'FistR', (700, 120), .6).rock((-.70, .42, .20), (.26, .19, .25), rot(-10, 8), seed=70, square=.75, cuts=16, soft=.011)
    for q in range(3): S(f'fingR{q}', 'stone', 'GripR', (260, 28), .6 * (q == 1)).rock((-.54 - .165 * q, .31, .42 - .02 * q), (.088, .16, .10), rot(16, 0, 3 * q - 3), seed=81 + q, square=.75, cuts=12, soft=.009)
    S('thumbR', 'stone', 'GripR', (240, 24)).rock((-.42, .42, .34), (.08, .13, .10), rot(12, 0, 34), seed=91, soft=.009)
    S('court', 'slab', 'ForeR', (1300, 160), .25, 1.5, own=(0, 0, 1)).rock((-.90, .86, .30), (.40, .50, .072), rot(-6, -38, 7), seed=143, square=.97, cuts=7, soft=.012, planes=[(.7, .8, 0, .52)], chip=.03).rock((-1.11, 1.42, .14), (.20, .16, .30), rot(0, -38, 30), seed=141, op=1, k=.01, soft=.01, cuts=12)
    for p in P:                         # heavy: half as much stone again as the other arm
        if p.bone in ('FistR', 'GripR'): p.grow(1.2, np.array((-.75, .60, .14)), (-.05, 0, .02))
        elif p.name == 'foreR': p.grow(1.2, np.array((-.72, .86, .05)), (-.05, 0, .01))
        elif p.name == 'court': p.grow(1.2, np.array((-.90, .86, .30)), (-.075, .04, .075))
        elif p.name == 'shoulderR': p.grow(1.08, np.array((-.66, 1.42, -.06)), (-.02, 0, 0))
    # the lean arm, still wrapped in the court's fence
    S('shoulderL', 'stone', 'ShoulderL', (800, 120), .5).rock((.60, 1.45, -.06), (.24, .23, .28), rot(0, 14, -22), seed=48, square=.55, cuts=18, soft=.011)
    S('upperL', 'stone', 'UpperL', (420, 60)).rock((.73, 1.18, -.01), (.135, .20, .15), rot(0, 0, 12), seed=52, soft=.010)
    S('foreL', 'fenced', 'ForeL', (900, 130), 0., 1.3).rock((.79, .83, .07), (.175, .25, .19), rot(-12, 0, -3), seed=66, square=.55, cuts=18, soft=.011)
    P[-1].grow(.93, np.array((.79, .83, .07)))
    S('fistL', 'stone', 'FistL', (460, 100), .4).rock((.80, .50, .18), (.18, .15, .18), rot(-8, -8), seed=72, square=.7, soft=.010)
    for q in range(3): S(f'fingL{q}', 'stone', 'GripL', (200, 22)).rock((.69 + .11 * q, .40, .33), (.058, .13, .07), rot(14, 0, 4 - 4 * q), seed=86 + q, square=.7, cuts=12, soft=.012)
    S('thumbL', 'stone', 'GripL', (180, 0)).rock((.61, .49, .27), (.055, .10, .07), rot(8, 0, -34), seed=94, soft=.012)
    # the back: the court's painted pieces, still in their old order, a finger apart
    for i, (x, y, z, a, b, r, p, bone, m) in enumerate([(-.34, 1.52, -.42, .36, .27, 10, 34, 'SlabA', 0), (.36, 1.50, -.40, .34, .26, -14, 32, 'SlabB', 1), (.03, 1.24, -.50, .40, .26, 4, 16, 'SlabC', 0), (-.32, 1.00, -.42, .24, .20, -12, 8, 'Chest', 1), (.33, 1.00, -.42, .25, .22, 12, 8, 'Chest', 0)]):
        S(f'slab{i}', 'slab', bone, (700, 80), float(m), 1.25).rock((x, y, z), (a, b, .066), rot(p, 0, r), seed=131 + i, square=.95, cuts=9, soft=.012, chip=.025)
    # the neck: the pole, bent double by the wind
    S('pole', 'iron', 'Neck1', (900, 110), fine=1.2, along=('Neck1', 'Neck2', 'Neck3', 'Head')).path(smooth_path([(0, 1.30, -.36, .088), (.0, 1.56, -.46, .084), (.03, 2.10, -.76, .08), (.05, 2.62, -.80, .076), (.07, 2.95, -.50, .072), (.10, 2.93, -.12, .07), (.11, 2.80, .12, .07)]), k=.01, seed=150)
    S('collar', 'stone', 'Chest', (420, 50), .8).rock((0, 1.58, -.44), (.23, .11, .20), rot(-26), seed=151, square=.6, soft=.010)
    S('brace', 'iron', 'Head', (500, 0)).add(BOX, on(0, .0, -.115), (.52, .045, .025), HR @ rot(0, 0, 3), k=.01, rd=.01, seed=152).add(BOX, on(0, -.24, -.115), (.40, .04, .025), HR, k=.01, rd=.01).add(CYL, on(0, .06, -.12), (.13, .05, 0), HR @ rot(90), k=.02, rd=.01)
    # the face: an old street board. A corner gone, a bite out of the foot of it, its skins coming away
    b = S('board', 'board', 'Head', (3000, 420), fine=1.9); b.rock(HEAD, (.76, .40, .092), HR, seed=163, square=.988, cuts=3, soft=.014, chip=.035, warp=.012)
    b.rock(on(.74, .40, 0), (.25, .20, .4), HR @ rot(0, 0, 32), op=1, k=.008, seed=164, cuts=16, soft=.008, square=.6, warp=.03).rock(on(.56, .47, 0), (.10, .12, .4), HR @ rot(0, 0, 12), op=1, k=.008, seed=165, cuts=12, soft=.008, square=.5, warp=.03).rock(on(-.70, -.42, 0), (.15, .085, .4), HR @ rot(0, 0, 20), op=1, k=.008, seed=166, cuts=12, soft=.008, square=.6, warp=.03)
    for s in (1, -1): b.add(ELL, on(s * .25, -.03, .125), (.165, .165, .11), HR, op=1, k=.02)
    for s, L in ((1, 'L'), (-1, 'R')):
        S('eye' + L, 'eye', 'Eye' + L, (180, 40), fine=1.6).add(ELL, on(s * .25, -.04, .052), (.12, .132, .055), HR, seed=3)
        S('brow' + L, 'stone', 'Brow' + L, (420, 56), -1., 1.5).rock(on(s * .255, .145, .118), (.215, .070 if s > 0 else .080, .085), HR @ rot(-14, 0, s * -13), seed=170 + s, square=.8, cuts=14, soft=.012, chip=.015)
    S('rim', 'rim', 'Rim', (1500, 260), fine=1.5, own=(0, 0, 1)).add(TOR, RIMC, (.445, .036, 0), RR, seed=180, warp=.018).path(smooth_path([(*on(.15, -.34, .08), .04), (*on(.16, -.44, .16), .036), (*on(.13, -.475, .24), .034)]), k=.03).path(smooth_path([(*on(-.19, -.34, .08), .04), (*on(-.2, -.44, .16), .036), (*on(-.17, -.475, .24), .034)]), k=.03)
    S('plate', 'rim', 'Rim', (260, 24)).add(BOX, on(-.02, -.335, .10), (.24, .055, .022), HR, rd=.01, seed=181)
    S('ball', 'ember', 'Ball', (700, 160), fine=1.3).add(ELL, BALLC, .22, rot(20, 30, 25), seed=190)
    l = S('sprig', 'leaf', 'Sprig', (260, 90), fine=.5)             # a weed out of the court's cracks: it stands through all of it
    for i in range(5): a = i * 1.26 + .3; l.path(smooth_path([(.62, 1.64, -.02, .012), (.62 + .05 * np.sin(a), 1.74, -.02 + .05 * np.cos(a), .017), (.62 + .13 * np.sin(a), 1.75 + .03 * (i % 2), -.02 + .13 * np.cos(a), .004)]), k=.005, seed=195)
    l.path(smooth_path([(.62, 1.64, -.02, .017), (.63, 1.78, -.01, .015), (.60, 1.90, .02, .014)]), k=.005)
    S('flower', 'flower', 'Sprig', (120, 12), fine=.4).add(ELL, (.60, 1.91, .025), (.055, .034, .055), rot(30), seed=197)
    return P
def flows(P, phone=False):
    """The water: off the back and through the net, breaking up as it falls; runs let go on the shoulders find their own way down."""
    w = water.Water()
    w.net(RIMC + RR @ (0, -.02, 0), .425, .62, .21, 7 if phone else 9, 1.45, 3, seg=6 if phone else 13, rope=.027 if phone else .021, ring=3 if phone else 4, head=RR)
    if not phone: w.column(RIMC + RR @ (0, -.01, 0), .36, .27, .95, 2, nu=14, nv=6, thin=(.50, .86), head=RR)
    f = dict(nu=5, nv=4, fold=.03) if phone else dict(nu=14, nv=12)
    for x, z, wd, foot, sd in ((-.40, -.55, (.46, .60), .04, 1), (.03, -.62, (.62, .80), .03, 2), (.42, -.53, (.42, .56), .04, 4)):
        y = 1.12 if abs(x) < .1 else .92; w.sheet([(x, y + .10, z + .10), (x, y, z - .05), (x * 1.04, .6, z - .12), (x * 1.08, foot, z - .17)], (-1, 0, 0), wd, sd, **f)
    f['nv'] = 3 if phone else 7
    w.sheet([(-.96, .42, .33), (-.98, .32, .36), (-1.0, .19, .38), (-1.01, .03, .39)], (.79, 0, .62), (.62, .70), 6, tag='court', **f)
    Rs, Ts, ro, to, box = stuff.packed([p for p in P if p.mat in ('stone', 'slab', 'fenced', 'dark')]); d = lambda p: stuff.scene_d(Rs, Ts, ro, to, box, *p, -1); nr = lambda p: (lambda g: g / max(np.linalg.norm(g), 1e-9))(np.array([d(p + e) - d(p - e) for e in np.eye(3) * .02]))
    for i, (s, v, wd, ln) in enumerate([((-.62, 1.80, .02), (.1, 0, 1), .34, .7), ((-.92, 1.7, -.1), (-1, 0, .2), .30, .75), ((.58, 1.70, .06), (.1, 0, 1), .26, .5), ((.10, 1.72, .1), (.2, 0, 1), .30, .72), ((-.28, 1.72, .12), (-.1, 0, 1), .22, .8), ((.72, 1.66, -.06), (1, 0, .1), .22, .55)][:4 if phone else 6]): w.run(d, nr, s, v, 11 + i, width=wd, length=ln, keep=5 if phone else 2, nu=2 if phone else 6)
    return w.done()

# ── how it moves ──────────────────────────────────────────────────────────────────────────────────────────
# The game's own seconds for its two attacks (combat/monsters/defs.ts: the brute's overhead and sweep): wind-up, hit, end of the strike, end.
MARKS = {'attack_overhead': (.70, .88, 1.20, 2.10), 'attack_sweep': (.55, .75, 1.05, 1.75)}
WALK_MPS = 2.52 / .92          # the walk's own ground speed: the game plays it at (its speed / this), so a planted foot stays put
SAD, FLAT, SET, UP = 9, 0, -20, 4       # a brow's lean (degrees): outer end down is sorry, inner end down is set on you
CALM = {'brow.y': 0, 'brow.r': 3, 'eye': .82, 'ball': 1., 'eyes': .85, 'flow': 0.}
_ease = [(0, 0), (1, 0)]
def walk():
    """Half the cycle a side; a stone's weight: it falls onto each foot, sinks, and heaves itself off again."""
    T = .92; t = np.linspace(0, T, int(round(T * 30)) + 1); c = t / T; st = .40; out = {}
    for s, ph in (('R', 0.), ('L', .5)):
        p = (c - ph) % 1.0; reach = WALK_MPS * T * st / 2; on = p < st; u = np.clip((p - st) / (1 - st), 0, 1); z = np.where(on, reach - p / st * reach * 2, -reach + 2 * reach * (u * u * (3 - 2 * u))); y = np.where(on, 0, .20 * np.sin(np.pi * u) ** .8 * (1 - .25 * u))
        out[f'foot{s}.pz'] = z; out[f'foot{s}.py'] = y; out[f'foot{s}.rx'] = np.where(on, np.where(p < .06, -16 * (1 - p / .06), np.where(p > st - .10, 26 * (p - st + .10) / .10, 0)), 26 * (1 - np.clip(u * 2.2, 0, 1)) - 16 * np.clip(u * 2 - 1, 0, 1))
    b = 2 * np.pi * c; land = lambda p0: np.exp(-((((c - p0) % 1.0)) / .13)) * (((c - p0) % 1.0) < .5); hit = land(.03) + land(.53)
    out.update({'Hips.py': -.045 - .085 * hit + .03 * np.cos(2 * (b - .9)), 'Hips.px': -.055 * np.cos(b - .5), 'Hips.rz': 5 * np.cos(b - .5), 'Hips.ry': 11 * np.cos(b), 'Hips.rx': 7 + 3 * hit, 'Chest.ry': -19 * np.cos(b - .25), 'Chest.rz': -7 * np.cos(b - .6), 'Chest.rx': 5 + 5 * np.cos(2 * (b - 1.1)),
                'ShoulderR.rx': 24 * np.cos(b - .15), 'ShoulderL.rx': -34 * np.cos(b - .15), 'ShoulderR.rz': -5 - 5 * hit, 'ShoulderL.rz': 9 + 5 * hit, 'UpperR.rx': -8 + 10 * np.cos(b - .5), 'UpperL.rx': -16 - 16 * np.cos(b - .5), 'ForeR.rx': -6 + 8 * np.cos(b - .9), 'ForeL.rx': -14 - 12 * np.cos(b - .9), 'Head.rx': -6, 'brow.r': -7, 'brow.y': -.010, 'eye': .86})
    return T, out, True
def clips():
    """name -> (seconds, tracks, loops)"""
    h = {'overhead': MARKS['attack_overhead'], 'sweep': MARKS['attack_sweep']}; C = {}
    b = 2 * np.pi * np.linspace(0, 1, 121)                                      # idle: 4 s. A slow heave of the back, the weight going from foot to foot, a look one way and the other
    C['idle'] = (4., {'Hips.py': -.022 - .012 * np.sin(2 * b), 'Hips.px': .028 * np.sin(b), 'Hips.rz': -1.6 * np.sin(b), 'Chest.rx': 2.5 + 2.6 * np.sin(2 * b - .5), 'Chest.ry': 4 * np.sin(b + .6), 'Chest.py': .012 * np.sin(2 * b - .3), 'ShoulderR.rz': -1.5 - 2 * np.sin(2 * b - .9), 'ShoulderL.rz': 2 + 2.4 * np.sin(2 * b - .9), 'ShoulderR.rx': 2 * np.sin(b), 'ShoulderL.rx': -3 * np.sin(b), 'ForeL.rx': -5 - 3 * np.sin(2 * b - 1.3), 'ForeR.rx': -2 - 2 * np.sin(2 * b - 1.3),
        'Head.ry': [(0, 0), (.5, 15), (1.5, 17), (2.2, -13), (3.3, -15), (4., 0)], 'Head.rz': [(0, 0), (.6, 5), (1.5, 6), (2.3, -6), (3.3, -5), (4, 0)], 'Head.rx': 2 + 1.5 * np.sin(2 * b), 'brow.r': 5, 'brow.y': [(0, 0), (1.9, 0), (2.2, .012), (3.2, .012), (4, 0)], 'eye': .80, 'eyes': .8, 'flow': 0.}, True)
    C['move'] = walk()
    a, l, e, z = h['overhead']                                                  # both fists and the slab go up behind the head; down through the ground in front of it; stuck there, open
    C['attack_overhead'] = (z, {'Chest.py': [(0, 0), (a * .30, -.02), (a * .85, .09, 'o'), (a, .09), (l, 0, 'i'), (z, 0)], 'Neck2.py': [(0, 0), (a * .85, .11, 'o'), (a, .11), (l, 0, 'i'), (z, 0)], 'Neck3.py': [(0, 0), (a * .85, .10, 'o'), (a, .10), (l, 0, 'i'), (z, 0)], 'Hips.py': [(0, -.02), (a * .30, -.13), (a * .8, .07, 'o'), (a, .07), (l, -.20, 'i'), (l + .10, -.17), (e, -.18), (z - .3, -.06), (z, -.02)], 'Hips.pz': [(0, 0), (a, -.13), (l, .20, 'i'), (e, .18), (z, 0)], 'Hips.rx': [(0, 0), (a * .35, 7), (a, -9, 'o'), (l, 27, 'i'), (e, 25), (z, 0)], 'Chest.rx': [(0, 2), (a * .35, 12), (a, -14, 'o'), (l, 33, 'i'), (l + .12, 29), (e, 31), (z - .35, 12), (z, 2)], 'Chest.ry': [(0, 0), (a, 9), (l, -7, 'i'), (z, 0)],
        'handR.px': [(0, -.75), (a, -1.02, 'o'), (l, -.36, 'i'), (z, -.75)], 'handR.py': [(0, .60), (a * .3, .52), (a * .85, 2.85, 'o'), (a, 2.88), (l, .34, 'i'), (l + .09, .42, 'o'), (e, .36), (z - .35, .5), (z, .60)], 'handR.pz': [(0, .14), (a * .3, .3), (a, -.16, 'o'), (l, 1.12, 'i'), (e, 1.10), (z - .35, .5), (z, .14)], 'handR.w': [(0, 0), (a * .3, 1), (z - .5, 1), (z, 0)],
        'handL.px': [(0, .80), (a, 1.02, 'o'), (l, .40, 'i'), (z, .80)], 'handL.py': [(0, .60), (a * .3, .55), (a * .85, 2.70, 'o'), (a, 2.74), (l + .02, .32, 'i'), (l + .11, .40, 'o'), (e, .34), (z - .3, .5), (z, .60)], 'handL.pz': [(0, .12), (a * .3, .3), (a, -.14, 'o'), (l + .02, 1.02, 'i'), (e, 1.0), (z - .3, .5), (z, .12)], 'handL.w': [(0, 0), (a * .3, 1), (z - .45, 1), (z, 0)], 'FistR.rx': [(0, 0), (a, -50), (l, -72, 'i'), (e, -70), (z, 0)], 'FistL.rx': [(0, 0), (a, -50), (l, -72, 'i'), (e, -70), (z, 0)],
        'Head.rx': [(0, 0), (a, 15, 'o'), (l, -30, 'i'), (l + .10, 6, 'o'), (e, -4), (z - .5, 14), (z, 0)], 'Head.rz': [(0, 0), (e, 0), (e + .25, 9), (z - .25, -6), (z, 0)], 'brow.r': [(0, 3), (a * .4, -20, 'o'), (l + .1, -20), (e, 14), (z - .3, 12), (z, 3)], 'brow.y': [(0, 0), (a * .4, -.008, 'o'), (l + .1, -.012), (e, .018), (z - .3, .01), (z, 0)], 'eye': [(0, .85), (a * .4, .80), (a, .90), (l, .66, 'i'), (l + .2, .6), (e, .98), (z, .85)],
        'eyes': [(0, .85), (a, 1.25), (l, 1.3), (e, .45), (z - .3, .5), (z, .85)], 'ball': [(0, 1), (a, .75), (l, .8), (e - .1, 1.9, 'o'), (z - .35, 1.75), (z, 1)], 'flow': [(0, 0), (a, -.25), (l, -.3), (e, .3), (z, 0)], 'footR.pz': [(0, 0), (a * .35, 0), (a * .85, -.0), (l, .0), (z, 0)]}, False)
    a, l, e, z = h['sweep']                                                     # the slab goes far back on its own side, the other foot is planted, and the whole trunk turns through
    C['attack_sweep'] = (z, {'Hips.py': [(0, -.02), (a, -.12), (l, -.10), (e, -.08), (z, -.02)], 'Hips.ry': [(0, 0), (a, -30, 'o'), (l, 8, 'i'), (e - .08, 38, 'o'), (e + .2, 30), (z, 0)], 'Hips.rx': [(0, 0), (a, 6), (l, 13), (z, 0)], 'Chest.ry': [(0, 0), (a, -47, 'o'), (l, 16, 'i'), (e - .08, 58, 'o'), (e + .2, 44), (z, 0)], 'Chest.rx': [(0, 2), (a, 10), (l, 17), (e, 12), (z, 2)], 'Chest.rz': [(0, 0), (a, 9), (l, -9, 'i'), (e, -12), (z, 0)],
        'ShoulderR.rx': [(0, 0), (a, 22, 'o'), (l, -32, 'i'), (e, -46), (z, 0)], 'ShoulderR.rz': [(0, 0), (a, -52, 'o'), (l, -58), (e, -30), (z, 0)], 'UpperR.rx': [(0, 0), (a, 8), (l, -16), (e, -30), (z, 0)], 'UpperR.rz': [(0, 0), (a, -16), (l, -14), (e, 0), (z, 0)], 'ForeR.rx': [(0, 0), (a, -10), (l, -10), (e, -34), (z, 0)], 'ForeR.ry': [(0, 0), (a, 26), (l, 34), (z, 0)], 'ShoulderL.rz': [(0, 0), (a, 26), (l, 40), (e, 48), (z, 0)], 'ShoulderL.rx': [(0, 0), (a, -26), (l, 14), (e, 34), (z, 0)], 'ForeL.rx': [(0, 0), (a, -34), (e, -22), (z, 0)],
        'Head.ry': [(0, 0), (a, 44, 'o'), (l, 4, 'i'), (e, -26), (e + .3, -10), (z, 0)], 'Head.rx': [(0, 0), (a, 9), (l, -4), (e, 5), (z, 0)], 'Head.rz': [(0, 0), (a, -10), (l, 12, 'i'), (e, 15), (e + .3, -8), (z, 0)], 'brow.r': [(0, 3), (a * .5, -20, 'o'), (e - .1, -18), (e + .2, 12), (z, 3)], 'brow.y': [(0, 0), (a * .5, -.008, 'o'), (e - .1, -.010), (e + .2, .016), (z, 0)], 'eye': [(0, .85), (a * .5, .8), (l, .68), (e + .2, .95), (z, .85)],
        'eyes': [(0, .85), (a, 1.25), (l, 1.3), (e + .15, .5), (z, .85)], 'ball': [(0, 1), (a, .75), (l, .8), (e + .1, 1.8, 'o'), (z - .2, 1.6), (z, 1)], 'flow': [(0, 0), (a, -.2), (l, -.35), (e, .2), (z, 0)], 'footL.pz': [(0, 0), (a * .3, 0), (a * .75, .14), (e + .15, .14), (z - .1, 0), (z, 0)], 'footL.py': [(0, 0), (a * .3, 0), (a * .52, .10), (a * .75, 0, 'i'), (e + .15, 0), (e + .4, .09), (z - .1, 0, 'i'), (z, 0)]}, False)
    C['hit'] = (.5, {'Hips.py': [(0, 0), (.07, -.05, 'o'), (.5, 0)], 'Hips.pz': [(0, 0), (.07, -.09, 'o'), (.5, 0)], 'Chest.rx': [(0, 0), (.07, -15, 'o'), (.2, 7), (.5, 0)], 'Chest.ry': [(0, 0), (.07, 11, 'o'), (.5, 0)], 'ShoulderR.rz': [(0, 0), (.09, -17, 'o'), (.5, 0)], 'ShoulderL.rz': [(0, 0), (.09, 24, 'o'), (.5, 0)], 'ForeL.rx': [(0, 0), (.1, -24, 'o'), (.5, 0)], 'Head.rx': [(0, 0), (.09, -19, 'o'), (.24, 9), (.5, 0)], 'Head.rz': [(0, 0), (.09, -10, 'o'), (.5, 0)],
        'brow.r': [(0, 0), (.05, 14, 'o'), (.3, 14), (.5, 0)], 'brow.y': [(0, 0), (.05, -.03, 'o'), (.28, -.03), (.5, 0)], 'eye': [(0, 0), (.05, -.62, 'o'), (.26, -.6), (.5, 0)], 'ball': [(0, 0), (.05, 1.1, 'o'), (.5, 0)], 'eyes': 0, 'flow': [(0, 0), (.06, .25, 'o'), (.5, 0)]}, False)
    b = 2 * np.pi * np.linspace(0, 1, 49)                                       # open: its balance gone. It has sat back on nothing, the arms hang, the head goes round, the ball burns
    C['open'] = (1.6, {'Hips.py': -.17 - .012 * np.sin(b), 'Hips.pz': -.06, 'Hips.rx': 5, 'Chest.rx': 19 + 3 * np.sin(b), 'Chest.rz': 4 * np.cos(b), 'ShoulderR.rz': -9, 'ShoulderL.rz': 12, 'ShoulderR.rx': -20 - 3 * np.sin(b), 'ShoulderL.rx': -24 + 4 * np.sin(b), 'ForeL.rx': -10, 'Head.rx': 7 + 7 * np.sin(b), 'Head.rz': 13 * np.cos(b), 'Head.ry': 8 * np.sin(b), 'brow.r': 15, 'brow.y': .012, 'eye': .58, 'eyes': .32, 'ball': 2.0 + .25 * np.sin(2 * b), 'flow': .35}, True)
    heap = {'Hips.py': -.36, 'Hips.pz': -.10, 'Hips.rx': 16, 'Chest.rx': 34, 'Chest.py': -.05, 'ShoulderR.rx': -30, 'ShoulderL.rx': -34, 'ShoulderR.rz': 6, 'ShoulderL.rz': -6, 'ForeR.rx': -20, 'ForeL.rx': -26, 'Head.rx': 34, 'Head.rz': 8, 'brow.r': 12, 'brow.y': -.05, 'eye': .04, 'eyes': 0., 'ball': .22, 'flow': .75}
    go = lambda k, *q: [(0, heap[k]), *q]                                       # wake: a heap of court under the rain; the ball catches; the eyes open; it gets up, and is bigger than you thought
    C['wake'] = (2.6, {'Hips.py': go('Hips.py', (.6, -.36), (1.5, .02, 's'), (1.75, -.05), (2.6, -.02)), 'Hips.pz': go('Hips.pz', (.6, -.10), (1.5, 0), (2.6, 0)), 'Hips.rx': go('Hips.rx', (.6, 18), (1.5, -4), (2.6, 0)), 'Chest.rx': go('Chest.rx', (.7, 36), (1.65, -13, 's'), (1.95, 6), (2.6, 2)), 'Chest.py': go('Chest.py', (1.5, .02), (2.6, 0)), 'Chest.ry': [(0, 0), (.9, 0), (1.2, 8), (1.5, -8), (1.8, 5), (2.6, 0)], 'ShoulderR.rx': go('ShoulderR.rx', (.8, -34), (1.7, 12), (2.6, 0)), 'ShoulderL.rx': go('ShoulderL.rx', (.9, -38), (1.75, 12), (2.6, 0)), 'ShoulderR.rz': go('ShoulderR.rz', (1.0, 4), (1.7, -30, 's'), (2.6, -1)), 'ShoulderL.rz': go('ShoulderL.rz', (1.0, -4), (1.7, 36, 's'), (2.6, 2)), 'ForeR.rx': go('ForeR.rx', (1.0, -24), (1.8, -18), (2.6, 0)), 'ForeL.rx': go('ForeL.rx', (1.0, -28), (1.8, -26), (2.6, 0)),
        'Head.rx': go('Head.rx', (.55, 34), (1.0, 12), (1.6, -14, 's'), (2.6, 0)), 'Head.rz': go('Head.rz', (.55, 8), (.8, -9), (1.1, 7), (1.6, 0), (2.6, 0)), 'brow.r': go('brow.r', (.5, 12), (.75, 6), (1.6, -4), (2.0, -18), (2.6, 0)), 'brow.y': go('brow.y', (.5, -.05), (.72, .035, 'o'), (1.5, .03), (2.0, -.02), (2.6, 0)), 'eye': go('eye', (.45, .04), (.62, 1.05, 'b'), (1.6, 1.12), (2.0, .7), (2.6, .85)), 'eyes': go('eyes', (.4, 0.), (.7, 1.1), (1.7, 1.3), (2.6, .85)), 'ball': go('ball', (.3, 1.4, 'o'), (.6, .9), (1.6, 1.6), (2.6, 1)), 'flow': go('flow', (.7, .7), (1.7, -.3), (2.6, 0))}, False)
    C['defeat'] = (2.9, {'Hips.py': [(0, -.02), (0.213, .02), (0.682, -.40, 'i'), (0.81, -.36), (0.981, -.40), (2.9, -.41)], 'Hips.pz': [(0, 0), (0.682, -.24, 'i'), (2.9, -.24)], 'Hips.rx': [(0, 0), (0.213, -7), (0.682, -9), (1.194, -3), (2.0, -2), (2.9, -2)], 'Chest.rx': [(0, 2), (0.213, -17, 'o'), (0.682, 7), (0.853, 20), (1.45, 28), (2.0, 31), (2.9, 31)], 'Chest.rz': [(0, 0), (0.341, 6), (1.024, -3), (2.9, -4)], 'ShoulderR.rz': [(0, 0), (0.256, -34), (0.81, -10, 'i'), (2.9, -7)], 'ShoulderL.rz': [(0, 0), (0.256, 40), (0.81, 13, 'i'), (2.9, 9)], 'ShoulderR.rx': [(0, 0), (0.256, 14), (0.853, -30), (2.0, -34), (2.9, -34)], 'ShoulderL.rx': [(0, 0), (0.256, 14), (0.853, -34), (2.0, -40), (2.9, -40)], 'ForeR.rx': [(0, 0), (0.853, -16), (2.0, -20), (2.9, -20)], 'ForeL.rx': [(0, 0), (0.853, -24), (2.0, -28), (2.9, -28)],
        'Head.rx': [(0, 0), (0.256, -20, 'o'), (0.81, 17), (1.109, 6), (1.45, 13), (2.05, 25), (2.9, 25)], 'Head.rz': [(0, 0), (0.299, 13), (0.853, -7), (1.45, 7), (2.05, 11), (2.9, 11)], 'Head.ry': [(0, 0), (1.109, 0), (1.5, 16), (2.05, 14), (2.9, 14)], 'brow.r': [(0, 3), (0.102, 15, 'o'), (2.9, 15)], 'brow.y': [(0, 0), (0.102, -.02, 'o'), (0.768, .02), (1.35, .0), (2.0, -.05), (2.9, -.05)], 'eye': [(0, .85), (0.102, .3, 'o'), (0.426, .5), (1.024, .85), (1.4, .7), (2.0, .05), (2.9, .05)], 'eyes': [(0, .85), (0.426, .9), (1.4, .6), (2.05, .0), (2.9, .0)], 'ball': [(0, 2.), (0.426, 2.2), (1.279, 1.5), (2.05, 1.25), (2.85, .06), (2.9, .06)], 'flow': [(0, 0), (0.341, .2), (1.0, .85), (1.5, 1.6), (2.9, 1.8)],
        'footR.pz': [(0, 0), (0.384, 0), (0.725, .30, 'i'), (2.9, .30)], 'footL.pz': [(0, 0), (0.384, 0), (0.725, .34, 'i'), (2.9, .34)], 'footR.rx': [(0, 0), (0.384, 0), (0.725, -34, 'i'), (2.9, -30)], 'footL.rx': [(0, 0), (0.384, 0), (0.725, -30, 'i'), (2.9, -26)],
        'loose': [(0, 0), (0.529, 0), (0.537, 1, 'l'), (2.9, 1)]}, False)
    q = np.linspace(0, 1, 46); u = q * 1.5; b = 2 * np.pi * u / .75; on = np.clip(u / .16, 0, 1) ** .6; sag = np.clip((u - .22) / .5, 0, 1)    # air: thrown up off its feet. The trunk goes back, what hangs is left behind, the legs hang and kick for a floor that is not there
    C['air'] = (1.5, {'Hips.py': .10 * on, 'Hips.rx': on * (-20 + 9 * sag) + 2 * np.sin(b), 'Hips.rz': on * 7 * np.cos(b * .5), 'Chest.rx': on * (-26 + 34 * sag), 'Chest.rz': on * 6 * np.sin(b * .5 + .6), 'Chest.ry': on * -9,
        'ShoulderR.rx': on * (26 - 34 * sag), 'ShoulderL.rx': on * (34 - 40 * sag), 'ShoulderR.rz': on * (-46 + 20 * sag) - 4 * np.sin(b), 'ShoulderL.rz': on * (62 - 22 * sag) + 5 * np.sin(b + .8), 'UpperR.rx': on * 12, 'UpperL.rx': on * (18 - 24 * sag), 'ForeR.rx': on * (-14 - 14 * sag) + 5 * np.sin(b), 'ForeL.rx': on * (-20 - 16 * sag) - 6 * np.sin(b),
        'Head.rx': on * (26 - 44 * sag) + 4 * np.sin(b - .7), 'Head.rz': on * 13 * np.cos(b * .5 + .4), 'Head.ry': on * 9 * np.sin(b * .5), 'SlabA.rx': on * -9, 'SlabB.rx': on * -12, 'SlabC.rx': on * -10, 'Fall1.rx': on * 20, 'Fall2.rx': on * 16,
        'footR.py': on * (-.20 + .10 * np.sin(b)), 'footL.py': on * (-.16 - .10 * np.sin(b)), 'footR.pz': on * (-.10 + .22 * np.cos(b)), 'footL.pz': on * (-.02 - .22 * np.cos(b)), 'footR.rx': on * (34 + 10 * np.sin(b)), 'footL.rx': on * (30 - 10 * np.sin(b)),
        'brow.r': 3 + on * 13, 'brow.y': on * .03, 'eye': .85 + on * .22, 'eyes': .85 + on * .1, 'ball': 1 + on * .7, 'flow': on * .16}, False)
    C['land'] = (.8, {'Hips.py': [(0, .02), (.07, -.42, 'i'), (.13, -.40), (.34, -.03, 'o'), (.48, -.09), (.8, -.022)], 'Hips.rx': [(0, -8), (.08, 14, 'i'), (.36, -3), (.8, 0)], 'Hips.pz': [(0, 0), (.1, -.10), (.4, 0), (.8, 0)], 'Chest.rx': [(0, 6), (.11, 36, 'i'), (.40, -5), (.58, 5), (.8, 2)], 'Chest.py': [(0, .05), (.10, -.10, 'i'), (.34, .03), (.8, 0)],      # land: all of it comes down on two feet; it folds, the arms swing past, and it heaves itself up again
        'handR.px': [(0, -.95), (.12, -.84), (.8, -.75)], 'handR.py': [(0, 1.0), (.12, .32, 'i'), (.26, .36), (.8, .60)], 'handR.pz': [(0, .1), (.12, .62, 'i'), (.3, .5), (.8, .14)], 'handR.w': [(0, .2), (.1, 1), (.3, 1), (.7, 0), (.8, 0)], 'handL.px': [(0, 1.0), (.14, .86), (.8, .80)], 'handL.py': [(0, 1.1), (.14, .30, 'i'), (.28, .34), (.8, .60)], 'handL.pz': [(0, .1), (.14, .58, 'i'), (.32, .46), (.8, .12)], 'handL.w': [(0, .2), (.12, 1), (.32, 1), (.72, 0), (.8, 0)],
        'Head.rx': [(0, -10), (.15, 36, 'i'), (.40, -12, 'o'), (.58, 7), (.8, 0)], 'Head.rz': [(0, 6), (.2, -7), (.5, 5), (.8, 0)], 'SlabA.rx': [(0, -6), (.12, 8, 'i'), (.4, 0), (.8, 0)], 'SlabB.rx': [(0, -8), (.13, 9, 'i'), (.42, 0), (.8, 0)], 'footR.px': [(0, 0), (.06, -.10, 'o'), (.45, -.10), (.72, 0), (.8, 0)], 'footL.px': [(0, 0), (.06, .11, 'o'), (.5, .11), (.78, 0), (.8, 0)],
        'brow.r': [(0, 16), (.08, 18), (.35, 8), (.8, 3)], 'brow.y': [(0, .03), (.08, -.04, 'o'), (.35, .01), (.8, 0)], 'eye': [(0, 1.05), (.07, .10, 'i'), (.24, .16), (.45, .95, 'b'), (.8, .85)], 'eyes': [(0, .95), (.8, .85)], 'ball': [(0, 1.6), (.09, 2.0, 'o'), (.8, 1)], 'flow': [(0, .1), (.08, -.4, 'o'), (.3, .2), (.8, 0)]}, False)
    T, tr, lp = C['defeat']; soon = lambda t: t if t < 1.2 else 1.2 + (t - 1.2) * .5       # the fall keeps its weight; the lying still is short, because the story has moved on
    C['defeat'] = (soon(T), {k: [(soon(q[0]), *q[1:]) for q in v] if isinstance(v, list) else v for k, v in tr.items()}, lp)
    return stand(C, h)
# How it stands between blows: up on its legs, chest open, shoulders wide, the head high and looking down at you. `tall` in a clip (0..1) lays it over the clip's own tracks; a wind-up, a
# spent blow and a lost balance have none of it, so it stoops only then. Degrees and metres. [by eye; the hit height, 3.2 m, is the fight's and is not touched]
TALL = {'Hips.py': .15, 'Hips.pz': -.02, 'Chest.py': .09, 'Chest.rx': -7, 'Neck2.py': .01, 'Neck3.py': .01, 'Head.rx': 9, 'ShoulderR.rz': -7, 'ShoulderL.rz': 7}
def stand(C, marks):
    a, _, e, z = marks['overhead']; up = {'idle': 1., 'move': .85, 'attack_overhead': [(0, 1), (a * .35, 0), (e + .1, 0), (z, 1)], 'land': [(0, 0), (.3, 0), (.7, 1), (.8, 1)], 'wake': [(0, 0), (.9, 0), (1.65, 1.25), (2.1, 1), (2.6, 1)], 'defeat': [(0, 1), (.22, 0), (1, 0)], 'air': [(0, 1), (.14, 0), (1.5, 0)]}
    a, _, e, z = marks['sweep']; up['attack_sweep'] = [(0, 1), (a * .5, 0), (e + .1, 0), (z, 1)]
    for k, v in up.items(): C[k][1]['tall'] = v
    return C
KNUCKLES = {'R': [('FistR', (.01, -.216, .092), .228), ('GripR', (.202, -.168, .136), .18), ('GripR', (-.194, -.168, .112), .18), ('ForeR', (-.21, -.62, .33), .18)], 'L': [('FistL', (0, -.10, .06), .15), ('GripL', (-.11, -.04, .03), .12), ('GripL', (.11, -.04, .03), .12)]}     # where the hands' lowest stones are, and how big
def pose(rig, seconds, tracks, loops, additive=False):
    """One clip as bones: rotations (n x bones x 3 x 3), offsets, scales."""
    from move import FPS, track, limb, spring, aim
    n = int(round(seconds * FPS)) + 1; t = np.arange(n) / FPS; get = lambda k, d=0.: (np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(tracks[k])), tracks[k]) if isinstance(tracks.get(k), np.ndarray) else track(tracks[k], t)) if k in tracks else np.full(n, d)
    own = get; tall = own('tall'); get = lambda k, d=0.: own(k, d) + tall * TALL[k] if k in TALL else own(k, d)
    N = len(rig.names); R = np.tile(np.eye(3), (n, N, 1, 1)); T = np.tile(rig.off, (n, 1, 1)); S = np.ones((n, N, 3)); ix = rig.ix; base = 0. if additive else 1.
    for b in rig.names:
        r = [get(f'{b}.r{a}') for a in 'xyz']
        if any(np.any(x) for x in r): R[:, ix[b]] = np.stack([rot(*q) for q in np.stack(r, 1)])
        for a, c in enumerate('xyz'): T[:, ix[b], a] += get(f'{b}.p{c}')
    # the neck bends with the head (three joints share it) and lags behind the trunk like the sprung pole it is
    hx, hy, hz = get('Head.rx'), get('Head.ry'), get('Head.rz'); drive = np.stack([.9 * get('Chest.rx') + .9 * get('Hips.rx') + 160 * get('Hips.pz') * 0, get('Chest.rz') + get('Hips.rz'), 60 * get('Hips.py')], 1); lag = spring(drive, 1.7, .30, 1 / FPS, 4 if loops else 1) - drive
    for f in range(n):
        q = np.clip(lag[f], -26, 26) * (.0 if additive else 1.); nx = -20 * np.tanh(drive[f, 0] / 24) + q[0] * .45 + q[2] * .6; nz = -.55 * drive[f, 1] + q[1] * .55
        for b, w in (('Neck1', .30), ('Neck2', .40), ('Neck3', .30)): R[f, ix[b]] = rot(nx * w + hx[f] * .30 * w * 3 * .33, hy[f] * .25 * w, nz * w + hz[f] * .3 * w)
        R[f, ix['Head']] = rot(hx[f] * .70 + q[0] * .22 + q[2] * .5, hy[f] * .75, hz[f] * .7 + q[1] * .25)
    br, by, ey = get('brow.r', 3 * base), get('brow.y'), get('eye', .85 * base)
    HRt = HR
    for s, L in ((1, 'L'), (-1, 'R')):
        for f in range(n): R[f, ix['Brow' + L]] = HRt @ rot(0, 0, -s * br[f]) @ HRt.T; T[f, ix['Brow' + L]] += HRt @ np.array((-s * max(-br[f], 0) * .0012, by[f] - max(-br[f], 0) * .0016, 0)); T[f, ix['Eye' + L]] += HRt @ np.array((get('gaze.x')[f] if 'gaze.x' in tracks else 0, 0, 0))
        S[:, ix['Eye' + L], 1] = (ey if not additive else 1 + ey); S[:, ix['Eye' + L], 0] = 1 + .10 * np.clip(.7 - ey, 0, 1) if not additive else 1
    fx = ix['Fx']; T[:, fx] = np.stack([get('ball', base), get('eyes', .85 * base), get('flow')], 1)
    for f in range(n):
        for s, L in ((-1, 'R'), (1, 'L')):
            w = get(f'hand{L}.w')[f]
            if w > 1e-3:
                W, X = rig.world(R[f], T[f]); g = np.array([get(f'hand{L}.p{c}')[f] for c in 'xyz']); limb(rig, R[f], T[f], W, X, 'Upper' + L, 'Fore' + L, 'Fist' + L, g, None, np.array((s * .8, -.15, -.6)), 1.30, w)
        W, X = rig.world(R[f], T[f]); deep = .10 if 'handR.w' in tracks else .02
        if not additive:
            for s, L in ((-1, 'R'), (1, 'L')):          # a fist never sinks in the court (a blow drives it in a hand's width)
                j = ix['Fist' + L]; low = min((X[ix[b]] + W[ix[b]] @ np.array(c))[1] - r for b, c, r in KNUCKLES[L])
                if low < -deep: g = X[j] + np.array((0, -deep - low, 0)); limb(rig, R[f], T[f], W, X, 'Upper' + L, 'Fore' + L, 'Fist' + L, g, W[j].copy(), np.array((s * .8, .1, -.6)), 1.30, 1.); W, X = rig.world(R[f], T[f])
        for s, L in ((-1, 'R'), (1, 'L')):
            foot = rig.at[ix['Foot' + L]]; sole = foot * (1, 0, 1); g = np.array([get(f'foot{L}.p{c}')[f] for c in 'xyz']); Rf = rot(get(f'foot{L}.rx')[f], get(f'foot{L}.ry')[f]); pv = np.array((0, 0, .42 if get(f'foot{L}.rx')[f] > 0 else -.24)); limb(rig, R[f], T[f], W, X, 'Thigh' + L, 'Shin' + L, 'Foot' + L, sole + g + pv + Rf @ (foot - sole - pv), Rf, np.array((s * .35, 0, 1.)), 1.42)
    # what hangs: straight down, late
    WX = [rig.world(R[f], T[f]) for f in range(n)]; cyc = 5 if loops else 1; go = WALK_MPS if 'footR.py' in tracks and loops else 0.; swing = 0. if additive else 1.
    def hang(top, names, lens, hz, damp, lead, follow, cone):
        """`names` hang one under the other from bone `top`, each its own pendulum."""
        p = np.stack([w[1][ix[top]] for w in WX]); q = p + 0; 
        for i, (b, L) in enumerate(zip(names, lens)):
            foot = np.stack([w[1][ix[top]] + w[0][ix[top]] @ (rig.at[ix[b]] + np.array((0, -L, 0)) - rig.at[ix[top]]) for w in WX]) * follow + (np.stack([w[1][ix[top]] + w[0][ix[top]] @ (rig.at[ix[b]] - rig.at[ix[top]]) for w in WX]) + (0, -L, 0)) * (1 - follow); x = spring(foot, hz * (1 - .15 * i), damp, 1 / FPS, cyc) + np.array((0, 0, -lead * (i + 1) * L))
            for f in range(n):
                W, X = rig.world(R[f], T[f]); j = ix[b]; par = rig.par[j]; o = X[j]; d = x[f] - o; d /= np.linalg.norm(d); side = np.hypot(d[0], d[2]); a = np.arctan2(side, -d[1]); a2 = cone * np.tanh(a / cone); d = np.array((d[0] / max(side, 1e-9) * np.sin(a2), -np.cos(a2), d[2] / max(side, 1e-9) * np.sin(a2))); want = aim(np.array((0, -1., 0)), d); mix = want if i else want @ np.eye(3); R[f, j] = W[par].T @ mix
    if swing:
        hang('Rim', ['Net1', 'Net2', 'Net3'], [.30, .32, .3], 1.7, .42, .05 * go, .35, .62); hang('Chest', ['Fall1', 'Fall2', 'Fall3'], [.34, .34, .3], 1.2, .40, .16 * go, .30, .95)
        ball = np.stack([rig.world(R[f], T[f])[1][ix['Ball']] for f in range(n)]); b2 = spring(ball, 2.6, .28, 1 / FPS, cyc); lo = get('loose')
        fall = None
        for f in range(n):
            W, X = rig.world(R[f], T[f]); j = ix['Ball']; p = W[rig.par[j]]; d = b2[f] - ball[f]; at = ball[f] + d * (.17 * np.tanh(np.linalg.norm(d) / .17) / max(np.linalg.norm(d), 1e-9))
            if lo[f] > 0:                       # out of the net: it drops, bounces lower each time, and rolls to a stop at its feet
                if fall is None: fall = [at.copy(), np.array((.20, -.3, .62)), 0.]
                x, v, sp = fall
                for _ in range(6):
                    v[1] -= 9.8 / FPS / 6; x += v / FPS / 6
                    if x[1] < .222: x[1] = .222; v[1] = abs(v[1]) * .58 if abs(v[1]) > .5 else 0; v[[0, 2]] *= .86 if abs(v[1]) > 0 else .995
                v[[0, 2]] *= .975; fall[2] = sp + np.linalg.norm(v[[0, 2]]) / FPS / .22; at = x.copy(); R[f, j] = p.T @ rot(np.degrees(fall[2]), 18)
            T[f, j] = p.T @ (at - X[rig.par[j]])
    return R, T, S
BONES.append(('Fx', 'Root', (0, 0, 0)))      # not a stone: where the clips keep the ember's and the eyes' light and how thin the water runs
def wet_weights(D, ix, V, C, tag, w, chain, z):
    m = tag == 'net'; chain(m, RIMC[1] - C[m][:, 1], [(.04, 'Rim'), (.22, 'Net1'), (.50, 'Net2'), (.80, 'Net3')])
    m = tag == 'sheet'; chain(m, C[m][:, 1], [(1.10, 'Chest'), (.84, 'Fall1'), (.52, 'Fall2'), (.20, 'Fall3')])
    D[np.flatnonzero(tag == 'court'), ix['ForeR']] = 1
    m = np.flatnonzero(tag == 'run'); bones = [(p, ix[p.bone]) for p in parts() if p.mat in ('stone', 'slab', 'fenced') and not p.name.startswith(('foot', 'toe', 'shin'))]; d = np.stack([p.d(C[m]) for p, _ in bones], 1); k = np.exp(-np.maximum(d, 0) / .05); k /= k.sum(1, keepdims=True)
    for j, (_, b) in enumerate(bones): D[m, b] += k[:, j]
