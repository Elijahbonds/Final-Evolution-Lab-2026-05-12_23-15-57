#!/usr/bin/env python3
"""lane/rich-look (docs/RICH-LOOK.md): every picture of the showcase court that is made here and not photographed.
   python3 textures.py <Poly Haven source dir (ph/)> <out dir>     needs numpy and Pillow
Writes PNGs; encode.mjs turns them into the KTX2 / JPG files that ship. Seeded: the same files every run."""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
SRC, OUT = sys.argv[1], sys.argv[2]; ONLY = set(sys.argv[3].split(',')) if len(sys.argv) > 3 else None
os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(1951)
F = '/usr/share/fonts/opentype/inter/'
def font(sz, f='InterDisplay-Black.otf'):
    for n in (F + f, F + 'Inter-ExtraBold.otf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
        if os.path.exists(n): return ImageFont.truetype(n, sz)
def src(n, size=None, tile=None):
    im = Image.open(f'{SRC}/tex/{n}.jpg').convert('RGB')
    if size: im = im.resize((size, size), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    return a if tile is None else np.tile(a, (tile[1], tile[0], 1))
def fit(a, w, h):
    t = np.tile(a, (h // a.shape[0] + 1, w // a.shape[1] + 1, 1)); return t[:h, :w]
def noise(h, w, cell, seed, octaves=4):
    """smooth value noise 0..1, wraps"""
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        c = max(2, cell / 2 ** o); gh, gw = max(2, round(h / c)), max(2, round(w / c)); g = r.random((gh, gw)).astype(np.float32)
        y = np.arange(h) * gh / h; x = np.arange(w) * gw / w; y0 = y.astype(int); x0 = x.astype(int); fy = (y - y0)[:, None]; fx = (x - x0)[None]
        fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx); y1 = (y0 + 1) % gh; x1 = (x0 + 1) % gw; y0 %= gh; x0 %= gw
        out += amp * ((g[np.ix_(y0, x0)] * (1 - fx) + g[np.ix_(y0, x1)] * fx) * (1 - fy) + (g[np.ix_(y1, x0)] * (1 - fx) + g[np.ix_(y1, x1)] * fx) * fy); tot += amp; amp *= .5
    return out / tot
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): t = t[..., None] if np.ndim(t) == 2 and np.ndim(a) == 3 or (np.ndim(t) == 2 and np.ndim(b) == 3) else t; return a * (1 - t) + b * t
def hexc(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def grey(a): return a @ np.array([.3, .59, .11], np.float32)
def save(n, a):
    a = np.clip(a, 0, 1); Image.fromarray((a * 255 + .5).astype(np.uint8)).save(f'{OUT}/{n}.png'); print(n, a.shape)
def normal(height, k):
    dx = np.roll(height, -1, 1) - np.roll(height, 1, 1); dy = np.roll(height, -1, 0) - np.roll(height, 1, 0)
    n = np.dstack([-dx * k, dy * k, np.ones_like(height)]); return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5   # OpenGL: green up
def blur(m, r): return np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
def want(n): return ONLY is None or n in ONLY

# ── the court: 16 x 26 m, painted acrylic over blacktop ───────────────────────────────────────────────────────────────────────────
if want('court'):
    W, H, WM, LM = 2048, 3072, 16.0, 26.0; px, pz = W / WM, H / LM; X = lambda m: W / 2 + m * px; Z = lambda m: H / 2 + m * pz
    def layer(draw, s=2):   # a mask drawn at twice the size
        im = Image.new('L', (W * s, H * s), 0); draw(ImageDraw.Draw(im), lambda m: X(m) * s, lambda m: Z(m) * s, s); return np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255
    HW, HL, IN = WM / 2, LM / 2, .15; KW, KD, RB = 4.9, 5.8, 1.575
    def key(d, x, z, s):
        for e in (-1, 1):
            zb = e * (HL - IN); a, b = sorted((z(zb), z(zb - e * KD))); d.rectangle([x(-KW / 2), a, x(KW / 2), b], fill=255)
    def lines(d, x, z, s, w=.052):
        lw = lambda: round(w * px * s)
        def ell(cz, r, a0=0, a1=360): d.arc([x(-r), z(cz - r), x(r), z(cz + r)], a0, a1, fill=255, width=lw())
        d.rectangle([x(-HW + IN), z(-HL + IN), x(HW - IN), z(HL - IN)], outline=255, width=lw())
        d.line([x(-HW + IN), z(0), x(HW - IN), z(0)], fill=255, width=lw()); ell(0, 1.8)
        for e in (-1, 1):
            zb = e * (HL - IN); zr = zb - e * RB; zf = zb - e * KD; a, b = sorted((z(zb), z(zf)))
            d.rectangle([x(-KW / 2), a, x(KW / 2), b], outline=255, width=lw()); ell(zf, 1.8); ell(zr, 1.25)
            Rr, CX = 6.75, HW - .9; th = math.acos(min(1, CX / Rr)); dz = math.sin(th) * Rr
            for c in (-CX, CX): d.line([x(c), z(zb), x(c), z(zr - e * dz)], fill=255, width=lw())
            t = math.degrees(th); ell(zr, Rr, *((t, 180 - t) if e < 0 else (180 + t, 360 - t)))
            for k, m in enumerate((1.75, 2.6, 3.45, 4.3)):   # the lane's hash marks
                for c in (-1, 1): d.line([x(c * KW / 2), z(zb - e * m), x(c * (KW / 2 + .22)), z(zb - e * m)], fill=255, width=lw())
    Mk, Ml = layer(key), layer(lines)
    asp = fit(src('asphalt_04_diff', 512), W, H); ag = grey(asp); ag = np.maximum((ag - ag.mean()) / (ag.std() + 1e-6), -.7)          # the stone in the tar, ~2 m a tile
    asp2 = fit(src('asphalt_02_diff', 640), W, H); a2 = grey(asp2); a2 = (a2 - a2.mean()) / a2.std()
    big, mid, fine = noise(H, W, 620, 1), noise(H, W, 150, 2, 5), noise(H, W, 26, 3, 3)
    zm = (np.arange(H) / pz - LM / 2)[:, None]; xm = (np.arange(W) / px - WM / 2)[None]
    # where feet go: under both rims, the elbows, the top of the arc, the middle
    foot = np.zeros((H, W), np.float32)
    for e in (-1, 1):
        zr = e * (HL - IN - RB)
        for cx, cz, r, k in ((0, zr - e * 1.0, 2.2, 1), (0, zr - e * 4.3, 1.7, .8), (0, zr - e * 6.9, 1.5, .75), (-4.9, zr - e * 4.8, 1.3, .55), (4.9, zr - e * 4.8, 1.3, .55), (-6.4, zr, 1.1, .4), (6.4, zr, 1.1, .4)):
            foot = np.maximum(foot, k * np.exp(-((xm - cx) ** 2 + (zm - cz) ** 2) / (r * r)))
    foot = np.maximum(foot, .2 * np.exp(-(xm ** 2 + zm ** 2) / 4)) * .8   # worn, but the court's colours stay readable
    base, base2, keyc, linec = hexc('#1f5f95'), hexc('#3a83b4'), hexc('#142f55'), hexc('#efe9dc')
    lap = .5 + .5 * np.sin(xm * 2 * np.pi / 1.05 + noise(H, W, 900, 9, 2) * 3)   # the roller's laps, a metre wide, down the court
    paint = mix(np.broadcast_to(base, (H, W, 3)), base2, np.clip((big - .32) * 1.5 + (mid - .5) * .55 + (lap - .5) * .1, 0, 1))
    paint = mix(paint, mix(np.broadcast_to(keyc, (H, W, 3)), hexc('#2b4c78'), np.clip(mid * 1.3 - .35, 0, 1)), Mk)
    # the sun at the middle: a faded mural, rings of warm paint inside the centre circle, and the words along the near sideline
    art = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(art); cx, cy = X(0), Z(0)
    for r, c in ((1.72, '#e8683f'), (1.38, '#f08a45'), (1.04, '#f6ad55'), (.7, '#fbd07a')): d.ellipse([cx - r * px, cy - r * pz, cx + r * px, cy + r * pz], fill=c)
    for k in range(5): y = cy + (.18 + k * .3) * pz; d.rectangle([cx - 1.8 * px, y, cx + 1.8 * px, y + (.05 + k * .03) * pz], fill='#1f5f95')
    # the round FEL badge in the middle of the sun (the owner, 2026-12-30), the right way up from the play camera; laid in mirrored, as the words are
    bs = 4; br = 1.16; bw, bh = round(2 * br * px), round(2 * br * pz); bd = Image.new('RGBA', (bw * bs, bw * bs), (0, 0, 0, 0)); q = ImageDraw.Draw(bd); c_ = bw * bs / 2
    for r, c in ((1, '#efe9dc'), (.93, '#142f55'), (.84, '#efe9dc'), (.805, '#142f55')): q.ellipse([c_ - r * c_, c_ - r * c_, c_ + r * c_, c_ + r * c_], fill=c)
    ft = font(round(c_ * .80)); q.text((c_, c_), 'FEL', font=ft, fill='#efe9dc', anchor='mm')
    bd = bd.transpose(Image.FLIP_LEFT_RIGHT).resize((bw, bh), Image.LANCZOS); badge = Image.new('L', (W, H), 0); badge.paste(bd.getchannel('A'), (round(cx - bw / 2), round(cy - bh / 2))); badge = np.asarray(badge, np.float32) / 255
    art.paste(bd, (round(cx - bw / 2), round(cy - bh / 2)), bd)
    art = np.asarray(art, np.float32) / 255; art[..., 3] *= (np.hypot(xm, zm) < 1.73); Ml = Ml * (1 - badge)   # the stripes end with the sun, the halfway line at the badge
    paint = mix(paint, art[..., :3], np.maximum(art[..., 3] * .86, badge * .97))
    # words between the arcs and the middle; the picture is the floor seen from below, so they are laid in mirrored
    wd = Image.new('L', (W, H), 0)
    for e, t in ((-1, 'VENICE BEACH'), (1, 'FEL COURTS')):
        f = font(round(1.02 * px)); im = Image.new('L', (int(f.getlength(t)) + 12, round(1.3 * px)), 0); ImageDraw.Draw(im).text((6, 0), t, font=f, fill=255); im = im.transpose(Image.FLIP_LEFT_RIGHT).resize((im.width, round(im.height * pz / px)))
        if e > 0: im = im.rotate(180)
        wd.paste(im, (int(cx - im.width / 2), int(Z(e * 3.05) - im.height / 2)))
    wd = np.asarray(wd, np.float32) / 255; Ml = np.maximum(Ml, wd * .8)
    height = np.clip(.5 + ag * .16 + a2 * .05, 0, 1)
    # what is left of the paint: the high stones lose it first
    keep = 1 - ss(.36, .78, foot * (.62 + mid * .7) + (height - .5) * .55 + (fine - .5) * .5 - .1)
    keep *= 1 - .5 * ss(.70, .82, mid * .6 + fine * .45) * ss(.45, .7, big)
    tar = np.clip(hexc('#4c5158') * (.86 + ag[..., None] * .16), 0, 1)
    col = mix(tar, paint * (1 + ag[..., None] * .075), keep * .96)
    lk = Ml * np.clip(1 - ss(.3, .95, foot * .7 + fine * .62 + (height - .5) * .9), .12, 1); col = mix(col, linec * (1 + ag[..., None] * .05), lk * .93)
    rough = .56 + (mid - .5) * .22 + (1 - keep) * .28 + (fine - .5) * .12 - lk * .06 + ag * .02
    # cracks: long ones that wander across the slab, some filled with tar
    ck = Image.new('L', (W, H), 0); tarfill = Image.new('L', (W, H), 0); dc, dt = ImageDraw.Draw(ck), ImageDraw.Draw(tarfill)
    def crack(x, y, a, n, w, fill):
        pts = [(x, y)]; a0 = a
        for _ in range(n):
            a += R.normal(0, .3) - .25 * (a - a0); st = R.uniform(14, 44); x += math.cos(a) * st; y += math.sin(a) * st; pts.append((x, y))
            if R.random() < .05 and n > 24: crack(x, y, a + R.choice([-1, 1]) * R.uniform(.6, 1.2), n // 4, max(1, w - 1), 0)
        dc.line(pts, fill=255, width=w, joint='curve')
        if fill: dt.line(pts, fill=255, width=w + 7, joint='curve')
    for x, y, a, n, w, f in ((-20, 620, .12, 70, 3, 1), (2060, 1130, 2.9, 40, 3, 0), (300, -20, 1.4, 34, 3, 0), (1500, 3090, -1.7, 60, 3, 1), (-20, 2210, -.1, 74, 3, 0), (1240, 1500, .7, 30, 2, 0), (1820, 260, 1.9, 26, 2, 0)): crack(x, y, a, n, w, f)
    ck = np.asarray(ck, np.float32) / 255; tf = blur(np.asarray(tarfill, np.float32) / 255, 1.6) * ss(.2, .5, fine + .25)
    col = mix(col, hexc('#23262b') * (1 + ag[..., None] * .08), tf * .8); rough = rough * (1 - tf) + .42 * tf
    cb = blur(ck, 1.1); col = mix(col, hexc('#15171b'), np.clip(cb * 1.3, 0, 1) * .85); height = height - cb * .9 + tf * .1
    # stains, drips, chewing gum, ball scuffs
    st = Image.new('L', (W, H), 0); ds = ImageDraw.Draw(st)
    for _ in range(170): x, y, r = R.uniform(0, W), R.uniform(0, H), R.uniform(1.5, 4.5); ds.ellipse([x - r, y - r, x + r, y + r], fill=int(R.uniform(120, 230)))
    for _ in range(12):
        x, y = R.uniform(0, W), R.uniform(0, H)
        for q in R.uniform(3, 20, 9): sx, sy = x + R.normal(0, 26), y + R.normal(0, 26); ds.ellipse([sx - q, sy - q, sx + q, sy + q], fill=60)
    for _ in range(130):
        i = R.integers(0, 6); e = R.choice([-1, 1]); x = X(R.normal(0, 3)); y = Z(e * (HL - IN - RB - abs(R.normal(2.5, 3)))); a = R.uniform(0, 6.3); l = R.uniform(10, 46); ds.arc([x - l, y - l, x + l, y + l], math.degrees(a), math.degrees(a) + R.uniform(10, 34), fill=int(R.uniform(50, 130)), width=int(R.integers(2, 5)))
    st = blur(np.asarray(st, np.float32) / 255, 1.2); col = mix(col, col * .42, st * .8); rough += st * .08
    # rain that dried: soft rings that keep the dust
    pud = noise(H, W, 420, 31, 4); ring = np.exp(-((pud - .63) / .012) ** 2) * .5 + ss(.63, .72, pud) * .22; col = mix(col, col * .8 + hexc('#8c7c66') * .16, ring); rough += ring * .1
    # sand blown in from the beach: thick at the west and north edges, thin in the wind's lee, caught in the cracks
    dW, dE, dN, dS = xm + HW, HW - xm, zm + HL, HL - zm; wind = noise(H, W, 210, 41, 5); grain = np.random.default_rng(6).random((H, W)).astype(np.float32)
    edge = np.maximum.reduce([np.broadcast_to(np.exp(-dW / .85), (H, W)), np.broadcast_to(np.exp(-dN / .5) * .9, (H, W)), np.broadcast_to(np.exp(-dE / .28) * .7, (H, W)), np.broadcast_to(np.exp(-dS / .4) * .7, (H, W))])
    sand = np.clip(ss(.22, .95, edge * (.35 + wind * 1.35)) + ss(.6, .85, wind) * .13 + cb * .3, 0, 1); sand = np.clip(sand * (.55 + grain * .8), 0, 1)
    col = mix(col, hexc('#c9ab7f') * (.86 + grain[..., None] * .25), sand * .9); rough = rough * (1 - sand) + .93 * sand; height = height + sand * .06
    col = col * (.93 + .14 * noise(H, W, 1100, 51, 2))[..., None]
    save('court_diff', col); ao = np.clip(1 - cb * .7, 0, 1); save('court_arm', np.dstack([ao, np.clip(rough, .3, 1), np.zeros_like(ao)])); save('court_nor', normal(blur(np.clip(height, 0, 1), .7), 2.0))

# ── concrete: 4 m of poured slabs, 2 m each, with their joints ─────────────────────────────────────────────────────────────────────
if want('concrete'):
    N = 1024; b = src('concrete_floor_worn_001_diff', N); g = grey(b); g = (g - g.mean()) / g.std(); c2 = grey(fit(src('white_stucco_02_diff', 512), N, N)); c2 = (c2 - c2.mean()) / c2.std()
    u = np.arange(N) / N * 2; jd = np.minimum(np.abs(u - np.round(u)), 1) * N / 2; J = np.minimum.outer(jd, jd); wob = noise(N, N, 60, 71) * 2.4
    joint = 1 - ss(2.0, 4.6, J + wob - 1); lip = np.exp(-((J - 9) / 5) ** 2)
    slab = np.array([[.96, 1.05], [1.03, .92]], np.float32)[np.ix_((u.astype(int)) % 2, (u.astype(int)) % 2)]
    dirt = noise(N, N, 260, 72, 5); drip = ss(.62, .8, noise(N, N, 90, 73, 4))
    col = hexc('#b6a995') * (slab * (1 + g * .055 + c2 * .03) * (.84 + dirt * .32))[..., None]; col = mix(col, col * .7, drip * .35); col = mix(col, hexc('#c8ab80'), np.exp(-J / 26) * .3 * (dirt * 1.4)); col = mix(col, hexc('#4a4137'), joint * .85)
    gum = Image.new('L', (N, N), 0); dg = ImageDraw.Draw(gum)
    for _ in range(34): x, y, r = R.uniform(9, N - 9), R.uniform(9, N - 9), R.uniform(2, 5); dg.ellipse([x - r, y - r, x + r, y + r], fill=190)
    gum = blur(np.asarray(gum, np.float32) / 255, 1); col = mix(col, hexc('#5a5148'), gum * .55)
    h = .5 + g * .05 + c2 * .06 - joint * .4 + lip * .05; save('concrete_diff', col); save('concrete_nor', normal(blur(h, .6), 3)); save('concrete_arm', np.dstack([1 - joint * .6, np.clip(.82 + (dirt - .5) * .2 + joint * .1, 0, 1), joint * 0]))

# ── the photographed sets, made pale so the engine can tint them (walls, planks, shutters) ──────────────────────────────────────────
if want('walls'):
    for n, o, keepc, lum in (('painted_plaster_wall', 'plaster', .5, .74), ('painted_worn_brick', 'brick', .12, .66), ('distressed_painted_planks', 'planks', .75, .68), ('painted_metal_shutter', 'shutter', .5, .62), ('wood_planks_grey', 'wood', .9, .5), ('asphalt_02', 'path', .7, .32)):
        a = src(n + '_diff'); g = grey(a)[..., None]; c = g * (1 - keepc) + a * keepc; c = c / c.mean() * lum; N = a.shape[0]
        if o == 'plaster': c *= (.86 + .28 * noise(N, N, 330, 81, 5))[..., None]; c = mix(c, c * .72, ss(.6, .8, noise(N, N, 200, 83, 5)) * .5)
        save(o + '_diff', c); Image.open(f'{SRC}/tex/{n}_nor_gl.jpg').convert('RGB').save(f'{OUT}/{o}_nor.png'); Image.open(f'{SRC}/tex/{n}_arm.jpg').convert('RGB').save(f'{OUT}/{o}_arm.png')
if want('sand'):
    a = src('playground_sand_diff'); g = grey(a); N = 1024; f = (g - g.mean()) / g.std(); n1 = noise(N, N, 340, 91, 4); gr = np.random.default_rng(7).random((N, N)).astype(np.float32)
    col = mix(np.broadcast_to(hexc('#c7a77c'), (N, N, 3)), hexc('#e2c9a0'), n1) * (1 + f * .11 + (gr - .5) * .16)[..., None]
    dk = ss(.93, .985, np.random.default_rng(8).random((N, N)).astype(np.float32)); col = mix(col, hexc('#6d5a45'), blur(dk, .6) * .5)
    save('sand_diff', col); Image.open(f'{SRC}/tex/playground_sand_nor_gl.jpg').convert('RGB').save(f'{OUT}/sand_nor.png'); Image.open(f'{SRC}/tex/playground_sand_arm.jpg').convert('RGB').save(f'{OUT}/sand_arm.png')
    # sand blown over an edge: alpha, dense along the middle of the strip (v), wisps across it
    W, H = 1024, 256; v = np.abs(np.arange(H) / H - .5)[:, None] * 2; n = noise(H, W, 120, 95, 5); w2 = noise(H, W, 30, 96, 3); al = ss(.18, .75, (1 - v) * (.55 + n * .95) - .1 + (w2 - .5) * .3) * (.72 + .28 * np.random.default_rng(9).random((H, W)))
    save('drift', np.dstack([fit(col, W, H), al.astype(np.float32)]))

# ── chain link: 8 x 8 diamonds of round galvanised wire, alpha ───────────────────────────────────────────────────────────────────
if want('fence'):
    N = 1024; y, x = np.mgrid[0:N, 0:N].astype(np.float32); P = N / 8; wr = 7.0; out = np.zeros((N, N, 4), np.float32)
    for s in (1, -1):
        d = (x + s * y) % P; d = np.minimum(d, P - d) / math.sqrt(2); hgt = np.sqrt(np.clip(1 - (d / wr) ** 2, 0, 1)); side = (((x + s * y) % P) < P / 2) * 2 - 1
        over = .5 + .5 * np.sin((x - s * y) / P * np.pi) * s; al = np.clip((wr - d) + .5, 0, 1); lum = (.34 + .46 * hgt + .14 * side * (1 - hgt)) * (.8 + .2 * over) * (.9 + .2 * noise(N, N, 60, 100 + s))
        c = lum[..., None] * hexc('#b9bcbf') * 1.15; t = al * (over > out[..., 3] * .5 + .0); out = np.where((al > out[..., 3])[..., None] | ((over > .5) & (al > .4))[..., None], np.dstack([c, al]), out)
    rust = ss(.66, .8, noise(N, N, 170, 111)); out[..., :3] = mix(out[..., :3], hexc('#8a5a3a') * .8, rust * .5); out[..., :3] = np.where(out[..., 3:] > .02, out[..., :3], hexc('#7d8083')); save('fence', out)

# ── leaves: a fan palm's leaf, a dry one, beach grass, a flowering vine, agave, hedge (a 4 x 2 sheet, alpha) ───────────────────────
if want('leaves'):
    C, S = 512, 2; sheet = np.zeros((C * 2, C * 4, 4), np.float32); r2 = np.random.default_rng(21)
    def cell(ix, iy, fn, under):
        im = Image.new('RGBA', (C * S, C * S), (0, 0, 0, 0)); fn(ImageDraw.Draw(im, 'RGBA'), C * S); a = np.asarray(im.resize((C, C), Image.LANCZOS), np.float32) / 255; u = hexc(under); al = a[..., 3:]
        a[..., :3] = np.where(al > .03, a[..., :3], u); blurc = np.dstack([blur(a[..., k], 6) for k in range(3)]); a[..., :3] = np.where(al > .25, a[..., :3], blurc * .5 + u * .5); sheet[iy * C:(iy + 1) * C, ix * C:(ix + 1) * C] = a
    def col(h, k): c = np.clip(hexc(h) * k, 0, 1) * 255; return (int(c[0]), int(c[1]), int(c[2]), 255)
    def blade(d, x, y, a, l, w, c, droop=0., hi=None):
        pts = []; n = 9; X, Y, A = x, y, a; mid = [(x, y)]
        for i in range(n): A += droop / n; X += math.cos(A) * l / n; Y += math.sin(A) * l / n; mid.append((X, Y))
        L, Rr = [], []
        for i, (mx, my) in enumerate(mid): t = i / n; ww = w * (.35 + 1.3 * t * (1 - t) * 1.6) * (1 - t ** 3) if i < n else 0; q = a + droop * t + math.pi / 2; L.append((mx + math.cos(q) * ww, my + math.sin(q) * ww)); Rr.append((mx - math.cos(q) * ww, my - math.sin(q) * ww))
        d.polygon(L + Rr[::-1], fill=c)
        if hi: d.polygon(L + mid[::-1], fill=hi)
    def fan(g1, g2, dry):
        def f(d, N):
            cx, cy = N * .5, N * .93; n = 46
            d.line([(cx, N), (cx, cy - N * .02)], fill=col(g1, .8), width=int(N * .022))
            for i in list(range(0, n, 2)) + list(range(1, n, 2)):
                t = i / (n - 1); a = math.radians(-200 + t * 220); l = N * (.60 + .26 * math.sin(math.pi * t)) * r2.uniform(.9, 1.03); k = r2.uniform(.72, 1.18)
                blade(d, cx, cy, a, l, N * .0165, col(g1 if r2.random() < .7 else g2, k), (.55 if dry else .22) * (1 if math.cos(a) > 0 else -1) * r2.uniform(.4, 1.5), col(g2, k * 1.12))
        return f
    cell(0, 0, fan('#5c7a35', '#8aa04c', False), '#566f35'); cell(1, 0, fan('#9a7b4d', '#b99a66', True), '#8d7048')
    def grass(d, N):
        for _ in range(150): x = N * r2.uniform(.18, .82); a = math.radians(-90 + (x / N - .5) * 90 + r2.normal(0, 11)); blade(d, x * .6 + N * .2, N * .995, a, N * r2.uniform(.4, .95), N * .0065, col(r2.choice(['#8f9a55', '#b3a869', '#c9b67c', '#77894a']), r2.uniform(.75, 1.15)), r2.normal(0, .6))
    def vine(d, N):
        for _ in range(520):
            x, y = N * r2.uniform(.06, .94), N * r2.uniform(.04, .96); k = r2.uniform(.6, 1.2)
            if abs(x / N - .5) * 1.7 + (y / N) * .25 > r2.uniform(.45, 1): continue
            c = r2.choice(['#4d6b30', '#5f7d3a', '#3f5a2b', '#d02c78', '#e2508f', '#c21f6a', '#e87aa8']); s = N * r2.uniform(.016, .036); a = r2.uniform(0, 6.28); d.polygon([(x + math.cos(a) * s * 1.4, y + math.sin(a) * s * 1.4), (x + math.cos(a + 1.9) * s, y + math.sin(a + 1.9) * s), (x - math.cos(a) * s * .8, y - math.sin(a) * s * .8), (x + math.cos(a - 1.9) * s, y + math.sin(a - 1.9) * s)], fill=col(c, k))
    def agave(d, N):
        for i in range(26): t = i / 25; a = math.radians(-172 + t * 164 + r2.normal(0, 3)); blade(d, N * .5, N * .985, a, N * r2.uniform(.42, .72) * (.75 + .5 * math.sin(math.pi * t)), N * .03, col('#7d9a80', r2.uniform(.6, 1)), r2.normal(0, .12), col('#a9c2a0', r2.uniform(.75, 1.05)))
    def hedge(d, N):
        for _ in range(1500): x, y = N * r2.uniform(.02, .98), N * r2.uniform(.05, 1); s = N * r2.uniform(.012, .03); a = r2.uniform(0, 6.28); d.ellipse([x - s, y - s * .6, x + s, y + s * .6], fill=col(r2.choice(['#4a6330', '#5f7a3c', '#6f8b47', '#394f26']), r2.uniform(.55, 1.2) * (1.1 - .4 * y / N)))
    def ice(d, N):
        for _ in range(700): x, y = N * r2.uniform(.03, .97), N * r2.uniform(.45, 1); blade(d, x, y, math.radians(r2.uniform(-150, -30)), N * r2.uniform(.05, .12), N * .012, col(r2.choice(['#6d8a4a', '#8da05c', '#a05c50', '#7b9651']), r2.uniform(.65, 1.15)))
        for _ in range(26): x, y = N * r2.uniform(.08, .92), N * r2.uniform(.45, .8); s = N * .02; d.ellipse([x - s, y - s, x + s, y + s], fill=col(r2.choice(['#e85aa0', '#f3d04c', '#f08cc0']), 1)); d.ellipse([x - s / 3, y - s / 3, x + s / 3, y + s / 3], fill=col('#fff0b0', 1))
    cell(2, 0, grass, '#8f8a55'); cell(3, 0, vine, '#6a4a45'); cell(0, 1, agave, '#7d9a80'); cell(1, 1, hedge, '#4a6330'); cell(2, 1, ice, '#7b8a4a'); cell(3, 1, grass, '#8f8a55'); save('leaves', sheet)

# ── signs, posters, murals, goods: one 2048 sheet (words are ours or plain ones) ──────────────────────────────────────────────────
if want('signs'):
    N = 2048; im = Image.new('RGB', (N, N), '#888'); d = ImageDraw.Draw(im); r3 = np.random.default_rng(33)
    SG = [('TACOS', '#c8372d', '#ffe9b8'), ('SURF & SKATE', '#12384f', '#f7c65b'), ('SUNGLASSES', '#f2b632', '#1b1b1f'), ('JUICE BAR', '#2e7d5b', '#fff3d2'), ('T-SHIRTS', '#f3ead8', '#c0392b'), ('BIKE RENTALS', '#1f6f8b', '#ffffff'), ('HOTEL', '#7b2d3b', '#ffd9a0'), ('COFFEE', '#3b2a20', '#f3dcb5'), ('FEL SPORTS', '#111827', '#22d3ee'), ('ICE CREAM', '#f7b8c4', '#7a2540')]
    for i, (t, bg, fg) in enumerate(SG):   # 2 columns x 5 rows, 1024 x 150: v 0 .. 750
        x, y = (i % 2) * 1024, (i // 2) * 150; d.rectangle([x, y, x + 1023, y + 149], fill=bg); d.rectangle([x + 8, y + 8, x + 1015, y + 141], outline=fg, width=4); f = font(104)
        while f.getlength(t) > 940: f = font(f.size - 4)
        w = f.getlength(t); d.text((x + 512 - w / 2 + 5, y + 75 - f.size * .62 + 5), t, font=f, fill=tuple(int(v * 120) for v in hexc(bg))); d.text((x + 512 - w / 2, y + 75 - f.size * .62), t, font=f, fill=fg)
    # the big mural, 1536 x 512 at v 768: a sun over waves, palms, the court's name
    m = Image.new('RGB', (1536, 512)); md = ImageDraw.Draw(m)
    for y in range(512): t = y / 511; c = mix(hexc('#2a2f6b'), hexc('#f2784b'), np.float32(min(1, t * 1.5))) if t < .66 else mix(hexc('#f2784b'), hexc('#ffc46b'), np.float32((t - .66) * 3)); md.line([(0, y), (1536, y)], fill=tuple(int(v * 255) for v in c))
    md.ellipse([560, 90, 980, 510], fill='#ffd873')
    for k in range(6): y = 300 + k * 32; md.rectangle([540, y, 1000, y + 7 + k * 3], fill=tuple(int(v * 255) for v in mix(hexc('#f2784b'), hexc('#ffa65b'), np.float32(k / 6))))
    for k, c in enumerate(('#1c7c8c', '#15607a', '#0f4663', '#0b3049')): y0 = 380 + k * 34; md.polygon([(0, 512)] + [(x, y0 + math.sin(x / 70 + k * 1.3) * 13 + math.sin(x / 23 + k) * 4) for x in range(0, 1537, 8)] + [(1536, 512)], fill=c)
    def mpalm(x, y, h, s):
        top = (x + s * h * .16, y - h); md.line([(x, y), (x + s * h * .04, y - h * .5), top], fill='#141a33', width=13, joint='curve')
        for a in range(0, 360, 24): a = math.radians(a); l = h * .3; p = [(top[0] + math.cos(a) * l * t, top[1] + math.sin(a) * l * t * .8 + l * .55 * t * t) for t in np.linspace(0, 1, 8)]; md.line(p, fill='#141a33', width=12, joint='curve')
    mpalm(180, 470, 330, 1); mpalm(330, 480, 250, -1); mpalm(1320, 470, 350, -1); mpalm(1200, 485, 230, 1); f = font(150); t = 'VENICE'; md.text((768 - f.getlength(t) / 2 + 6, 26), t, font=f, fill='#1b1f47'); md.text((768 - f.getlength(t) / 2, 20), t, font=f, fill='#fff1d0'); f = font(46); t = 'PLAY  ·  LEARN  ·  RISE'; md.text((768 - f.getlength(t) / 2, 176), t, font=f, fill='#fff1d0'); im.paste(m, (0, 768))
    # beside it, 512 x 512: tags over each other
    g = Image.new('RGB', (512, 512), '#b9ab98'); gd = ImageDraw.Draw(g)
    for _ in range(26):
        f = font(int(r3.integers(60, 170)), 'Inter-BoldItalic.otf'); t = str(r3.choice(['FEL', 'RISE', 'CREW', 'LAB', 'PLAY', 'FEL CREW', 'UP'])); c = str(r3.choice(['#e84a5f', '#2a9d8f', '#f4a261', '#264653', '#e9c46a', '#6a4c93', '#00a6a6', '#f7f3e8'])); L = Image.new('L', (700, 230), 0); LD = ImageDraw.Draw(L); LD.text((20, 20), t, font=f, fill=255, stroke_width=0); O = Image.new('L', (700, 230), 0); ImageDraw.Draw(O).text((20, 20), t, font=f, fill=255, stroke_width=9); a = float(r3.uniform(-16, 16)); L, O = L.rotate(a), O.rotate(a); p = (int(r3.integers(-160, 360)), int(r3.integers(-90, 400))); g.paste('#15161c', p, O); g.paste(c, p, L)
    im.paste(g, (1536, 768))
    # goods, 8 cells of 256 at v 1280: shirts, caps, glasses, boards, fruit, postcards, menu, bottles
    def goods(ix, fn): c = Image.new('RGB', (512, 512), '#2a2320'); fn(ImageDraw.Draw(c)); im.paste(c.resize((256, 256), Image.LANCZOS), (ix * 256, 1280))
    P = ['#e63946', '#f1faee', '#457b9d', '#ffb703', '#2a9d8f', '#8338ec', '#fb8500', '#1d3557', '#f28482', '#ffffff']
    def shirts(q):
        for j in range(3):
            for i in range(5): x, y = 6 + i * 102, 8 + j * 170; c = str(r3.choice(P)); q.polygon([(x + 22, y + 8), (x + 38, y), (x + 62, y), (x + 78, y + 8), (x + 98, y + 44), (x + 80, y + 56), (x + 76, y + 46), (x + 76, y + 150), (x + 24, y + 150), (x + 24, y + 46), (x + 20, y + 56), (x + 2, y + 44)], fill=c); q.ellipse([x + 38, y + 50, x + 62, y + 74], fill=str(r3.choice(P))); q.rectangle([x + 34, y + 84, x + 66, y + 92], fill='#1b1b1f')
    def caps(q):
        for j in range(5):
            q.rectangle([0, j * 102 + 92, 512, j * 102 + 100], fill='#6b4f36')
            for i in range(5): x, y = 8 + i * 101, j * 102 + 28; c = str(r3.choice(P)); q.pieslice([x + 8, y, x + 78, y + 100], 180, 360, fill=c); q.ellipse([x + 46, y + 40, x + 98, y + 60], fill=c)
    def glasses(q):
        q.rectangle([0, 0, 512, 512], fill='#efe6d4')
        for j in range(8):
            for i in range(6): x, y = 8 + i * 84, 12 + j * 62; c = str(r3.choice(P[:8])); q.ellipse([x, y, x + 34, y + 28], fill='#17181c', outline=c, width=5); q.ellipse([x + 40, y, x + 74, y + 28], fill='#17181c', outline=c, width=5)
    def boards(q):
        for i in range(7): x = 8 + i * 72; c, e = str(r3.choice(P)), str(r3.choice(P)); q.ellipse([x, 6, x + 62, 506], fill=c); q.rectangle([x + 24, 40, x + 38, 470], fill=e); q.ellipse([x + 14, 170, x + 48, 204], fill='#f7f3e8')
    def fruit(q):
        for j in range(4):
            q.rectangle([0, j * 128, 512, j * 128 + 127], fill='#7a5636')
            for _ in range(75): x, y = r3.uniform(0, 512), j * 128 + r3.uniform(24, 108); s = 17; c = ['#e9552e', '#f3b61f', '#7cae3a', '#d62839'][(j + int(x // 171)) % 4]; q.ellipse([x - s, y - s, x + s, y + s], fill=c); q.ellipse([x - s * .5, y - s * .6, x, y - s * .1], fill='#fff0c8')
    def cards(q):
        q.rectangle([0, 0, 512, 512], fill='#ded3bf')
        for j in range(6):
            for i in range(7): x, y = 8 + i * 72, 8 + j * 84; q.rectangle([x, y, x + 62, y + 74], fill='#fff'); q.rectangle([x + 4, y + 4, x + 58, y + 40], fill=str(r3.choice(['#f28a4b', '#3a86a8', '#f3c15f', '#d8577a']))); q.rectangle([x + 4, y + 40, x + 58, y + 70], fill=str(r3.choice(['#1d5a78', '#c9a56d', '#27404f'])))
    def menu(q):
        q.rectangle([0, 0, 512, 512], fill='#20262a'); f = font(58); q.text((150, 20), 'MENU', font=f, fill='#ffd37a')
        for j in range(9): y = 112 + j * 43; q.rectangle([34, y, 34 + r3.integers(140, 280), y + 13], fill='#efe9dc'); q.rectangle([420, y, 474, y + 13], fill='#ffb35c')
    def bottles(q):
        for j in range(4):
            q.rectangle([0, j * 128 + 116, 512, j * 128 + 127], fill='#a7794c')
            for i in range(16): x, y = 4 + i * 32, j * 128 + 20 + int(r3.integers(0, 16)); c = str(r3.choice(['#3fa45b', '#e5533d', '#f2b441', '#6fc3df', '#f6f1e4', '#b8469a'])); q.rectangle([x + 3, y + 26, x + 25, j * 128 + 116], fill=c); q.rectangle([x + 9, y, x + 19, y + 28], fill=c); q.rectangle([x + 3, y + 48, x + 25, y + 74], fill='#fff4df')
    for i, f0 in enumerate((shirts, caps, glasses, boards, fruit, cards, menu, bottles)): goods(i, f0)
    # windows, 8 of 256 x 512 at v 1536: what stands behind the glass
    for i in range(8):
        w = Image.new('RGB', (256, 512)); q = ImageDraw.Draw(w); lit = i in (1, 4, 6)
        for y in range(512): c = mix(hexc('#ffca7a'), hexc('#a8652f'), np.float32(y / 511)) if lit else mix(hexc('#1e2a38'), hexc('#0d1118'), np.float32(y / 511)); q.line([(0, y), (256, y)], fill=tuple(int(v * 255) for v in c))
        if i % 4 == 0: [q.rectangle([0, y, 256, y + 7], fill='#b8ad9a' if not lit else '#ffe2b0') for y in range(0, 330, 13)]
        elif i % 4 == 1: q.polygon([(0, 0), (92, 0), (58, 512), (0, 512)], fill='#d9c7a8'); q.polygon([(256, 0), (164, 0), (198, 512), (256, 512)], fill='#cbb794'); q.ellipse([104, 60, 152, 108], fill='#fff0c4')
        elif i % 4 == 2: q.rectangle([20, 330, 236, 512], fill='#3a2a1e'); q.rectangle([60, 250, 90, 330], fill='#7c5b3c'); q.ellipse([40, 190, 110, 262], fill='#3f5e35'); q.rectangle([140, 90, 214, 170], fill='#c98d52')
        else: q.rectangle([0, 0, 256, 210], fill='#cfc4ae'); q.rectangle([0, 206, 256, 214], fill='#8a7f6b')
        im.paste(w, (i * 256, 1536))
    a = np.asarray(im, np.float32) / 255; n = noise(N, N, 200, 121, 5); a[:1280] = mix(a[:1280], a[:1280] * .72 + hexc('#a89878') * .2, ss(.5, .8, n[:1280]) * .45); save('signs', a)

# ── the sky: a photographed evening (CC0), our hills and pier laid along its horizon; upper part only ──────────────────────────────
def hdr(p):
    f = open(p, 'rb'); l = b''
    while l != b'\n': l = f.readline()
    h, w = map(int, (lambda t: (t[1], t[3]))(f.readline().split())); d = np.frombuffer(f.read(), np.uint8); out = np.zeros((h, w, 4), np.uint8); i = 0
    for y in range(h):
        i += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[i]); i += 1
                if n > 128: out[y, x:x + n - 128, c] = d[i]; i += 1; x += n - 128
                else: out[y, x:x + n, c] = d[i:i + n]; i += n; x += n
    e = out[..., 3].astype(np.int32); return out[..., :3].astype(np.float32) * np.ldexp(1.0, e - 136)[..., None].astype(np.float32)
SUN = np.array([-.80, .39, .32]); SUN /= np.linalg.norm(SUN)   # build.py's
if want('sky'):
    a = hdr(f'{SRC}/hdri/belfast_sunset_puresky_2k.hdr'); L = grey(a); sy, sx = np.unravel_index(np.argmax(L), L.shape); SH, SW = L.shape; W, H = 3072, 832; E0, E1 = -6., 90.
    az = (np.arange(W) + .5) / W * 360; el = E1 - (np.arange(H) + .5) / H * (E1 - E0); saz = math.degrees(math.atan2(SUN[0], SUN[2])) % 360; sel = math.degrees(math.asin(SUN[1]))
    u = ((saz - az) / 360 + sx / SW) % 1 * SW; v = np.clip((90 - np.maximum(el, .4)) / 180 * SH, 0, SH - 2); u0, v0 = u.astype(int), v.astype(int); fu, fv = (u - u0)[None, :, None], (v - v0)[:, None, None]; g = lambda y, x: a[np.ix_(y, x % SW)]
    s = (g(v0, u0) * (1 - fu) + g(v0, u0 + 1) * fu) * (1 - fv) + (g(v0 + 1, u0) * (1 - fu) + g(v0 + 1, u0 + 1) * fu) * fv; s = np.minimum(s, 9) * np.array([.30, .27, .31]); s = 1 - np.exp(-s); g_ = grey(s)[..., None]; s = np.clip(g_ + (s - g_) * 1.12, 0, 1) ** .84 * np.array([1.05, 1., .97]); warm = np.exp(-np.maximum(el, 0) / 11)[:, None, None]; s = np.clip(s * (1 - warm * .45) + np.array([.92, .50, .30]) * warm * .42, 0, 1)
    # the photograph keeps its clouds; its colour is led to a clear late afternoon: gold on the horizon, peach, then clean blue
    keys = [(0, (1., .74, .48)), (5, (1., .77, .57)), (13, (.90, .79, .75)), (26, (.60, .74, .88)), (90, (.30, .52, .78))]; gr = np.stack([np.interp(el, [q[0] for q in keys], [q[1][c] ** 2.2 for q in keys]) for c in range(3)], 1)[:, None]
    lum = grey(s); det = np.clip(lum / np.maximum(lum.mean(1, keepdims=True), .05), .74, 1.3)[..., None]; s = np.clip(s * .3 + gr * det * .7, 0, 1)
    # the sun itself, where the light really comes from, and its glow in the haze
    AZ, EL = np.meshgrid(np.radians(az), np.radians(el)); d = np.dstack([np.sin(AZ) * np.cos(EL), np.sin(EL), np.cos(AZ) * np.cos(EL)]); ang = np.degrees(np.arccos(np.clip(d @ SUN, -1, 1)))
    s = 1 - (1 - s) * (1 - np.array([1, .86, .6]) * np.clip(np.exp(-(ang / 1.5) ** 4) + .42 * np.exp(-ang / 5.5) + .22 * np.exp(-ang / 20), 0, 1)[..., None])
    hz = s[np.argmin(abs(el - 1.2))]; hz = np.dstack([blur(np.tile(np.concatenate([hz, hz, hz])[None, :, k], (3, 1)), 60)[1, W:2 * W] for k in range(3)])[0]
    haze = np.exp(-np.maximum(el, 0) / 5.5)[:, None, None]; s = mix(s, np.broadcast_to(hz[None], s.shape), haze[..., 0] * .55)
    def ridge(a0, a1, h, seed, c, t):   # a dark line of land standing in the haze, highest in its middle
        n = noise(4, W, 300, seed, 6)[0] * .65 + noise(4, W, 50, seed + 1, 4)[0] * .35; e = np.clip(np.minimum(az - a0, a1 - az) / ((a1 - a0) * .4), 0, 1); top = h * e ** .8 * (.35 + n * 1.1); m = np.clip((top[None] - el[:, None]) * H / 96 + .5, 0, 1); f = np.clip(1 - np.maximum(el, 0)[:, None] / 5, 0, 1) * .3; return mix(s, mix(np.broadcast_to(hexc(c), s.shape), np.broadcast_to(hz[None], s.shape), np.clip(t + f, 0, 1)), m)
    s = ridge(150, 262, 5.2, 201, '#5a5a86', .62); s = ridge(158, 240, 3.4, 207, '#4c4a70', .46); s = ridge(166, 226, 1.9, 213, '#3f3c58', .3)
    def solid(m, c, t): return mix(s, mix(np.broadcast_to(hexc(c), s.shape), np.broadcast_to(hz[None], s.shape), np.full(m.shape, t)), m)
    im = Image.new('L', (W, H), 0); q = ImageDraw.Draw(im); PX = lambda a_: a_ / 360 * W; PY = lambda e: (E1 - e) / 96 * H; rr = np.random.default_rng(55)
    for a_ in np.arange(20, 160, 1.1): h = rr.uniform(.5, 1.6) * (1.9 if rr.random() < .12 else 1); q.rectangle([PX(a_), PY(h), PX(a_ + rr.uniform(.6, 1.5)), PY(-1)], fill=255)
    s = solid(np.asarray(im, np.float32) / 255, '#1e1a2e', .35)
    im = Image.new('L', (W * 3, H * 3), 0); q = ImageDraw.Draw(im); P3 = lambda a_, e: (PX(a_) * 3, PY(e) * 3); q.rectangle([*P3(206, .75), *P3(228, .5)], fill=255)
    for a_ in np.arange(206, 228, .5): q.line([*P3(a_, .5), *P3(a_, -.3)], fill=255, width=3)
    cx, cy = P3(222.5, 2.35); rx = 1.45 / 360 * W * 3; ry = 1.45 / 96 * H * 3; q.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=255, width=5)
    for k in range(12): b = k * math.pi / 6; q.line([cx, cy, cx + rx * math.cos(b), cy + ry * math.sin(b)], fill=255, width=2)
    q.polygon([(cx, cy), P3(221.6, .7), P3(221.9, .7)], fill=255); q.polygon([(cx, cy), P3(223.4, .7), P3(223.1, .7)], fill=255)
    for a_, w, h in ((212, 1.6, 1.4), (215, 2.4, 1.15), (218.6, 1.2, 1.7), (225.5, 1.5, 1.3)): q.rectangle([*P3(a_, h), *P3(a_ + w, .6)], fill=255)
    q.line([P3(208, .8), P3(209.4, 2.4), P3(210.3, .9), P3(211, 1.8), P3(211.7, .8)], fill=255, width=4, joint='curve'); s = solid(np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255, '#3d3850', .28)
    below = np.clip(-el / 6, 0, 1)[:, None]; s = mix(s, np.broadcast_to(hz[None] * .8, s.shape), np.broadcast_to((el < 0)[:, None] * 1., s.shape[:2]) * np.broadcast_to(np.clip(below + .5, 0, 1), s.shape[:2]))
    s = np.clip(s, 0, 1); s = np.where(s < .0031, s * 12.92, 1.055 * np.maximum(s, 1e-5) ** (1 / 2.4) - .055); save('sky', s + (np.random.default_rng(3).random(s.shape) - .5) / 255); print('sun azimuth', round(saz, 1), 'elevation', round(sel, 1), 'haze', (hz.mean(0)).round(2), 'haze at the hoop (north)', hz[int(180 / 360 * W)].round(2))
# ── the sea's ripples, foam, and the grit every close floor needs (R albedo, G normal y, B roughness, A normal x) ─────────────────
if want('water'):
    N = 512; h = sum(noise(N, N, c, 300 + c, 3) * k for c, k in ((170, .5), (64, .33), (26, .17))); save('sea_nor', normal(h, 9)); W, H = 1024, 256; v = (np.arange(H) + .5)[:, None] / H; n = noise(H, W, 90, 311, 5); n2 = noise(H, W, 22, 312, 3); al = ss(.42, .66, n * .6 + n2 * .4 + .30 * (1 - v) - .12) * np.clip(v * 14, 0, 1) * (1 - v) ** .7; al = np.maximum(al, ss(.04, .10, v) * (1 - ss(.10, .2, v)) * (.5 + n * .6)); save('foam', np.dstack([np.full((H, W), k, np.float32) for k in (1, .96, .92)] + [np.clip(al, 0, 1).astype(np.float32)]))
    # made here, not scanned: a scan's cracks would repeat every 70 cm. Two sizes of grain, wrapped at the edges
    f_ = np.fft.fft2(np.random.default_rng(321).standard_normal((512, 512))); q_ = np.hypot(np.fft.fftfreq(512)[:, None], np.fft.fftfreq(512)[None]) * 512
    g = sum(k * (lambda a: a / a.std())(np.real(np.fft.ifft2(f_ * np.exp(-((q_ - c) / (c * .45)) ** 2)))) for c, k in ((34, .7), (90, .7))).astype(np.float32); r_ = np.random.default_rng(320).random((512, 512)).astype(np.float32); hh = np.clip(.5 + g * .16 + (r_ - .5) * .12, 0, 1); nn = normal(blur(hh, .6), 2.4); save('detail', np.dstack([np.clip(.5 + g * .07, 0, 1), nn[..., 1], np.clip(.5 + g * .05, 0, 1), nn[..., 0]]))
if want('bark'):
    N = 512; a = src('palm_tree_bark_diff', N); save('bark_diff', a / a.mean() * .5); Image.open(f'{SRC}/tex/palm_tree_bark_nor_gl.jpg').convert('RGB').resize((N, N)).save(f'{OUT}/bark_nor.png')
