# stuff.py: what the storm's bodies are made of. For each stuff, `relief` is how far the surface sinks (metres) at a point and `paint` its colour,
# roughness, metal and glow there. Both read the point in the body's rest pose, so the high sculpt, the baked maps and the previews agree.
import numpy as np
from numba import njit, prange
from sdf import _h, noise, fbm, cell, sstep, part_d, smin
STONE, SLAB, IRON, WATER, BALL, EYE, GRAVEL, RIM, BOARD, LEAF, FENCED, FLOWER, CANVAS, RUBBER, ENAMEL, LACE, NYLON, GLASS, PUPIL = range(19)
KIND = {'stone': STONE, 'slab': SLAB, 'iron': IRON, 'water': WATER, 'ember': BALL, 'eye': EYE, 'dark': GRAVEL, 'rim': RIM, 'board': BOARD, 'leaf': LEAF, 'fenced': FENCED, 'flower': FLOWER, 'canvas': CANVAS, 'rubber': RUBBER, 'enamel': ENAMEL, 'lace': LACE, 'nylon': NYLON, 'glass': GLASS, 'pupil': PUPIL}

@njit(fastmath=True)
def cracks(x, y, z, s):
    """0..1 in a crack. Long and few: a warped cellular edge, opened only where a slow noise lets it."""
    w = .085; f = 2.6; a = x + w * noise(x * 4, y * 4, z * 4, s + 60) + .016 * noise(x * 19, y * 19, z * 19, s + 63); b = y + w * noise(x * 4 + 5, y * 4, z * 4, s + 61) + .016 * noise(x * 19 + 5, y * 19, z * 19, s + 64); c = z + w * noise(x * 4, y * 4 + 5, z * 4, s + 62)
    p, q, _ = cell(a * f, b * f, c * f, s + 40); return (1 - sstep(.0, .05, q - p)) * sstep(-.12, .22, noise(x * 1.6, y * 1.6, z * 1.6, s + 70))
@njit(fastmath=True)
def hewn(x, y, z, s):
    """Flat tilted faces a hand wide, as if knocked off with a hammer, a step where two meet."""
    x += .05 * noise(x * 6, y * 6, z * 6, s + 1); y += .05 * noise(x * 6 + 4, y * 6, z * 6, s + 1); i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); a = 9.; b = 9.; o = 0.
    for p in range(i - 1, i + 2):
        for q in range(j - 1, j + 2):
            for r in range(k - 1, k + 2):
                h = _h(p, q, r, s); dx = x - p - (h & 1023) / 1023; dy = y - q - ((h >> 10) & 1023) / 1023; dz = z - r - ((h >> 20) & 1023) / 1023; d = dx * dx + dy * dy + dz * dz
                if d < a: b = a; a = d; g = _h(p + 7, q - 3, r + 5, s); o = dx * ((g & 255) / 127.5 - 1) + dy * (((g >> 8) & 255) / 127.5 - 1) + dz * (((g >> 16) & 255) / 127.5 - 1)
                elif d < b: b = d
    return o * sstep(.0, .10, np.sqrt(b) - np.sqrt(a))
@njit(fastmath=True)
def wire(u, v, w, s):
    """Chain-link sunk in a stone, wrapped round its own y: how much of a wire is here (0..1)."""
    c = .105; t = np.arctan2(u, w) * .27 / c; h = v / c; a = t + h + .10 * noise(u * 5, v * 5, w * 5, s); b = t - h + .10 * noise(u * 5 + 9, v * 5, w * 5, s)
    a = abs(a - np.floor(a) - .5); b = abs(b - np.floor(b) - .5); d = min(a, b) * c * .707; return (1 - sstep(.0055, .0105, d)) * sstep(-.16, .02, noise(u * 3.1, v * 3.1, w * 3.1, s + 50) + .20 - abs(v) * .5)
@njit(inline='always')
def framed(u, v):
    """Distance to the painted square on the board (its own plane, metres). It was painted by hand: it leans."""
    q = u * .9976 - v * .0698 + .035; t = u * .0698 + v * .9976 + .02; a = abs(q) - .50 - .05 * t; b = abs(t) - .285; return max(a, b) if a < 0 or b < 0 else np.sqrt(a * a + b * b)
