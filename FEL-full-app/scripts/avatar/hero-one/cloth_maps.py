# cloth_maps.py: the outfit's one texture set (jersey + shorts), painted and baked on the pattern itself: colour, normal (the drape, the
# seams and stitching, the binding, the knit), occlusion and roughness. The design is original: FEL's own letters and number.
from garments import *
from PIL import ImageDraw
WHITE, INK, TEAL = np.array([.76, .77, .78]), np.array([.030, .036, .050]), np.array([.010, .40, .46])      # linear
GLYPH = {   # strokes of a chamfered block letter on a 6 × 10 grid (x right, y up); the stroke is 2 wide
    'F': [[(0, 0), (0, 10), (6, 10), (6, 8), (2, 8), (2, 6.1), (5.2, 6.1), (5.2, 4.1), (2, 4.1), (2, 0)]],
    'E': [[(0, 0), (0, 10), (6, 10), (6, 8), (2, 8), (2, 6), (5.2, 6), (5.2, 4), (2, 4), (2, 2), (6, 2), (6, 0)]],
    'L': [[(0, 0), (0, 10), (2, 10), (2, 2), (6, 2), (6, 0)]],
    '5': [[(0, 10), (6, 10), (6, 8), (2, 8), (2, 6.2), (5, 6.2), (6, 5.2), (6, 1), (5, 0), (1, 0), (0, 1), (0, 3), (2, 3), (2, 2), (4, 2), (4, 4.2), (0, 4.2)]],
    '0': [[(0, 1), (0, 9), (1, 10), (5, 10), (6, 9), (6, 1), (5, 0), (1, 0)], [(2, 2), (4, 2), (4, 8), (2, 8)]],
    '2': [[(0, 0), (0, 4.6), (1, 5.6), (4, 5.6), (4, 8), (2, 8), (2, 7), (0, 7), (0, 9), (1, 10), (5, 10), (6, 9), (6, 4.6), (5, 3.8), (2, 3.8), (2, 2), (6, 2), (6, 0)]],
    '3': [[(0, 1), (0, 3), (2, 3), (2, 2), (4, 2), (4, 4.1), (1.6, 4.1), (1.6, 6), (4, 6), (4, 8), (2, 8), (2, 7), (0, 7), (0, 9), (1, 10), (5, 10), (6, 9), (6, 5.8), (5.3, 5.05), (6, 4.3), (6, 1), (5, 0), (1, 0)]],
    '7': [[(0, 10), (6, 10), (6, 7.6), (3.4, 0), (1.2, 0), (3.7, 8), (0, 8)]],
    '8': [[(0, 1), (0, 4.3), (.7, 5.05), (0, 5.8), (0, 9), (1, 10), (5, 10), (6, 9), (6, 5.8), (5.3, 5.05), (6, 4.3), (6, 1), (5, 0), (1, 0)], [(2, 2), (4, 2), (4, 4.1), (2, 4.1)], [(2, 6), (4, 6), (4, 8), (2, 8)]],
    '4': [[(4, 0), (4, 2.2), (0, 2.2), (0, 10), (2, 10), (2, 4.2), (4, 4.2), (4, 10), (6, 10), (6, 0)]],
    '6': [[(0, 1), (0, 9), (1, 10), (5, 10), (6, 9), (6, 7), (4, 7), (4, 8), (2, 8), (2, 6), (5, 6), (6, 5), (6, 1), (5, 0), (1, 0)], [(2, 2), (4, 2), (4, 4), (2, 4)]],
    '9': [[(6, 9), (6, 1), (5, 0), (1, 0), (0, 1), (0, 3), (2, 3), (2, 2), (4, 2), (4, 4), (1, 4), (0, 5), (0, 9), (1, 10), (5, 10)], [(4, 8), (2, 8), (2, 6), (4, 6)]],
    '1': [[(1.6, 0), (1.6, 7.2), (.2, 6.4), (.2, 8.4), (2.4, 10), (3.8, 10), (3.8, 0)]],
}
def text_mask(txt, height, px, gap=1.3):
    """A crisp mask of txt at `height` metres, px pixels a metre, 4× supersampled: (mask, width m)."""
    adv = [(4.2 if c == '1' else 6) for c in txt]; w = sum(adv) + gap * (len(txt) - 1); u = height / 10; S = px * 4; m = 2.0; im = Image.new('L', (int((w + 2 * m) * u * S), int((10 + 2 * m) * u * S))); d = ImageDraw.Draw(im); x = m
    for c, a in zip(txt, adv):
        for i_, pl in enumerate(GLYPH[c]): d.polygon([((x + q[0]) * u * S, (10 + m - q[1]) * u * S) for q in pl], fill=0 if i_ else 255)      # the first outline is the letter, any other a hole in it
        x += a + gap
    return np.asarray(im, float) / 255, (w + 2 * m) * u, (10 + 2 * m) * u
