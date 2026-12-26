# Two ideas each for the Downpour's three small ones, as blockouts. One family with it: a lost thing of the court that the storm woke, wet stone's colours,
# running water, one warm light. Metres; the shapes the game hits: Drizzle 0.35 round and 0.9 tall, Gust 0.6 and 1.0 (it flies), the Skitter 0.45 and 1.2.
import numpy as np
from sdf import *
HEIGHT = 1.3
def shoe(o=(0, 0, 0), yaw=0, left=1):
    """An old high-top, metres, its mouth up."""
    P = []; o = np.array(o, float); R = rot(0, yaw); at = lambda x, y, z: tuple(o + R @ np.array((x, y, z), float))
    P.append(Part('sole', 'white').path(smooth_path([(*at(0, .035, -.17), .062), (*at(.0, .035, -.04), .058), (*at(.012 * left, .035, .12), .078), (*at(.0, .035, .22), .066)]), k=.05).add(BOX, at(0, -.03, 0), (.3, .035, .4), R, op=1, k=.01))
    P.append(Part('upper', 'paint').path(smooth_path([(*at(0, .10, -.15), .082), (*at(0, .10, -.02), .088), (*at(.01 * left, .085, .12), .088), (*at(0, .075, .21), .062)]), k=.05).path([(*at(0, .12, -.10), .095), (*at(0, .30, -.12), .105)], k=.06).add(CAP, at(0, .40, -.12), (.082, .14, .082), op=1, k=.02))
    P.append(Part('toe', 'white').add(ELL, at(0, .075, .20), (.082, .062, .085), R, k=.02).add(BOX, at(0, .02, .1), (.2, .02, .3), R, op=1, k=.01))
    P.append(Part('tongue', 'paint2').add(BOX, at(0, .30, -.03), (.055, .09, .012), R @ rot(-14), rd=.012, k=.01))
    for i in range(4): y = .14 + .05 * i; z = .10 - .045 * i; P.append(Part(f'lace{i}', 'white').path([(*at(-.07, y + .02, z - .02), .011), (*at(0, y + .032, z + .015), .011), (*at(.07, y + .02, z - .02), .011)]))
    return P
def drizzle_shoe():
    P = shoe(); S = lambda n, m='water', b=None: P.append(Part(n, m, b)) or P[-1]
    S('body').path(smooth_path([(0, .30, -.12, .085), (0, .46, -.11, .135), (0, .60, -.09, .150), (.01, .73, -.10, .095), (.05, .82, -.13, .045), (.10, .86, -.16, .016)]), k=.03, warp=.02)
    for s in (1, -1): S(f'eye{s}', 'eye').add(ELL, (s * .062, .60, .045), (.034, .046, .022)); S(f'lid{s}', 'dark').path([(s * .10, .655, .045, .012), (s * .03, .668, .065, .012)])
    S('ember', 'ember').add(ELL, (0, .45, -.03), (.055, .055, .055))
    for s in (1, -1): S(f'arm{s}', 'white').path(smooth_path([(s * .08, .30, -.03, .011), (s * .20, .42, .02, .011), (s * .27, .38, .10, .011), (s * .31, .46, .14, .011)])); S(f'tip{s}', 'iron').path([(s * .31, .46, .14, .015), (s * .325, .50, .15, .015)])
    for i in range(5): a = i * 1.26 + .4; S(f'drip{i}').path([(np.sin(a) * .10, .33, np.cos(a) * .10 - .12, .024), (np.sin(a) * .125, .22, np.cos(a) * .12 - .11, .016)])
    return P
def drizzle_bucket():
    P = []; S = lambda n, m='water', b=None: P.append(Part(n, m, b)) or P[-1]
    S('body').add(ELL, (0, .36, 0), (.21, .23, .20), k=.05, warp=.02).add(ELL, (0, .52, 0), (.16, .16, .15), k=.06)
    S('hat', 'paint').add(CYL, (0, .70, -.01), (.165, .12, 0), rot(6, 0, 8), k=.02, rd=.01).add(TOR, (0, .59, 0), (.19, .022, 0), rot(6, 0, 8)); S('handle', 'iron').path(smooth_path([(-.19, .60, 0, .012), (-.16, .46, .20, .012), (0, .40, .25, .012), (.16, .47, .20, .012), (.19, .62, 0, .012)]))
    for s in (1, -1): S(f'eye{s}', 'eye').add(ELL, (s * .07, .47, .155), (.036, .05, .02)); S(f'leg{s}').path([(s * .10, .20, 0, .07), (s * .11, .04, .03, .075)]); S(f'arm{s}').path([(s * .18, .38, .04, .045), (s * .29, .28, .10, .05)])
    S('ember', 'ember').add(ELL, (0, .30, .12), (.06, .06, .06)); return P