@njit(fastmath=True)
def flake(x, y, z, s):
    """1 where the old paint has come away."""
    n = fbm(x * 7, y * 7, z * 7, s + 80, 4); return sstep(.17, .21, n + .10 * noise(x * 40, y * 40, z * 40, s + 81))
@njit(fastmath=True)
def layers(x, y, z, s):
    """How many skins of the board have broken away here: 0, 1, 2 (each about 9 mm)."""
    n = fbm(x * 3.1, y * 3.1, z * 3.1, s + 95, 4); return sstep(.16, .175, n) + sstep(.28, .295, n)
@njit(fastmath=True)
def chip(x, y, z, s): return sstep(.12, .15, fbm(x * 4.2, y * 4.2, z * 4.2, s + 33, 4))
@njit(fastmath=True)
def rust(x, y, z, s): return sstep(-.08, .12, fbm(x * 9, y * 9, z * 9, s + 90, 4))
@njit(fastmath=True)
def brink(R, T, x, y, z):
    """How near an edge of its cut stone a point is: 0 out on a broad face, 1 where two faces meet. The big faces rest; the breakage lives on the edges."""
    near = 9.; e = .55
    for i in range(len(R)):
        r = R[i]
        if r[0] != 5 or r[1] != 0: continue
        a, b, c = x - r[3], y - r[4], z - r[5]; p = r[6] * a + r[7] * b + r[8] * c; q = r[9] * a + r[10] * b + r[11] * c; t = r[12] * a + r[13] * b + r[14] * c; t1 = -9.; t2 = -9.
        for j in range(int(r[19]), int(r[19]) + int(r[20])):
            d = T[j, 0] * p + T[j, 1] * q + T[j, 2] * t - T[j, 3]
            if d > t1: t2 = t1; t1 = d
            elif d > t2: t2 = d
        if abs(t1) < near: near = abs(t1); wd = .075 * min(1., min(r[15], r[16]) / .26); e = 1 - sstep(wd * .16, wd, t1 - t2)
    return e
