# skin_maps.py: the skin's two texture sets. Muscle relief and shine come from one CC0 skin ("skin male african middleage", Mindfront,
# MakeHuman community) and fine colour detail from the CC0 skin the spec names; the colour itself is built here from melanin and blood.
from cloth_maps import *
from scipy.ndimage import map_coordinates, gaussian_filter
def islands(uv, F):
    c = components(F, len(uv)); return c
def pack(uv, F, size, pad=6, aspect=1.0):
    """The UV islands these faces use, packed again at the largest one scale that fits. → new uv."""
    c = components(F, len(uv)); used = np.unique(F); ids = np.unique(c[used]); box = [(uv[used][c[used] == i].min(0), uv[used][c[used] == i].max(0), i) for i in ids]; g = pad / size
    def place(s):
        o = {}; x = y = h = 0.0
        for lo, hi, i in sorted(box, key=lambda q: -(q[1] - q[0])[1]):
            w, t = (hi - lo) * s + 2 * g
            if x + w > 1: x = 0; y += h; h = 0
            if x + w > 1 or y + t > 1: return None
            o[i] = (np.array([x + g, y + g]), lo); x += w; h = max(h, t)
        return o
    a, b = .2, 6.0
    for _ in range(40): m = (a + b) / 2; a, b = (m, b) if place(m) else (a, m)
    o = place(a); out = uv.copy()
    for i, (at, lo) in o.items(): k = c == i; out[k] = (uv[k] - lo) * a + at
    return out, a
def sample(img, uv):
    H, W = img.shape[:2]; y, x = uv[:, 1] * H - .5, uv[:, 0] * W - .5; return np.stack([map_coordinates(img[..., k], [y, x], order=3, mode='nearest', prefilter=False) if False else map_coordinates(img[..., k], [y, x], order=1, mode='nearest') for k in range(img.shape[2])], 1)

# ── where hair grows, in the reference head's own places ──
def around(c):
    """A place on the reference head, unrolled: metres round it from the nose (one side stands for both), and height."""
    return np.stack([np.arctan2(np.abs(c[:, 0]), c[:, 2] - .03) * .080, c[:, 1]], 1)
def edge_distance(c, line):
    """Metres inside (+) or outside (-) a closed outline [[degrees round from the nose, height], ...] on the unrolled head."""
    from cloth import points_in_poly
    q = around(c); p = np.array(line, float); p[:, 0] = np.radians(p[:, 0]) * .080; d = np.full(len(q), 9.)
    for a, b in zip(p, np.roll(p, -1, 0)): t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a) + 1e-12), 0, 1); d = np.minimum(d, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1))
    far = p.copy(); return np.where(points_in_poly(q, far), d, -d)
def hair_edge(c, who): L = who['hair']['line']; return edge_distance(c, [[-90, L[0][1]]] + L + [[270, L[-1][1]], [270, 1.90], [-90, 1.90]])      # it runs on past the middle: the nose's line and the nape's are not edges
def ear_free(c, near=(.98, 1.30)):
    """0 on the ear and just round it, 1 where hair may grow: a tilted oval seen from the side, measured on the reference head."""
    z, y = c[:, 2] - .037, c[:, 1] - 1.584; u, v = z * .97 + y * .24, y * .97 - z * .24; side = smoothstep(.045, .055, np.abs(c[:, 0])); return 1 - side * (1 - smoothstep(*near, np.sqrt((u / .0225) ** 2 + (v / .0350) ** 2)))
def fade_width(c, who):
    """How far the painted crop takes to come in from the hairline: a soft edge over the face, a long barber's fade at the sides and the nape."""
    h = who['hair']; a = np.abs(around(c)[:, 0]); return h.get('fade', .02) + (h.get('fade_side', h.get('fade', .02)) - h.get('fade', .02)) * smoothstep(48, 72, a)
def beard_edge(c, who): return edge_distance(c, who['beard']['line']) if who.get('beard') else np.full(len(c), -9.)

MELANIN, BLOOD = np.array([.62, 1.0, 1.42]), np.array([.10, 1.0, .72])      # how much each takes out of red, green and blue
def on_brow(q, V, F, U):
    """Points of skin near the brow's own mesh → its picture's places, by the nearest point ON it (never between two of its pieces), how far, and how far past its edge (there the picture's last pixels would smear)."""
    from mathutils.bvhtree import BVHTree; from mathutils import Vector
    t = BVHTree.FromPolygons(V.tolist(), F.tolist()); hit = [t.find_nearest(Vector(p.tolist())) for p in q]; f = F[[h[2] for h in hit]]; p = np.array([tuple(h[0]) for h in hit]); N = np.array([tuple(h[1]) for h in hit]); a, b, c = (V[f[:, k]] for k in range(3)); u, v, w = b - a, c - a, p - a; d00, d01, d11, d20, d21 = (u * u).sum(1), (u * v).sum(1), (v * v).sum(1), (w * u).sum(1), (w * v).sum(1); den = d00 * d11 - d01 * d01 + 1e-18
    y, z = np.clip((d11 * d20 - d01 * d21) / den, 0, 1), np.clip((d00 * d21 - d01 * d20) / den, 0, 1); return U[f[:, 0]] * (1 - y - z)[:, None] + U[f[:, 1]] * y[:, None] + U[f[:, 2]] * z[:, None], np.array([h[3] for h in hit]), np.linalg.norm((q - p) - N * ((q - p) * N).sum(1, keepdims=True), axis=1)