def stamp(x, y, txt, cx, cy, height, px, mirror, grow=0.0):
    """Coverage of txt centred at (cx, cy) at pattern points (x, y); grow (m) fattens it (an outline)."""
    from scipy.ndimage import map_coordinates, distance_transform_edt
    m, w, h = text_mask(txt, height, px); S = m.shape[1] / w
    sd = (distance_transform_edt(m > .5) - distance_transform_edt(m <= .5)) / S; X = (x - cx) * (-1 if mirror else 1) + w / 2; Y = h / 2 - (y - cy)
    v = map_coordinates(sd, [np.clip(Y, -.01, h + .01) * S, X * S], order=1, mode='constant', cval=-1); return np.clip((v + grow) * px + .5, 0, 1)

class Atlas:
    """Where each panel lies on the square: metres → 0..1, one scale for all."""
    def __init__(s, garments, size, pad=.008):
        s.size = size; P = {}; 
        for g in garments:
            for i, p in enumerate(g['panels']): P[p.name] = (g['name'], i, p.U.min(0) - pad, p.U.max(0) + pad)
        cols = [['jersey_front', 'jersey_back'], ['shorts_front_L', 'shorts_back_L'], ['shorts_front_R', 'shorts_back_R']]; x = 0; s.off = {}; H = 0
        for c in cols:
            y = 0; W = 0
            for n in c: _, _, lo, hi = P[n]; s.off[n] = np.array([x - lo[0], y + hi[1]]); y += hi[1] - lo[1]; W = max(W, hi[0] - lo[0])
            x += W; H = max(H, y)
        s.side = max(x, H); s.ppm = size / s.side; print('atlas', round(x, 3), round(H, 3), 'm; px/m', round(s.ppm))
    def uv(s, name, U): o = s.off[name]; return np.stack([o[0] + U[:, 0], o[1] - U[:, 1]], 1) / s.side
def mesh_uv(at, g, m):
    o = np.zeros_like(m['U'])
    for i, p in enumerate(g['panels']): k = m['Id'] == i; o[k] = at.uv(p.name, m['U'][k])
    return o
def ray_ao(P, N, tris, rays=64, far=.35, eps=.0015):
    """Openness of each point: cosine-weighted rays against the dressed body (0 = buried, 1 = open)."""
    import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
    V, F = tris; t = BVHTree.FromPolygons(V.tolist(), F.tolist()); i = np.arange(rays) + .5; r = np.sqrt(i / rays); th = math.pi * (1 + 5 ** .5) * i; L = np.stack([r * np.cos(th), r * np.sin(th), np.sqrt(1 - i / rays)], 1); out = np.zeros(len(P))
    a = np.where(np.abs(N[:, :1]) > .9, [[0, 1., 0]], [[1., 0, 0]]); T = np.cross(N, a); T /= np.linalg.norm(T, axis=1, keepdims=True); Bi = np.cross(N, T)
    for k in range(len(P)):
        D = L[:, :1] * T[k] + L[:, 1:2] * Bi[k] + L[:, 2:] * N[k]; o = Vector((P[k] + N[k] * eps).tolist()); h = 0.0
        for d in D:
            q = t.ray_cast(o, Vector(d.tolist()), far)
            h += 1.0 if q[0] is None else min(1.0, (q[3] / far)) ** .7
        out[k] = h / rays
    return out

