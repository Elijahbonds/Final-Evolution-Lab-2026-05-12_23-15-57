# adventurer_first ("Wayfarer Coat"): an ORIGINAL design, made from nothing but the kit body's own measurements.
# A knee-length travelling coat worn open over a quilted high-collared shirt: standing collar, shoulder yoke, turned-back cuffs,
# two back vents, a wide belt with a frame buckle and a hanging tail, a chest strap with a hip pouch, fitted trousers, palm gloves
# and knee boots with a folded top. Colours: main = the coat, second = shirt and trousers, trim = piping, hem band, cuffs and
# yoke edge, metal = buckles. Leather (belt, strap, boots, gloves) keeps its own colour.
import numpy as np
from tailor import *

ID = 'adventurer_first'
STITCH = []          # (part name, points along a seam): build.py sews these into the maps
# HARD PIECES (docs/OUTFITS.md §9, the bulk map): each group moves as ONE rigid thing when the body under it is bulked in the Creator
# (a buckle does not swell). Every other part is cloth: each vertex follows the skin nearest to it.
HARD = {'buckle': ('buckle', 'buckle_bar', 'buckle_prong', 'belt_keeper'), 'strap_buckle': ('strap_buckle', 'strap_bar'), 'pouch': ('pouch', 'pouch_flap', 'pouch_strap', 'pouch_stud')}
X, Y, Z = np.eye(3)

def band_top(L):
    """The top of the shirt's collar band: under the jaw on both bodies (the neck is 36 to 38 mm from its base to the head's first
    vertices; at +46 mm the band cut into the chin and stood 8 to 13 mm off the throat, open at the top)."""
    return L['neck'] + min(.034, .88 * (L['chin'] - L['neck']))

def sleeve_weights(b, G, xk, x0, head=.15):
    """A sleeve's skin weights. Each ring vertex first reads the skin nearest to it; in the sleeve HEAD (the first `head` metres from
    the armhole) that reading is then evened out round each ring and along the sleeve. Read alone, two neighbours under the arm
    took their weights from different skin (one from the arm's underside, the next from the flank), so with the arm overhead one
    went up with the arm and the next stayed on the ribs: the saw-toothed armpit. Evened out, the underarm is shared between the
    flank and the arm ring by ring, which is what a gusset does: it stretches as one piece."""
    ns, n = G.shape[:2]; W = b.weights_at(G.reshape(-1, 3)).reshape(ns, n, -1); k = (1 - sstep(head * .6, head, np.asarray(xk) - x0))[:, None, None]
    for _ in range(14):
        ring = (np.roll(W, 1, 1) + np.roll(W, -1, 1) + 2 * W) / 4; along = ring.copy(); along[1:-1] = (ring[:-2] + ring[2:] + 2 * ring[1:-1]) / 4
        W = W * (1 - k) + along * k
    W = W.reshape(ns * n, -1); return W / W.sum(1, keepdims=True)

def _w(p, uvw): return {**p, 'uvw': np.full(len(p['F']), float(uvw))}
def sew(name, pts): STITCH.append((name, np.asarray(pts, float)))