@njit(fastmath=True)
def relief(k, x, y, z, u, v, w, s, br):
    """br how near an edge it is (`brink`); k the stuff; x y z the body's space; u v w the part's own (its first form's axes); s its seed."""
    if k == STONE or k == GRAVEL or k == FENCED:
        g = 1.7 if k == GRAVEL else 1.0; q = .16 + .84 * br if k != GRAVEL else 1.
        d = .009 * g * fbm(x * 2.6, y * 2.6, z * 2.6, s, 2) + .020 * (.35 + .65 * br) * hewn(x * 3.9, y * 3.9, z * 3.9, s + 2) + .008 * q * hewn(x * 13, y * 13, z * 13, s + 4)
        h = (v + .28 * u + .17 * w) * 11 + 1.1 * noise(x * 2.2, y * 2.2, z * 2.2, s + 9); f = h - np.floor(h); d += .007 * q * sstep(.0, .75, f) * (1 - sstep(.88, 1., f)) * sstep(-.35, .3, noise(x * 1.9, y * 1.9, z * 1.9, s + 8))      # beds
        a, b, _ = cell(x * 7.5, y * 7.5, z * 7.5, s + 20); m = sstep(.05, .4, noise(x * 2.7, y * 2.7, z * 2.7, s + 21)); d += .017 * q * max(.42 - a, 0.) * m * 1.6      # knocks
        d += .026 * (.12 + .88 * br) * cracks(x, y, z, s)      # a crack starts at an edge and dies out on the face
        a, b, _ = cell(x * 34, y * 34, z * 34, s + 30); d += .0034 * q * (1 - sstep(.12, .34, a)) * sstep(-.1, .35, noise(x * 5, y * 5, z * 5, s + 31))      # pits
        d += .0010 * (.4 + .6 * br) * noise(x * 70, y * 70, z * 70, s + 33) + .0006 * noise(x * 160, y * 160, z * 160, s + 34)
        if k == FENCED: d -= .011 * wire(u, v, w, s)
        return d
    if k == SLAB:                       # poured court: flat on its painted face (+w or -w), stones in the broken edge
        top = sstep(.045, .062, abs(w)); d = .006 * fbm(x * 3, y * 3, z * 3, s, 2)
        a, b, _ = cell(x * 22, y * 22, z * 22, s + 20); d += (1 - top) * (.006 * a + .016 * noise(x * 7, y * 7, z * 7, s) + .008 * hewn(x * 9, y * 9, z * 9, s + 6)); d += .016 * cracks(x * .62, y * .62, z * .62, s + 5)
        d += top * .0016 * flake(x, y, z, s); a, b, _ = cell(x * 95, y * 95, z * 95, s + 30); return d + top * .0016 * a + .0006 * noise(x * 170, y * 170, z * 170, s)
    if k == BOARD:
        d = .006 * fbm(x * 3.6, y * 3.6, z * 3.6, s, 3) + (.004 if w > .02 else .012) * hewn(x * 6, y * 6, z * 6, s + 2); d += .022 * cracks(x * .55, y * .55, z * .55, s)
        if w > .02: d += .009 * layers(x, y, z, s) - .004 * (1 - sstep(.0, .008, abs(framed(u, v)) - .026)) * (1 - .85 * sstep(.10, .17, fbm(x * 9, y * 9, z * 9, s + 85, 3)))
        a, b, _ = cell(x * 30, y * 30, z * 30, s + 30); d += .0038 * (1 - sstep(.12, .36, a)) * sstep(-.05, .4, noise(x * 5, y * 5, z * 5, s + 31)); a, b, _ = cell(x * 8, y * 8, z * 8, s + 20); d += .018 * max(.36 - a, 0.) * sstep(.1, .45, noise(x * 2.7, y * 2.7, z * 2.7, s + 21))
        return d + .0014 * noise(x * 70, y * 70, z * 70, s + 33) + .0008 * noise(x * 160, y * 160, z * 160, s + 34)
    if k == IRON or k == RIM:
        r = rust(x, y, z, s); a, b, _ = cell(x * 40, y * 40, z * 40, s); return .0022 * r + .0022 * (1 - sstep(.15, .4, a)) * r + .0007 * noise(x * 120, y * 120, z * 120, s)
    if k == BALL: return .006 * seam(u, v, w)
    if k == CANVAS:                     # soaked cloth: soft folds, a coarse weave, a frayed place now and then
        f = noise(x * 2.3 + 1.7 * y, y * 4.4 - x, z * 2.3, s); d = .030 * (1 - abs(f)) ** 3 + .012 * fbm(x * 5, y * 5, z * 5, s + 2, 3)
        q = np.sin((x + z) * 150) * np.sin((y * 1. + .4 * z - .4 * x) * 150); return d + .0016 * q + .003 * max(noise(x * 14, y * 14, z * 14, s + 5), 0.)
    if k == NYLON: return .004 * noise(x * 7, y * 7, z * 7, s) + .0016 * np.sin(x * 120) * np.sin(z * 120) + .004 * (1 - sstep(.0, .02, abs(noise(x * 1.6, y * 1.6, z * 1.6, s + 3))))      # thin wet cloth: a crease, a weave
    if k == GLASS: return .010 * (.5 + .5 * np.cos(np.arctan2(u, w) * 34)) * sstep(.10, .3, np.sqrt(u * u + w * w)) + .004 * noise(x * 3, y * 3, z * 3, s)
    if k == LACE: return .0035 * np.sin((x + y) * 95) * np.sin((y - x + z) * 95) + .003 * noise(x * 20, y * 20, z * 20, s)
    if k == RUBBER: return .010 * fbm(x * 4, y * 4, z * 4, s, 3) + .012 * sstep(.25, .5, noise(x * 9, y * 9, z * 9, s + 3)) + .0012 * noise(x * 90, y * 90, z * 90, s)
    if k == ENAMEL: q = chip(x, y, z, s); return .009 * q + .010 * max(noise(x * 2.6, y * 2.6, z * 2.6, s + 7), 0.) + .002 * q * noise(x * 60, y * 60, z * 60, s)
    return 0.0