def gust_umbrella():
    P = []; S = lambda n, m='stone', b=None: P.append(Part(n, m, b)) or P[-1]; c = np.array((0, .62, 0)); tilt = rot(14)
    n = 8; R = .86; tip = []
    for i in range(n): a = 2 * np.pi * (i + .5) / n; r = R * (1.12 if i in (1, 2, 5, 6) else .82 if i in (0, 7) else .74); lift = .16 if i in (1, 2, 5, 6) else -.10; tip.append((a, r, lift))
    rib = lambda i, t: c + tilt @ np.array((np.sin(tip[i % n][0]) * tip[i % n][1] * t, .10 + .20 * np.sin(t * 2.4) * .6 + tip[i % n][2] * t ** 2 - .16 * t ** 3, np.cos(tip[i % n][0]) * tip[i % n][1] * t))
    for i in range(n): S(f'rib{i}', 'iron').path(smooth_path([(*rib(i, t), .012 - .004 * t) for t in np.linspace(.02, 1.06, 7)]))
    for i in range(n):                  # the cloth between two ribs; one is torn away over its face, two are torn short
        far = {7: .30, 3: .62, 5: .80}.get(i, 1.); m = Part(f'cloth{i}', 'paint' if i % 2 else 'slate2')
        for t in np.linspace(.08, .97 * far, 11):
            a, b = rib(i, t), rib(i + 1, t); q = [(*(a + (b - a) * u + np.array((0, -.05, 0)) * np.sin(u * np.pi) * t + (c - a) * .16 * np.sin(u * np.pi) * t * t * (1, 0, 1)), .021) for u in np.linspace(0, 1, 5)]; m.path(q, k=.045)
        P.append(m)
    S('cap', 'iron').add(ELL, c + tilt @ (0, .13, 0), (.06, .045, .06)).path([(*(c + tilt @ (0, .13, 0)), .022), (*(c + tilt @ (0, .24, -.02)), .008)])
    S('shaft', 'iron').path(smooth_path([(*(c + tilt @ (0, .10, 0)), .018), (0, .40, -.10, .018), (0, .22, -.34, .018), (0, .15, -.62, .018)])); S('crook', 'dark').path(smooth_path([(0, .15, -.60, .030), (0, .14, -.78, .032), (0, .22, -.88, .032), (0, .32, -.84, .030), (0, .33, -.76, .026)]))
    S('head', 'dark').add(ELL, (0, .50, .26), (.20, .13, .22), k=.05, warp=.02).path([(0, .56, .05, .09), (0, .52, .22, .11)], k=.08)
    for s in (1, -1): S(f'eye{s}', 'eye').add(ELL, (s * .085, .51, .43), (.050, .056, .034), rot(0, s * 14)); S(f'brow{s}', 'iron').path([(s * .15, .60, .40, .014), (s * .03, .575, .46, .014)])
    S('ember', 'ember').add(ELL, (0, .40, .10), (.075, .085, .075))
    for s in (1, -1): S(f'stream{s}', 'water').path(smooth_path([(s * .66, .66, -.40, .03), (s * .74, .60, -.72, .024), (s * .66, .66, -1.0, .006)]))
    return P
def gust_kite():
    P = []; S = lambda n, m='stone', b=None: P.append(Part(n, m, b)) or P[-1]; R = rot(-52); o = np.array((0, .62, 0)); at = lambda x, y, z=0: o + R @ np.array((x, y, z), float)
    for i, (p, m) in enumerate([((.0, .60), 'paint'), ((.62, .10), 'slate2'), ((0, -.72), 'paint'), ((-.62, .10), 'slate2')]):
        q = [(.0, .60), (.62, .10), (0, -.72), (-.62, .10)][(i + 1) % 4]; b = Part(f'sail{i}', m)
        for t in np.linspace(0, 1, 9): b.path([(*at(p[0] * (1 - t) + q[0] * t, p[1] * (1 - t) + q[1] * t, .03), .02), (*at(0, .05, -.06 * 1), .02)], k=.03)
        P.append(b)
    S('spar', 'iron').path([(*at(0, .66, .03), .018), (*at(0, -.76, .03), .016)]).path(smooth_path([(*at(-.66, .10, .03), .014), (*at(0, .10, -.05), .018), (*at(.66, .10, .03), .014)]))
    for s in (1, -1): S(f'eye{s}', 'eye').add(ELL, at(s * .15, .22, .05), (.07, .08, .035), R)
    S('tail', 'water').path(smooth_path([(*at(0, -.74), .03), (.1, .20, -.75, .026), (-.12, .28, -1.0, .022), (.08, .20, -1.25, .010)]))
    for i, z in enumerate((-.75, -.98, -1.18)): x = (.1, -.10, .05)[i]; S(f'bow{i}', 'paint' if i % 2 else 'slate2').add(ELL, (x + .07, .25, z), (.07, .035, .02), rot(0, 0, 20)).add(ELL, (x - .07, .25, z), (.07, .035, .02), rot(0, 0, -20))
    S('ember', 'ember').add(ELL, at(0, -.10, .06), (.07, .07, .07)); return P
def legs(S, n, y, r, h, m='iron', th=.026):
    for s in (1, -1):
        for i in range(n): a = np.radians(90 + (i - (n - 1) / 2) * 46) * s; d = np.array((np.sin(a), 0, np.cos(a))); S(f'leg{s}_{i}', m).path(smooth_path([(*(d * r * .35 + (0, y, 0)), th), (*(d * r * .80 + (0, y + h, 0)), th * .95), (*(d * r * 1.12 + (0, y * .45, 0)), th * .85), (*(d * r * 1.22 + (0, .02, 0)), th * .55)], 6), k=.01)