def turn_of(uv, old, F):
    """Per corner point: (cos, sin) of the turn that carries a direction on the photo's chart to the same direction on ours (in normal-map axes: x right, y up).
    Each triangle has its own; the points take the mean of the triangles round them, twice over, and a pixel blends its three points: a turn that jumps
    from triangle to triangle cuts the relief into facets, which showed as hard-edged patches on the neck."""
    a, b = uv[F[:, 1]] - uv[F[:, 0]], uv[F[:, 2]] - uv[F[:, 0]]; c, d = old[F[:, 1]] - old[F[:, 0]], old[F[:, 2]] - old[F[:, 0]]; de = c[:, 0] * d[:, 1] - c[:, 1] * d[:, 0]; de = np.where(np.abs(de) < 1e-14, 1e-14, de); M = lambda i: np.stack([(a[:, i] * d[:, 1] - b[:, i] * c[:, 1]) / de, (b[:, i] * c[:, 0] - a[:, i] * d[:, 0]) / de], 1)
    x, y = M(0), M(1); q = np.stack([x[:, 0] + y[:, 1], -(y[:, 0] - x[:, 1])], 1); q = q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9); ar = np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])[:, None] + 1e-12; n = len(uv); v = None
    for _ in range(3): v = sum(np.stack([np.bincount(F[:, k], (q * ar)[:, j], n) for j in range(2)], 1) for k in range(3)); v /= np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12); q = v[F].mean(1)
    return v      # each triangle's was the nearest pure turn; the picture's rows run down, so its sine is reversed