@njit(fastmath=True)
def seam(u, v, w):
    n = np.sqrt(u * u + v * v + w * w) + 1e-9; a, b, d = u / n, v / n, w / n; se = min(abs(a), abs(b), abs(np.sqrt(d * d + (abs(a) - 1.02) ** 2) - .74)); return 1 - sstep(.030, .055, se)
@njit(inline='always')
def mix3(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)

@njit(fastmath=True)
def paint(k, x, y, z, u, v, w, s, nx, ny, nz, cave, edge, tint, hot, o):
    """Into o: linear r g b, roughness, metal, glow r g b. cave 0..1 how sunk, edge 0..1 how worn proud, hot the ember's light here (0..1)."""
    grain = noise(x * 28, y * 28, z * 28, s + 3); slow = noise(x * 2.1, y * 2.1, z * 2.1, s + 4); streak = noise(x * 3.4, y * .55, z * 3.4, 77) + .28 * noise(x * 11, y * .9, z * 11, 78)
    c = (0., 0., 0.); r = .6; m = 0.; e = (0., 0., 0.); up = max(ny, 0.)
    if k == STONE or k == GRAVEL or k == BOARD or k == FENCED:
        c = mix3((.165, .200, .240), (.285, .320, .350), .5 + .5 * slow + .07 * grain)
        if tint < 0: c = (c[0] * .42, c[1] * .44, c[2] * .50)
        if tint > 0: c = mix3(c, (.31, .285, .25), tint)                    # some of them are old concrete, warmer
        if k == BOARD and w > .02: c = mix3(c, (.43, .44, .42), .72 * (1 - .5 * layers(x, y, z, s)))
        c = mix3(c, (.50, .54, .56), edge * .7); wet = sstep(-.15, .45, streak) * (1 - .4 * up); c = mix3(c, (c[0] * .5, c[1] * .54, c[2] * .6), wet * (.3 if k == BOARD else .6))
        c = mix3(c, (.030, .040, .055), min(cave * .95, 1.)); r = .62 - .34 * wet - .16 * up - .1 * edge + .1 * grain
        mo = sstep(.10, .34, fbm(x * 3.2, y * 3.2, z * 3.2, 55, 3) + .42 * up - .17 - .25 * edge) * (1 - .5 * wet) * (.35 if k == BOARD else 1.); c = mix3(c, mix3((.050, .105, .040), (.16, .25, .070), .5 + .5 * grain), mo * .8); r += .25 * mo
        if k == BOARD and w > .02:
            f = (1 - flake(x, y, z, s)) * (1 - min(layers(x, y, z, s), 1.)); q = (1 - sstep(.0, .008, abs(framed(u, v)) - .022)); f = 1 - .85 * sstep(.10, .17, fbm(x * 9, y * 9, z * 9, s + 85, 3)); c = mix3(c, (.90, .88, .80), q * f * (1 - .4 * cave)); r = r + (.42 - r) * q * f
            ru = max(sstep(.0, .45, noise(x * 13, y * .7, 0., 66) + .2) * sstep(-.12, -.34, v) * sstep(.42, .12, abs(u)), .7 * sstep(.25, .5, noise(x * 15, y * .6, 0., 67) + .1) * sstep(.30, .10, abs(v - .15))); c = mix3(c, (.26, .085, .03), ru * .8)
        if k == GRAVEL: c = (c[0] * .55, c[1] * .58, c[2] * .64)
        if k == FENCED: q = wire(u, v, w, s); c = mix3(c, mix3((.34, .37, .39), (.24, .085, .03), rust(x, y, z, s) * .8), q); m = .7 * q; r = r + (.36 - r) * q
    elif k == SLAB:
        top = sstep(.050, .058, abs(w)); c = mix3((.10, .105, .115), (.24, .235, .23), .5 + .5 * grain); a, b, h = cell(x * 22, y * 22, z * 22, s + 20); c = mix3(c, (.33, .31, .29), (1 - top) * (h & 255) / 255 * .6)
        f = 1 - flake(x, y, z, s); base = (.36, .055, .040) if tint < .6 else (.040, .270, .275); c = mix3(c, base, top * f * (.9 + .1 * grain))
        line = 1 - sstep(.0, .006, (abs(np.sqrt((x - .16) ** 2 + (y - .52) ** 2) - .92) if tint != .25 and tint != .8 else abs(u * .26 + v * .966 - .03) if tint == .8 else abs(np.sqrt((u + .62) ** 2 + (v + .60) ** 2) - .74)) - (.036 if tint != .8 and tint != .25 else .044)); c = mix3(c, (.80, .80, .73), top * f * line); r = .5 - .2 * sstep(-.1, .5, streak)
        c = mix3(c, (.03, .035, .045), min(cave * 1.1, 1.)); c = mix3(c, (.5, .5, .48), edge * .5)
        mo = sstep(.2, .5, fbm(x * 3.2, y * 3.2, z * 3.2, 55, 3) + .3 * up + .35 * cave - .2); c = mix3(c, (.075, .125, .055), mo * .75); r += .25 * mo
    elif k == IRON or k == RIM:
        q = rust(x, y, z, s); base = (.72, .155, .030) if k == RIM else (.075, .088, .100); c = mix3(base, mix3((.105, .040, .020), (.27, .095, .030), .5 + .5 * grain), q * (.62 if k == RIM else .85)); c = mix3(c, (.9, .42, .2) if k == RIM else (.3, .33, .36), edge * .5); c = mix3(c, (.03, .02, .02), cave * .8); r = .34 + .34 * q; m = .15 if k == RIM else .55 * (1 - .7 * q)
    elif k == BALL:                     # a ball, burning from inside
        n = np.sqrt(u * u + v * v + w * w) + 1e-9; a, b, d = u / n, v / n, w / n; se = seam(u, v, w); pe, _, _ = cell(a * 26, b * 26, d * 26, 3); t = .5 + .5 * noise(a * 2.4, b * 2.4, d * 2.4, 5)
        c = mix3((.62, .17, .025), (.02, .008, .005), se); e = mix3(mix3((1., .27, .035), (1., .62, .18), t), (.16, .02, .002), se * .93); e = (e[0] * (1 - .28 * pe), e[1] * (1 - .36 * pe), e[2] * (1 - .4 * pe)); r = .5
    elif k == EYE:
        q = min(np.sqrt((u / .125) ** 2 + ((v + .01) / .14) ** 2), 1.); th = np.arctan2(v + .01, u); q2 = np.sqrt(((u - .012) / .125) ** 2 + ((v + .004) / .14) ** 2); fil = noise(np.cos(th) * 5, np.sin(th) * 5, q * 1.5, 91) * sstep(.25, .6, q) * (1 - sstep(.8, 1., q))
        e = mix3((1., .80, .42), (.98, .42, .075), sstep(.10, .52, q2)); e = mix3(e, (.30, .070, .012), sstep(.55, .97, q)); e = (e[0] * (1 + .30 * fil), e[1] * (1 + .45 * fil), e[2] * (1 + .4 * fil)); ho = 1 - sstep(.05, .13, np.sqrt((u + .040) ** 2 + (v - .050) ** 2) * 2.4); e = mix3(e, (1., .97, .86), ho * .9)      # a lamp behind old glass: a hot heart, a burnt rim, one glint
        c = (e[0] * .5, e[1] * .5, e[2] * .5); r = .16
    elif k == CANVAS or k == LACE or k == NYLON:                   # tint: 0 teal, 1 cream, 2 the court's red, 3 slate, 4 near black
        t = int(tint + .5) if k != LACE else 1; base = (.045, .235, .245) if t == 0 else (.62, .57, .45) if t == 1 else (.36, .060, .045) if t == 2 else (.150, .195, .250) if t == 3 else (.030, .034, .042)
        fade = .5 + .5 * slow; c = mix3((base[0] * .62, base[1] * .66, base[2] * .72), base, fade * .8 + .2 * (.5 + .5 * grain)); c = mix3(c, (min(base[0] * 1.7 + .05, .8), min(base[1] * 1.6 + .05, .78), min(base[2] * 1.6 + .05, .7)), edge * .55)
        c = mix3(c, (c[0] * .30, c[1] * .32, c[2] * .36), min(cave * .9, 1.)); mud = sstep(.1, .5, fbm(x * 3, y * 3, z * 3, 44, 3) + .25 - .5 * y) if t < 2 else 0.; c = mix3(c, (.075, .060, .045), mud * .6); r = .72 - .22 * sstep(-.1, .5, streak)
        if t == 0 and x > 0:            # somebody drew a sun on it once
            a = z + .33; b = y - .80; q = np.sqrt(a * a + b * b); an = np.arctan2(b, a); ink = 1 - sstep(.012, .020, abs(q - .085)); sp = an * 8 / (2 * np.pi); sp = abs(sp - np.floor(sp) - .5) * 2 * np.pi / 8 * q
            if q > .115 and q < .185 + .02 * np.sin(an * 3): ink = max(ink, 1 - sstep(.010, .018, sp))
            c = mix3(c, (.80, .70, .40), ink * .85)
    elif k == RUBBER:
        c = mix3((.42, .35, .23), (.60, .54, .40), .5 + .4 * slow + .2 * grain) if tint < .5 else mix3((.030, .032, .036), (.060, .064, .070), .5 + .5 * grain); c = mix3(c, (.055, .050, .045), min(cave * 1.1, 1.)); c = mix3(c, (.10, .085, .065), .55 * sstep(.0, .4, noise(x * 5, y * 5, z * 5, s + 9))); r = .46
    elif k == ENAMEL:                   # an old lamp's skin: tint 0 street green, 1 cream (its inside)
        q = chip(x, y, z, s); base = (.050, .150, .135) if tint < .5 else (.60, .56, .46); c = mix3((base[0] * .75, base[1] * .75, base[2] * .78), base, .5 + .5 * slow); c = mix3(c, mix3((.10, .038, .018), (.25, .088, .028), .5 + .5 * grain), q); c = mix3(c, (min(base[0] + .25, 1.), min(base[1] + .27, 1.), min(base[2] + .26, 1.)), edge * .5 * (1 - q)); run = sstep(.15, .5, noise(x * 9, y * .8, z * 9, 61)) * .35; c = mix3(c, (.16, .062, .026), run); c = mix3(c, (.03, .03, .03), cave * .7); r = .22 + .45 * q; m = .1
    elif k == GLASS:                    # old lamp glass, ribbed, lit from inside: hot at the middle, honey at the edge, soot along the top
        n = np.sqrt((u / .62) ** 2 + (w / .70) ** 2); ribs = .5 + .5 * np.cos(np.arctan2(u, w) * 34); f = noise(x * 3, y * 3, z * 3, s); hot2 = 1 - sstep(.0, .95, n); e = mix3((.80, .30, .045), (1., .70, .28), hot2 * .8 + .2 * f); e = (e[0] * (.72 + .28 * ribs), e[1] * (.66 + .34 * ribs), e[2] * (.6 + .4 * ribs)); so = sstep(-.05, .30, v + .12 * f); e = mix3(e, (.16, .035, .005), so * .8)
        c = (.35, .20, .08); r = .14
    elif k == PUPIL: c = (.018, .014, .012); r = .12; gl = 1 - sstep(.012, .030, np.sqrt((u + .03) ** 2 + (v - .07) ** 2)); e = (gl * .9, gl * .8, gl * .6)
    elif k == LEAF: c = mix3((.06, .16, .035), (.20, .34, .07), .5 + .5 * grain + .2 * up); r = .55
    elif k == FLOWER: c = mix3((.85, .48, .02), (.95, .70, .08), .5 + .5 * grain); r = .6; e = (c[0] * .10, c[1] * .10, 0.)
    if hot > 0 and k != BALL and k != EYE and k != GLASS and k != PUPIL: h = hot * (1 - .7 * cave); e = (e[0] + 1.6 * h * (c[0] * .8 + .02), e[1] + .62 * h * (c[1] * .8 + .02), e[2] + .13 * h * (c[2] * .8 + .02))
    o[0], o[1], o[2] = c; o[3] = min(max(r, .06), 1.); o[4] = m; o[5], o[6], o[7] = e

