#!/usr/bin/env python3
"""lane/rich-look (docs/RICH-LOOK.md): the showcase court's scenery, built and lit offline.
   <blender-env>/bin/python build.py <Poly Haven source dir> <tex dir> <out dir> [--phone] [--shape] [--shot] [--ground-only | --set-only]
Shapes are laid out here in the game's own metres (x east, y up, z south; the rim at 0, 3.05, -0.6), written as one quantised GLB
(one mesh a material), and lit once in Cycles: the evening's shade, bounce and corner shadow become light maps on a second UV set
(the ground's from above, the set's one rectangle a face) and a vertex shade for round things and leaves.
What a light map holds is a share: the light that reaches a point over the light it would have with nothing round it."""
import sys, os, math, json, struct
import numpy as np
import bpy
ARG = [a for a in sys.argv[1:] if not a.startswith('--')]; SRC, TEX, OUT = ARG[:3]; PHONE = '--phone' in sys.argv
os.makedirs(OUT, exist_ok=True); R = np.random.default_rng(7); TAG = 'phone' if PHONE else 'desk'
# the evening: where the sun stands (toward it), its strength and the sky's share. showcaseCourt.ts reads the same numbers from the json this writes
SUN = np.array([-.80, .39, .32]); SUN /= np.linalg.norm(SUN); SUN_E = 5.2 * np.array([1, .74, .47]); SKY = np.array([.30, .33, .42])
GR = (-26.0, -22.0, 56.0)      # the ground's light map: x0, z0, side (m)
LMAX = 1.6                     # the map's white
lin = lambda h: np.array([((c / 255 + .055) / 1.055) ** 2.4 if c > 10 else c / 3294.6 for c in (int(h[i:i + 2], 16) for i in (1, 3, 5))])

class Buf:
    def __init__(s): s.P, s.N, s.U, s.C, s.L, s.I, s.n, s.Q = [], [], [], [], [], [], 0, []
B = {}
def buf(m): return B.setdefault(m, Buf())
M = [np.eye(4)]
def push(x=0, y=0, z=0, yaw=0.):   # local -> game; yaw turns +z (a shop's front) toward +x
    c, s = math.cos(yaw), math.sin(yaw); T = np.array([[c, 0, s, x], [0, 1, 0, y], [-s, 0, c, z], [0, 0, 0, 1.]]); M.append(M[-1] @ T)
def pop(): M.pop()
def tp(p): p = np.asarray(p, float); return (M[-1][:3, :3] @ p.T).T + M[-1][:3, 3]
def quad(m, a, b, c, d, n, tint=(1, 1, 1), uv=None, scale=1.0, lm=True, dens=1.0):
    """four corners round the face; n the way it looks. uv: four pairs, or metres x scale laid along a->b and a->d"""
    if m == 'signs' and uv: uv = [uv[1], uv[0], uv[3], uv[2]]   # words read from the front: in this left-handed space a wall's x runs right to left for whoever faces it
    f = buf(m); P = np.array([a, b, c, d], float); n = np.asarray(n, float); wu, wv = np.linalg.norm(P[1] - P[0]), np.linalg.norm(P[3] - P[0])
    if uv is None:
        ax = np.argmax(np.abs(n)); u, v = ((P[:, 2], P[:, 1]) if ax == 0 else (P[:, 0], P[:, 2]) if ax == 1 else (P[:, 0], P[:, 1])); uv = np.stack([u, -v], 1) * scale
    G = tp(P); nn = M[-1][:3, :3] @ (n / np.linalg.norm(n)); flip = np.dot(np.cross(G[1] - G[0], G[2] - G[0]), nn) > 0   # seen from the front the corners run counter-clockwise (left-handed space)
    f.P.append(G); f.N.append(np.repeat(nn[None], 4, 0)); f.U.append(np.asarray(uv, float)); t = np.asarray(tint, float); f.C.append(np.repeat(t[None], 4, 0) if t.ndim == 1 else t)
    i = f.n; f.I += [i, i + 2, i + 1, i, i + 3, i + 2] if flip else [i, i + 1, i + 2, i, i + 2, i + 3]
    f.L.append(np.zeros((4, 2))); f.Q.append((len(f.P) - 1, wu * dens, wv * dens) if lm else None); f.n += 4