def bake_skin(size, P, N, F, uv_new, uv_old, src, masks, ao, C, who, b, face=False, brows=None, rows=None, scalp=True, parts=None):
    """One of the skin's two texture sets. Its colour is made the way skin's is: a tone, then more or less melanin and more or less blood
    from place to place; the CC0 photo skin gives only its fine detail. C: each vertex's place on the reference body."""
    h, w = size if isinstance(size, tuple) else (size, size); tri, bc = raster(uv_new, F, w, h); m = tri >= 0; q = lerp(P, F, tri, bc)[m]; c = lerp(C, F, tri, bc)[m]; n = lerp(N, F, tri, bc)[m]; n /= np.linalg.norm(n, axis=1, keepdims=True); uo = lerp(uv_old, F, tri, bc)[m]; z = np.zeros(len(q)); M = {k: lerp(v, F, tri, bc)[m][:, 0] for k, v in masks.items()}; g = lambda k: M.get(k, z); a = lerp(ao, F, tri, bc)[m][:, 0]
    sk = who['skin']; tone = np.array(sk['tone']); lips, nose, cheek, eyesm = g('lips'), g('nose'), g('cheek'), g('eyes'); L_ = np.array([.2126, .7152, .0722])
    f1, f2, f3 = (fbm(q + o, k, sd, 3) - .5 for o, k, sd in ((0, 22, 3), (3, 70, 5), (7, 240, 9)))      # patches of 5 cm, 1.5 cm and 4 mm
    # ── the photo's detail, its own shading and hue left behind ──
    lum = lambda im: linear(sample(im, uo)) @ L_
    fine = lum(src['base']) / np.maximum(lum(src['blur']), 1e-3); plain = g('plain'); fine = np.clip(fine, .72, 1.28); broad = lum(src['blur']) / src['mid']; palm = smoothstep(1.55, 2.6, broad) * smoothstep(.485, .520, np.abs(q[:, 0])) if not face else z
    if face:      # the photo's own cuts run through the neck: its detail fades out towards the edge where the head's sheet meets the body's, from both sides
        w_ = weld_ids(P); e_ = np.sort(np.concatenate([w_[F[:, [0, 1]]], w_[F[:, [1, 2]]], w_[F[:, [2, 0]]]]), 1); e_, k_ = np.unique(e_, axis=0, return_counts=True); ring = np.isin(w_, e_[k_ == 1]) & (C[:, 1] < 1.537) & (C[:, 2] < .115); toj = cKDTree(P[ring]).query(q)[0] if ring.any() else z + 1; up_ = smoothstep(.040, .008, toj); print('neck edge', int(ring.sum()), 'points')
    else: up_ = smoothstep(1.462, 1.482, c[:, 1])
    fine = fine * (1 - up_) + up_; broad = broad * (1 - up_) + up_
    if not face: fine = np.maximum(fine, .97);  fine = fine * (1 - plain) + plain; broad = broad * (1 - plain) + plain      # no body hair; plain is 1 under the clothes: even skin and nothing else, like a shop figure's
    else: under_ = smoothstep(-.012, .004, hair_edge(c, who)); fine = fine * (1 - under_) + under_      # the photo's own scalp is blotched
    # ── melanin and blood, place by place ──
    mel = .17 * f1 + .17 * f2 + .12 * f3; blood = .30 * (fbm(q + 11, 30, 13, 3) - .5) + .28 * (fbm(q + 5, 110, 17, 3) - .5)
    near = lambda p, r0, r1: smoothstep(r1, r0, np.linalg.norm(q - np.asarray(p), axis=1))
    under_jaw = smoothstep(1.535, 1.505, c[:, 1]) * smoothstep(1.435, 1.490, c[:, 1]); mel += .14 * under_jaw      # the same shade on both sheets, gone before the shirt: on one sheet only it drew a line round the neck
    if face:
        eye = np.zeros(len(q)); bag = np.zeros(len(q))
        for (e, r) in b['eyes']: v = q - e; eye = np.maximum(eye, np.exp(-((v[:, 0] / .021) ** 2 + ((v[:, 1] - .002) / .0135) ** 2))); bag = np.maximum(bag, np.exp(-((v[:, 0] / .016) ** 2 + ((v[:, 1] + .0145) / .0060) ** 2)))
        fore = smoothstep(1.632, 1.655, c[:, 1]) * (c[:, 2] > .06); temple = smoothstep(.045, .062, np.abs(c[:, 0])) * smoothstep(1.60, 1.63, c[:, 1]) * (c[:, 2] > .03); chinf = near([0, 0, 0], 0, 1) * 0
        cheek = cheek * smoothstep(1.540, 1.566, c[:, 1]); mel += sk.get('sockets', 1.) * (.34 * eye + .16 * bag) + sk.get('fore', .10) * fore + .16 * temple - .13 * cheek * smoothstep(1.545, 1.575, c[:, 1]) - .10 * np.exp(-((c[:, 0] / .006) ** 2)) * (c[:, 1] > 1.575) * (c[:, 1] < 1.625); soft_ = 1 - sk.get('folds', 1.0); mel += (.16 - .22 * soft_) * np.exp(-(((np.abs(c[:, 0]) - .017) / .006) ** 2 + ((c[:, 1] - 1.560) / .008) ** 2)) - .20 * soft_ * np.exp(-(((np.abs(c[:, 0]) - .050) / .014) ** 2 + ((c[:, 1] - 1.548) / .014) ** 2)) * (c[:, 2] > .02)      # the sockets, the folds beside the nose
        blood += sk.get('nose_blood', .30) * nose + .25 * cheek + .15 * g('ears') + sk.get('eye_blood', .18) * eye + .10 * np.exp(-((c[:, 1] - 1.505) / .012) ** 2) * (np.abs(c[:, 0]) < .02)
    else:
        J = b['rig'].at; Wf = {}
        for s_ in ('Left', 'Right'):
            back = lambda p, r0, r1, d: near(p, r0, r1) * smoothstep(-.1, .5, n @ np.array(d, float)); el, kn = back(J[B[s_ + 'ForeArm']] + [0, 0, -.035], .010, .042, [0, 0, -1]), back(J[B[s_ + 'Leg']] + [0, .01, .055], .018, .060, [0, 0, 1]); mel += .52 * el + .40 * kn; blood += .42 * el + .34 * kn
        for hd in b['hands']:
            out = np.array([0, 1., 0])
            for f in range(5):
                for k_ in range(3): v = near(hd.get('at', hd['J'])[f, k_], .002, .0115 if k_ else .0135) * smoothstep(-.1, .7, n @ (hd['back'][f, k_] if 'back' in hd else out)); mel += .26 * v; blood += .30 * v
                tip = near(hd.get('at', hd['J'])[f, 3], .004, .016); blood += .34 * tip
        mel += -.20 * smoothstep(.35, .9, -n[:, 1]) * (np.abs(q[:, 0]) > .22) * (1 - palm)      # the inside of the arm is lighter
    depth = sk.get('melanin', 1.0); col = tone * np.exp(-(mel * depth)[:, None] * MELANIN - blood[:, None] * sk.get('blood', 1.0) * BLOOD * .55); col = col * np.exp(blood * .10)[:, None]
    nk = sk.get('neck', 0.) * smoothstep(1.43, 1.49, c[:, 1]) * smoothstep(1.575, 1.535, c[:, 1]) * smoothstep(.100, .070, c[:, 2])      # the neck stands in the jaw's shade: the same rule on both sheets, so the join never shows
    if not face and nk.any(): col = col * (1 - nk)[:, None]
    if not face and sk.get('legs'): col = col * (1 - sk['legs'] * smoothstep(.80, .55, q[:, 1]))[:, None]      # legs deeper than the face
    if face and (sk.get('side') or nk.any()): col = col * (1 - np.maximum(sk.get('side', 0.) * g('side'), nk))[:, None]      # the sides of the face turn away: a little deeper than the front
    if face and sk.get('eye_dark'): col = col * (1 - sk['eye_dark'] * np.clip(eye, 0, 1))[:, None]
    if face and sk.get('eye_cool'): col[:, 0] *= 1 - sk['eye_cool'] * np.clip(eye + bag, 0, 1)      # deep-set eyes read as shade, not as sore
    col = col * (fine ** sk.get('detail', .8))[:, None] * (np.clip(broad, .7, 1.25) ** .25)[:, None]
    # the face came out 38% darker than the arms (measured in the map, 2026-12-24) where a person's is a shade darker: both drawn toward the tone asked for. assumption: .18 and .13 by eye
    col = col * ((1 + .18 * smoothstep(1.50, 1.565, c[:, 1])) * (1 if face else 1 - .13 * smoothstep(.15, .25, np.abs(q[:, 0]))))[:, None]      # the same rule on both maps, or the neck shows a line where they meet
    if not face: pc = np.array(sk['palm']); col = col * (1 - palm[:, None]) + pc * (fine ** 1.0)[:, None] * np.exp(-.5 * blood[:, None] * BLOOD) * palm[:, None]
    # a few moles, and freckles where the spec asks
    sp_ = cells3(q, 1 / .034, 301); mole = np.exp(-(sp_[:, 0] * .034 / .0011) ** 4) * (noise3(np.floor(q * 29) / 29 + .01, 29., 5) > .72); col = col * (1 - .55 * mole[:, None])
    if sk.get('freckles') and face: fk = cells3(q, 1 / .0042, 77); k = np.exp(-(fk[:, 0] / (.16 + .12 * f2)) ** 2) * np.maximum(nose, cheek) * sk['freckles']; col = col * (1 - .45 * k[:, None] * np.array([.7, 1, 1.1]))
    # ── lips ──
    if face:
        lc = np.array(sk['lips']); up = smoothstep(1.5325, 1.5355, c[:, 1]); lp = np.stack([q[:, 0] * 1500, q[:, 1] * 190, q[:, 2] * 260], 1); cr = np.abs(noise3(lp, 1.0, 71) - .5) * 2; k = lips ** sk.get('lip_soft', .8) * (1 - sk.get('lip_fade', 0.) * smoothstep(.010, .025, np.abs(c[:, 0]))); col = col * (1 - .85 * k[:, None]) + (lc * (1 - sk.get('upper_lip', .30) * up[:, None]) * (1 + .25 * f2[:, None]) * (1 - .22 * np.exp(-(cr / .25) ** 2)[:, None])) * .85 * k[:, None]; edge_ = np.exp(-((lips - .30) / .16) ** 2); col = col * (1 - .10 * (1 - sk.get('lip_fade', 0.)) * edge_[:, None])
    # ── relief: pores, skin lines, lip creases, knuckles ──
    pore = cells3(q, 1 / .00125, 41); pit = np.exp(-(pore[:, 0] / .26) ** 2); ln = cells3(q + .0004 * np.stack([f3, f2, f3], 1), 1 / .0021, 57); line = np.clip(1 - (ln[:, 1] - ln[:, 0]) / .16, 0, 1)
    kp = (.75 + .95 * nose + .75 * cheek) * (1 - lips) * (1 - .85 * eyesm) if face else np.full(len(q), .25); kp = kp * (1 - up_) + .03 * up_ if face else kp; hgt = -pit * 8.5e-5 * kp - line * (2.2e-5 * (1 - .8 * up_) if face else 4.5e-5) * (1 - lips) + f3 * 5e-5 * (1 - lips); col = col * (1 - .17 * pit * kp)[:, None]
    age = sk.get('lines', .5)
    if face:
        hgt -= lips * np.exp(-(cr / .22) ** 2) * 1.5e-4
        for y0, d in ((1.646, 1.0), (1.655, .8), (1.637, .5)): hgt -= age * 1.6e-4 * d * np.exp(-((c[:, 1] - y0 - .0022 * np.cos(c[:, 0] * 75) - .003 * f1) / .0011) ** 2) * smoothstep(.052, .030, np.abs(c[:, 0])) * (c[:, 2] > .08)      # brow lines, faint
        for k_, d in ((-.0135, 1.0), (-.0185, .6)): hgt -= age * 1.5e-4 * d * np.exp(-((np.abs(c[:, 0]) * .18 + c[:, 1] - 1.604 - k_ - .0055) / .0009) ** 2) * smoothstep(.012, .018, np.abs(c[:, 0])) * smoothstep(.044, .036, np.abs(c[:, 0])) * (c[:, 2] > .08)      # under the eyes
    else:
        for hd in b['hands']:
            for f in range(5):
                for k_ in (1, 2):
                    p = hd.get('at', hd['J'])[f, k_]; ax = hd.get('at', hd['J'])[f, k_ + 1] - hd.get('at', hd['J'])[f, k_ - 1]; ax /= np.linalg.norm(ax); v = q - p; t = v @ ax; r = np.linalg.norm(v - t[:, None] * ax, axis=1); on = (r < .013) * smoothstep(.1, .6, n @ (hd['back'][f, k_] if 'back' in hd else np.array([0, 1., 0]))); hgt -= on * 1.2e-4 * sum(np.exp(-((t - o) / .00055) ** 2) for o in (-.0032, -.0012, .0010, .0030)); col = col * (1 - .05 * (on * sum(np.exp(-((t - o) / .0007) ** 2) for o in (-.0032, -.0012, .0010, .0030))))[:, None]
                # the nail: a pale, glossy plate on the back of the last joint
        vein = np.abs(noise3(np.stack([q[:, 0] * 9, q[:, 1] * 52, q[:, 2] * 52], 1), 1.0, 63) - .5); arm = smoothstep(.40, .50, np.abs(q[:, 0])) * smoothstep(.74, .68, np.abs(q[:, 0])) * smoothstep(-.3, .3, n[:, 1]); hgt += sk.get('veins', .5) * arm * np.exp(-(vein / .035) ** 2) * 5.0e-4
    nail = z.copy()
    if not face:
        for hd in b['hands']:
            for f in range(5):
                p0, p1 = hd.get('at', hd['J'])[f, 2], hd.get('at', hd['J'])[f, 3]; ax = p1 - p0; L = np.linalg.norm(ax); ax = ax / L; upv = (hd['back'][f, 2] if 'back' in hd else np.array([0, 1., 0])) if f else np.cross(ax, [0, 0, 1.]) * np.sign(np.cross(ax, [0, 0, 1.])[1]); upv = upv - (upv @ ax) * ax; upv /= np.linalg.norm(upv); side = np.cross(ax, upv); v = q - p1; t, s, u = v @ ax, v @ side, v @ upv; half = .0050 if f else .0062; nail = np.maximum(nail, smoothstep(1.0, .86, ((np.abs(s) / half) ** 4 + (np.abs(t + .0010) / .0058) ** 4) ** .25) * (n @ upv > .25) * (u > 0) * (np.linalg.norm(v, axis=1) < .016))
        nc = np.array(sk['nail']); col = col * (1 - .75 * nail[:, None]) + nc * .75 * nail[:, None]; hgt += .9e-4 * nail
    # ── hair: the crop on the scalp, the beard, the brows: painted as its own fibres over the skin's tone ──
    ink = np.array(who['hair']['ink']); crop = z.copy(); stub = np.exp(-(cells3(q, 1 / .00085, 77)[:, 0] / .32) ** 2); strand = np.exp(-(np.abs(noise3(np.stack([q[:, 0] * 900, q[:, 1] * 260, q[:, 2] * 900], 1), 1.0, 91) - .5) / .16) ** 2)
    if face:
        he = hair_edge(c, who) + .0035 * f2 + .0030 * f3; fade = fade_width(c, who); ahead = .0018 * smoothstep(72, 48, np.abs(around(c)[:, 0])); crop = np.clip((he + .0015 + ahead) / (fade + .0015), 0, 1); crop = (crop * crop * (3 - 2 * crop)) ** .8 * ear_free(c, who['hair'].get('ear_clear', (.98, 1.30))) * scalp
        if parts is not None: d = parts.query(q + .0010 * np.stack([f3, f2, f1], 1), k=2, workers=4)[0]; crop = crop * (1 - who['hair']['locs'].get('parting', .38) * smoothstep(.0030, .0008, d[:, 1] - d[:, 0]) * smoothstep(.030, .022, d[:, 0]))      # each loc grows from its own square of scalp, and the skin shows along the partings
        if rows is not None: d = np.stack([r_.query(q, workers=4)[0] for r_ in rows], 1) / who['hair']['braids']['radius']; near_, gap_ = d.min(1), np.abs(d[:, 0] - d[:, 1]) + .22 * f3; bare_ = smoothstep(1.55, .75, gap_) * smoothstep(2.3, 1.7, near_) * smoothstep(.95, 1.15, near_); row_ = 1 - bare_; col = col * (1 - .16 * bare_)[:, None]; strand = strand * row_; stub = .35 + (stub - .35) * .3 * row_; crop = crop * (.20 + .76 * row_)      # her own skin shows only along the middle line between two neighbouring cornrows, in their soft shade; everywhere else inside the hairline, over and behind the ear too, lies short hair (a bare ring round every row drew steps and hooks there)
        if rows is not None:      # the fine short hairs at the edge, laid back between the rows
            bh = smoothstep(-.0055, .0005, he) * smoothstep(.010, .003, he) * ear_free(c) * smoothstep(78, 62, np.abs(around(c)[:, 0])); fb_ = np.abs(noise3(np.stack([(q[:, 0] + .35 * q[:, 2]) * 1300, q[:, 1] * 150, q[:, 2] * 150], 1), 1.0, 137) - .5); crop = crop * (1 - .55 * smoothstep(.011, .003, he) * (1 - np.exp(-(fb_ / .20) ** 2))); crop = np.maximum(crop, .30 * bh * np.exp(-(fb_ / .16) ** 2) * smoothstep(.30, .55, fbm(q, 260, 139, 2)))
        cv = np.clip(crop * (.80 + .20 * strand) + (.30 if rows is None else .10) * (stub - .35) * smoothstep(0, .3, crop) * (1 - crop) + .16 * smoothstep(.75, 1, crop), 0, .985); col = col * (1 - cv[:, None]) + ink * np.array([1.22, 1., .82]) * ((.8 + .5 * strand) * (1 - .50 * smoothstep(.6, 1, crop)))[:, None] * cv[:, None]      # as dark as the hair above it, so a fade has no shelf
       
        be = beard_edge(c, who) + .0030 * f2 + .0025 * f3
        if who.get('beard'):
            bd = who['beard']; over = bd.get('over_lip', 0.); cut = 1 - smoothstep(.10, .35 + .40 * over, lips) * (1 - over * smoothstep(.010, .027, np.abs(c[:, 0]))); k = np.maximum(smoothstep(-.002, .017, be), bd.get('stache', 0.) * smoothstep(-.002, bd.get('stache_in', .011), be) * smoothstep(1.528, 1.533, c[:, 1]) * smoothstep(*bd.get('stache_to', (.045, .018)), np.abs(c[:, 0])) * (bd.get('philtrum', .62) + (1 - bd.get('philtrum', .62)) * smoothstep(.002, .009, np.abs(c[:, 0])))) * cut; k = np.maximum(k, bd.get('corner', 0.) * np.exp(-((np.abs(c[:, 0]) - .0335 - .10 * np.clip(1.540 - c[:, 1], -.02, .03)) / bd.get('corner_w', .0110)) ** 2) * smoothstep(1.552, 1.540, c[:, 1]) * smoothstep(1.500, 1.515, c[:, 1]) * (c[:, 2] > .05) * np.maximum(cut, bd.get('lip_side', 0.) * smoothstep(.006, .0135, np.abs(c[:, 0])) * smoothstep(1.5405, 1.5375, c[:, 1]))); heavy = np.maximum(np.exp(-(c[:, 0] / .034) ** 2), .84); gap = 1 - bd.get('gap', .75) * np.exp(-(((np.abs(c[:, 0]) - .016) / .007) ** 2 + ((c[:, 1] - 1.516) / .006) ** 2)); k = k * heavy * gap * smoothstep(.002, .016, toj) * bd.get('density', .8) * (1 + bd.get('chin', 0.) * smoothstep(1.533, 1.519, c[:, 1]) * smoothstep(.030, .010, np.abs(c[:, 0]))); stub = np.exp(-(cells3(q, 1 / .00055, 78)[:, 0] / .45) ** 2); cv = np.clip(k * (.62 + .30 * stub), 0, .93); col = col * (1 - cv[:, None]) + ink * cv[:, None]; hgt += stub * k * 6e-5; crop = np.maximum(crop, .6 * k)
    if who.get('brow_line') and face:      # a brow drawn along a measured line: rows of (out from the middle, height, half thickness) in metres on the finished head, inner end first; hairs lean outward and up at the inner end, along the line at the tail
        bl = np.array(who['brow_line'], float); x_ = np.abs(q[:, 0]); mid = np.interp(x_, bl[:, 0], bl[:, 1]); half = np.interp(x_, bl[:, 0], bl[:, 2]); v = (q[:, 1] - mid) / half; lean = np.interp(x_, [bl[0, 0], bl[-1, 0]], [1.1, .15]); s_ = np.sign(q[:, 0])
        band = smoothstep(1.55, .10, np.abs(v) + .45 * f3) * smoothstep(bl[0, 0] - .0030, bl[0, 0] + .0060, x_ - .0015 * v ** 2) * smoothstep(bl[-1, 0], bl[-1, 0] - .012, x_) * (n[:, 2] > 0)
        across = (q[:, 1] - lean * x_) / np.sqrt(1 + lean ** 2); along = (x_ + lean * q[:, 1]) / np.sqrt(1 + lean ** 2); hair_ = np.exp(-(np.abs(noise3(np.stack([across * 1700, along * 190, s_ * 40 + q[:, 2] * 60], 1), 1.0, 191) - .5) / .20) ** 2)
        fill = who.get('brow_fill', .45); k = np.clip(np.clip(band * who.get('brow', 1.6), 0, 1) * (fill + (1.05 - fill) * hair_), 0, .95); col = col * (1 - k[:, None]) + ink * .7 * k[:, None]; hgt += k * hair_ * 1.3e-4; crop = np.maximum(crop, .5 * k); brows = None
    if brows is not None:
        bp, bf, bu, bi = brows; V2, F2, U2 = bp, bf, bu
        if any(who.get(k_) for k_ in ('brow_level', 'brow_up', 'brow_tall', 'brow_thin')):      # the inner ends lifted by this many metres, the arch and the tail left alone: a calm brow at rest
            bup, tall = who.get('brow_up', 0.), who.get('brow_tall', 1.); lo, hi = bp[:, 1].min() - .001, bp[:, 1].max() + .008 + 1.5 * bup; d_ = cKDTree(bp).query(P)[0]; fr = (N[:, 2] > .1) & (d_ < .010 + 1.5 * bup) & (P[:, 1] > lo) & (P[:, 1] < hi); y0 = bp[:, 1].mean()
            fit = lambda A: (lambda x, y: np.stack([x ** i * y ** j for i in range(5) for j in range(4 - min(i, 3))], 1))(np.abs(A[:, 0]) * 30, (A[:, 1] - y0) * 60); w_ = np.linalg.lstsq(fit(P[fr]), P[fr][:, 2], rcond=None)[0]      # a smooth sheet through the brow bone, so no fold of the lid is caught
            mid = np.polyval(np.polyfit(np.abs(bp[:, 0]), bp[:, 1], 2), np.abs(bp[:, 0])); up_b = who.get('brow_level', 0.) * smoothstep(.034, .013, np.abs(bp[:, 0])) + bup + (tall - 1 - who.get('brow_thin', 0.) * smoothstep(.024, .050, np.abs(bp[:, 0]))) * (bp[:, 1] - mid); to = bp + np.stack([0 * up_b, up_b, 0 * up_b], 1); to[:, 2] += (fit(to) - fit(bp)) @ w_; bp = to
        for _ in range(4): V2, F2, U2 = subdivide(V2, F2, U2)
        d, i = cKDTree(V2).query(q, k=3, distance_upper_bound=.011, workers=4); ok = np.isfinite(d[:, 0]); k = np.zeros(len(q)); ww = 1 / (np.where(np.isfinite(d), d, 1) + 2e-4); ii = np.minimum(i, len(U2) - 1); u = np.einsum('nk,nkd->nd', ww / ww.sum(1, keepdims=True), U2[ii]); k[ok] = sample(bi, u[ok])[:, 3] * smoothstep(.0105, .006, d[ok, 0]) * smoothstep(*who.get('brow_in', (.0075, .0115)), np.abs(q[ok, 0]))
        if who.get('brow_fit') == 'surface': i_ = np.flatnonzero(ok); u_, e_, past = on_brow(q[i_], bp, bf, bu); full = gaussian_filter(bi[..., 3], bi.shape[1] * .010)[..., None]; k[i_] = np.maximum(sample(bi, u_)[:, 3], .42 * smoothstep(.12, .45, sample(full, u_)[:, 0])) * smoothstep(.0075, .0045, e_) * smoothstep(.0010, .0003, past) * smoothstep(*who.get('brow_in', (.0075, .0115)), np.abs(q[i_, 0]))
        if who.get('brow_round'): yi = bp[np.abs(bp[:, 0]) < .030][:, 1].mean(); r0, r1 = who.get('brow_in', (.0075, .0115)); k *= smoothstep(r0, r1, np.abs(q[:, 0]) - who['brow_round'] * np.minimum(((q[:, 1] - yi) / .0045) ** 2, 3))      # the inner end thins to a round tip, never a cut edge
        k = np.clip(k * who.get('brow', 1.6), 0, 1) * (1 - who.get('brow_tail', 0.) * smoothstep(.026, .050, np.abs(q[:, 0]))); hair_ = np.exp(-(np.abs(noise3(np.stack([(q[:, 0] + .55 * np.sign(q[:, 0]) * q[:, 1]) * 1500, q[:, 1] * 260, q[:, 2] * 200], 1), 1.0, 191) - .5) / .20) ** 2); k = k * (.76 + .32 * hair_); k = np.clip(k, 0, .97); col = col * (1 - k[:, None]) + ink * .7 * k[:, None]; hgt += k * 1.3e-4; crop = np.maximum(crop, .5 * k)
    uh = g('under_hair'); col = col * (1 - .34 * uh)[:, None]; a = a * (1 - .40 * uh)      # the shade that locks hanging beside the face throw on the temple
    # the hollows, painted a little too: the sunset's light is even from all sides and hides them (assumption: .45 by eye)
    col = col * (1 - .45 * (1 - np.clip(a, 0, 1))[:, None] * np.array([.80, 1., 1.06]))
    if face: wet = lips * (1 - smoothstep(.12, .55, a)); wet = np.maximum(wet, smoothstep(.4, .7, g('pocket')) * (c[:, 1] < 1.575)); col = col * (1 - .88 * wet)[:, None]; a = a * (1 - .9 * wet)      # the inner edge of the lips: dark, or the rim light draws a white line at the corner of the mouth
    if face and who.get('lash_line', .8):      # the line the lashes' roots draw along both lids: at a phone's size the cards alone leave the eye without an edge
        pk_, w_ = masks['pocket'][:, 0] > .5, weld_ids(P); e_ = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); in_ = np.zeros(w_.max() + 1, bool); in_[w_[np.unique(F[pk_[F].all(1)])]] = True; e_ = e_[in_[w_[e_]].all(1) & ~pk_[e_].any(1) & (C[e_][:, :, 1] > 1.575).all(1)]; ln_ = np.zeros(len(q))
        for (e, r) in b['eyes']:
            s_ = e_[np.abs(P[e_].mean(1)[:, 0] - e[0]) < .024]
            if not len(s_): continue
            A_, B2 = P[s_[:, 0]], P[s_[:, 1]]; pt = np.concatenate([A_ * (1 - t) + B2 * t for t in np.linspace(0, 1, 9)]); xs = pt[:, 0]; ends = [pt[np.argmin(xs)], pt[np.argmax(xs)]]; y_ = np.interp(xs, [ends[0][0], ends[1][0]], [ends[0][1], ends[1][1]]); hi_ = pt[:, 1] >= y_
            for set_, wid, much in ((pt[hi_], .00115, 1.), (pt[~hi_], .0007, .42)):
                if len(set_): ln_ = np.maximum(ln_, much * np.exp(-(cKDTree(set_).query(q, workers=4)[0] / wid) ** 2))
        ln_ = np.clip(ln_ * who.get('lash_line', .8), 0, .95); col = col * (1 - ln_[:, None]) + ink * .5 * ln_[:, None]; crop = np.maximum(crop, .5 * ln_); print('lash line texels', int((ln_ > .4).sum()))
    if face:      # the ear's inner fold: the groove behind the rim and the ridge inside it, which the kit's ear lacks and a phone's triangles cannot carry
        z_, y_ = c[:, 2] - .037, c[:, 1] - 1.584; u_, v_ = (z_ * .97 + y_ * .24) / .0225, (y_ * .97 - z_ * .24) / .0350; r_, th = np.hypot(u_, v_), np.degrees(np.arctan2(v_, -u_)); on = smoothstep(.066, .072, np.abs(c[:, 0])) * smoothstep(-.05, .25, n[:, 0] * np.sign(c[:, 0])) * smoothstep(-65, -25, th) * smoothstep(150, 105, th)
        gr, ri = on * np.exp(-((r_ - .70) / .085) ** 2), on * np.exp(-((r_ - .50) / .09) ** 2); hgt += .7e-3 * ri - 1.0e-3 * gr; col = col * (1 - .30 * gr + .05 * ri)[:, None]; a = a * (1 - .45 * gr)
    if face: rim = np.maximum(smoothstep(.45, .75, n[:, 1]) * smoothstep(.2, .5, eyesm), smoothstep(.4, .7, g('pocket')) * (c[:, 1] >= 1.575)); col = col * (1 - .60 * rim)[:, None]; print('lid rim texels', int((rim > .5).sum()))      # the lower lid's upper edge, the same: no shadow falls there in the game, so a low sun behind the head drew it as a row of white dots
    # ── shine: oily down the middle of the face, wet lips, glossy nails, dry elbows ──
    nr = sample(src['normal'], uo) * 2 - 1; nr[:, :2] *= ((1 - plain) * (1 - up_))[:, None]; tw = lerp(turn_of(uv_new, uv_old, F), F, tri, bc)[m]; tw /= np.maximum(np.linalg.norm(tw, axis=1, keepdims=True), 1e-9); nr[:, :2] = np.stack([nr[:, 0] * tw[:, 0] - nr[:, 1] * tw[:, 1], nr[:, 0] * tw[:, 1] + nr[:, 1] * tw[:, 0]], 1); sp = sample(src['spec'], uo)[:, 0]; rough = .56 - .22 * (sp - sp.mean()) * (1 - up_) - .13 * nose - .09 * np.clip(blood, 0, .5) + .09 * f3 + .05 * f2 - .05 * pit
    if face: tz = np.exp(-(c[:, 0] / .022) ** 2) * (c[:, 1] > 1.57) + smoothstep(1.632, 1.655, c[:, 1]) * np.exp(-(c[:, 0] / .035) ** 2); rough = rough - .08 * tz - .20 * lips + .45 * wet + .45 * rim + sk.get('matte', 0.) * np.maximum(nose, tz)
    if not face:      # the whole arm had one gloss (.55 to .57 from shoulder to wrist) and under half the face's fine relief, which is what plastic looks like. Drier on the hairy side of the forearm and the point of the elbow, a little oilier inside it, uneven everywhere. assumption: by eye
        el, hd_ = (b['rig'].at[B[k]] for k in ('LeftForeArm', 'LeftHand')); x_ = np.abs(q[:, 0]); keep = 1 - up_; fore = smoothstep(el[0] - .02, el[0] + .05, x_) * smoothstep(hd_[0] + .02, hd_[0] - .02, x_); bone = np.exp(-((x_ - el[0]) / .030) ** 2) * smoothstep(.0, -.03, q[:, 2] - el[2]); inside = np.exp(-((x_ - el[0]) / .035) ** 2) * smoothstep(.0, .03, q[:, 2] - el[2])
        rough = rough + keep * (.045 + .07 * fore * smoothstep(-.2, .6, n[:, 1]) + .15 * bone - .03 * inside + .10 * f1 + .13 * f2 + .08 * f3) * (1 - nail) * (1 - palm); hgt = hgt + keep * (1 - nail) * 1.2e-4 * (fbm(q + 11, 420, 23, 2) - .5)
        # the fold of the armpit: the lights from behind cast no shadow there and drew it as a pale, wet patch (seen in the 1v1). Matte, flat, a touch darker; not more, or it shows as a patch of its own with the arm up
        fold = np.exp(-((np.abs(c[:, 0]) - .212) / .032) ** 2 - ((c[:, 1] - 1.275) / .042) ** 2 - (c[:, 2] / .050) ** 2); rough = rough + (.84 - rough) * .9 * fold; col = col * (1 - .10 * fold)[:, None]; nr[:, :2] *= (1 - .85 * fold)[:, None]; hgt = hgt * (1 - .85 * fold)
    rough = rough + (.90 - rough) * .85 * uh; rough = rough * (1 - crop) + .92 * crop; rough = rough * (1 - nail) + .28 * nail + .12 * palm
    H = np.zeros((h, w)); H[m] = hgt; X = np.full((h, w, 3), np.nan); X[m] = q; tx = np.nanmedian(np.linalg.norm(np.diff(X, axis=1), axis=2)); ty = np.nanmedian(np.linalg.norm(np.diff(X, axis=0), axis=2)); gy, gx = np.gradient(H); det = np.stack([-gx / tx, gy / ty, np.ones_like(H)], -1)
    from scipy.ndimage import binary_erosion
    det[~binary_erosion(m, iterations=2)] = [0, 0, 1]; nr[:, 2] = np.maximum(nr[:, 2], .2); nr[:, :2] *= (sk.get('relief', 1.0) * (1 - .6 * eyesm) * (1 - .9 * crop))[:, None]; nn = blend_n(nr, det[m]); print('skin map', (h, w), 'mm/texel', round(tx * 1000, 2), round(ty * 1000, 2), 'median', np.median(srgb(col), 0).round(3))
    st_ = np.linalg.norm(nn[:, :2], axis=1); print('steepness', 'face' if face else 'body', np.percentile(st_, [50, 95, 99, 99.9]).round(3))
    lim = sk.get('steep_face') if face else sk.get('steep')
    if lim: nn = nn * np.stack([np.minimum(1, lim / np.maximum(st_, 1e-6))] * 2 + [np.ones(len(nn))], 1); nn /= np.linalg.norm(nn, axis=1, keepdims=True)      # no crease so steep that a sun behind the head finds a mirror in it
    base = np.zeros((h, w, 3)); nrm = np.zeros((h, w, 3)); orm = np.zeros((h, w, 3)); base[m] = np.clip(col, .002, 1); nrm[m] = nn; orm[m] = np.stack([a, np.clip(rough, .40, 1), 0 * a], 1); base, nrm, orm = (dilate(v, m) for v in (base, nrm, orm))
    return dict(base=(srgb(base) * 255 + .5).astype(np.uint8), normal=(encode_n(nrm) * 255 + .5).astype(np.uint8), orm=(np.clip(orm, 0, 1) * 255 + .5).astype(np.uint8))