# ── a part's full surface: its forms and its relief ───────────────────────────────────────────────────────
@njit(inline='always')
def own(R, x, y, z): r = R[0]; a, b, c = x - r[3], y - r[4], z - r[5]; return r[6] * a + r[7] * b + r[8] * c, r[9] * a + r[10] * b + r[11] * c, r[12] * a + r[13] * b + r[14] * c
@njit(fastmath=True)
def full(R, T, k, s, x, y, z):
    d = part_d(R, T, x, y, z)
    if abs(d) > .12: return d
    u, v, w = own(R, x, y, z); return d + relief(k, x, y, z, u, v, w, s, brink(R, T, x, y, z) if k == STONE or k == FENCED else 1.)
@njit(parallel=True, fastmath=True)
def full_grid(R, T, k, s, lo, h, n):
    G = np.empty((n[0], n[1], n[2]), np.float32)
    for i in prange(n[0]):
        for j in range(n[1]):
            for q in range(n[2]): G[i, j, q] = full(R, T, k, s, lo[0] + i * h, lo[1] + j * h, lo[2] + q * h)
    return G
@njit(fastmath=True)
def grad(R, T, k, s, x, y, z, e):
    a = full(R, T, k, s, x + e, y - e, z - e); b = full(R, T, k, s, x - e, y - e, z + e); c = full(R, T, k, s, x - e, y + e, z - e); d = full(R, T, k, s, x + e, y + e, z + e)
    gx = a - b - c + d; gy = -a - b + c + d; gz = -a + b - c + d; q = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-12; return gx / q, gy / q, gz / q
