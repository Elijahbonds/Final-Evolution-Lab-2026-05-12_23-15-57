# adventurer_first ("Wayfarer Coat"): an ORIGINAL design, made from nothing but the kit body's own measurements.
# A knee-length travelling coat worn open over a quilted high-collared shirt: standing collar, shoulder yoke, turned-back cuffs,
# two back vents, a wide belt with a frame buckle and a hanging tail, a chest strap with a hip pouch, fitted trousers, palm gloves
# and knee boots with a folded top. Colours: main = the coat, second = shirt and trousers, trim = piping, hem band, cuffs and
# yoke edge, metal = buckles. Leather (belt, strap, boots, gloves) keeps its own colour.
import numpy as np
from tailor import *

ID = 'adventurer_first'
X, Y, Z = np.eye(3)

def build(b):
    L = b.L; P = b.P; parts = []; add = parts.append
    yw, yn = L['waist'], L['neck']; zc = (L['chestZ'] + L['backZ']) / 2; wr = L['wrist']
    ax = np.abs(P[:, 0])
    notarm = [B[k] for k in B if 'Arm' in k or 'Hand' in k or 'Shoulder' in k]
    def trunkW(pts):
        W = b.weights_at(pts); W[:, notarm] = 0; return W / W.sum(1, keepdims=True)
    one = lambda n, name: np.tile(np.eye(len(B))[B[name]], (n, 1))
    def piping(pt, run, r, name, slot, chan='trim', closed=False, step=2):
        run = list(run[::step]) + ([run[-1]] if (len(run) - 1) % step else []); Pp, Fp, src = tube(pt['P'][run], r, 3, normal=unit(pt['P'][run] - pt['Bp'][run]), closed=closed); add(part(name, Pp, Fp, pt['W'][run][src], chan, 'braid', slot, sharp=180))

    yk = yn - .135; ny_ = unit(np.array([0, -1, .30])); capx = L['shoulder'] + .085       # the yoke's lower edge and its reach over the shoulder
    NECKX = .115; above = lambda c, d: c[1] > yn + d and abs(c[0]) < NECKX      # past the neckline (only at the neck: the female kit's arms stand higher than the base of her neck)
    # ── coat, upper: the body's surface from the belt to the collar and the wrists, open in a V ──
    arm_t = sstep(L['shoulder'], wr, ax)
    off = .015 + .004 * sstep(yn - .12, yn - .02, P[:, 1]) * (1 - arm_t) + .012 * arm_t
    vtop = .060; A = np.array([0, yw - .03, 0]); nl = unit(np.array([yn - A[1], -vtop, 0])); nr = nl * [-1, 1, 1]
    inV = lambda c, m=0: (c[2] > zc) and ((c - A) @ nl < m) and ((c - A) @ nr < m)
    coat, edge = shell(b, 'coat_body', (b.head < .3) & (P[:, 1] > yw - .08), off, 'primary', 'wool', 'coat',
        cuts=[((0, yw - .012, 0), -Y, True), ((0, yn + .012, 0), Y, False), ((wr - .02, 0, 0), X, True), ((-wr + .02, 0, 0), -X, True), (A, nl, False), (A, nr, False)], relax=10,
        drop=lambda c: inV(c) or above(c, .012) or ((c - np.array([0, yk, zc])) @ ny_ < -.018 and abs(c[0]) < capx - .018 and not inV(c, .036)))   # what the yoke covers is not cut twice
    add(coat if len(coat['F']) < 4700 else {**decimate(b, coat, 4700), 'name': 'coat_body'})
    for k, run in enumerate(chains(edge)):                 # braid down both edges of the V
        q = coat['P'][run]; m = (q[:, 2] > zc) & (np.abs(q[:, 0]) < vtop + .02) & (q[:, 1] > yw) & (q[:, 1] < yn + .005)
        if m.sum() > 6 and np.ptp(q[m][:, 1]) > .2:
            for sgn in (1, -1):
                sel = [v for v, ok, x in zip(run, m, q[:, 0]) if ok and x * sgn > 0]
                if len(sel) > 3: sel.sort(key=lambda v: coat['P'][v][1]); piping(coat, sel, .0065, f'braid_v{sgn}', 'coat')
    # ── shoulder yoke: a second layer over the shoulders, deeper at the back ──
    yoke, ye = shell(b, 'yoke', (b.head < .3) & (P[:, 1] > yk - .2), off + .009, 'yoke', 'wool2', 'layer',
        cuts=[((0, yk, zc), ny_, True), ((0, yn + .010, 0), Y, False), ((capx, 0, 0), X, True), ((-capx, 0, 0), -X, True), (A, nl, False), (A, nr, False)], drop=lambda c: inV(c, .016) or above(c, .010), rim=.012, relax=10)
    add(yoke)
    for k, run in enumerate(chains(ye)):
        q = yoke['P'][run]; m = (q[:, 1] < yn - .01)
        sel = [v for v, ok in zip(run, m) if ok]
        if len(sel) > 8: piping(yoke, sel, .005, f'braid_y{k}', 'layer')
    # ── standing collar ──
    zn = float(np.median(P[b.neck > .5, 2])); n = 40; rows = [(yn + .002, .013), (yn + .026, .017), (yn + .05, .024)]; gap = 40
    a = np.radians(np.linspace(90 + gap, 450 - gap, 21)); G = []
    for y, o in rows:
        r = b.ring(np.array([0, y, zn]), X, Z, n); rr = np.interp(np.degrees(a) % 360, np.arange(n + 1) * 360 / n, np.r_[r, r[:1]]) + o
        G.append(np.stack([rr * np.cos(a), np.full(len(a), y), zn + rr * np.sin(a)], 1))
    G = np.array(G); G[0, :, 1] -= .012 * np.abs(np.cos(a))      # the base sits down onto the shoulders at the sides
    Pp, Fp, rc = slab(G, .006, centre=[0, yn, zn]); W = trunkW(Pp) * .0 + one(len(Pp), 'Spine2') * .75 + one(len(Pp), 'Neck') * .25
    add(part('collar', Pp, Fp, W, 'primary', 'wool', 'coat', sharp=50))
    Pp, Fp, src = tube(G[-1], .0045, 4, normal=unit(G[-1] - G[-2])); add(part('braid_collar', Pp, Fp, W[:len(src)] * 0 + W[:1], 'trim', 'braid', 'coat', sharp=180))
    # ── shirt: quilted, high collar, seen in the V ──
    shirt, _ = shell(b, 'shirt', (b.head < .25) & (P[:, 1] > yw - .08) & (b.arm < .3), .006, 'secondary', 'quilt', 'layer',
        cuts=[((0, yw - .014, 0), -Y, True), ((0, yn + .040, 0), Y, True), ((0, yn - .03, 0), Y, False), ((.09, 0, 0), X, False), ((-.09, 0, 0), -X, False)],
        drop=lambda c: c[1] < yn - .03 and (abs(c[0]) > .09 or c[2] < zc))
    add(decimate(b, shirt, 800))
    # ── cuffs, turned back ──
    for sgn, side in ((1, 'Left'), (-1, 'Right')):
        armf = b.F[(b.W[:, [B[side + 'ForeArm'], B[side + 'Hand'], B[side + 'Arm']]].sum(1)[b.F] > .5).all(1)]; tree = BVHTree.FromPolygons([Vector(p) for p in P], armf.tolist())
        xs = sgn * np.array([wr - .012, wr - .045, wr - .085]); G = []; n = 16
        for k, x in enumerate(xs):
            c = np.array([x, L['armY'], L['armZ']]); r = b.ring(c, Z, Y, n, tree=tree, R=.3) + .012 + .012 * (1 - k / 2) + (.008 + .010 * k / 2) + .003 * k
            a = np.arange(n) * 2 * np.pi / n; G.append(c + np.outer(np.cos(a), Z) * r[:, None] + np.outer(np.sin(a), Y) * r[:, None])
        G = np.array(G); Pp, Fp, rc = slab(G, .006, closed=True, centre=np.repeat(np.stack([xs, np.full(3, L['armY']), np.full(3, L['armZ'])], 1), n, 0))
        add(part('cuff_' + side, Pp, Fp, one(len(Pp), side + 'ForeArm'), 'trim', 'wool', 'coat', sharp=50))
        # palm glove: the hand's own surface to the knuckles
        g, _ = shell(b, 'glove_' + side, (P[:, 0] * sgn > wr - .09) , .0035, 'fixed', 'leather', 'gloves',
            cuts=[((sgn * (wr + .088), 0, 0), X * sgn, True), ((sgn * (wr - .045), 0, 0), -X * sgn, True)], rim=.0005)
        add(decimate(b, g, 540))
    # ── trousers ──
    trs, _ = shell(b, 'trousers', (P[:, 1] < yw + .08) & (b.arm < .5), .009, 'secondary', 'twill', 'shorts',
        cuts=[((0, yw + .012, 0), Y, True), ((0, L['knee'] - .09, 0), -Y, True)])
    add(decimate(b, trs, 1500))
    # ── coat skirt: three hanging panels (two back vents, open at the front), with a band at the hem ──
    y0, y1 = yw - .004, L['knee'] + .01; ny = 10; ys = np.linspace(y0, y1, ny); ns = 72; R = []
    for y in ys: R.append(b.ring(np.array([0, y, zc]), X, Z, ns))
    R = np.array(R); t = np.linspace(0, 1, ny)[:, None]; R = R + .018 + .050 * t ** 1.3
    for j in range(1, ny): R[j] = np.maximum(R[j], R[j - 1] + .003)          # it hangs from the hips: never back in under them
    def radius(j, deg):
        r = np.interp(deg % 360, np.arange(ns + 1) * 360 / ns, np.r_[R[j], R[j][:1]]); return r + .010 * t[j, 0] * np.cos(np.radians(deg) * 9)   # soft folds, deeper toward the hem
    def skirtW(pts, tt, side):
        W = trunkW(pts); k0 = sstep(0, .25, tt)[:, None]; W = W * (1 - k0) + one(len(pts), 'Hips') * k0
        if side: k = (sstep(.06, .5, tt) * .92)[:, None]; W = W * (1 - k) + one(len(pts), side + 'UpLeg') * k
        return W
    def panel(a0, a1, nx, j0, j1, out=0):
        G = np.zeros((j1 - j0, nx, 3))
        for j in range(j0, j1):
            deg = np.linspace(a0, a1, nx); r = radius(j, deg) + out; a = np.radians(deg); G[j - j0] = np.stack([r * np.cos(a), np.full(nx, ys[j]), zc + r * np.sin(a)], 1)
        return G
    vent, gf, jb = 27, 15, ny - 2
    for nm, a0, a1, nx, side in (('skirt_l', -90 + vent + 2, 90 - gf, 19, 'Left'), ('skirt_r', 90 + gf, 270 - vent - 2, 19, 'Right'), ('skirt_b', 270 - vent + 2, 270 + vent - 2, 9, None)):
        for band in (0, 1):
            j0, j1 = (0, ny) if not band else (jb, ny); G = panel(a0, a1, nx, j0, j1, out=.0035 * band)
            if band: G[-1, :, 1] -= .004; G[0, :, 1] -= .012
            Pp, Fp, rc = slab(G, .006 if not band else .003, centre=[0, yw, zc]); tt = (rc[:, 0] + j0) / (ny - 1)
            add(part(nm + ('_band' if band else ''), Pp, Fp, skirtW(Pp, tt, side), 'trim' if band else 'primary', 'braid' if band else 'wool', 'coat', sharp=50))
    # ── belt, buckle, tail ──
    n = 36; a = np.arange(n) * 2 * np.pi / n; G = []
    for dy, o in ((.030, .0235), (.0, .0265), (-.030, .0235)):
        r = b.ring(np.array([0, yw + dy, zc]), X, Z, n) + o + (.003 if dy < 0 else 0); G.append(np.stack([r * np.cos(a), np.full(n, yw + dy), zc + r * np.sin(a)], 1))
    G = np.array(G); Pp, Fp, rc = slab(G, .006, closed=True, centre=[0, yw, zc]); add(part('belt', Pp, Fp, trunkW(Pp), 'fixed', 'leather', 'tops', sharp=50))
    fr = G[1, n // 4]; Pp, Fp = frame(fr + Z * .006, X, Y, Z, .062, .078, .011, .010); add(part('buckle', Pp, Fp, trunkW(Pp), 'metal', 'metal', 'tops', sharp=30))
    deg = np.linspace(90 - 9, 90 - 16, 3); G = np.array([np.stack([(radius(j, deg) + .012) * np.cos(np.radians(deg)), np.full(3, yw - .02 - .15 * k / 4), zc + (radius(j, deg) + .012) * np.sin(np.radians(deg))], 1) for k, j in enumerate([0, 0, 1, 1, 2])])
    Pp, Fp, rc = slab(G, .004, centre=[0, yw, zc]); add(part('belt_tail', Pp, Fp, skirtW(Pp, np.linspace(0, .3, 5)[rc[:, 0]], 'Left'), 'fixed', 'leather', 'tops', sharp=50))
    # ── chest strap: from the right shoulder to the left hip, with a buckle ──
    p1 = np.array([-.085, yn - .012, zc]); p2 = np.array([.15, yw + .035, zc]); c = (p1 + p2) / 2; u = unit(p2 - p1); nrm = unit(np.cross(u, Z)); n = 40; a = np.arange(n) * 2 * np.pi / n
    G = []
    for d in (-.017, 0, .017):
        cc = c + nrm * d; r = b.ring(cc, u, Z, n) + .038 - .002 * abs(d) / .017; G.append(cc + np.outer(np.cos(a), u) * r[:, None] + np.outer(np.sin(a), Z) * r[:, None])
    G = np.array(G); Pp, Fp, rc = slab(G, .005, closed=True, centre=c); add(part('strap', Pp, Fp, trunkW(Pp), 'fixed', 'leather', 'tops', sharp=50))
    k = int(np.argmax(G[1][:, 2] + .35 * G[1][:, 1] * (G[1][:, 2] > zc))); fr = G[1][k]; out = unit(fr - c); out = unit(out - (out @ nrm) * nrm); tng = unit(np.cross(nrm, out))
    Pp, Fp = frame(fr + out * .004, nrm, tng, out, .046, .040, .008, .008); add(part('strap_buckle', Pp, Fp, trunkW(Pp), 'metal', 'metal', 'tops', sharp=30))
    # a pouch on the belt at the right hip
    k = int(n * 172 / 360); G1 = b.ring(np.array([0, yw - .05, zc]), X, Z, 36); aa = np.radians(172); rr = G1[int(36 * 172 / 360)] + .050; pc = np.array([rr * np.cos(aa), yw - .055, zc + rr * np.sin(aa)]); po = unit(np.array([np.cos(aa), 0, np.sin(aa)]))
    Pp, Fp = join([(lambda p, f: (p, outward(p, f)))(*box(pc, np.cross(Y, po) * .042, Y * .05, po * .022)), (lambda p, f: (p, outward(p, f)))(*box(pc + Y * .028 + po * .004, np.cross(Y, po) * .045, Y * .026, po * .024))])
    add(part('pouch', Pp, Fp, skirtW(Pp, np.full(len(Pp), .12), 'Right'), 'fixed', 'leather', 'tops', sharp=30))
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
        # the folded top
        Gt = np.array([rings[0] + (rings[0] - rings[0].mean(0)) * np.array([s_, 0, s_]) + Y * dy for s_, dy in ((.07, .010), (.11, -.03), (.16, -.07))])
        Pp, Fp, rc = slab(Gt, .005, closed=True, centre=np.repeat(Gt.mean(1), n, 0)); add(part('boot_fold_' + side, Pp, Fp, one(len(Pp), side + 'Leg'), 'fixed', 'suede', 'shoes', sharp=50))
        # the sole: the boot's footprint, a little proud of it
        low = P0[P0[:, 1] < fl + .03][:, [0, 2]]; h = _hull_pts(low); cH = h.mean(0); h = cH + (h - cH) * 1.0 + unit(h - cH) * .006; m = len(h)
        top = np.stack([h[:, 0], np.full(m, fl + .010), h[:, 1]], 1); bot = np.stack([h[:, 0], np.full(m, fl - .014), h[:, 1]], 1); Ps = np.concatenate([top, bot, [[cH[0], fl - .014, cH[1]]], [[cH[0], fl + .010, cH[1]]]])
        Fs = [[i, (i + 1) % m, m + (i + 1) % m] for i in range(m)] + [[i, m + (i + 1) % m, m + i] for i in range(m)] + [[m + i, m + (i + 1) % m, 2 * m] for i in range(m)] + [[(i + 1) % m, i, 2 * m + 1] for i in range(m)]
        Fs = outward(Ps, np.array(Fs)); add(part('sole_' + side, Ps, Fs, b.weights_at(Ps + Y * .02), 'fixed', 'sole', 'shoes', sharp=40))
    return parts

def _hull_pts(p):
    from tailor import _hull
    h = _hull(p); c = h.mean(0); ang = np.arctan2(h[:, 1] - c[1], h[:, 0] - c[0]); h = h[np.argsort(ang)]
    # an even 20-point outline
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[h, h[:1]], axis=0), axis=1))]; s = np.linspace(0, seg[-1], 21)[:-1]; hh = np.r_[h, h[:1]]
    return np.stack([np.interp(s, seg, hh[:, 0]), np.interp(s, seg, hh[:, 1])], 1)

def hide(b):
    """The skin not drawn under the outfit: everything below the shirt's collar (or out past the neck) and inside the gloves' knuckle line."""
    return dict(neckY=b.L['neck'] + .028, neckX=.10, handX=b.L['wrist'] + .078)

def hidden(b):
    h = hide(b); return ((b.P[:, 1] < h['neckY']) | (np.abs(b.P[:, 0]) > h['neckX'])) & (np.abs(b.P[:, 0]) < h['handX'])