def rect(m, x0, x1, y0, y1, z, **k): quad(m, (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), (0, 0, 1), **k)
def box(m, x0, x1, y0, y1, z0, z1, tint=(1, 1, 1), scale=1., skip='', dens=1., uv=None):
    k = dict(tint=tint, scale=scale, dens=dens, uv=uv)
    if 'f' not in skip: quad(m, (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), (0, 0, 1), **k)
    if 'b' not in skip: quad(m, (x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (0, 0, -1), **k)
    if 'l' not in skip: quad(m, (x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0), (-1, 0, 0), **k)
    if 'r' not in skip: quad(m, (x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (1, 0, 0), **k)
    if 't' not in skip: quad(m, (x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0), (0, 1, 0), **k)
    if 'u' not in skip: quad(m, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (0, -1, 0), **k)
def tube(m, pts, r, sides=8, tint=(1, 1, 1), scale=1., vlen=None, caps=False):
    """a round bar through points; r one number or one a point. Shaded by corner, not by map"""
    f = buf(m); pts = np.asarray(pts, float); r = np.broadcast_to(np.asarray(r, float), (len(pts),)); rows = []; run = 0
    for i, p in enumerate(pts):
        t = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; t /= np.linalg.norm(t); a = np.cross(t, (0, 1, 0) if abs(t[1]) < .9 else (1, 0, 0)); a /= np.linalg.norm(a); b = np.cross(t, a)
        if i: run += np.linalg.norm(p - pts[i - 1])
        for s in range(sides + 1): q = s / sides * 2 * math.pi; n = a * math.cos(q) + b * math.sin(q); rows.append((p + n * r[i], n, (s / sides * max(1, round(2 * math.pi * r[i] * scale)), run * scale)))
    base = f.n; f.P.append(tp(np.array([x[0] for x in rows]))); f.N.append((M[-1][:3, :3] @ np.array([x[1] for x in rows]).T).T); f.U.append(np.array([x[2] for x in rows])); t = np.asarray(tint, float); f.C.append(np.repeat(t[None], len(rows), 0)); f.L.append(np.full((len(rows), 2), -1.)); f.Q.append(None); f.n += len(rows); w = sides + 1
    for i in range(len(pts) - 1):
        for s in range(sides): j = base + i * w + s; f.I += [j, j + w, j + 1, j + 1, j + w, j + w + 1]
def raw(m, P, N, U, C, I):
    f = buf(m); f.P.append(tp(P)); f.N.append((M[-1][:3, :3] @ N.T).T); f.U.append(U); f.C.append(np.broadcast_to(np.asarray(C, float), (len(P), 3)).copy()); f.L.append(np.full((len(P), 2), -1.)); f.Q.append(None); f.I += (np.asarray(I).reshape(-1) + f.n).tolist(); f.n += len(P)

WHITE = lin('#efe9dd'); DARK = lin('#23262c'); STEEL = lin('#8d9196')
# ── shops ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
def cellg(i): return [(i % 8 * .125 + .003, .625 + .122), (i % 8 * .125 + .122, .625 + .122), (i % 8 * .125 + .122, .625 + .003), (i % 8 * .125 + .003, .625 + .003)]   # goods
def cellw(i): return [(i % 8 * .125, .75 + .249), (i % 8 * .125 + .125, .75 + .249), (i % 8 * .125 + .125, .75), (i % 8 * .125, .75)]   # windows
def cells(i): x, y = (i % 2) * .5, (i // 2) * 150 / 2048; return [(x + .002, y + 148 / 2048), (x + .498, y + 148 / 2048), (x + .498, y + 2 / 2048), (x + .002, y + 2 / 2048)]   # signs
def wall(m, w, y0, y1, holes, tint, scale, z=0.):
    xs = sorted({0, w, *[h[0] for h in holes], *[h[1] for h in holes]}); ys = sorted({y0, y1, *[h[2] for h in holes], *[h[3] for h in holes]})
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            cx, cy = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            if not any(h[0] < cx < h[1] and h[2] < cy < h[3] for h in holes): rect(m, xs[i], xs[i + 1], ys[j], ys[j + 1], z, tint=tint, scale=scale)
def reveal(m, h, d, tint, scale):
    x0, x1, y0, y1 = h
    quad(m, (x0, y0, 0), (x0, y0, -d), (x0, y1, -d), (x0, y1, 0), (1, 0, 0), tint=tint, scale=scale); quad(m, (x1, y0, -d), (x1, y0, 0), (x1, y1, 0), (x1, y1, -d), (-1, 0, 0), tint=tint, scale=scale)
    quad(m, (x0, y1, 0), (x1, y1, 0), (x1, y1, -d), (x0, y1, -d), (0, -1, 0), tint=tint, scale=scale); quad(m, (x0, y0, -d), (x1, y0, -d), (x1, y0, 0), (x0, y0, 0), (0, 1, 0), tint=tint, scale=scale)
def frame(x0, x1, y0, y1, z, w, d, tint, bars=()):
    for a in ((x0, x1, y0, y0 + w), (x0, x1, y1 - w, y1), (x0, x0 + w, y0 + w, y1 - w), (x1 - w, x1, y0 + w, y1 - w), *[(x - w / 2, x + w / 2, y0 + w, y1 - w) for x in bars]): box('paint', *a, z - d, z, tint=tint, skip='b')
def awning(x0, x1, y, out, drop, c1, c2):
    n = max(3, round((x1 - x0) / .42)); w = (x1 - x0) / n
    for i in range(n):
        a, b, t = x0 + i * w, x0 + (i + 1) * w, c1 if i % 2 == 0 else c2; sag = .05
        for k in range(2):
            y0, z0, y1_, z1 = (y, .02, y - drop * .5 - sag, out * .5) if k == 0 else (y - drop * .5 - sag, out * .5, y - drop, out)
            quad('cloth', (a, y1_, z1), (b, y1_, z1), (b, y0, z0), (a, y0, z0), (0, out, drop), tint=t, scale=.8); quad('cloth', (b, y1_ - .012, z1), (a, y1_ - .012, z1), (a, y0 - .012, z0), (b, y0 - .012, z0), (0, -out, -drop), tint=np.asarray(t) * .8, scale=.8, dens=.4)
        m_ = (a + b) / 2; quad('cloth', (a, y - drop - .2, out), (m_, y - drop - .28, out), (m_, y - drop, out), (a, y - drop, out), (0, 0, 1), tint=t, scale=.8); quad('cloth', (m_, y - drop - .28, out), (b, y - drop - .2, out), (b, y - drop, out), (m_, y - drop, out), (0, 0, 1), tint=t, scale=.8)
    for x in (x0 + .05, x1 - .05): tube('paint', [(x, y - drop, out - .03), (x, y - drop - .1, .02)], .018, 5, DARK)
def sign(i, x0, x1, y0, y1, z, lamps=True):
    box('paint', x0 - .05, x1 + .05, y0 - .05, y1 + .05, z - .1, z, tint=DARK, skip='b'); rect('signs', x0, x1, y0, y1, z + .012, uv=cells(i))
    if lamps:
        for x in np.linspace(x0 + .5, x1 - .5, max(2, int((x1 - x0) / 1.6))): tube('paint', [(x, y1 + .1, z - .05), (x, y1 + .32, z + .16), (x, y1 + .28, z + .42)], .016, 5, DARK); tube('paint', [(x, y1 + .3, z + .42), (x, y1 + .16, z + .44)], [.03, .1], 7, lin('#1f4f46'))
PROPS = []
def prop(name, x, y, z, yaw=0., s=1.): PROPS.append((name, M[-1] @ np.array([[math.cos(yaw) * s, 0, math.sin(yaw) * s, x], [0, s, 0, y], [-math.sin(yaw) * s, 0, math.cos(yaw) * s, z], [0, 0, 0, 1]])))
def shop(x, w, h, m, tint, trim, sig, aw, kind, seed, up=3, dress=()):
    r = np.random.default_rng(seed); push(x); sc = {'plaster': .36, 'brick': .42, 'planks': .5}[m]; tr = lin(trim); t = lin(tint); G = 3.3; dep = 9.
    # the ground floor stands back 1.3 m behind two piers and a beam
    pw = .42; box(m, 0, pw, 0, G, -1.4, 0, tint=t, scale=sc, skip='bu'); box(m, w - pw, w, 0, G, -1.4, 0, tint=t, scale=sc, skip='bu')
    box('plaster', 0, w, G - .02, G + .38, -1.4, .06, tint=tr, scale=.36, skip='b'); quad('wood', (pw, .03, 0), (w - pw, .03, 0), (w - pw, .03, -1.4), (pw, .03, -1.4), (0, 1, 0), scale=.5, tint=(.8, .75, .7))
    if kind == 'open':     # an open front: counters, racks and full walls
        zi = -4.2; quad('plaster', (pw, G - .05, -1.4), (w - pw, G - .05, -1.4), (w - pw, G - .05, zi), (pw, G - .05, zi), (0, -1, 0), tint=(.5, .46, .4), scale=.4, dens=.3); quad('wood', (pw, .03, -1.4), (w - pw, .03, -1.4), (w - pw, .03, zi), (pw, .03, zi), (0, 1, 0), scale=.5, tint=(.7, .62, .55), dens=.5)
        n = max(2, round((w - 2 * pw) / 1.9)); s = (w - 2 * pw) / n
        for i in range(n): rect('goods', pw + i * s, pw + (i + 1) * s, .5, G - .3, zi + .02, uv=cellg(int(r.integers(0, 8))), dens=.4)
        for e, x_ in ((1, pw), (-1, w - pw)): quad('goods', (x_, .4, -1.4), (x_, .4, zi), (x_, G - .3, zi), (x_, G - .3, -1.4), (e, 0, 0), uv=cellg(int(r.integers(0, 6))), dens=.4)
        for i in range(n):
            a = pw + i * s + .16; bw = s - .4; box('wood', a, a + bw, .03, .85, -1.05, -.35, tint=(.9, .72, .5), scale=.5); quad('goods', (a + .03, .87, -.32), (a + bw - .03, .87, -.32), (a + bw - .03, 1.12, -1.02), (a + .03, 1.12, -1.02), (0, .9, .4), uv=cellg(int(r.choice([1, 2, 4, 5]))))
            if i % 2 == 0: rect('goods', a, a + min(1.3, bw), 1.5, 2.75, .12, uv=cellg(int(r.choice([0, 0, 3, 5])))); tube('paint', [(a - .04, 2.8, .12), (a + min(1.3, bw) + .04, 2.8, .12)], .02, 5, STEEL)
    else:                  # glass between slim frames, a door, lit goods behind
        zg = -1.3; d0 = w * .5 - .55 if kind == 'door' else w * .72; seg = [(pw, d0), (d0 + 1.1, w - pw)]
        for a, b in seg:
            box('planks', a, b, 0, .55, zg - .1, zg + .02, tint=tr, scale=.5, skip='bu'); nb = max(1, round((b - a) / 1.5)); frame(a, b, .55, G - .3, zg + .03, .06, .08, tr, [a + (b - a) * k / nb for k in range(1, nb)])
            for k in range(nb): p, q = a + (b - a) * k / nb, a + (b - a) * (k + 1) / nb; rect('glass', p, q, .55, G - .3, zg - .03, uv=cellg(int(r.integers(0, 6))) if r.random() < .75 else cellw(int(r.integers(0, 8))), dens=.5)
        frame(d0, d0 + 1.1, 0, G - .3, zg + .03, .07, .08, tr); rect('planks', d0 + .07, d0 + 1.03, .1, 1.0, zg, tint=tr * .8, scale=.5); rect('glass', d0 + .07, d0 + 1.03, 1.0, 2.3, zg - .02, uv=cellw(6), dens=.5); tube('paint', [(d0 + .95, 1.0, zg + .07), (d0 + .95, 1.35, zg + .07)], .015, 5, STEEL); rect('plaster', pw, w - pw, G - .3, G, zg, tint=tr, scale=.4)
    if aw: awning(.12, w - .12, G + .3, 1.55, .62, lin(aw[0]), lin(aw[1]))
    sg0 = w * .5 - min(w * .42, 2.5); sign(sig, sg0, w - sg0, G + .5, G + .5 + (w - 2 * sg0) * .15, .12)
    # upstairs: deep windows with sills, some with shutters or flower boxes
    holes, y0 = [], G + .38
    if h > 5.4:
        n = max(2, round(w / 2.3)); ww = 1.05; a0 = G + .5 + (w - 2 * sg0) * .15 + .5
        for i in range(n): c = w * (i + .5) / n; holes.append((c - ww / 2, c + ww / 2, a0, min(a0 + 1.55, h - .7)))
    wall(m, w, y0, h, holes, t, sc)
    for i, o in enumerate(holes):
        reveal(m, o, .2, t * .9, sc); frame(o[0], o[1], o[2], o[3], -.12, .06, .06, WHITE if r.random() < .6 else tr, [(o[0] + o[1]) / 2]); rect('glass', o[0], o[1], o[2], o[3], -.17, uv=cellw(int(r.integers(0, 8))), dens=.6); box('plaster', o[0] - .1, o[1] + .1, o[2] - .1, o[2], 0, .12, tint=tr, scale=.4, skip='b')
        if up == 1:
            for e in (o[0] - .55, o[1] + .05): box('shutter', e, e + .5, o[2], o[3], 0, .05, tint=tr, scale=1.4, skip='b')
        if up == 2: box('wood', o[0] - .05, o[1] + .05, o[2] - .02, o[2] + .2, .1, .34, tint=(.8, .6, .45), scale=.6, skip='b'); [card('leaves', (x2, o[2] + .1, .26), .55, .5, .3 * k, 3 if k % 2 else 5) for k, x2 in enumerate(np.linspace(o[0] + .15, o[1] - .15, 4))]
    if up == 3 and holes: o = holes[-1]; prop('exterior_aircon_unit', (o[0] + o[1]) / 2, o[2] - .95, .24, 0, .62)
    box('plaster', -.03, w + .03, h - .32, h, 0, .16, tint=tr, scale=.36, skip='b'); box('plaster', -.03, w + .03, h, h + .12, -.4, .22, tint=tr * .9, scale=.36); 
    quad(m, (0, 0, -dep), (0, 0, 0), (0, h, 0), (0, h, -dep), (-1, 0, 0), tint=t, scale=sc, dens=.5); quad(m, (w, 0, 0), (w, 0, -dep), (w, h, -dep), (w, h, 0), (1, 0, 0), tint=t, scale=sc, dens=.5); quad('concrete', (0, h - .1, 0), (w, h - .1, 0), (w, h - .1, -dep), (0, h - .1, -dep), (0, 1, 0), scale=.25, dens=.3); rect(m, 0, w, 0, h, -dep, tint=t, dens=.1)
    tube('paint', [(w - .12, .1, .08), (w - .12, h - .35, .08)], .05, 6, tr * .8)
    if r.random() < .8: bx = w * r.uniform(.25, .7); box('paint', bx, bx + 1.5, h, h + .9, -3.6, -2.2, tint=lin('#9a9c98')); tube('paint', [(bx - .8, h, -2.6), (bx - .8, h + 1.4, -2.6)], .12, 8, STEEL)
    for a in dress: a(w)
    pop()
def card(m, at, w, h, yaw, cell, tint=(1, 1, 1), lean=0.):
    c, s = math.cos(yaw), math.sin(yaw); x, y, z = at; u0, v0 = (cell % 4) * .25, (cell // 4) * .5; e = .004
    P = np.array([(x - c * w / 2, y, z + s * w / 2), (x + c * w / 2, y, z - s * w / 2), (x + c * w / 2 + s * lean, y + h, z - s * w / 2 + c * lean), (x - c * w / 2 + s * lean, y + h, z + s * w / 2 + c * lean)]); N = np.array([(s * .25, .97, c * .25)] * 4); N[2:] = (s * .4, .9, c * .4); N /= np.linalg.norm(N, axis=1, keepdims=True)
    raw(m, P, N, np.array([(u0 + e, v0 + .5 - e), (u0 + .25 - e, v0 + .5 - e), (u0 + .25 - e, v0 + e), (u0 + e, v0 + e)]), tint, [0, 1, 2, 0, 2, 3])
def clump(x, y, z, w, h, cell, n=3, tint=(1, 1, 1)):
    a = R.uniform(0, 3); [card('leaves', (x, y, z), w, h, a + k * math.pi / n, cell, np.asarray(tint) * R.uniform(.8, 1.1), R.uniform(-.1, .1)) for k in range(n)]
def palm(x, z, h, lean=.6, yaw=0., crown=1.22, n=46, y=0.):
    c, s = math.cos(yaw), math.sin(yaw); k = 5 if PHONE else 9; T = np.linspace(0, 1, k); pts = [(x + c * lean * t ** 1.8, y + h * t, z + s * lean * t ** 1.8) for t in T]; rad = np.interp(T, [0, .06, .2, 1], [.33, .24, .19, .13]) * (.8 + h * .015)
    tube('bark', pts, rad, 6 if PHONE else 10, (1, .97, .9), .45); top = np.array(pts[-1]); r = R
    def leaf(el, az, L, cell, tint):
        d = np.array([math.cos(el) * math.cos(az), math.sin(el), math.cos(el) * math.sin(az)]); side = np.cross(d, (0, 1, 0)); side = side / max(1e-6, np.linalg.norm(side)); upv = np.cross(side, d); w = L * .98; a = top + d * L * .12; m_ = a + d * L * .52; e = a + d * L * .9 + np.array([0, -L * .2, 0]); u0, v0 = (cell % 4) * .25, 0.; P, U, N = [], [], []
        for p, v in ((a, .49), (m_, .25), (e, .01)):
            for q, u in ((-.5, .004), (0, .125), (.5, .246)): P.append(p + side * w * q - upv * abs(q) * w * .34); U.append((u0 + u, v0 + v)); o = p + side * w * q - top + np.array([0, .5, 0]); N.append(o / np.linalg.norm(o))
        raw('leaves', np.array(P), np.array(N), np.array(U), tint, [0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 3, 4, 7, 3, 7, 6, 4, 5, 8, 4, 8, 7])
    n = n // 2 if PHONE else n
    for i in range(n): el = math.radians(82 - 105 * (i / n) ** .85 + r.normal(0, 5)); leaf(el, i * 2.39996 + r.normal(0, .15), 1.65 * crown * r.uniform(.85, 1.12), 0, np.array([1, 1, .92]) * r.uniform(.75, 1.15))
    for i in range(n // 2): leaf(math.radians(-48 - 38 * i / (n // 2)), i * 2.39996, 1.45 * crown * r.uniform(.8, 1.1), 1, np.array([1, .93, .85]) * r.uniform(.55, .95))
# ── the row behind the hoop, and the one across the plaza ──────────────────────────────────────────────────────────────────────────
def lean_boards(w): 
    for k, c in enumerate(('#e85d3f', '#f3ecd9', '#2a9d8f')): x = .55 + k * .5; P = [(x, .02, .55), (x + .1, 1.0, .33), (x + .16, 1.95, .1)]; tube('paint', [(x, .02, .55), (x + .03, .5, .45), (x + .1, 1.2, .29), (x + .16, 1.95, .1)], [.05, .22, .24, .03], 8, lin(c))
def cafe(w): prop('outdoor_table_chair_set_01', 1.6, 0, 1.9, .4); prop('outdoor_table_chair_set_01', w - 1.7, 0, 2.2, -1.2); umbrella(1.6, 1.9, '#c8372d'); umbrella(w - 1.7, 2.2, '#efe3c8')
def umbrella(x, z, c, h=2.5, r=1.35):
    tube('paint', [(x, 0, z), (x, h, z)], .022, 6, WHITE); n = 8
    for i in range(n): a, b = i / n * 2 * math.pi, (i + 1) / n * 2 * math.pi; t = lin(c) if i % 2 == 0 else WHITE; p, q = (x + math.cos(a) * r, h - .42, z + math.sin(a) * r), (x + math.cos(b) * r, h - .42, z + math.sin(b) * r); m_ = (a + b) / 2; quad('cloth', p, q, (x, h, z), (x, h, z), (math.cos(m_) * .4, .9, math.sin(m_) * .4), tint=t, scale=.8); quad('cloth', q, p, (x, h - .01, z), (x, h - .01, z), (-math.cos(m_) * .4, -.9, -math.sin(m_) * .4), tint=t * .8, scale=.8, dens=.5); quad('cloth', (p[0], p[1] - .16, p[2]), (q[0], q[1] - .16, q[2]), q, p, (math.cos(m_), 0, math.sin(m_)), tint=t, scale=.8)
def crates(w): prop('plastic_crate_01', .9, 0, .5, .2, 1.3); prop('plastic_crate_01', .95, .34, .5, .5, 1.3); prop('wooden_crate_01', w - 1.0, 0, .5, -.2); prop('metal_trash_can', w + .1, 0, 1.0, 0, .9)
ROW = [(8.4, 7.4, 'plaster', '#e8a88a', '#fff2dc', 3, ('#2e7d5b', '#f5ecd8'), 'glass', 1, [cafe]), (6.6, 5.0, 'planks', '#7fb8c4', '#f7f0df', 1, ('#12384f', '#f3ecd9'), 'open', 3, [lean_boards]), (7.8, 8.1, 'brick', '#c96f55', '#e9dcc3', 6, None, 'door', 1, [crates]), (6.2, 5.2, 'plaster', '#f0c86a', '#8a3b2c', 0, ('#c8372d', '#f7ecd2'), 'open', 3, [cafe]), (7.2, 7.0, 'plaster', '#9ccbb8', '#f8f2e2', 4, ('#d9574a', '#f7ecd2'), 'open', 2, []), (6.8, 6.2, 'planks', '#f0e6d2', '#2f6f86', 5, ('#2f6f86', '#f7f0df'), 'glass', 2, [crates]), (8.2, 8.4, 'brick', '#d8c3a0', '#4d6b5a', 7, ('#4d6b5a', '#efe3c8'), 'door', 3, []), (6.4, 5.3, 'plaster', '#d9849a', '#fff0e0', 9, ('#f7b8c4', '#ffffff'), 'open', 1, [])]
def row(x, items, seed):
    for i, (w, h, m, t, tr, s, aw, k, up, dr) in enumerate(items): shop(x, w, h, m, t, tr, s, aw, k, seed + i, up, dr); x += w + (.0 if i % 3 else .06)
push(-9.6, 0, -15.2); row(0, ROW if not PHONE else ROW[:6], 40); pop()
push(24.5, 0, -8.5, -math.pi / 2); row(2, [ROW[i] for i in ((6, 3, 0, 5, 1, 7) if not PHONE else (6, 3, 0, 5))], 70); pop()
# what stands behind them: plain taller blocks, windows and all, going grey in the haze
for i, (x, z, w, h, d, c) in enumerate(((-7, -31, 13, 11.5, 10, '#d9b59a'), (8, -35, 15, 15, 12, '#b9a78f'), (25, -30, 12, 10.5, 10, '#cfc3b4'), (39, -36, 16, 17, 12, '#b98a74'), (36, -6, 12, 12, 14, '#c9b7a0'), (37, 14, 12, 9.5, 14, '#d6a88f'), (38, 32, 14, 14, 14, '#bfb3a4'))):
    box('plaster', x, x + w, 0, h, z - d, z, tint=lin(c), scale=.3, skip='bu', dens=.35); box('plaster', x - .2, x + w + .2, h, h + .3, z - d - .2, z + .2, tint=lin(c) * .8, scale=.3, dens=.2)
    for a in range(int(w // 2.4)):
        for b in range(int((h - 2) // 2.7)):
            u = cellw(int(R.integers(0, 8))); y = 1.6 + b * 2.7
            if x < 34: rect('glass', x + .7 + a * 2.4, x + 1.9 + a * 2.4, y, y + 1.5, z + .02, uv=u, dens=.1)
            else: quad('glass', (x - .02, y, z - 13 + a * 2.4), (x - .02, y, z - 11.8 + a * 2.4), (x - .02, y + 1.5, z - 11.8 + a * 2.4), (x - .02, y + 1.5, z - 13 + a * 2.4), (-1, 0, 0), uv=u, dens=.1)
# lamp posts with flags, along the walk; a string of bulbs between them
def lamp(x, z, flag=True):
    tube('paint', [(x, 0, z), (x, .5, z)], [.16, .11], 8, DARK); tube('paint', [(x, .5, z), (x, 5.2, z)], [.07, .05], 8, DARK)
    for e in (-1, 1): tube('paint', [(x, 4.9, z), (x + e * .3, 5.15, z), (x + e * .62, 5.05, z)], .022, 5, DARK); tube('bulb', [(x + e * .62, 5.03, z), (x + e * .62, 4.86, z), (x + e * .62, 4.72, z)], [.05, .15, .04], 8, (1, 1, 1))
    if flag: tube('paint', [(x, 4.3, z), (x, 4.3, z + .62)], .014, 5, DARK); quad('cloth', (x, 3.0, z + .06), (x, 3.0, z + .6), (x, 4.28, z + .6), (x, 4.28, z + .06), (1, 0, 0), tint=lin('#c0392b')); quad('cloth', (x, 3.0, z + .6), (x, 3.0, z + .06), (x, 4.28, z + .06), (x, 4.28, z + .6), (-1, 0, 0), tint=lin('#c0392b'))
LAMPS = [(-8.5, -10.1), (1.5, -10.1), (11.5, -10.1), (21.0, -10.1), (31.0, -10.1), (15.6, 2.0), (15.6, 13.0), (15.6, 24.0)]
for x, z in LAMPS: lamp(x, z)
def wire(a, b, sag=.8, n=11):
    T = np.linspace(0, 1, 9 if not PHONE else 6); at = lambda t: np.array(a) * (1 - t) + np.array(b) * t - np.array([0, sag * 4 * t * (1 - t), 0]); tube('paint', [at(t) for t in T], .009, 3, DARK)
    for t in np.linspace(.06, .94, n): p = at(t); tube('bulb', [p - (0, .02, 0), p - (0, .08, 0), p - (0, .13, 0)], [.018, .04, .01], 5 if PHONE else 6)
for (x0, z0), (x1, z1) in zip(LAMPS[:4], LAMPS[1:5]): wire((x0, 4.9, z0), (x1, 4.9, z1)); wire((x0 + 4, 5.0, -15.0), (x0 + .3, 4.9, z0), .5, 7)
# ── the fence: posts, rails and wire; west side to the first bench, north side with an opening ─────────────────────────────────────
def fence(x0, z0, x1, z1, h=3.05):
    L = math.hypot(x1 - x0, z1 - z0); push(x0, 0, z0, math.atan2(-(z1 - z0), x1 - x0)); n = max(1, round(L / 2.75)); gal = lin('#7f858a')
    for i in range(n + 1): x = L * i / n; tube('paint', [(x, 0, 0), (x, h + .06, 0)], .034 if 0 < i < n else .045, 7, gal); 
    for y in (.06, h * .5, h): tube('paint', [(0, y, 0), (L, y, 0)], .022, 6, gal)
    k = 1 / .62; quad('fence', (0, .03, 0), (L, .03, 0), (L, h, 0), (0, h, 0), (0, 0, 1), uv=[(0, 0), (L * k, 0), (L * k, h * k), (0, h * k)], lm=False); pop()
fence(-11.3, -5.3, 5.4, -5.3); fence(8.2, -5.3, 11.3, -5.3); fence(-11.3, 9.0, -11.3, -5.3)
# two painted boards low on the north fence, the owner's own names: clear of the post on both sides and small enough that an upright phone behind the play sees each whole
for i, s in enumerate((8, 1)): push(-3.75 + i * 4.6, .72, -5.24); box('paint', -.035, 2.935, -.035, .47, -.03, .0, tint=DARK, skip='b'); rect('signs', 0, 2.9, 0, .435, .012, uv=cells(s)); pop()
# ── the hoop: a steel post, a braced arm, a framed glass board, pads, a ring and a chain net ───────────────────────────────────────
def hoop(far=False):
    push(0, 0, 22.4 if far else -.6, math.pi if far else 0.); g = lin('#2d3a4a'); post = -1.95; face = -.38   # local z: the ring's middle at 0, the board's face behind it
    box('concrete', -.45, .45, 0, .10, post - .45, post + .45, scale=.5); box('paint', -.2, .2, .10, .125, post - .2, post + .2, tint=STEEL)
    for a in (-.15, .15):
        for b in (-.15, .15): tube('paint', [(a, .12, post + b), (a, .17, post + b)], .018, 6, STEEL * .7)
    tube('paint', [(0, .12, post), (0, 2.9, post), (0, 3.28, post + .12), (0, 3.45, post + .5), (0, 3.45, face - .12)], .076, 12, g); tube('paint', [(0, 2.45, post + .05), (0, 3.02, face - .1)], .035, 8, g)
    for e in (-1, 1): tube('paint', [(0, 3.42, post + .55), (e * .62, 3.75, face - .06)], .022, 6, g); tube('paint', [(0, 3.05, face - .1), (e * .62, 2.98, face - .06)], .022, 6, g)
    box('cloth', -.17, .17, .16, 1.9, post - .17, post + .17, tint=lin('#1f5f95'), scale=.9); [box('cloth', -.176, .176, y, y + .02, post - .176, post + .176, tint=lin('#12283f')) for y in (.62, 1.2)]
    w, y0, y1 = .915, 2.90, 3.97; f = lin('#1b2836')   # a dark frame and wide white lines: the board reads against sky and street alike
    for a in ((-w, w, y0, y0 + .05), (-w, w, y1 - .05, y1), (-w, -w + .05, y0, y1), (w - .05, w, y0, y1)): box('paint', *a, face - .05, face + .004, tint=f)
    box('cloth', -w - .01, w + .01, y0 - .05, y0 + .03, face - .055, face + .02, tint=lin('#1f5f95'), scale=.9)
    P = [(-w + .05, w - .05, y0 + .05, y0 + .12), (-w + .05, w - .05, y1 - .12, y1 - .05), (-w + .05, -w + .12, y0 + .12, y1 - .12), (w - .12, w - .05, y0 + .12, y1 - .12), (-.305, .305, 3.05, 3.115), (-.305, .305, 3.435, 3.5), (-.305, -.24, 3.115, 3.435), (.24, .305, 3.115, 3.435)]
    for a in P: rect('paint', *a, face + .008, tint=lin('#f7f5ef') * 1.7)
    for a in P: quad('paint', (a[1], a[2], face - .035), (a[0], a[2], face - .035), (a[0], a[3], face - .035), (a[1], a[3], face - .035), (0, 0, -1), tint=lin('#dcdcd6'))
    g_ = w - .05; quad('pane', (-g_, y0 + .05, face), (g_, y0 + .05, face), (g_, y1 - .05, face), (-g_, y1 - .05, face), (0, 0, 1), lm=False)
    red = lin('#e2491f'); box('paint', -.09, .09, 2.94, 3.07, face, face + .06, tint=red); box('paint', -.05, .05, 3.0, 3.06, face + .05, face + .17, tint=red)
    A = np.linspace(0, 2 * math.pi, 33); ring = [(math.cos(a) * .2386, 3.05, math.sin(a) * .2386) for a in A]; tube('paint', ring, .0098, 7, red); tube('paint', [(math.cos(a) * .2386, 3.032, math.sin(a) * .2386) for a in A], .006, 5, red)
    # the net: twelve cords down each way, crossing into diamonds; one mesh of its own, so the game can move it
    nets = 'net_far' if far else 'net'; rows = 6; rr = [.232, .205, .180, .160, .146, .140]; yy = [3.032 - i * .078 for i in range(rows)]
    for s in range(12):
        for e in (-1, 1): tube(nets, [(math.cos((s + e * i * .5) / 12 * 2 * math.pi) * rr[i], yy[i], math.sin((s + e * i * .5) / 12 * 2 * math.pi) * rr[i]) for i in range(rows)], .0052, 4, lin('#f2eee4'))
    pop()
hoop(); hoop(True)
# ── beside the court ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
def bench(x, z, yaw, c='#2f6f86'):
    push(x, 0, z, yaw)
    for k in range(3): box('wood', -1.2, 1.2, .43, .47, -.2 + k * .15, -.07 + k * .15, scale=.7, tint=lin(c) * 2.2)
    for k in range(2): box('wood', -1.2, 1.2, .62 + k * .17, .75 + k * .17, -.30, -.26, scale=.7, tint=lin(c) * 2.2)
    for e in (-1.0, 1.0): tube('paint', [(e, 0, .2), (e, .42, .18), (e, .42, -.22), (e, .95, -.32)], .028, 6, DARK); tube('paint', [(e, 0, -.3), (e, .42, -.2)], .028, 6, DARK)
    pop()
W1 = math.pi / 2
for z in (1.2, 5.0): bench(-9.9, z, W1)
for z in (.9, 18.9): bench(9.9, z, -W1, '#a3452f')
def bag(x, z, c, yaw): push(x, 0, z, yaw); tube('cloth', [(-.3, .15, 0), (-.27, .16, 0), (0, .19, 0), (.27, .16, 0), (.3, .15, 0)], [.02, .14, .165, .14, .02], 9, lin(c)); tube('cloth', [(-.16, .28, 0), (-.08, .42, .03), (.08, .42, .03), (.16, .28, 0)], .014, 5, DARK); pop()
bag(-9.6, 3.0, '#c0392b', 1.3); bag(-9.75, -.4, '#1f3b57', .4); bag(9.7, 2.3, '#3b3f45', 1.8); bag(-9.5, 6.6, '#2e7d5b', 2.2)
prop('boombox', -9.55, .0, 2.3, W1, .9); prop('metal_trash_can', -10.4, 0, -3.9, .3); prop('wooden_crate_01', -9.7, 0, 7.4, .4); prop('plastic_crate_01', 9.8, 0, 2.9, .3, 1.4)
for x, z, c in ((-9.35, 1.9, '#6fc3df'), (-9.4, 4.1, '#f2b441'), (-9.45, 4.3, '#e5533d'), (9.5, 1.6, '#6fc3df')): tube('paint', [(x, 0, z), (x, .17, z), (x, .2, z), (x, .24, z)], [.033, .033, .014, .014], 7, lin(c))
def ball(x, z, r=.12, c='#c8642c'): T = np.linspace(-1, 1, 9); tube('cloth', [(x, r + r * t, z) for t in T], [max(.001, r * math.sqrt(max(0, 1 - t * t))) for t in T], 12, lin(c))
ball(-9.3, -1.5); ball(9.2, 3.4)
# the seat wall and planters behind the fence
for a, b in ((-11.0, -3.4), (-1.6, 5.2), (8.4, 14.0)):
    box('concrete', a, b, 0, .52, -7.1, -5.75, scale=.4, tint=(1.05, 1.0, .95)); box('concrete', a - .04, b + .04, .5, .56, -7.14, -5.71, scale=.4, tint=(1.1, 1.06, 1)); quad('sandg', (a + .15, .565, -5.9), (b - .15, .565, -5.9), (b - .15, .565, -6.95), (a + .15, .565, -6.95), (0, 1, 0), tint=(.45, .36, .3), scale=.4)
    x = a + .4
    while x < b - .3: c = int(R.choice([4, 2, 5, 6, 2, 3])); w = {4: .95, 2: .8, 5: .9, 6: .9, 3: .9}[c]; clump(x, .55, -6.42 + R.uniform(-.2, .2), w, w * R.uniform(.75, 1.1), c, 3); x += w * R.uniform(.5, .75)
# the painted wall on the sand: west of the row, facing the court
push(-21.5, 0, -8.6, -.12); box('concrete', 0, 7.8, 0, 3.1, -.35, 0, scale=.3); rect('signs', .15, 7.65, .3, 2.8, .012, uv=[(0, 1279 / 2048), (.75, 1279 / 2048), (.75, 769 / 2048), (0, 769 / 2048)]); box('concrete', -.08, 7.88, 3.1, 3.2, -.42, .07, scale=.3); quad('signs', (7.95, 0, 0) if False else (7.805, .2, 0), (7.805, .2, -.35), (7.805, 2.9, -.35), (7.805, 2.9, 0), (1, 0, 0), uv=[(.8, .6), (.85, .6), (.85, .4), (.8, .4)]); pop()
push(12.5, 0, 33, math.pi); box('concrete', 0, 25, 0, 2.6, -.35, 0, scale=.3); [rect('signs', .4 + i * 8.2, 8.0 + i * 8.2, .25, 2.4, .012, uv=[(0, 1279 / 2048), (.75, 1279 / 2048), (.75, 769 / 2048), (0, 769 / 2048)] if i != 1 else [(.752, 1279 / 2048), (.998, 1279 / 2048), (.998, 1100 / 2048), (.752, 1100 / 2048)]) for i in range(3)]; pop()
# the beach: a net between two posts, umbrellas and towels
for z in (-4.4, 5.0): tube('paint', [(-24, -.1, z), (-24, 2.55, z)], .06, 7, lin('#c9a24a'))
quad('fence', (-24, 1.45, -4.4), (-24, 1.45, 5.0), (-24, 2.43, 5.0), (-24, 2.43, -4.4), (1, 0, 0), uv=[(0, 0), (12, 0), (12, 1.25), (0, 1.25)], lm=False)
for y in (1.45, 2.43): tube('paint', [(-24, y, -4.4), (-24, y, 5.0)], .028, 5, WHITE)
for x, z, c, t in ((-17.6, -3.6, '#e8b23a', '#2a9d8f'), (-19.4, -14.5, '#c8372d', '#f4a261'), (-28.5, -7.5, '#2f6f86', '#d8577a'), (-30.5, 2.5, '#e85d3f', '#3a86a8'), (-18.4, 9.5, '#2e7d5b', '#e9c46a')):
    umbrella(x, z, c, 2.3, 1.5); push(x + 1.7, .24, z + .5, R.uniform(-.6, .6)); box('cloth', -.45, .45, 0, .02, -.95, .95, tint=lin(t), scale=.8, skip='u'); box('cloth', -.45, .45, .021, .024, -.6, -.35, tint=WHITE, skip='u'); box('cloth', .75, 1.65, -.02, .0, -.9, .95, tint=lin(c), scale=.8, skip='u'); pop(); box('paint', x - .75, x - .3, .12, .5, z + .3, z + .62, tint=lin('#3a6ea5')); box('paint', x - .77, x - .28, .5, .56, z + .28, z + .64, tint=WHITE)
# the lifeguard hut
def tower(x, z, yaw):
    push(x, 0, z, yaw); b = lin('#6fb4c9') * 1.1; w_ = WHITE
    for a in (-1.3, 1.3):
        for c in (-1.3, 1.3): box('wood', a - .09, a + .09, -.5, 2.2, c - .09, c + .09, tint=(1.3, 1.2, 1.05), scale=.6)
    for a in (-1.3, 1.3): tube('wood', [(a, .2, -1.3), (a, 2.1, 1.3)], .05, 5, (1.3, 1.2, 1.05), .6)
    box('wood', -2.1, 2.1, 2.2, 2.34, -2.1, 2.1, tint=(1.4, 1.3, 1.15), scale=.6); box('planks', -1.35, 1.35, 2.34, 3.3, -1.35, 1.35, tint=b, scale=.6, skip='u'); box('glass', -1.33, 1.33, 3.3, 4.1, -1.33, 1.33, skip='tu', uv=cellw(2))
    for a in (-1.35, 1.25): [box('planks', a, a + .1, 3.3, 4.1, c, c + .1, tint=b, scale=.6) for c in (-1.35, 1.25)]
    quad('shutter', (-1.9, 4.05, 2.0), (1.9, 4.05, 2.0), (1.9, 4.55, -1.9), (-1.9, 4.55, -1.9), (0, 1, .1), tint=lin('#c0392b') * 1.5, scale=.7); quad('wood', (1.9, 4.0, 2.0), (-1.9, 4.0, 2.0), (-1.9, 4.5, -1.9), (1.9, 4.5, -1.9), (0, -1, -.1), tint=(1.2, 1.1, 1)); quad('wood', (-1.9, 4.0, 2.0), (1.9, 4.0, 2.0), (1.9, 4.07, 2.0), (-1.9, 4.07, 2.0), (0, 0, 1), tint=w_)
    for y in (2.85, 3.25): [tube('paint', p, .03, 5, w_) for p in ([(-2.05, y, 2.05), (2.05, y, 2.05)], [(-2.05, y, -2.05), (-2.05, y, 2.05)], [(2.05, y, -.6), (2.05, y, 2.05)])]
    for a in (-2.05, 0, 2.05): tube('paint', [(a, 2.3, 2.05), (a, 3.28, 2.05)], .035, 5, w_)
    quad('wood', (2.1, 2.3, -1.9), (2.1, 2.3, -.8), (6.8, -.1, -.8), (6.8, -.1, -1.9), (.45, .9, 0), tint=(1.4, 1.3, 1.15), scale=.6); prop('lifebuoy', 0, 2.75, 2.12, 0, .8); pop()
tower(-33, -9, -1.1); tower(-44, -62, -1.1)
# ── palms: near ones by hand, far ones in loose rows; shrubs and beach grass on the sand ──────────────────────────────────────────
for a in ((-13.4, -2.2, 13.5, .9, .4), (-14.6, 6.4, 15.5, .8, 2.2), (-13.2, 14.5, 12.4, .7, 1.), (-17.5, 1.6, 11.2, 1.1, 3.), (-24, -4, 14.5, .9, .2), (-22.5, -15.5, 16.4, .8, 1.4), (-28, 8, 13, 1., 2.6), (-2.5, -6.42, 14.8, .5, 5.), (6.9, -8.4 + 1.2, 16.2, .7, 1.1), (13.0, -6.4, 13.6, .6, 2.), (22.5, -8.2, 15.4, .7, 0.), (13.2, 5.4, 15.8, .7, .5), (13.2, 16.0, 13.8, .9, 3.4), (13.6, 26.5, 14.6, .6, 4.), (-12.6, 25, 14.2, .8, 2.), (-3, 31, 15.5, .6, 1.), (6, 30.6, 13.4, .7, 2.5),
          (-5.7, -6.42, 7.4, .4, 2.2), (3.3, -6.42, 8.6, .5, .7), (-10.9, -3.4, 6.6, .7, 3.6), (12.7, .9, 8.4, .5, 4.1), (12.7, 10.8, 9.2, .5, 1.9), (-12.6, 10.2, 12.8, .8, 2.9)): palm(*a)
for i in range(16 if PHONE else 34): 
    if i % 2: palm(R.uniform(-58, -24), -26 - i * 4.2 - R.uniform(0, 5), R.uniform(12, 17), R.uniform(.4, 1.2), R.uniform(0, 6), 1.35, 18)
    else: palm(44 + i * 2.2, R.uniform(-13, -9), R.uniform(12, 17), R.uniform(.4, 1.2), R.uniform(0, 6), 1.35, 18)
def sandy(x, z):   # the beach's own height
    d = np.maximum.reduce([-11.6 - x, np.where(x > 11.6, -40., -40.), z - 27.6, np.where(x < -9.8, -7.6 - z, -99.)]); k = np.clip(d / 5, 0, 1); q = k * k * (3 - 2 * k); b = np.sin(x * .19 + 1.2) * np.sin(z * .23 + .4) * .5 + np.sin(x * .41 + z * .33) * .24 + np.sin(x * .9 - z * .7) * .06
    shore = np.clip((-x - 50) / 20, 0, 1); return -.03 + q * (.10 + (b + .55) * .42) * (1 - np.clip((-x - 34) / 12, 0, 1)) - shore * .75
for _ in range(80 if PHONE else 190):
    x, z = R.uniform(-32, -12.6), R.uniform(-24, 34); dens = math.sin(x * .5 + 1) * math.sin(z * .37) + .25
    if R.random() < dens * 1.6 and not (-21.5 < x < -12.5 and -14 < z < -5): c = int(R.choice([2, 2, 7, 6, 6])); w = R.uniform(.5, 1.1); clump(x, float(sandy(np.array(x), np.array(z))) - .05, z, w * (1.5 if c == 6 else 1), w * (.4 if c == 6 else .85), c, 3)
for z in np.arange(-1, 27, 2.6): clump(12.1 + R.uniform(-.1, .2), 0, z, 1.0, R.uniform(.6, .95), int(R.choice([4, 2, 5])), 3)
# ── the plaza and the walk: things people left standing ─────────────────────────────────────────────────────────────────────────────
for x, z, y in ((-6.5, -11.2, .2), (17.5, -11.6, 2.9), (19.0, 6, 1.2)): prop('wooden_picnic_table', x, 0, z, y, .8)
for x, z in ((8.2, -10.6), (12.8, -11.3), (20.5, 12)): prop('metal_trash_can', x, 0, z, x, .9)
prop('utility_box_01', 10.3, 0, -7.6, 0, 1.0); prop('fire_hydrant', 5.6, 0, -9.9, .4); prop('covered_car', 21.3, 0, 21, .1); prop('covered_car', 20.9, 0, 28, -.1)
def stall(x, z, yaw, c):
    push(x, 0, z, yaw)
    for a in (-1.4, 1.4): [tube('paint', [(a, 0, b), (a, 2.5, b)], .03, 6, WHITE) for b in (-1, 1)]
    for e in (-1, 1): 
        for k in range(6): a0, a1 = -1.55 + k * 3.1 / 6, -1.55 + (k + 1) * 3.1 / 6; t = lin(c) if k % 2 else WHITE; quad('cloth', (a0, 2.42, e * 1.15), (a1, 2.42, e * 1.15), (a1, 3.0, 0), (a0, 3.0, 0), (0, .9, e * .45), tint=t, scale=.8); quad('cloth', (a0, 2.2, e * 1.15), (a1, 2.2, e * 1.15), (a1, 2.42, e * 1.15), (a0, 2.42, e * 1.15), (0, 0, e), tint=t, scale=.8)
    box('cloth', -1.4, 1.4, 0, .84, -.1, .85, tint=lin(c), scale=.8); quad('goods', (-1.38, .86, .84), (1.38, .86, .84), (1.38, 1.05, -.08), (-1.38, 1.05, -.08), (0, .95, .2), uv=cellg(4 if c == '#2e7d5b' else 2)); rect('goods', -1.3, 1.3, 1.1, 2.3, -.98, uv=cellg(5 if c == '#2e7d5b' else 0)); pop()
stall(5.4, -12.1, .15, '#2e7d5b');   # not behind the board: the play camera looks straight at it
stall(16.2, -12.0, -.2, '#c8372d'); stall(19.6, 1.2, -W1, '#2f6f86')
def bike(x, z, yaw, c):
    push(x, 0, z, yaw); A = np.linspace(0, 2 * math.pi, 15)
    for a in (-.52, .52): tube('paint', [(a + math.cos(t) * .33, .34 + math.sin(t) * .33, 0) for t in A], .021, 5, DARK * .6)
    for p in ([(-.52, .34, 0), (-.18, .82, 0), (.36, .84, 0), (.52, .34, 0)], [(-.18, .82, 0), (0, .3, 0), (.36, .84, 0)], [(-.52, .34, 0), (0, .3, 0)], [(-.18, .82, 0), (-.22, .97, 0)], [(.36, .84, 0), (.32, 1.06, 0), (.24, 1.08, .24)], [(.32, 1.06, 0), (.24, 1.08, -.24)]): tube('paint', p, .017, 5, lin(c))
    box('cloth', -.34, -.1, .97, 1.02, -.07, .07, tint=DARK); pop()
for k in range(4): bike(8.9 + k * .62, -8.5, W1 + .12, ('#e85d3f', '#2a9d8f', '#f3b61f', '#3d5a80')[k]); 
tube('paint', [(8.5, 0, -8.2), (8.5, .75, -8.2), (11.2, .75, -8.2), (11.2, 0, -8.2)], .025, 6, STEEL)
# ── the ground: hard floors as sheets, the beach as a heightfield, sand drifted over every seam ────────────────────────────────────
def sheet(m, x0, x1, z0, z1, y, scale, tint=(1, 1, 1), step=8.):
    nx, nz = max(1, round((x1 - x0) / step)), max(1, round((z1 - z0) / step))
    for i in range(nx):
        for j in range(nz): a, b, c, d = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx, z0 + (z1 - z0) * j / nz, z0 + (z1 - z0) * (j + 1) / nz; quad(m, (a, y, d), (b, y, d), (b, y, c), (a, y, c), (0, 1, 0), tint=tint, uv=np.array([(a, d), (b, d), (b, c), (a, c)]) * scale, lm=False)
quad('court', (-8, .02, 23.9), (8, .02, 23.9), (8, .02, -2.1), (-8, .02, -2.1), (0, 1, 0), uv=[(0, 1), (1, 1), (1, 0), (0, 0)], lm=False)
sheet('paving', -11.4, 11.8, -5.75, 27.4, .012, .25); sheet('paving', -10.4, 70, -24.4, -9.6, .012, .25, (.97, .93, .88)); sheet('paving', 11.8, 24.6, -9.6, 60, .012, .25, (.94, .9, .85)); sheet('paving', 24.6, 70, -9.6, 60, .008, .25, (.7, .66, .6), 16)
sheet('path', -10.4, 70, -9.6, -7.1, .016, .4); sheet('path', -10.4, 11.8, -7.1, -5.75, .010, .4, (1.4, 1.25, 1.1))
[quad('paint', (x, .021, -8.29), (x + 1.4, .021, -8.29), (x + 1.4, .021, -8.41), (x, .021, -8.41), (0, 1, 0), tint=lin('#dca53a')) for x in np.arange(-9.6, 44, 3.2)]
def axis(marks, steps): out = []; [out.extend(np.linspace(a, b, n, endpoint=False)) for (a, b), n in zip(zip(marks, marks[1:]), steps)]; return np.array(out + [marks[-1]])
k = .5 if PHONE else 1; gx = axis([-90, -48, -30, -11.4, 12, 90], [round(c * k) or 1 for c in (12, 18, 44, 3, 4)]); gz = axis([-190, -60, -24, -5, 28, 44, 120], [round(c * k) or 1 for c in (10, 22, 40, 60, 12, 6)])
X, Z = np.meshgrid(gx, gz); Y = sandy(X, Z); e = .05; N = np.dstack([-(sandy(X + e, Z) - Y) / e, np.ones_like(X), -(sandy(X, Z + e) - Y) / e]); N /= np.linalg.norm(N, axis=2, keepdims=True); wet = np.clip((-X - 52) / 9, 0, 1)[..., None]; C = (np.array([1, 1, 1.]) * (1 - wet) + np.array([.42, .38, .36]) * wet) * (.92 + .10 * np.sin(X * .11 + Z * .07) + .09 * np.sin(X * .62 + 1.3 * np.sin(Z * .31)) * np.sin(Z * .53 + X * .17))[..., None]; nx = len(gx); I = []
for j in range(len(gz) - 1):
    for i in range(nx - 1): a = j * nx + i; I += [a, a + 1, a + nx + 1, a, a + nx + 1, a + nx]
raw('sand', np.dstack([X, Y, Z]).reshape(-1, 3), N.reshape(-1, 3), np.dstack([X, Z]).reshape(-1, 2) / 3.1, C.reshape(-1, 3), np.array(I))
def drift(x0, z0, x1, z1, w, y=.03):
    L = math.hypot(x1 - x0, z1 - z0); n = max(2, round(L / 1.6)); d = np.array([x1 - x0, 0, z1 - z0]) / L; s = np.array([-d[2], 0, d[0]]); P, U, I = [], [], []; o = R.uniform(0, 1)
    for i in range(n + 1): t = i / n; c = np.array([x0, y, z0]) + d * L * t; ww = w * R.uniform(.6, 1.25); P += [c - s * ww, c + s * ww]; U += [(o + L * t / 5.5, 0), (o + L * t / 5.5, 1)]
    for i in range(n): I += [i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2]
    raw('drift', np.array(P), np.tile((0, 1., 0), (len(P), 1)), np.array(U), (1, 1, 1), I)
for a in ((-11.4, -5.7, -11.4, 27.4, 1.0), (-11.4, 27.4, 11.8, 27.4, .9), (-8.3, -2.2, -8.3, 24, .45), (-8, -2.15, 8, -2.15, .32), (-10.4, -24, -10.4, -5.8, 1.1), (-10.4, -7.1, 44, -7.1, .4), (-10.4, -9.6, 44, -9.6, .35), (8.1, -2, 8.1, 24, .22), (-11, -5.3, 11.6, -5.3, .3), (-9.6, -14.9, 40, -14.9, .3)): drift(*a)

# ── the water: one sheet to the horizon and three lines of foam (no light map: the sea is open) ──────────────────────────────────────
quad('sea', (-1100, -.30, 900), (-49, -.30, 900), (-49, -.30, -1100), (-1100, -.30, -1100), (0, 1, 0), uv=np.array([(-1100, 900), (-49, 900), (-49, -1100), (-1100, -1100)]) / 9., lm=False)
def foam(x0, w, a):
    P, U, I, C = [], [], [], []
    for i, z in enumerate(np.linspace(-200, 130, 40 if PHONE else 90)): x = x0 + math.sin(z * .11 + x0) * 1.1 + math.sin(z * .37) * .35; P += [(x - w, -.27, z), (x + w * .5, -.27, z)]; U += [(z / 9, 1), (z / 9, 0)]
    for i in range(len(P) // 2 - 1): I += [i * 2, i * 2 + 3, i * 2 + 1, i * 2, i * 2 + 2, i * 2 + 3]
    raw('foam', np.array(P), np.tile((0, 1., 0), (len(P), 1)), np.array(U), (a, a, a), I)
foam(-55.6, 1.9, .95); foam(-59.5, 1.5, .8); foam(-65., 1.3, .7)
# ── the CC0 props: one sheet of their own photographs, thinned to what a court needs ───────────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
BUDGET = {'metal_trash_can': 1400, 'boombox': 1500, 'exterior_aircon_unit': 700, 'outdoor_table_chair_set_01': 1900, 'plastic_crate_01': 700, 'utility_box_01': 700, 'lifebuoy': 700, 'wooden_picnic_table': 1100, 'fire_hydrant': 1500, 'wooden_crate_01': 500, 'covered_car': 1800}
from PIL import Image
S = 204 if PHONE else 409; CG = 5; atlas = {k: Image.new('RGB', (S * CG, S * CG), c) for k, c in (('diff', '#777'), ('nor', '#8080ff'), ('arm', '#ffb000'))}; cell = 0; LIB = {}
for name in sorted({p[0] for p in PROPS}):
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/models/{name}/{name}.gltf'); obs = [o for o in bpy.context.selected_objects if o.type == 'MESH']; obs = sorted(obs, key=lambda o: o.name)[:1] if name == 'metal_trash_can' else obs; parts = []; tot = sum(len(o.data.loop_triangles) or len(o.data.polygons) * 2 for o in obs)
    for o in obs:
        bpy.context.view_layer.objects.active = o; o.data.calc_loop_triangles(); n = len(o.data.loop_triangles); ratio = min(1, BUDGET[name] * (.55 if PHONE else 1) / max(1, tot))
        if ratio < 1: m_ = o.modifiers.new('d', 'DECIMATE'); m_.ratio = ratio
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); me.calc_loop_triangles(); W = np.array(o.matrix_world); V = np.array([v.co for v in me.vertices]); V = V @ W[:3, :3].T + W[:3, 3]; uvl = me.uv_layers.active.data; nr = np.linalg.inv(W[:3, :3]).T; seen = {}; P, NN, U, I = [], [], [], []
        for t in me.loop_triangles:
            for li, vi in zip(t.loops, t.vertices):
                n_ = nr @ np.array(me.corner_normals[li].vector); n_ = n_ / max(1e-9, np.linalg.norm(n_)); u = tuple(round(c, 4) for c in uvl[li].uv); key = (vi, u, *np.round(n_, 1))
                if key not in seen: seen[key] = len(P); P.append(V[vi]); NN.append(n_); U.append(u)
                I.append(seen[key])
        mat = o.material_slots[0].material.name if o.material_slots else ''; parts.append((np.array(P), np.array(NN), np.array(U), np.array(I), mat))
    mats = {}
    g = json.load(open(f'{SRC}/models/{name}/{name}.gltf'))
    for m_ in {p[4] for p in parts}:
        gm = next((x for x in g['materials'] if x['name'] == m_.split('.0')[0] or x['name'] == m_), g['materials'][0]); img = lambda t: f"{SRC}/models/{name}/" + g['images'][g['textures'][t['index']]['source']]['uri']; at = ((cell % CG) * S, (cell // CG) * S)
        for k, t in (('diff', gm['pbrMetallicRoughness'].get('baseColorTexture')), ('nor', gm.get('normalTexture')), ('arm', gm['pbrMetallicRoughness'].get('metallicRoughnessTexture'))):
            if t: atlas[k].paste(Image.open(img(t)).convert('RGB').resize((S, S), Image.LANCZOS), at)
        mats[m_] = cell; cell += 1
    allp = np.concatenate([p[0] for p in parts]); lo, hi = allp.min(0), allp.max(0); mid = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2] if name != 'lifebuoy' else (lo[2] + hi[2]) / 2]); LIB[name] = [(np.stack([-(p[0] - mid)[:, 0], (p[0] - mid)[:, 2], -(p[0] - mid)[:, 1]], 1), np.stack([-p[1][:, 0], p[1][:, 2], -p[1][:, 1]], 1), np.stack([((p[2][:, 0] % 1.0001) * .98 + .01 + mats[p[4]] % CG) / CG, ((1 - p[2][:, 1]) % 1.0001 * .98 + .01 + mats[p[4]] // CG) / CG], 1), p[3]) for p in parts]
    print('prop', name, sum(len(p[3]) // 3 for p in parts), 'tris, size', np.round(hi - lo, 2), 'cells', list(mats.values())); [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
for k, im in atlas.items(): im.save(f'{TEX}/props_{k}_{TAG}.png')
for name, T in PROPS:
    M.append(T)
    for P, N_, U, I in LIB[name]: raw('props', P, N_, U, (1, 1, 1), I)
    M.pop()
for f in B.values(): f.N = [n / np.maximum(1e-6, np.linalg.norm(n, axis=1, keepdims=True)) for n in f.N]

# ── the set's light map: every flat face a rectangle on one sheet ──────────────────────────────────────────────────────────────────
LS = 1024 if PHONE else 2048; rects = [(q[1], q[2], m, q[0]) for m, f in B.items() for q in f.Q if q]; 
def pack(d):
    x = h = 0; y = 6; at = []
    for w, hh, m, i in sorted(rects, key=lambda r: -min(r[1], 1e9)):
        a, b = max(2, math.ceil(w * d) + 1), max(2, math.ceil(hh * d) + 1)
        if a > LS - 2: a = LS - 2
        if x + a + 1 > LS: x = 0; y += h + 1; h = 0
        if y + b + 1 > LS: return None
        at.append((m, i, x, y, a, b)); x += a + 1; h = max(h, b)
    return at
lo, hi = 2., 200.
for _ in range(14): md = (lo + hi) / 2; lo, hi = (md, hi) if pack(md) else (lo, md)
at = pack(lo); print('set light map', len(rects), 'faces at', round(lo, 1), 'px a metre')
for m, i, x, y, a, b in at: B[m].L[i] = np.array([(x + .5, y + .5), (x + a - .5, y + .5), (x + a - .5, y + b - .5), (x + .5, y + b - .5)]) / LS
D = {}
for m, f in B.items():
    P = np.concatenate(f.P); D[m] = dict(P=P, N=np.concatenate(f.N), U=np.concatenate(f.U), C=np.concatenate(f.C), L=np.concatenate(f.L), I=np.array(f.I, np.uint32))
GROUND = ('court', 'paving', 'path', 'sand', 'drift')
for m in GROUND: P = D[m]['P']; D[m]['L'] = np.stack([(P[:, 0] - GR[0]) / GR[2], (P[:, 2] - GR[1]) / GR[2]], 1)
print({m: len(d['I']) // 3 for m, d in D.items()}, 'total', sum(len(d['I']) for d in D.values()) // 3)

if '--shape' in sys.argv: sys.exit(0)
# ── the light, once, in Cycles ─────────────────────────────────────────────────────────────────────────────────────────────────────
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 3; sc.cycles.transparent_max_bounces = 12; sc.cycles.use_adaptive_sampling = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']
sl = bpy.data.lights.new('s', 'SUN'); so = bpy.data.objects.new('s', sl); sc.collection.objects.link(so); sl.angle = math.radians(1.1); from mathutils import Vector
so.rotation_mode = 'QUATERNION'; so.rotation_quaternion = Vector((-SUN[0], -SUN[2], SUN[1])).to_track_quat('Z', 'Y'); sl.color = SUN_E / SUN_E.max()
MEAN = {'court': '#2d6896', 'paving': '#a89a87', 'path': '#4a4744', 'sand': '#c9ab80', 'drift': '#c9ab80', 'signs': '#9a7a60', 'goods': '#8a7a66', 'glass': '#20262e', 'props': '#7a7468', 'bark': '#8f8069', 'leaves': '#5f7038', 'plaster': '#c0c0c0', 'brick': '#b0b0b0', 'planks': '#b8b8b8', 'shutter': '#a8a8a8', 'wood': '#9a8f80', 'concrete': '#a89a87', 'cloth': '#d8d8d8', 'paint': '#d8d8d8', 'sandg': '#c9ab80'}
OBJ = {}
def image(n): return bpy.data.images.load(f'{TEX}/{n}.png')
for m, d in D.items():
    if m in ('sea', 'foam'): continue
    me = bpy.data.meshes.new(m); V = np.stack([-d['P'][:, 0], -d['P'][:, 2], d['P'][:, 1]], 1); I = d['I'].astype(np.int32); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.loops.add(len(I)); me.loops.foreach_set('vertex_index', I); me.polygons.add(len(I) // 3); me.polygons.foreach_set('loop_start', np.arange(0, len(I), 3, dtype=np.int32)); me.update(calc_edges=True)
    for nm, a in (('uv', d['U'] * (1, -1) + (0, 1)), ('lm', d['L'] * (1, -1) + (0, 1))): l = me.uv_layers.new(name=nm); l.data.foreach_set('uv', a[I].astype(np.float32).ravel())
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.concatenate([np.clip(d['C'], 0, 1), np.ones((len(V), 1))], 1).astype(np.float32).ravel()); sh = me.color_attributes.new('Shade', 'FLOAT_COLOR', 'POINT')
    me.normals_split_custom_set_from_vertices([(-n[0], -n[2], n[1]) for n in d['N']]); mt = bpy.data.materials.new(m); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); df = nt.nodes.new('ShaderNodeBsdfDiffuse'); vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; mx = nt.nodes.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'; mx.inputs[1].default_value = lin(MEAN.get(m, '#c0c0c0')); nt.links.new(vc.outputs[0], mx.inputs[0]); nt.links.new(mx.outputs[0], df.inputs[0]); last = df.outputs[0]
    if m in ('leaves', 'drift') or m in ('fence', 'pane', 'bulb', 'net', 'net_far'):
        tr = nt.nodes.new('ShaderNodeBsdfTransparent'); ms = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(tr.outputs[0], ms.inputs[1]); nt.links.new(last, ms.inputs[2]); ms.inputs[0].default_value = {'fence': .2, 'pane': .12, 'drift': 0.}.get(m, 1.)
        if m == 'leaves': ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = image('leaves'); uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'uv'; nt.links.new(uvn.outputs[0], ti.inputs[0]); gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .4; nt.links.new(ti.outputs[1], gt.inputs[0]); nt.links.new(gt.outputs[0], ms.inputs[0]); nt.links.new(ti.outputs[0], df.inputs[0])
        last = ms.outputs[0]
    nt.links.new(last, out.inputs[0]); bk = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = bk; me.materials.append(mt); o = bpy.data.objects.new(m, me); sc.collection.objects.link(o); OBJ[m] = (o, bk)
def bake(names, size, spp, which, target='IMAGE_TEXTURES'):
    im = bpy.data.images.new('b', size, size, float_buffer=True) if target == 'IMAGE_TEXTURES' else None; sc.cycles.samples = spp
    bg.inputs[0].default_value = (*(SKY if which != 'sun' else (0, 0, 0)), 1); sl.energy = SUN_E.max(); r = sc.render.bake; r.use_pass_color = False; r.use_pass_direct = True; r.use_pass_indirect = which != 'sun'; r.use_clear = False; r.margin = 1; r.target = target
    for m in names:
        o, bk = OBJ[m]; bk.image = im; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers['lm'].active = True; o.data.uv_layers['lm'].active_render = False
        if target != 'IMAGE_TEXTURES': o.data.color_attributes.active_color = o.data.color_attributes['Shade']
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT'} | (set() if which == 'sun' else {'INDIRECT'}), use_clear=False, margin=1, uv_layer='lm')
    return np.array(im.pixels[:], np.float32).reshape(size, size, 4)[::-1, :, :3] if im else None
def smooth(a, mask, n):
    for _ in range(n):
        s, w = np.zeros_like(a), np.zeros(mask.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1): k = 2 - abs(dx) if dy == 0 else (2 - abs(dx)) * .5; mm = np.roll(mask, (dy, dx), (0, 1)); s += np.roll(a, (dy, dx), (0, 1)) * (mm * k)[..., None]; w += mm * k
        a = np.where(mask[..., None] > 0, s / np.maximum(w, 1e-6)[..., None], a)
    return a
up2 = lambda a: np.repeat(np.repeat(a, 2, 0), 2, 1)
def half(a): return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
import time; T0 = time.time()
GS = 1024 if PHONE else 2048
def lm(n, F): Image.fromarray((np.clip(F / LMAX, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)).save(f'{TEX}/{n}_{TAG}.png')
# the ground (court, paving, path, beach): over its open light, seen from straight above
g_names = ['sand', 'paving', 'path', 'court']; big = lambda a, n: np.dstack([np.asarray(Image.fromarray(a[..., k]).resize((n, n), Image.BICUBIC)) for k in range(3)])
if '--set-only' in sys.argv: pass   # the ground was lit in a run of its own (--ground-only): two short jobs in place of one long one
elif PHONE and os.path.exists(f'{TEX}/lm_ground_desk.png'): Image.open(f'{TEX}/lm_ground_desk.png').resize((GS, GS), Image.LANCZOS).save(f'{TEX}/lm_ground_{TAG}.png')   # the same ground under the same sun
else:
    sun_ = bake(g_names, GS, 3, 'sun'); allh = bake(g_names, GS // 4, 40, 'all'); rest = np.clip(allh - half(half(sun_)), 0, 9); rest = smooth(rest, np.ones(rest.shape[:2], np.float32), 2); sun_ = smooth(sun_, np.ones(sun_.shape[:2], np.float32), 1)
    rest = big(rest, GS); open_ = SUN_E * SUN[1] / math.pi + SKY; F = (sun_ + rest) / open_; yy, xx = np.mgrid[0:GS, 0:GS] / GS; ed = np.clip(np.minimum.reduce([xx, yy, 1 - xx, 1 - yy]) / .05, 0, 1)[..., None]; F = F * ed + np.array([1, 1, 1.]) * (1 - ed); print('ground lit', round(time.time() - T0), 's, mean', F.mean((0, 1)), flush=True); lm('lm_ground', F)
if '--ground-only' in sys.argv: sys.exit(0)
# the set
names = [m for m in OBJ if any(q for q in B[m].Q)]; sun_ = bake(names, LS, 4, 'sun'); allh = bake(names, LS // 2, 16, 'all'); rest = up2(np.clip(allh - half(sun_), 0, 9)); NL = np.full((LS, LS), -1., np.float32); lookup = {}
for m, i, x, y, a, b in at: NL[y:y + b, x:x + a] = max(0., float(B[m].N[i][0] @ SUN))
mask = (NL >= 0).astype(np.float32); rest = smooth(rest, mask, 5); sun_ = smooth(sun_, mask, 1); F = np.where(mask[..., None] > 0, (sun_ + rest) / (SUN_E * np.maximum(NL, 0)[..., None] / math.pi + SKY), .5); F[:5] = 1.; lm('lm_set', F); print('set lit', round(time.time() - T0), 's, mean', F[mask > 0].mean(0), flush=True)
# round things and leaves: the same share at each corner, into the vertex colour
vn = [m for m in OBJ if (m not in GROUND) and any(q is None for q in B[m].Q) and m not in ('fence', 'pane', 'bulb', 'leaves')]; bake(vn, 0, 24, 'all', 'VERTEX_COLORS')
for m in vn:
    d = D[m]; a = np.zeros(len(d['P']) * 4, np.float32); OBJ[m][0].data.color_attributes['Shade'].data.foreach_get('color', a); s = a.reshape(-1, 4)[:, :3]; nl = np.maximum(0, d['N'] @ SUN); 
    f = np.clip(s / (SUN_E * nl[:, None] / math.pi + SKY), .25 if m == 'wood' else .06, 1.4); only = d['L'][:, 0] < 0; d['C'][only] *= f[only]; print('  shade', m, f[only].mean(0).round(2))
# leaves are see-through at their corners, where a bake looks: theirs is worked out, bright and warm toward the sun, dim inside and below
d = D['leaves']; f = np.clip(.40 + .62 * np.maximum(0, d['N'] @ SUN) + .12 * d['N'][:, 1], .3, 1.15)[:, None]; d['C'] *= f * (np.array([.9, .96, 1.08]) * (1.15 - f) + np.array([1.12, 1.02, .78]) * (f - .15))
print('lit in', round(time.time() - T0), 's')
for m in D: D[m]['L'] = np.where(D[m]['L'] < 0, 2.5 / LS, D[m]['L'])

# ── one GLB of plain floats; encode.mjs packs it (Draco) ───────────────────────────────────────────────────────────────────────────
js = dict(asset=dict(version='2.0', generator='fel showcase court'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[]); blob = b''
def acc(a, typ, ct, norm=False, tgt=34962, box_=False):
    global blob
    blob += b'\0' * (-len(blob) % 4); js['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=tgt)); blob += a.tobytes(); d = dict(bufferView=len(js['bufferViews']) - 1, componentType=ct, count=len(a), type=typ, **({'normalized': True} if norm else {}))
    if box_: d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    js['accessors'].append(d); return len(js['accessors']) - 1
for m, d in D.items():
    f4 = np.float32; P = np.stack([-d['P'][:, 0], d['P'][:, 1], d['P'][:, 2]], 1).astype(f4); N_ = np.stack([-d['N'][:, 0], d['N'][:, 1], d['N'][:, 2]], 1).astype(f4); C = np.concatenate([np.clip(d['C'] / 2, 0, 1), np.ones((len(P), 1))], 1)
    at_ = dict(POSITION=acc(P, 'VEC3', 5126, box_=True), NORMAL=acc(N_, 'VEC3', 5126), TEXCOORD_0=acc(d['U'].astype(f4), 'VEC2', 5126), TEXCOORD_1=acc(np.clip(d['L'], 0, 1).astype(f4), 'VEC2', 5126), COLOR_0=acc(np.round(C * 255).astype(np.uint8), 'VEC4', 5121, True)); I = d['I'].astype(np.uint32)
    js['materials'].append(dict(name=m)); js['meshes'].append(dict(name=m, primitives=[dict(attributes=at_, indices=acc(I, 'SCALAR', 5125, tgt=34963), material=len(js['materials']) - 1)])); js['nodes'].append(dict(name=m, mesh=len(js['meshes']) - 1)); js['scenes'][0]['nodes'].append(len(js['nodes']) - 1)
js['buffers'] = [dict(byteLength=len(blob))]; s = json.dumps(js, separators=(',', ':')).encode(); s += b' ' * (-len(s) % 4); blob += b'\0' * (-len(blob) % 4)
open(f'{OUT}/court_{TAG}.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(s) + 8 + len(blob)) + struct.pack('<II', len(s), 0x4E4F534A) + s + struct.pack('<II', len(blob), 0x004E4942) + blob); print(f'court_{TAG}.glb', round(os.path.getsize(f'{OUT}/court_{TAG}.glb') / 1e6, 2), 'MB'); print('sun', SUN.tolist(), 'ground', GR, 'white', LMAX)
# a picture of it, straight from Cycles, to check the build without the game
if '--shot' in sys.argv:
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; bg.inputs[0].default_value = (*SKY, 1); sc.render.resolution_x, sc.render.resolution_y = 960, 540; sc.cycles.samples = 12; sc.cycles.use_denoising = True
    for n, (e, t, fv) in dict(play=((5.9, 6.8, 12.7), (0, 1, 3.2), .8), low=((3.6, .75, 4.6), (-.7, 1.75, -1.6), .95), wide=((-9.5, 4.6, 15.5), (1.2, .9, 1.5), .95), shops=((2, 2, -6), (-3, 2, -15), 1.)).items():
        P = lambda v: Vector((-v[0], -v[2], v[1])); co.location = P(e); co.rotation_euler = (P(t) - P(e)).to_track_quat('-Z', 'Y').to_euler(); cam.sensor_fit = 'VERTICAL'; cam.angle = fv; sc.render.filepath = f'{TEX}/shot_{n}.png'; bpy.ops.render.render(write_still=True)