def skitter_lamp():
    P = []; S = lambda n, m='stone', b=None: P.append(Part(n, m, b)) or P[-1]; R = rot(-26); o = np.array((0, .62, 0)); at = lambda x, y, z: o + R @ np.array((x, y, z), float)
    shade = S('shade', 'slate2').add(ELL, at(0, .10, -.02), (.34, .24, .38), R, k=.02).add(BOX, at(0, -.17, 0), (.5, .16, .5), R, op=1, k=.02).add(ELL, at(0, .02, .02), (.29, .19, .33), R, op=1, k=.02)
    S('lip', 'iron').path(smooth_path([(*at(np.sin(a) * .335, -.005, np.cos(a) * .37 - .01), .024) for a in np.linspace(0, 2 * np.pi, 13)])); S('neck', 'iron').path(smooth_path([(*at(0, .28, -.14), .058), (*at(0, .40, -.30), .048), (*at(.02, .40, -.46), .044), (*at(.05, .33, -.55), .040)])); S('stump', 'stone').rock(at(.06, .30, -.58), (.09, .08, .08), seed=5, square=.5)
    S('glass', 'ember').add(ELL, at(0, -.045, .03), (.225, .17, .25), R)
    for s in (1, -1): S(f'eye{s}', 'dark').add(ELL, at(s * .088, -.12, .215), (.034, .062, .03), R @ rot(30))
    legs(S, 3, .46, .44, .20); S('belly', 'dark').add(ELL, (0, .47, -.06), (.2, .1, .22), warp=.02); S('drip', 'water').add(SHEET, (0, .30, -.30), (.16, .18, .02), k=.02); return P
def skitter_sign():
    P = []; S = lambda n, m='stone', b=None: P.append(Part(n, m, b)) or P[-1]; R = rot(-62, 0, 0); o = np.array((0, .62, -.04)); at = lambda x, y, z: o + R @ np.array((x, y, z), float)
    b = S('plate', 'paint').rock(at(0, 0, 0), (.36, .36, .028), R, seed=8, square=.96, cuts=5, soft=.01, planes=[(.7, .7, 0, .40), (-.7, .7, 0, .40), (.7, -.7, 0, .40), (-.7, -.7, 0, .40)]); S('band', 'white').add(BOX, at(0, .02, .022), (.27, .055, .014), R, rd=.01)
    S('post', 'iron').path(smooth_path([(*at(0, -.30, -.05), .035), (0, .50, -.42, .034), (.05, .34, -.62, .03)])); S('body', 'dark').add(ELL, (0, .46, .02), (.24, .14, .30), warp=.03, k=.04)
    for s in (1, -1): S(f'eye{s}', 'eye').add(ELL, (s * .09, .47, .30), (.048, .055, .03)); S(f'claw{s}', 'iron').path(smooth_path([(s * .18, .44, .24, .024), (s * .34, .40, .42, .026), (s * .24, .34, .58, .014)]))
    g = np.random.default_rng(4)
    for i in range(9): a = g.uniform(0, 6.28); S(f'leaf{i}', 'paint2' if i % 2 else 'paint').add(ELL, (np.sin(a) * .26, .42 + .1 * g.random(), np.cos(a) * .30), (.085, .012, .05), rot(g.uniform(-40, 40), g.uniform(0, 180), g.uniform(-40, 40)))
    legs(S, 3, .42, .42, .18); S('ember', 'ember').add(ELL, (0, .40, .16), (.08, .07, .08)); return P
IDEAS = {'D1': drizzle_shoe, 'D2': drizzle_bucket, 'G1': gust_umbrella, 'G2': gust_kite, 'S1': skitter_lamp, 'S2': skitter_sign}
WORDS = {'D1': ('Drizzle: rain in a lost shoe', 'A shower that moved into a shoe somebody left on the court. It hops; its laces are its arms. Three of them never make a pair. Draw it: a raindrop with eyes in a high-top.'),
         'D2': ('Drizzle: rain in a bucket hat', 'A puddle that stood up under a sandpit bucket, stubby legs, a splash for each step. Draw it: a drop with legs and a bucket on its head.'),
         'G1': ('Gust: the umbrella that got away', 'A torn umbrella flying like a ray: its ribs beat, a panel gone so its face looks out, its handle is the tail. It folds shut to dive. Draw it: an umbrella with eyes.'),
         'G2': ('Gust: the lost kite', 'A kite of torn court banners, its tail running water with rags tied in it. Draw it: a diamond with eyes and a tail.'),
         'S1': ('Storm Skitter: the lamp that walked', 'A broken street lamp for a shell, its light still on and looking out, six legs of bent fence pipe. Draw it: a lamp on legs.'),
         'S2': ('Storm Skitter: the bent sign', 'A bent street sign for a back, claws of wire, leaves blown in underneath. Draw it: a sign on legs with claws.')}