@njit(fastmath=True)
def scene_d(Rs, Ts, ro, to, box, x, y, z, skip):
    """Nearest surface of the whole body at rest (the plain forms), leaving out part `skip`."""
    d = 2.0
    for i in range(len(ro) - 1):
        if i == skip: continue
        far = np.sqrt((x - box[i, 0]) ** 2 + (y - box[i, 1]) ** 2 + (z - box[i, 2]) ** 2) - box[i, 3]
        if far > d: continue
        d = min(d, part_d(Rs[ro[i]:ro[i + 1]], Ts[to[i]:to[i + 1]], x, y, z))
    return d
@njit(parallel=True, fastmath=True)
def shade(P, N, who, kinds, seeds, tints, Rs, Ts, ro, to, box, ember, eyes):
    """For surface points: the painted values (8) and the sky's reach (occlusion)."""
    n = len(P); O = np.zeros((n, 8)); A = np.ones(n)
    dirs = np.array([[0, 0, 1.], [.8, 0, .6], [-.4, .69, .6], [-.4, -.69, .6], [.3, .5, .81], [.3, -.5, .81], [-.58, 0, .81]])
    for i in prange(n):
        q = who[i]; R = Rs[ro[q]:ro[q + 1]]; T = Ts[to[q]:to[q + 1]]; k = kinds[q]; s = seeds[q]; x, y, z = P[i]; nx, ny, nz = N[i]
        # how sunk and how proud: the same surface read a little out and a little in along the normal
        # (`form`: the cut shapes alone, read wide; `skin`: the relief on them, read close, at a third of the say, or the stone turns to salt and pepper)
        o0 = part_d(R, T, x, y, z); g1 = 1 - (part_d(R, T, x + nx * .03, y + ny * .03, z + nz * .03) - o0) / .03; g2 = 1 + (part_d(R, T, x - nx * .03, y - ny * .03, z - nz * .03) - o0) / .03
        c1 = 1 - full(R, T, k, s, x + nx * .014, y + ny * .014, z + nz * .014) / .014; e1 = 1 + full(R, T, k, s, x - nx * .014, y - ny * .014, z - nz * .014) / .014
        cave = min(max(g1 * 1.3 + c1 * .38 - .16, 0.), 1.); edge = min(max(g2 * 1.6 + e1 * .20 - .24, 0.), 1.)
        # the sky's reach: seven directions, four steps, over the whole body
        ax, ay, az = (0., 1., 0.) if abs(ny) < .9 else (1., 0., 0.); tx, ty, tz = ay * nz - az * ny, az * nx - ax * nz, ax * ny - ay * nx; l = np.sqrt(tx * tx + ty * ty + tz * tz); tx /= l; ty /= l; tz /= l; bx, by, bz = ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx; occ = 0.
        for q2 in range(7):
            a, b, c = dirs[q2]; dx, dy, dz = a * tx + b * bx + c * nx, a * ty + b * by + c * ny, a * tz + b * bz + c * nz; v = 1.
            for st in (.03, .08, .18, .38):
                h = min(scene_d(Rs, Ts, ro, to, box, x + dx * st, y + dy * st, z + dz * st, q), full(R, T, k, s, x + dx * st, y + dy * st, z + dz * st)); g = y + dy * st; h = min(h, max(g, 0.)); v = min(v, max(h, 0.) / (st * .62) + .02)
            occ += min(v, 1.)
        A[i] = occ / 7; hot = 0.
        if ember[3] > 0:
            a, b, c = ember[0] - x, ember[1] - y, ember[2] - z; l = np.sqrt(a * a + b * b + c * c); f = max((a * nx + b * ny + c * nz) / l * .85 + .15, 0.); hot = f * min(ember[3] ** 2 / (l * l + .02), 1.) * 1.25 * (1 - sstep(.35, 1.05, l))
        for j in range(len(eyes)):        # what the eyes throw on the board round them
            a, b, c = eyes[j, 0] - x, eyes[j, 1] - y, eyes[j, 2] - z; l = np.sqrt(a * a + b * b + c * c)
            if l < .6: hot += .62 * np.exp(-max(l - .15, 0.) / .085) * (.45 + .55 * max((a * nx + b * ny + c * nz) / max(l, 1e-6), 0.))
        u, v, w = own(R, x, y, z); paint(k, x, y, z, u, v, w, s, nx, ny, nz, cave, edge, tints[q], hot, O[i])
        if k == STONE or k == GRAVEL or k == FENCED or k == SLAB:      # the gaps between the stones go dark, so the front ones stand out from far off
            gap = .38 + .62 * sstep(.10, .60, A[i]); O[i, 0] *= gap; O[i, 1] *= gap; O[i, 2] *= gap
    return O, A
