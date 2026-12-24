# skin_maps.py: the skin's two texture sets. Colour, muscle and shine come from one CC0 skin ("skin male african middleage", Mindfront,
# MakeHuman community); this adds what a close camera needs: pores, skin lines, lip creases, oil, brows, a clean hairline, occlusion.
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

def bake_skin(size, P, N, F, uv_new, uv_old, src, masks, ao, brows=None, face=False, tone=1.5, crop_at=None):
    """P in bind metres. masks: per-vertex weights {lips, nose, eyes…}."""
    h, w = size if isinstance(size, tuple) else (size, size); tri, bc = raster(uv_new, F, w, h); m = tri >= 0; f = tri[m]; q = lerp(P, F, tri, bc)[m]; uo = lerp(uv_old, F, tri, bc)[m]; M = {k: lerp(v, F, tri, bc)[m][:, 0] for k, v in masks.items()}; a = lerp(ao, F, tri, bc)[m][:, 0]
    col = linear(sample(src['base'], uo)); nr = sample(src['normal'], uo) * 2 - 1; sp = sample(src['spec'], uo)[:, 0]; fr = fbm(q, 45, 3, 3) - .5; fr2 = fbm(q, 260, 9, 3) - .5
    if not face: col = np.maximum(col, sample(src['smooth'], uo) * .93)      # no body hair
    # the photo is redder than skin of this depth is (red over blue 4.9; about 3.3 is usual), and the sunset doubled it. assumption: the amounts
    col = col * tone; col = (col @ [.2126, .7152, .0722])[:, None] * .22 + col * .78; col *= 1.15; lips = M.get('lips', np.zeros(len(q))); eyesm = M.get('eyes', np.zeros(len(q))); nose = M.get('nose', np.zeros(len(q))); hair = M.get('hair', np.zeros(len(q)))
    if crop_at is not None:
        # the photo's own hair (grey, cut off in a line) comes off the temples and the nape; then the crop runs out from under the hair's edge, a texel at a time
        L_ = np.array([.2126, .7152, .0722]); far = crop_at.query(q, workers=4)[0]; brow_ = (hair < .02) & (np.abs(q[:, 0]) < .045) & (q[:, 1] > 1.655) & (far > .02); t0 = np.median(col[brow_], 0); lo = col @ L_ / (t0 @ L_); temple = smoothstep(.008, .022, q[:, 2]) * smoothstep(1.585, 1.605, q[:, 1]) * smoothstep(.048, .058, np.abs(q[:, 0])) * smoothstep(.98, .80, lo); col = col * (1 - temple[:, None]) + t0 * (.94 + .06 * lo[:, None]) * temple[:, None]
        nk = (q[:, 2] < -.02) & (q[:, 1] > 1.47) & (q[:, 1] < 1.51); t1 = np.median(col[nk], 0); lo = col @ L_ / (t1 @ L_); nape = smoothstep(.002, -.008, q[:, 2]) * smoothstep(1.505, 1.545, q[:, 1]) * smoothstep(1.0, .85, lo); print('texels to go by', int(brow_.sum()), int(nk.sum()), 'nape over forehead', round(float(t1 @ L_ / (t0 @ L_)), 2)); temple = np.maximum(temple, nape)
        col = col * (1 - nape[:, None]) + t1 * (.94 + .06 * lo[:, None]) * nape[:, None]; nr[:, :2] *= (1 - .85 * temple)[:, None]; hair = hair * smoothstep(.030, .012, far); hair = np.maximum(hair, .97 * smoothstep(.0190, .0015, far + .007 * fr2 + .004 * fr) * (1 - eyesm))
    # living skin is not one hue: warmer on the cheeks and nose, cooler and darker round the eyes and jaw, fine mottling everywhere
    col = col * (1 + .16 * fr[:, None] + .10 * fr2[:, None]); warm = (.5 * nose + M.get('cheek', 0 * nose))[:, None]; col = col * (1 + warm * np.array([.16, -.02, -.05])); 
    pore = cells3(q, 1 / .00125, 41); pit = np.exp(-(pore[:, 0] / .26) ** 2); ln = cells3(q + .0004 * np.stack([fr2, fr, fr2], 1), 1 / .0021, 57); line = np.clip(1 - (ln[:, 1] - ln[:, 0]) / .16, 0, 1)
    kp = (.45 + .75 * nose + .55 * M.get('cheek', 0 * nose)) * (1 - lips) * (1 - .85 * eyesm) * (1 - hair) if face else np.full(len(q), .25); hgt = -pit * 6.0e-5 * kp - line * (2.2e-5 if face else 4.5e-5) * (1 - lips); hgt += (fr2 * 5e-5) * (1 - lips) * (1 - .8 * smoothstep(0, .45, hair))
    if face:
        lp = np.stack([q[:, 0] * 1500, q[:, 1] * 190, q[:, 2] * 260], 1); cr = np.abs(noise3(lp, 1.0, 71) - .5) * 2; hgt -= lips * np.exp(-(cr / .22) ** 2) * 1.5e-4; col = col * (1 + lips[:, None] * (np.array([.30, .02, .02]) - .10 * np.exp(-(cr / .25) ** 2)[:, None])); col = col * (1 - .10 * pit * kp)[:, None]
    if brows is not None:
        bp, bf, bu, bi = brows; T2 = bf; 
        V2, F2, U2 = bp, bf, bu
        for _ in range(4): V2, F2, U2 = subdivide(V2, F2, U2)
        d, i = cKDTree(V2).query(q, k=3, distance_upper_bound=.011, workers=4); ok = np.isfinite(d[:, 0]); k = np.zeros(len(q)); ww = 1 / (np.where(np.isfinite(d), d, 1) + 2e-4); ii = np.minimum(i, len(U2) - 1); u = np.einsum('nk,nkd->nd', ww / ww.sum(1, keepdims=True), U2[ii]); 
        k[ok] = sample(bi, u[ok])[:, 3] * smoothstep(.0105, .006, d[ok, 0]) * smoothstep(.0075, .0115, np.abs(q[ok, 0])); k = np.clip(k * 1.25, 0, 1); col = col * (1 - .92 * k[:, None]) + .92 * k[:, None] * np.array([.010, .007, .006]); hgt += k * 1.1e-4
    rough = .60 - .30 * (sp - sp.mean()) - .13 * nose - .06 * M.get('brow', 0 * nose) + .02 * lips + .10 * fr2 - .05 * pit; crop = smoothstep(.0, .45, hair); rough = rough * (1 - crop) + 1.0 * crop; stub = np.exp(-(cells3(q, 1 / .0009, 77)[:, 0] / .30) ** 2) * hair; hgt += stub * 1.5e-5; strand = np.exp(-(np.abs(noise3(np.stack([q[:, 0] * 900, q[:, 1] * 260, q[:, 2] * 900], 1), 1.0, 91) - .5) / .16) ** 2)
    if face: tone_ = np.median(col[(hair < .02) & (lips < .02) & (eyesm < .02) & (q[:, 1] > 1.60)], 0); cv = np.clip(.12 + .70 * smoothstep(.05, .95, hair) + .22 * (strand - .5) + .18 * (stub - .3), 0, .93) * crop; col = col * (1 - crop[:, None]) + (tone_ * (.92 + .16 * fr[:, None]) * (1 - cv[:, None]) + np.array([.012, .010, .009]) * cv[:, None]) * crop[:, None]
    H = np.zeros((h, w)); H[m] = hgt; 
    # metres a texel, per axis, over the island (the two axes may differ)
    X = np.full((h, w, 3), np.nan); X[m] = q; tx = np.nanmedian(np.linalg.norm(np.diff(X, axis=1), axis=2)); ty = np.nanmedian(np.linalg.norm(np.diff(X, axis=0), axis=2)); gy, gx = np.gradient(H); det = np.stack([-gx / tx, gy / ty, np.ones_like(H)], -1)
    from scipy.ndimage import binary_erosion
    det[~binary_erosion(m, iterations=2)] = [0, 0, 1]; nr[:, 2] = np.maximum(nr[:, 2], .2); nr[:, :2] *= ((1 - .6 * eyesm) * (1 - .9 * crop))[:, None]; nn = blend_n(nr, det[m]); print('skin map', (h, w), 'mm/texel', round(tx * 1000, 2), round(ty * 1000, 2))
    # occlusion lives in the material's own map alone: multiplied into the colour as well, it acted twice
    base = np.zeros((h, w, 3)); nrm = np.zeros((h, w, 3)); orm = np.zeros((h, w, 3)); base[m] = col; nrm[m] = nn; orm[m] = np.stack([a, np.clip(rough, .28, 1), 0 * a], 1); base, nrm, orm = (dilate(z, m) for z in (base, nrm, orm))
    return dict(base=(srgb(base) * 255 + .5).astype(np.uint8), normal=(encode_n(nrm) * 255 + .5).astype(np.uint8), orm=(np.clip(orm, 0, 1) * 255 + .5).astype(np.uint8))
def target_mask(b, names, lo=.15, hi=.6):
    """Where on the skin a feature is: the vertices MakeHuman's own targets for it move."""
    v = np.zeros(len(b['k2b']))
    for n in names: t = np.linalg.norm(b['base'].target(n)[b['k2b']], axis=1); v = np.maximum(v, t / max(t.max(), 1e-9))
    return smoothstep(lo, hi, v)