def build(b):
    STITCH.clear()
    L = b.L; P = b.P; parts = []; add = parts.append
    yw, yn = L['waist'], L['neck']; zc = (L['chestZ'] + L['backZ']) / 2; wr = L['wrist']
    ax = np.abs(P[:, 0])
    notarm = [B[k] for k in B if 'Arm' in k or 'Hand' in k or 'Shoulder' in k]
    def trunkW(pts):
        W = b.weights_at(pts); W[:, notarm] = 0; return W / W.sum(1, keepdims=True)
    one = lambda n, name: np.tile(np.eye(len(B))[B[name]], (n, 1))
    def piping(pt, run, r, name, slot, chan='trim', closed=False, step=2):
        run = list(run[::step]) + ([run[-1]] if (len(run) - 1) % step else []); Pp, Fp, src = tube(pt['P'][run], r, 3, normal=unit(pt['P'][run] - pt['Bp'][run]), closed=closed); add(part(name, Pp, Fp, pt['W'][run][src], chan, 'braid', slot, sharp=180, uvf=tube.uv))
    def wire(path, r, name, W, sides=6, closed=True, chan='metal', mat='metal', slot='tops', normal=None):
        Pp, Fp, src = tube(path, r, sides, normal=normal, closed=closed); add(part(name, Pp, Fp, np.tile(W, (len(Pp), 1)), chan, mat, slot, sharp=180, uvf=tube.uv))

    yk = yn - .135; ny_ = unit(np.array([0, -1, .30])); capx = L['shoulder'] + .040       # the yoke's lower edge and its reach over the shoulder
    NECKX = .115; above = lambda c, d: c[1] > yn + d and abs(c[0]) < NECKX      # past the neckline (only at the neck: the female kit's arms stand higher than the base of her neck)
    scye = L['shoulder'] + .012                                                  # the armhole: where the sleeve is set in
    # ── coat, body: the body's own surface from the belt to the collar, open in a V, cut off at the armholes ──
    off = .015 + .004 * sstep(yn - .12, yn - .02, P[:, 1])
    vtop = .060; A = np.array([0, yw - .03, 0]); nl = unit(np.array([yn - A[1], -vtop, 0])); nr = nl * [-1, 1, 1]
    inV = lambda c, m=0: (c[2] > zc) and ((c - A) @ nl < m) and ((c - A) @ nr < m)
    armi = [B[k] for k in B if 'Arm' in k or 'Hand' in k]; armw = lambda c: float(b.weights_at(c[None] - off.mean() * 0)[0, armi].sum())
    coat, edge = shell(b, 'coat_body', (b.head < .3) & (P[:, 1] > yw - .08) & (ax < scye + .06), off, 'primary', 'wool', 'coat',
        cuts=[((0, yw - .012, 0), -Y, True), ((0, yn + .012, 0), Y, False), ((scye, 0, 0), X, False), ((-scye, 0, 0), -X, False), (A, nl, False), (A, nr, False)], relax=10,
        drop=lambda c: inV(c) or above(c, .012) or (abs(c[0]) > scye and armw(c) > .45))   # the armhole takes the ARM out, not the flank below it (a broad back is wider than the shoulder)
    add(coat if len(coat['F']) < 2300 else {**decimate(b, coat, 2300), 'name': 'coat_body'})
    for k, run in enumerate(chains(edge)):                 # braid down both edges of the V
        q = coat['P'][run]; m = (q[:, 2] > zc) & (np.abs(q[:, 0]) < vtop + .02) & (q[:, 1] > yw) & (q[:, 1] < yn + .005)
        if m.sum() > 6 and np.ptp(q[m][:, 1]) > .2:
            for sgn in (1, -1):
                sel = [v for v, ok, x in zip(run, m, q[:, 0]) if ok and x * sgn > 0]
                if len(sel) > 3:
                    sel.sort(key=lambda v: coat['P'][v][1]); piping(coat, sel, .0065, f'braid_v{sgn}', 'coat')
                    sew('coat_body', coat['P'][sel] + np.array([sgn * .016, 0, .001]))
    # ── sleeves: set in at the armhole, roomy over the upper arm, folds at the elbow, tapering into the cuff ──
    for sgn, side in ((1, 'Left'), (-1, 'Right')):
        aw = b.W[:, [B[side + 'Arm'], B[side + 'ForeArm'], B[side + 'Hand']]].sum(1); ash = (aw + b.W[:, B[side + 'Shoulder']] > .35) & (P[:, 0] * sgn > scye - .04)   # the arm, with the shoulder it is set into
        armf = b.F[ash[b.F].all(1)]; tree = BVHTree.FromPolygons([Vector(p) for p in P], armf.tolist()); av = P[ash]
        x0, x1, xe = scye - .020, wr - .026, L['elbow']; n = 22; a = np.arange(n) * 2 * np.pi / n
        xk = np.sort(np.concatenate([np.linspace(x0, xe - .07, 8), xe + np.arange(-5, 6) * .011, np.linspace(xe + .07, x1, 8)])); cs, rs = [], []
        for x in xk:
            sl = av[np.abs(av[:, 0] * sgn - x) < .016]; c = np.array([sgn * x, np.median(sl[:, 1]), np.median(sl[:, 2])]) if len(sl) > 3 else None
            cs.append(c); rs.append(b.ring(c, Z, Y, n, tree=tree, R=.3) if c is not None else np.full(n, np.nan))
        ok = [k for k in range(len(xk)) if cs[k] is not None and not np.isnan(rs[k]).any()]
        for k in range(len(xk)):                           # a station the arm's own faces do not close (at the armhole): the nearest that does
            if k not in ok: j = min(ok, key=lambda q: abs(q - k)); rs[k] = rs[j]; cs[k] = cs[j] + np.array([sgn * (xk[k] - xk[j]), 0, 0])
        G = []
        for k, x in enumerate(xk):
            u = (x - x0) / (x1 - x0); ease = .012 + .005 * np.sin(np.pi * min(u / .45, 1)) - .005 * sstep(.45, 1, u)
            el = np.exp(-((x - xe) / .05) ** 2); front = .5 + .5 * np.cos(a)                      # a = 0 is the front: the inside of the elbow, where cloth gathers
            fold = el * (.0012 + .0085 * front ** 1.5) * np.cos(2 * np.pi * (x - xe) / .036 + 1.1 * np.sin(a))   # gathered inside the elbow, smooth outside it, never a ring
            fore = sstep(xe + .03, xe + .09, x) * (1 - sstep(x1 - .05, x1, x)); twist = .0042 * fore * np.sin(2 * np.pi * (x - xe) / .085 + 2 * a * sgn)
            sag = .010 * np.exp(-((x - (x0 + xe) / 2) / .07) ** 2) * np.maximum(0, -np.sin(a))  # the upper sleeve hangs a little under the arm
            r = rs[k] + ease + fold + twist + sag + .008 * (1 - sstep(0, .10, u))                  # the sleeve head is full: the body's cloth lies inside it
            # (the sleeve head lies OVER the coat's body all the way: tucked under it at the first ring, the two sheets crossed each other
            # along a stepped line as soon as the arm went up)
            G.append(cs[k] + np.outer(np.cos(a), Z) * r[:, None] + np.outer(np.sin(a), Y) * r[:, None])
        G = np.array(G); P0 = G.reshape(-1, 3); F0 = grid_faces(len(G), n, True)
        U0 = grid_uv(G, True)[0]
        if (vnormals(P0, F0) * (P0 - np.repeat(np.array(cs), n, 0))).sum() < 0: F0 = F0[:, ::-1]; U0 = U0[:, ::-1]
        Wt = sleeve_weights(b, G, xk, x0); add(part('sleeve_' + side, P0, F0, Wt, 'primary', 'wool', 'coat', sharp=180, uvf=U0))
        ks = 0; Pp, Fp, src = tube(G[ks], .0048, 4, normal=unit(G[ks] - cs[ks]), closed=True); add(part('seam_' + side, Pp, Fp, Wt.reshape(len(G), n, -1)[ks][src], 'primary', 'wool2', 'coat', sharp=180, uvf=tube.uv))
        sew('sleeve_' + side, np.r_[G[ks + 1], G[ks + 1][:1]])
        # the cuff, turned back: four rings, real thickness, a piped edge
        cn = 20; ca = np.arange(cn) * 2 * np.pi / cn; xs = sgn * (wr - np.array([.008, .030, .060, .088])); Gc = []; cc = np.array([0, L['armY'], L['armZ']])
        for k, x in enumerate(xs):
            c = cc + [x, 0, 0]; r = b.ring(c, Z, Y, cn, tree=tree, R=.3) + (.016, .020, .026, .033)[k]; Gc.append(c + np.outer(np.cos(ca), Z) * r[:, None] + np.outer(np.sin(ca), Y) * r[:, None])
        Gc = np.array(Gc); Pp, Fp, rc = slab(Gc, .007, closed=True, centre=np.repeat(cc[None] + np.stack([xs, xs * 0, xs * 0], 1), cn, 0))
        add(part('cuff_' + side, Pp, Fp, one(len(Pp), side + 'ForeArm'), 'trim', 'wool', 'coat', sharp=50, uvw=slab_inner(Fp, len(Pp) // 2), uvf=slab.uv))
        wire(Gc[-1] - [sgn * .0035, 0, 0], .0046, 'cuff_edge_' + side, np.eye(len(B))[B[side + 'ForeArm']], sides=3, chan='primary', mat='braid', slot='coat', normal=unit(Gc[-1] - Gc[-1].mean(0)))
        sew('cuff_' + side, np.r_[Gc[-1] * .72 + Gc[-2] * .28, Gc[-1][:1] * .72 + Gc[-2][:1] * .28]); sew('cuff_' + side, np.r_[Gc[0] * .7 + Gc[1] * .3, Gc[0][:1] * .7 + Gc[1][:1] * .3])
        # palm glove: the hand's own surface to the knuckles
        g, _ = shell(b, 'glove_' + side, (P[:, 0] * sgn > wr - .09) , .0035, 'fixed', 'leather', 'gloves',
            cuts=[((sgn * (wr + .088), 0, 0), X * sgn, True), ((sgn * (wr - .045), 0, 0), -X * sgn, True)], rim=.0005)
        add(decimate(b, g, 540))
    # ── shoulder yoke: a second layer laid over the shoulders by ray, so its edge is one clean line; folded hem, piped ──
    yoff = .025 + .011 * sstep(L['shoulder'] - .06, L['shoulder'] + .01, ax)
    ysurf = surface(b, yoff, (b.head < .3) & (P[:, 1] > yk - .25) & (ax < L['elbow'])); C0 = np.array([0, yn - .16, zc])
    def hit(th, ph):
        d = np.array([np.sin(ph) * np.cos(th), np.cos(ph), np.sin(ph) * np.sin(th)]); h = ysurf.ray_cast(Vector(C0 + d * .9), Vector(-d), .9); return None if h[0] is None else np.array(h[0])
    def solve(fn, lo, hi, it=20):
        for _ in range(it):
            mid = (lo + hi) / 2
            if fn(mid) < 0: lo = mid
            else: hi = mid
        return (lo + hi) / 2
    def past(q): return 1.0 if q is None else max((q - np.array([0, yk, zc])) @ ny_, abs(q[0]) - capx)
    TH = np.radians(np.arange(-272, 94, 2.0))
    zn_ = float(np.median(P[b.neck > .5, 2])); YOKE_IN = .135
    # where the yoke starts, under the collar: where the cloth drops to the neckline, OR is 135 mm out from the neck's axis (the female
    # kit's shoulders stand ABOVE the base of her neck toward the arms: by height alone the start was never found there, the rows ran
    # backwards and the sheet tore at both shoulder tops; the male's start is at most 128 mm out, so his yoke is unchanged)
    ptop = np.array([solve(lambda ph: -1 if (q := hit(th, ph)) is None else max((yn + .004) - q[1], float(np.hypot(q[0], q[2] - zn_)) - YOKE_IN), .02, 1.3) for th in TH])
    pbot = np.array([solve(lambda ph: past(hit(th, ph)), ptop[k] + .02, 2.3) for k, th in enumerate(TH)])
    raw = pbot.copy()
    for _ in range(40): pbot[1:-1] = .25 * pbot[:-2] + .5 * pbot[1:-1] + .25 * pbot[2:]; pbot = np.minimum(pbot, raw)   # one tailored line, not the body's relief, and never past the cloth it lies on (the female kit's arms stand high: smoothed alone, the line ran off the shoulder's edge and the rays there met nothing: 28 torn points)
    row = lambda th, s: hit(th, (1 - s) * (np.interp(th, TH, ptop) + .012) + s * (np.interp(th, TH, pbot) - .006))
    vw = lambda y: vtop * (y - A[1]) / (yn - A[1])
    nyk, nxk = 7, 49; G = np.zeros((nyk, nxk, 3)); tvs = []; miss = 0
    for j, s_ in enumerate(np.linspace(.06, 1, nyk)):         # (the first of it lies under the collar)
        tv = solve(lambda th: 1 if (q := row(th, s_)) is None else q[0] - (vw(q[1]) + .014), np.radians(88), np.radians(20))    # the yoke's front edge follows the V
        for i, th in enumerate(np.linspace(tv, -np.pi - tv, nxk)):
            q = row(th, s_); G[j, i] = q if q is not None else G[j, i - 1]; miss += q is None
        tvs.append(round(float(np.degrees(tv)), 1))
    print('   yoke: front edge at', tvs, 'missed', miss)
    Pp, Fp, rc, fw = sheet(G, .0045, .009, centre=C0); add(part('yoke', Pp, Fp, b.weights_at(Pp), 'yoke', 'wool2', 'layer', sharp=50, uvw=fw, uvf=sheet.uv))
    path = np.concatenate([G[1:, 0], G[-1, 1:-1], G[::-1, -1][:-1]]); out_ = unit(path - C0); Pp, Fp, src = tube(path - out_ * .001, .0048, 3, normal=out_)
    add(part('braid_yoke', Pp, Fp, b.weights_at(path)[src], 'trim', 'braid', 'layer', sharp=180, uvf=tube.uv))
    sew('yoke', np.concatenate([(G[:, 0] * .5 + G[:, 1] * .5)[1:-1], G[-1, 1:-1] * .5 + G[-2, 1:-1] * .5, (G[:, -1] * .5 + G[:, -2] * .5)[-2:0:-1]]))
    # ── standing collar ──
    zn = float(np.median(P[b.neck > .5, 2])); n = 40; rows = [(yn + .002, .014), (yn + .026, .021), (yn + .05, .031)]; gap = 40        # it stands open: 9 to 26 mm clear of the shirt's band, so the throat is lit
    a = np.radians(np.linspace(90 + gap, 450 - gap, 21)); G = []
    for y, o in rows:
        r = b.ring(np.array([0, y, zn]), X, Z, n); rr = np.interp(np.degrees(a) % 360, np.arange(n + 1) * 360 / n, np.r_[r, r[:1]]) + o
        G.append(np.stack([rr * np.cos(a), np.full(len(a), y), zn + rr * np.sin(a)], 1))
    G = np.array(G); G[0, :, 1] -= .012 * np.abs(np.cos(a))      # the base sits down onto the shoulders at the sides
    Pp, Fp, rc = slab(G, .006, centre=[0, yn, zn]); W = trunkW(Pp) * .0 + one(len(Pp), 'Spine2') * .75 + one(len(Pp), 'Neck') * .25
    add(part('collar', Pp, Fp, W, 'primary', 'wool', 'coat', sharp=50, uvw=slab_inner(Fp, len(Pp) // 2), uvf=slab.uv))
    Pp, Fp, src = tube(G[-1], .0045, 4, normal=unit(G[-1] - G[-2])); add(part('braid_collar', Pp, Fp, W[:len(src)] * 0 + W[:1], 'trim', 'braid', 'coat', sharp=180, uvf=tube.uv))
    # ── shirt: quilted, high collar, seen in the V ──
    shirt, _ = shell(b, 'shirt', (b.head < .25) & (P[:, 1] > yw - .08) & (b.arm < .3), .006, 'secondary', 'quilt', 'layer',
        cuts=[((0, yw - .014, 0), -Y, True), ((0, yn + .018, 0), Y, True), ((0, yn - .03, 0), Y, False), ((.09, 0, 0), X, False), ((-.09, 0, 0), -X, False)],   # (it ends inside the band)
        drop=lambda c: c[1] < yn - .03 and (abs(c[0]) > .09 or c[2] < zc))
    add(_w(decimate(b, shirt, 520), .8))
    nb = 24; ab = np.arange(nb) * 2 * np.pi / nb; Gb = []                     # the shirt's own collar band: a clean edge at the throat
    yb = band_top(L)                                                          # it closes onto the neck at the top: nothing to look down into
    for y, o in ((yn + .006, .0090), ((yn + .006 + yb) / 2, .0070), (yb, .0050)):
        r = b.ring(np.array([0, y, zn]), X, Z, nb) + o; Gb.append(np.stack([r * np.cos(ab), np.full(nb, y), zn + r * np.sin(ab)], 1))
    Pp, Fp, rc = slab(np.array(Gb), .004, closed=True, centre=[0, yn, zn]); add(part('shirt_band', Pp, Fp, one(len(Pp), 'Neck') * .6 + one(len(Pp), 'Spine2') * .4, 'secondary', 'quilt', 'layer', sharp=50, uvw=slab_inner(Fp, len(Pp) // 2), uvf=slab.uv))
    # ── trousers ──
    trs, _ = shell(b, 'trousers', (P[:, 1] < yw + .08) & (b.arm < .5), .009, 'secondary', 'twill', 'shorts',
        cuts=[((0, yw + .012, 0), Y, True), ((0, L['knee'] - .09, 0), -Y, True)])
    add(_w(decimate(b, trs, 880), .4))
    # ── coat skirt: three hanging panels (two back vents, open at the front), hemmed, with a band at the hem ──
    y0, y1 = yw - .004, L['knee'] + .01; ny = 10; ys = np.linspace(y0, y1, ny); ns = 72; R = []
    for y in ys: R.append(b.ring(np.array([0, y, zc]), X, Z, ns))
    R = np.array(R); t = np.linspace(0, 1, ny)[:, None]; R = R + .018 + .062 * t ** 1.3                # (run: the knee came through the front panel at .050)
    for j in range(1, ny): R[j] = np.maximum(R[j], R[j - 1] + .003)          # it hangs from the hips: never back in under them
    def radius(j, deg):
        r = np.interp(deg % 360, np.arange(ns + 1) * 360 / ns, np.r_[R[j], R[j][:1]]); return r + .013 * t[j, 0] ** 1.2 * np.cos(np.radians(deg) * 9)   # soft folds, deeper toward the hem
    def skirtW(pts, tt, side):
        W = trunkW(pts); k0 = sstep(0, .25, tt)[:, None]; W = W * (1 - k0) + one(len(pts), 'Hips') * k0
        if side: k = sstep(.06, .45, tt)[:, None]; W = W * (1 - k) + one(len(pts), side + 'UpLeg') * k
        return W
    def panel(a0, a1, nx, j0, j1, out=0):
        G = np.zeros((j1 - j0, nx, 3))
        for j in range(j0, j1):
            deg = np.linspace(a0, a1, nx); r = radius(j, deg) + out; a = np.radians(deg); G[j - j0] = np.stack([r * np.cos(a), np.full(nx, ys[j]), zc + r * np.sin(a)], 1)
        return G
    vent, gf, jb = 27, 15, ny - 2
    for nm, a0, a1, nx, side in (('skirt_l', -90 + vent + 2, 90 - gf, 27, 'Left'), ('skirt_r', 90 + gf, 270 - vent - 2, 27, 'Right'), ('skirt_b', 270 - vent + 2, 270 + vent - 2, 11, None)):
        for band in (0, 1):
            j0, j1 = (0, ny) if not band else (jb, ny); G = panel(a0, a1, nx, j0, j1, out=.004 * band)
            if band: G[-1, :, 1] -= .004; G[0, :, 1] -= .012
            Pp, Fp, rc, fw = sheet(G, .005 if not band else .003, .012 if not band else .004, centre=[0, yw, zc]); tt = (rc[:, 0] + j0) / (ny - 1)
            add(part(nm + ('_band' if band else ''), Pp, Fp, skirtW(Pp, tt, side), 'trim' if band else 'primary', 'braid' if band else 'wool', 'coat', sharp=50, uvw=fw, uvf=sheet.uv))
            if not band: sew(nm, G[1:, 0] * .6 + G[1:, 1] * .4); sew(nm, G[1:, -1] * .6 + G[1:, -2] * .4)
            else: sew(nm + '_band', G[0] * .7 + G[1] * .3 + unit(G[0] - [0, 0, zc]) * [1, 0, 1] * .0005)
    # ── THE SKIRT'S SWING (docs/OUTFITS.md §9 "Swing"): chains of points the game hangs the panels from. The body's rig is not touched:
    # these are the OUTFIT's, and a game that does not swing draws the panels by the body weights above, as before. ──
    SWROWS = (2, 4, 6, ny - 1); panels = {}; sw_chains = []                  # the pin's row, then the three points hanging from it
    for nm, a0, a1, nc in (('skirt_l', -90 + vent + 2, 90 - gf, 7), ('skirt_r', 90 + gf, 270 - vent - 2, 7), ('skirt_b', 270 - vent + 2, 270 + vent - 2, 3)):
        degs = np.linspace(a0, a1, nc); panels[nm] = (degs, len(sw_chains))
        for dg in degs:
            pts = [[float(radius(j, dg) * np.cos(np.radians(dg))), float(ys[j]), float(zc + radius(j, dg) * np.sin(np.radians(dg)))] for j in SWROWS]
            sw_chains.append(dict(panel=nm, bone='Hips', anchor=pts[0], points=pts[1:]))
    nseg = len(SWROWS) - 1
    def swing_weights(name, pts):
        """Per vertex: up to four of the outfit's swing bones (bone = chain * 3 + link) and their weights; the weights add up to the
        share of the vertex that swings (0 above the pin's row), the rest stays on the body weights."""
        key = name.replace('_band', '') if name != 'belt_tail' else 'skirt_l'
        if key not in panels: return None
        degs, c0 = panels[key]; mid = (degs[0] + degs[-1]) / 2
        dg = np.degrees(np.arctan2(pts[:, 2] - zc, pts[:, 0])); dg = mid + (dg - mid + 180) % 360 - 180          # the angle, unwrapped round the panel's middle
        fc = np.interp(dg, degs, np.arange(len(degs))); ca = np.clip(np.floor(fc).astype(int), 0, len(degs) - 2); wb = fc - ca
        u = np.interp(-pts[:, 1], [-ys[j] for j in SWROWS], np.arange(nseg + 1))                                   # 0 at the pin's row .. 3 at the hem
        share = sstep(0, 1, (ys[1] - pts[:, 1]) / (ys[1] - ys[3]))                                                 # in over the two rows round the pin
        g = np.clip(u - .5, 0, nseg - 1); sa = np.clip(np.floor(g).astype(int), 0, nseg - 2); wl = g - sa           # a link takes over from the one above across the point between them
        J = np.stack([(c0 + ca) * nseg + sa, (c0 + ca) * nseg + sa + 1, (c0 + ca + 1) * nseg + sa, (c0 + ca + 1) * nseg + sa + 1], 1)
        Wg = np.stack([(1 - wb) * (1 - wl), (1 - wb) * wl, wb * (1 - wl), wb * wl], 1) * share[:, None]
        return J, Wg
    # what the cloth must stay outside of: the thighs, the shins and the seat, each riding ONE body bone (rest space; the game reads the bone, it writes nothing to it)
    caps = []
    for side, sg in (('Left', 1), ('Right', -1)):
        hip, knee, ankle = (np.array(b.J[side + k]) for k in ('UpLeg', 'Leg', 'Foot'))
        def girth(y_):                                     # the thigh's mean radius round the hip-knee line at a height
            c = hip + (knee - hip) * ((hip[1] - y_) / max(hip[1] - knee[1], 1e-6)); m = (b.w(side + 'UpLeg') > .6) & (np.abs(P[:, 1] - y_) < .02)
            return float(np.linalg.norm((P[m] - c)[:, [0, 2]], axis=1).mean())
        rt = max(girth(hip[1] * .7 + knee[1] * .3), girth(hip[1] * .3 + knee[1] * .7))
        rk = float(np.linalg.norm((P[(np.abs(P[:, 1] - knee[1]) < .02) & (P[:, 0] * sg > 0) & (b.leg > .6)] - knee)[:, [0, 2]], axis=1).mean())
        caps.append(dict(bone=side + 'UpLeg', a=[float(v) for v in hip * .8 + knee * .2], b=[float(v) for v in knee], r=round(rt + .018, 4)))            # (the flesh is not centred on the joints' line, and the trousers are 9 mm: at the mean + 10 the thigh's front came through, at its 90th percentile the side panels ballooned)
        caps.append(dict(bone=side + 'Leg', a=[float(v) for v in knee], b=[float(v) for v in knee * .55 + ankle * .45], r=round(rk + .004, 4)))
    hl, hr_ = np.array(b.J['LeftUpLeg']), np.array(b.J['RightUpLeg']); seat = R[2].mean() - (.018 + .062 * t[2, 0] ** 1.3)
    caps.append(dict(bone='Hips', a=[float(hl[0] * .5), float(hl[1]), zc], b=[float(hr_[0] * .5), float(hr_[1]), zc], r=round(float(seat * .78), 4)))
    b.swing = dict(info=dict(attributes=['_FEL_SWING_J', '_FEL_SWING_W'], links=nseg, chains=sw_chains, capsules=caps), weights=swing_weights)
    # ── belt, buckle, keeper, tail ──
    n = 36; a = np.arange(n) * 2 * np.pi / n; G = []
    for dy, o in ((.030, .0235), (.0, .0265), (-.030, .0235)):
        r = b.ring(np.array([0, yw + dy, zc]), X, Z, n) + o + (.003 if dy < 0 else 0); G.append(np.stack([r * np.cos(a), np.full(n, yw + dy), zc + r * np.sin(a)], 1))
    G = np.array(G); Pp, Fp, rc = slab(G, .006, closed=True, centre=[0, yw, zc]); add(part('belt', Pp, Fp, trunkW(Pp), 'fixed', 'leather', 'tops', sharp=50, uvw=slab_inner(Fp, len(Pp) // 2), uvf=slab.uv))
    for k in (0, 2): sew('belt', np.r_[G[k] * .78 + G[1] * .22, G[k][:1] * .78 + G[1][:1] * .22])
    fr = G[1, n // 4] + Z * .008; Wb = trunkW(fr[None])[0]
    wire(rrect(fr, X, Y, .066, .082, .016), .0055, 'buckle', Wb)                                  # a round-wire frame buckle, with a bar and a prong
    wire(np.array([fr - Y * .036, fr + Y * .036]) - Z * .002, .0042, 'buckle_bar', Wb, closed=False, normal=np.tile(Z, (2, 1)))
    wire(np.array([fr - Z * .001, fr + X * .016 + Z * .004, fr + X * .034 + Z * .0045]), .0030, 'buckle_prong', Wb, sides=4, closed=False, normal=np.tile(Z, (3, 1)))
    kq = G[1, n // 4 - 3]; ko = unit((kq - [0, yw, zc]) * [1, 0, 1]); Pp, Fp = bevel_box(kq + ko * .002, np.cross(Y, ko) * .008, Y * .036, ko * .0065, .003, 1); add(part('belt_keeper', Pp, Fp, trunkW(Pp), 'fixed', 'leather', 'tops', sharp=40))
    deg = np.linspace(90 - 9, 90 - 16, 3); G = np.array([np.stack([(radius(j, deg) + .012) * np.cos(np.radians(deg)), np.full(3, yw - .02 - .15 * k / 4), zc + (radius(j, deg) + .012) * np.sin(np.radians(deg))], 1) for k, j in enumerate([0, 0, 1, 1, 2])])
    Pp, Fp, rc = slab(G, .004, centre=[0, yw, zc]); add(part('belt_tail', Pp, Fp, skirtW(Pp, np.linspace(0, .3, 5)[rc[:, 0]], 'Left'), 'fixed', 'leather', 'tops', sharp=50, uvw=slab_inner(Fp, len(Pp) // 2), uvf=slab.uv))
    # ── chest strap: from the right shoulder to the left hip, with a buckle ──
    p1 = np.array([-.118, yn - .020, zc]); p2 = np.array([.15, yw + .035, zc]); c = (p1 + p2) / 2; u = unit(p2 - p1); nrm = unit(np.cross(u, Z)); n = 40; a = np.arange(n) * 2 * np.pi / n
    over = surface(b, .030 + .008 * sstep(L['shoulder'] - .06, L['shoulder'] + .01, ax), (b.head < .3) & (ax < capx + .05) & (P[:, 1] > yw - .15))   # it lies over the coat AND the yoke on the shoulder
    G = []
    for d in (-.017, 0, .017):
        cc = c + nrm * d; r = b.ring(cc, u, Z, n, tree=over) + .011 - .002 * abs(d) / .017; G.append(cc + np.outer(np.cos(a), u) * r[:, None] + np.outer(np.sin(a), Z) * r[:, None])
    def strapW(pts, rows):                                 # it moves as the yoke under it moves (the skin's own weights, the shoulder and arm included), evened out round each ring: by the trunk alone it stayed where it was when the female's shoulders came down from their rest, and cut through the yoke in a saw-toothed line
        W = b.weights_at(pts).reshape(rows, -1, len(B))
        for _ in range(6): W = (np.roll(W, 1, 1) + np.roll(W, -1, 1) + 2 * W) / 4
        return W.reshape(len(pts), -1)
    G = np.array(G); Pp, Fp, rc = slab(G, .005, closed=True, centre=c); add(part('strap', Pp, Fp, strapW(Pp, 6), 'fixed', 'leather', 'tops', sharp=50, uvw=slab_inner(Fp, len(Pp) // 2), uvf=slab.uv))
    for k in (0, 2): sew('strap', np.r_[G[k] * .75 + G[1] * .25, G[k][:1] * .75 + G[1][:1] * .25])
    k = int(np.argmax(G[1][:, 2] + .35 * G[1][:, 1] * (G[1][:, 2] > zc))); fr = G[1][k]; out = unit(fr - c); out = unit(out - (out @ nrm) * nrm); tng = unit(np.cross(nrm, out)); Ws = trunkW(fr[None])[0]
    wire(rrect(fr + out * .006, nrm, tng, .050, .044, .010), .0042, 'strap_buckle', Ws, normal=None); wire(np.array([fr - nrm * .022, fr + nrm * .022]) + out * .004, .0032, 'strap_bar', Ws, closed=False, normal=np.tile(out, (2, 1)))
    # ── a pouch on the belt at the right hip: rounded body, a flap with a curved edge, a closing strap and a stud ──
    G1 = b.ring(np.array([0, yw - .05, zc]), X, Z, 36); aa = np.radians(172); rr = G1[int(36 * 172 / 360)] + .052; pc = np.array([rr * np.cos(aa), yw - .058, zc + rr * np.sin(aa)]); po = unit(np.array([np.cos(aa), 0, np.sin(aa)])); ps = np.cross(Y, po)
    pw = lambda pts: skirtW(pts, np.full(len(pts), .12), 'Right')
    Pp, Fp = bevel_box(pc, ps * .042, Y * .050, po * .022, .009, 2); add(part('pouch', Pp, Fp, pw(Pp), 'fixed', 'leather', 'tops', sharp=40))
    us = np.linspace(-1, 1, 7); Gf = []
    for v_ in range(6):                                    # from the back of the top, over it and down the front, the lower edge curved
        rowp = []
        for u_ in us:
            drop_ = .050 + .016 * (1 - u_ ** 2)
            q = (pc + Y * .054 + po * (-.022 + .023 * v_) if v_ < 2 else pc + Y * (.054 - drop_ * (v_ - 2) / 3 - (.004 if v_ == 2 else 0)) + po * (.0265 + (.001 if v_ > 2 else -.003))) + ps * u_ * .0455
            rowp.append(q)
        Gf.append(rowp)
    Gf = np.array(Gf); Pp, Fp, rc, fw = sheet(Gf, .004, .004, centre=pc); add(part('pouch_flap', Pp, Fp, pw(Pp), 'fixed', 'suede', 'tops', sharp=40, uvw=fw, uvf=sheet.uv))
    sew('pouch_flap', np.concatenate([Gf[2:, 0] * .8 + Gf[2:, 1] * .2, Gf[-1, 1:-1] * .8 + Gf[-2, 1:-1] * .2, (Gf[2:, -1] * .8 + Gf[2:, -2] * .2)[::-1]]))
    Gs = np.array([[pc + Y * yy + po * (.031 if yy < .05 else .028) + ps * uu for uu in (-.009, .009)] for yy in (.052, .02, -.012, -.03)]); Pp, Fp, rc = slab(Gs, .003, centre=pc); add(part('pouch_strap', Pp, Fp, pw(Pp), 'fixed', 'leather', 'tops', sharp=50, uvf=slab.uv))
    Pp, Fp = bevel_box(pc - Y * .02 + po * .033, ps * .0055, Y * .0055, po * .004, .0028, 1); add(part('pouch_stud', Pp, Fp, pw(Pp), 'metal', 'metal', 'tops', sharp=60))
    # ── boots: knee high, folded top, a sole ──
    for sgn, side in ((1, 'Left'), (-1, 'Right')):
        lw = b.W[:, [B[side + 'Leg'], B[side + 'Foot'], B[side + 'ToeBase']]].sum(1); lf = b.F[(lw[b.F] > .5).all(1)]; tree = BVHTree.FromPolygons([Vector(p) for p in P], lf.tolist())
        foot = P[lw > .5]; n = 16; a = np.arange(n) * 2 * np.pi / n; ytop = L['knee'] - .055; yA = L['ankle'] + .055; rings = []
        cen = lambda y: np.array([np.median(foot[np.abs(foot[:, 1] - y) < .02, 0]), y, np.median(foot[np.abs(foot[:, 1] - y) < .02, 2])])
        def lay(c, u, v, o, R=.35):
            r = b.ring(c, u, v, n, tree=tree, R=R)
            if np.isnan(r).any(): print('   ring missed', side, np.round(c, 3), R); r = b.ring(c, u, v, n, tree=tree, R=.35)
            r = r + o; q = c + np.outer(np.cos(a), u) * r[:, None] + np.outer(np.sin(a), v) * r[:, None]; return q
        for k, y in enumerate(np.linspace(ytop, yA, 7)): rings.append(lay(cen(y), X, Z, .017 - .007 * sstep(0, 4, k)))
        cA = cen(yA); C = np.array([cA[0], yA, rings[-1][:, 2].max() + .004])                    # the crease at the front of the ankle
        rho0 = C[2] - cA[2]; fl = L['floor']; rho1 = (yA - fl) * .52
        for ph in (22.5, 45, 67.5, 90):
            f = np.radians(ph); d = np.array([0, -np.sin(f), -np.cos(f)]); rho = rho0 + (rho1 - rho0) * ph / 90; q = lay(C + d * rho, X, -d, .010, R=.11)
            rel = (q - C) @ d; q += np.outer(np.maximum(.004 - rel, 0), d); rings.append(q)
        z0 = C[2]; z1 = float(foot[:, 2].max()) + .006
        for k, z in enumerate(np.linspace(z0, z1, 7)[1:-1]):
            sl = foot[(np.abs(foot[:, 2] - z) < .012) & (foot[:, 1] < yA)]; c = np.array([np.median(sl[:, 0]), (sl[:, 1].max() + fl) / 2, z]); rings.append(lay(c, X, Y, .010, R=.09))
        G = np.array(rings); G[..., 1] = np.maximum(G[..., 1], fl - .004)
        tip = G[-1].mean(0) + Z * .022; P0 = np.concatenate([G.reshape(-1, 3), [tip]]); F0 = grid_faces(len(G), n, True); last = (len(G) - 1) * n
        F0 = np.concatenate([F0, np.array([[last + i, last + (i + 1) % n, len(P0) - 1] for i in range(n)])])
        if (vnormals(P0, F0)[:n] * (P0[:n] - P0[:n].mean(0))).sum() < 0: F0 = F0[:, ::-1]
        add(part('boot_' + side, P0, F0, b.weights_at(P0), 'fixed', 'leather', 'shoes', sharp=180))
        # the folded top: it comes up from INSIDE the boot's mouth, rolls over the lip and hangs down outside, clear of the leg all the way.
        # (It was a band 4 to 10 mm outside the boot and 5 mm thick, so at its top its inner face lay IN the boot's leather, 0.5 mm under
        # it: the two fought for the pixel and the bake read the fold's top as buried, which is the dark blotches on the fold tops.)
        Gt = np.array([rings[0] + (rings[0] - rings[0].mean(0)) * np.array([s_, 0, s_]) + Y * dy for s_, dy in ((-.04, -.008), (.10, .010), (.20, -.066))])
        Pp, Fp, rc = slab(Gt, .004, closed=True, centre=np.repeat(Gt.mean(1), n, 0)); add(part('boot_fold_' + side, Pp, Fp, one(len(Pp), side + 'Leg'), 'fixed', 'suede', 'shoes', sharp=50, uvw=slab_inner(Fp, len(Pp) // 2), uvf=slab.uv))
        # the sole: the boot's footprint, a little proud of it
        low = P0[P0[:, 1] < fl + .03][:, [0, 2]]; h = _hull_pts(low); cH = h.mean(0); h = cH + (h - cH) * 1.0 + unit(h - cH) * .006; m = len(h)
        top = np.stack([h[:, 0], np.full(m, fl + .010), h[:, 1]], 1); bot = np.stack([h[:, 0], np.full(m, fl - .014), h[:, 1]], 1); Ps = np.concatenate([top, bot, [[cH[0], fl - .014, cH[1]]], [[cH[0], fl + .010, cH[1]]]])
        Fs = [[i, (i + 1) % m, m + (i + 1) % m] for i in range(m)] + [[i, m + (i + 1) % m, m + i] for i in range(m)] + [[m + i, m + (i + 1) % m, 2 * m] for i in range(m)] + [[(i + 1) % m, i, 2 * m + 1] for i in range(m)]
        Fs = outward(Ps, np.array(Fs)); add(part('sole_' + side, Ps, Fs, b.weights_at(Ps + Y * .02), 'fixed', 'sole', 'shoes', sharp=40, uvw=.35))
    return parts

def _hull_pts(p):
    from tailor import _hull
    h = _hull(p); c = h.mean(0); ang = np.arctan2(h[:, 1] - c[1], h[:, 0] - c[0]); h = h[np.argsort(ang)]
    # an even 20-point outline
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[h, h[:1]], axis=0), axis=1))]; s = np.linspace(0, seg[-1], 21)[:-1]; hh = np.r_[h, h[:1]]
    return np.stack([np.interp(s, seg, hh[:, 0]), np.interp(s, seg, hh[:, 1])], 1)

def hide(b):
    """The skin not drawn under the outfit: everything below the shirt's collar (or out past the neck) and inside the gloves' knuckle line."""
    return dict(neckY=band_top(b.L) - .010, neckX=.10, handX=b.L['wrist'] + .078)

def hidden(b):
    h = hide(b); return ((b.P[:, 1] < h['neckY']) | (np.abs(b.P[:, 0]) > h['neckX'])) & (np.abs(b.P[:, 0]) < h['handX'])