def packed(parts):
    Rs = []; Ts = []; ro = [0]; to = [0]; box = []
    for p in parts:
        R, T = p.arr(); Rs.append(R); Ts.append(T); ro.append(ro[-1] + len(R)); to.append(to[-1] + len(T)); a, b = p.bounds(); box.append([*(a + b) / 2, np.linalg.norm(b - a) / 2])
    return np.vstack(Rs), np.vstack(Ts), np.array(ro), np.array(to), np.array(box)
def seed_of(p): return int(p.R[0][21]) or 1
def high(p, h):
    """The part at full relief, as quads."""
    from sdf import grid, nets
    R, T = p.arr(); lo, hi = p.bounds(); lo = lo - 2 * h; H = h * 4; m = np.ceil((hi - lo) / H).astype(np.int64) + 3; G = grid(R, T, lo, H, m); near = np.argwhere(np.abs(G) < H * 2.4); a = lo + (near.min(0) - 1) * H; b = lo + (near.max(0) + 1) * H; n = np.ceil((b - a) / h).astype(np.int64) + 1
    V, F = nets(full_grid(R, T, KIND[p.mat], seed_of(p), a, h, n)); return np.array(V) * h + a, np.array(F)
@njit(parallel=True, fastmath=True)
def grads(P, who, kinds, seeds, Rs, Ts, ro, to, e):
    N = np.empty_like(P)
    for i in prange(len(P)): q = who[i]; N[i] = grad(Rs[ro[q]:ro[q + 1]], Ts[to[q]:to[q + 1]], kinds[q], seeds[q], P[i, 0], P[i, 1], P[i, 2], e)
    return N