def skin_source(data, who):
    """The CC0 skin a spec names: its colour, the same with the detail taken off, and the relief and shine maps (one photo set has them)."""
    from scipy.ndimage import grey_closing
    im = lambda f: np.asarray(Image.open(data + '/' + f).convert('RGB'), float) / 255; s = who['skin']; base = im(s['photo']); sd = data + '/skins02/skins/mindfront_skin_male_african_middleage/skin_male_african_middleage'; lin = linear(base); blur = np.stack([gaussian_filter(grey_closing(lin[..., k], 7), 14) for k in range(3)], -1); L_ = np.array([.2126, .7152, .0722]); l = (blur @ L_); return dict(base=base, blur=srgb(blur), mid=float(np.median(l[l > .02])), normal=im_sized(sd + '_NRM.png', base), spec=im_sized(sd + '_SPEC.png', base))
def im_sized(f, like): return np.asarray(Image.open(f).convert('RGB'), float) / 255
def target_mask(b, names, lo=.15, hi=.6):
    """Where on the skin a feature is: the vertices MakeHuman's own targets for it move."""
    v = np.zeros(len(b['k2b']))
    for n in names: t = np.linalg.norm(b['base'].target(n)[b['k2b']], axis=1); v = np.maximum(v, t / max(t.max(), 1e-9))
    return smoothstep(lo, hi, v)