def kit_keys(who): k = who['kit']; return {a: [round(float(x), 4) for x in k[a]] for a in ('main', 'panel', 'trim')}
def bake(garments, lows, size, mirror, ao, who):
    """→ the atlas, and {base, normal, orm} as uint8 arrays. garments: the draped cloth; lows: their game meshes; ao: per draped vertex."""
    K = who['kit']; WHITE, INK, TEAL, num = np.array(K['main']), np.array(K['panel']), np.array(K['trim']), str(K['number'])      # the kit's three colours: body, side panels, trim and letters
    at = Atlas(garments, size); at.print = {}; px = at.ppm; base = np.zeros((size, size, 3)); nrm = np.zeros((size, size, 3)); nrm[..., 2] = 1; orm = np.zeros((size, size, 3)); orm[..., 0] = 1; orm[..., 1] = .8; hit = np.zeros((size, size), bool)
    for g, lo in zip(garments, lows):
        uh = mesh_uv(at, g, g); ul = mesh_uv(at, g, lo); lo['uv'] = ul; NH = vnormals(g['Pb'], g['Fw']); A = adjacency(g['Fw'], len(NH)); Nl = vnormals(lo['P'], lo['F'], lo['w']); nf = lo['nf']      # nf: faces before the edges were turned in
        for i, p in enumerate(g['panels']):
            f = g['F'][g['Id'][g['F'][:, 0]] == i]; tr, bc = raster(uh, f, size); f2 = lo['F'][:nf][lo['Id'][lo['F'][:nf, 0]] == i]; t2, b2 = raster(ul, f2, size); both = (tr >= 0) & (t2 >= 0); m, T, Bi, n = frames(lo['P'], ul, f2, Nl, t2, b2)
            nh = lerp(NH[g['w']], f, tr, bc); ah = lerp(ao[g['name']][g['w']], f, tr, bc)[..., 0]; bd = lerp(g['bind'][g['w']], f, tr, bc)
            v = nh[m]; c_ = (v * n).sum(1, keepdims=True); v = v + n * np.maximum(0, .45 - c_); v /= np.linalg.norm(v, axis=1, keepdims=True); ts = np.zeros((size, size, 3)); ts[m] = np.stack([(v * T).sum(1), (v * Bi).sum(1), (v * n).sum(1)], 1); ts[..., 2] = np.maximum(ts[..., 2], .15)
            yy, xx = np.nonzero(both); o = at.off[p.name]; x = (xx + .5) / px - o[0]; y = o[1] - (yy + .5) / px; b = bd[both]
            D = {}; S = {}      # distance (m) to each named curve and the run along it
            for nm in ('neck', 'arm', 'hem', 'waist', 'seam', 'centre'):
                q = [];run = []
                for cn, ids in p.curves:
                    if cn != nm: continue
                    if nm == 'seam' and g['name'] == 'jersey' and p.X[ids, 4].mean() > 1.38: cn = 'shoulder'
                    c = p.U[ids]; k = max(2, int(arc(c) * px * 1.5)); r_ = resample(c, k, c)[0]; (q if cn == nm else S.setdefault('sh', [])).append(r_); 
                    if cn == nm: run.append(np.linspace(0, arc(c), k + 1))
                if nm == 'seam' and q:
                    from scipy.ndimage import gaussian_filter1d
                    e_ = [gaussian_filter1d(c, .035 * len(c) / max(arc(c), 1e-6), axis=0, mode='nearest') for c in q]; e_ = [c + (np.linspace(0, 1, len(c))[:, None] * 0) for c in e_]; D['line'] = cKDTree(np.concatenate(e_)).query(np.stack([x, y], 1), workers=4)[0]
                if q: d_, j = cKDTree(np.concatenate(q)).query(np.stack([x, y], 1), workers=4); D[nm] = d_; S[nm + 'run'] = np.concatenate(run)[j]
                else: D[nm] = np.full(len(x), 9.); S[nm + 'run'] = np.zeros(len(x))
            for nm, loops in lo.get('line', {}).items():      # the bound edges' stripes run beside the edge as it is worn: the flat pattern's edge is not as even
                if D[nm].min() < 9: D[nm] = cKDTree(np.concatenate([resample(c, max(2, int(arc(c) * px * 1.5)), c)[0] for c in loops])).query(lerp(lo['P'], f2, t2, b2)[both], workers=4)[0]
            D['shoulder'] = cKDTree(np.concatenate(S['sh'])).query(np.stack([x, y], 1), workers=4)[0] if 'sh' in S else np.full(len(x), 9.)
            D.setdefault('line', np.full(len(x), 9.)); aa = lambda d: np.clip(d * px + .5, 0, 1)                                         # 1 where d > 0, one pixel soft
            col = np.tile(WHITE if g['name'] == 'jersey' else np.array(K.get('shorts', K['main'])), (len(x), 1)); ro = np.full(len(x), .84); h = np.zeros(len(x)); mix = lambda c, k: col * (1 - k[:, None]) + c * k[:, None]
            cx = np.median(p.U[np.abs(p.X[:, 3]) < .006, 0]) if g['name'] == 'jersey' else 0
            knit = np.ones(len(x))
            if g['name'] == 'jersey':
                yb = b[:, 1]; wpan = .034 + .016 * smoothstep(1.08, 1.24, yb) + .010 * smoothstep(1.10, 1.02, yb); k = aa(wpan - D['line']); col = mix(INK, k); pipe = aa(.0028 - np.abs(D['line'] - wpan - .0028)); col = mix(TEAL, pipe); h += pipe * .0004
                fr = p.name.endswith('front'); Y = lambda t: np.interp(t, *_height(p, cx))
                if fr: marks = [('FEL', Y(1.296), .052), (num, Y(1.190), .112)]
                else: marks = [('FEL', Y(1.350), .040), (num, Y(1.210), .180)]
                # the design: chevrons rising from the hem in the kit's own colour, a shade up and a shade down, fading out under the number
                chev = (y - np.abs(x - cx) * .62) / .034; kv = smoothstep(.55, .45, np.abs(np.mod(chev, 1) - .5) * 2) ; kv = aa((.25 - np.abs(np.mod(chev, 1) - .5)) * .034); rise = smoothstep(1.19, .95, yb); col = col * (1 + (.34 * kv - .17) * rise)[:, None]; sl_ = np.exp(-((np.mod(chev, 1) - .25) * .034 / .0010) ** 2) * rise; col = mix(TEAL, .55 * sl_ * (1 - k))
                k = aa(wpan - D['line']); col = mix(INK, k); col = mix(TEAL, pipe)
                for tx, cy, H in marks:
                    w_ = (len(tx) * 6 + 1.3 * (len(tx) - 1)) * H / 10 / 2 + .0042; pr = at.uv(p.name, np.array([[cx - w_, cy + H / 2 + .0042], [cx + w_, cy - H / 2 - .0042]])).ravel(); at.print.update({('front' if fr else 'back'): pr} if tx == num else {} if fr else {'name': pr})
                    o_ = stamp(x, y, tx, cx, cy, H, px, mirror, grow=.0042); q = stamp(x, y, tx, cx, cy, H, px, mirror); col = mix(INK, o_ * (1 - k)); col = mix(TEAL, q * (1 - k)); soft = 0. if tx != 'FEL' or not fr else 1.; ro = ro * (1 - o_ * soft) + .50 * o_ * soft; h += .00022 * o_ * soft; knit *= 1 - .8 * o_ * soft      # a player's own number and name go over these two places (lane hero-closet): nothing of ours may stay in the cloth, neither pressed in nor as a shine
                ed = np.minimum(D['neck'], D['arm']); tw = .0115; k = aa(tw - ed); col = mix(INK, k); col = mix(TEAL, aa(.0013 - np.abs(ed - .0082))); h += .0005 * aa(.018 - D['hem']) - .0007 * np.exp(-((D['hem'] - .0185) / .0009) ** 2); h += k * .0011 * np.sqrt(np.clip(1 - ((ed - tw / 2) / (tw / 2)) ** 2, 0, 1)); h -= .0006 * np.exp(-((ed - tw - .0006) / .0007) ** 2); rib = k
                for dn in ('seam', 'shoulder'): h -= .0007 * np.exp(-(D[dn] / .0009) ** 2)
                st = [('seam', .0042), ('shoulder', .0042)]; stitch_on = [(ed - tw, .0026), (D['hem'] - .0185, .0030), (D['hem'] - .0185, .0055)]
            else:
                yb = b[:, 1]; wpan = .030 + .022 * smoothstep(.86, .60, yb); outer = np.abs(b[:, 0]) > .10; k = aa(wpan - D['line']) * outer; col = mix(INK, k); pipe = aa(.0028 - np.abs(D['line'] - wpan - .0028)) * outer; col = mix(TEAL, pipe); h += pipe * .0004
                k = aa(.020 - D['hem']); h += .0005 * k; h -= .0006 * np.exp(-((D['hem'] - .0205) / .0008) ** 2); band = aa(D['waist'] * -1 + (BELT_TOP - BELT_LOW)); col = mix(INK, band); h -= .0012 * np.exp(-((D['waist'] - (BELT_TOP - BELT_LOW)) / .0011) ** 2)
                h += band * .0008 * np.sin(x * 2 * math.pi / .0062 + 1.2 * np.sin(y * 260)) * (np.minimum(1, D['waist'] / .006)); h += band * .0009 * smoothstep(0, .004, D['waist']); col = mix(TEAL, aa(.0016 - np.abs(D['waist'] - .019)) * band); rib = band * .5
                h -= .0007 * np.exp(-(np.minimum(D['seam'], D['centre']) / .0009) ** 2); st = [('seam', .0042), ('centre', .0042)]; stitch_on = [(D['hem'] - .0205, .0030), (D['hem'] - .0205, .0055)]; knit *= 1 - band
                if p.name == 'shorts_front_L': q = stamp(x, y, 'FEL', *_leg_mark(p), .030, px, mirror); col = mix(TEAL, q); ro = ro * (1 - q) + .5 * q; h += q * .0002; knit *= 1 - q
            # stitches: little raised threads beside each seam
            for dn, off in st:
                r = S.get(dn + 'run'); 
                if r is None: continue
                q = np.exp(-((D[dn] - off) / .00055) ** 2) * (np.mod(r, .0042) < .0030); h += q * .00035; col = col * (1 - .10 * q[:, None])
            for d_, off in stitch_on: q = np.exp(-((d_ - off) / .00055) ** 2) * (np.mod(x * 1.0 + y * 1.0, .0042) < .0030); h += q * .00035; col = col * (1 - .10 * q[:, None])
            # the knit: a staggered eyelet mesh; ribs on the binding
            q = .0030; a_, c_ = x / q, y / (q * .866); hx = np.cos(2 * math.pi * a_) * np.cos(math.pi * c_); eye = np.clip(hx, 0, 1) ** 2; knit = knit * (1 - rib)
            h -= eye * .00030 * knit; col = col * (1 - .26 * (eye * knit)[:, None]); h += rib * .00012 * np.sin(2 * math.pi * (x + y) / .0018)
            H_ = np.zeros((size, size)); H_[both] = h; det = height_to_n(H_, 1 / px); edge = ~both; det[edge] = [0, 0, 1]
            from scipy.ndimage import binary_erosion
            det[~binary_erosion(both, iterations=2)] = [0, 0, 1]
            full = blend_n(np.where(ts[..., 2:3] == 0, [0, 0, 1.], ts), det); nrm[both] = full[both]
            aoo = np.clip(ah[both], 0, 1); wr = fbm(np.stack([x, y, np.full(len(x), i * 3.1)], 1), 60, 11, 3) - .5; col = col * (1 + .05 * wr[:, None])
            base[both] = col; orm[both, 0] = aoo; orm[both, 1] = np.clip(ro + .06 * wr - .05 * eye * knit, .5, 1); hit |= both
    base, nrm, orm = (dilate(q, hit) for q in (base, nrm, orm)); return at, dict(base=(srgb(base) * 255 + .5).astype(np.uint8), normal=(encode_n(nrm) * 255 + .5).astype(np.uint8), orm=(np.clip(orm, 0, 1) * 255 + .5).astype(np.uint8))
def _height(p, cx):
    """bind height → pattern height along the panel's centre line."""
    m = np.abs(p.X[:, 3]) < .012; o = np.argsort(p.X[m, 4]); return p.X[m, 4][o], p.U[m, 1][o]
def _leg_mark(p):
    d = np.linalg.norm(p.X[:, 3:5] - [.135, .635], axis=1); return tuple(p.U[d.argmin()])
