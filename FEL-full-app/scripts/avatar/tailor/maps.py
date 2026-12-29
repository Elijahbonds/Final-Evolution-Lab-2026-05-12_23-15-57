# maps.py: the pictures of a garment, baked on its flat pattern. The folds are what the fine simulated cloth has and the game's coarse net lacks,
# measured pose by pose against the net AS THE GAME SKINS IT. Seams, stitching and the rib are drawn at their true size in metres.
from mesh import *
class Sheet:
    """Where each flat piece lies on the square sheet, one scale for all, the number's place kept upright."""
    def __init__(s, g, nets, px, pad=.006, turn=False):
        s.px = px; n = len(g['panels']); lo = np.array([np.min([m['UC'][m['Id'] == i].min(0) for m in nets], 0) for i in range(n)]) - pad; hi = np.array([np.max([m['UC'][m['Id'] == i].max(0) for m in nets], 0) for i in range(n)]) + pad; wh = hi - lo; best = None
        for W in np.linspace(max(wh[:, 0].max(), wh[:, 1].max() * .6), wh[:, 0].sum(), 60):      # shelves, tallest first, the width that makes the smallest square
            o = np.argsort(-wh[:, 1], kind='stable'); x = y = 0.; row = 0.; at = np.zeros((n, 2)); big = 0
            for i in o:
                if x + wh[i, 0] > W + 1e-9: x = 0; y += row; row = 0
                at[i] = x, y; x += wh[i, 0]; row = max(row, wh[i, 1]); big = max(big, x)
            side = max(big, y + row)
            if best is None or side < best[0]: best = (side, at)
        s.side, s.at = best; s.lo, s.hi = lo, hi; s.mm = s.side / px * 1000
    def uv(s, Id, u): q = (u - s.lo[Id] + s.at[Id]) / s.side; return np.stack([q[:, 0], 1 - q[:, 1]], 1)      # glTF: v runs down
def tangent_uv(P, F, w): return vnormals(P, F, w)
def cavity(g, P, A):
    """How deep in a fold: the cloth's own height against its neighbourhood, at two sizes. 1 open, less in a valley."""
    N = vnormals(P, g['Fw']); c = 0
    for it, k in ((10, 110), (45, 26)): c = c + np.clip(((smooth(P, A, it, .5) - P) * N).sum(1), -.004, .02) * k
    return np.clip(1 - c, .35, 1.12)
def steep(t, most=.62):
    """No fold tilts further than cloth does against the net under it; past that the net itself is folded there and the map only fights it."""
    t[:, 2] = np.maximum(t[:, 2], .05); t = t / np.linalg.norm(t, axis=1, keepdims=True); l = np.linalg.norm(t[:, :2], axis=1); k = most * np.tanh(l / most) / np.maximum(l, 1e-6); t[:, :2] *= k[:, None]; t[:, 2] = np.sqrt(np.maximum(1 - (t[:, :2] ** 2).sum(1), .1)); return t
def calm(im, m, s):
    """The edges of the net's triangles evened out of a fold map, inside each piece."""
    from scipy.ndimage import gaussian_filter
    w = np.maximum(gaussian_filter(m.astype(float), s), 1e-6); o = np.stack([gaussian_filter(np.where(m, im[..., k], 0), s) / w for k in range(3)], -1); o /= np.maximum(np.linalg.norm(o, axis=2, keepdims=True), 1e-6); return np.where(m[..., None], o, im)
def bake(d, g, m, sh, poses=('idle',), detail=True):
    """→ {pose: tangent normals (H, W, 3)}, shade (H, W), mask of the pieces."""
    px = sh.px; uvc = sh.uv(m['Id'], m['UC']); tri, bc = raster(uvc, m['F'], px); hit = tri >= 0; uvf = sh.uv(g['Id'], g['U']); tf, bf = raster(uvf, g['F'], px); fine = tf >= 0; K = key_poses(); A = adjacency(g['Fw'], g['n']); out = {}; shade = None; w = m['w']; ff = g['w'][g['F']]
    for k in poses:      # P0: the net as it was laid on the cloth, before it was let out here and there
        M = posed(d.b['rig'], K[k]); P, N = skin(m['P0'], m['W'], M, m['N0']); Q = smooth(g['shape'] if k == 'idle' else g['poses'][k], A, 1, .5); n = lerp(vnormals(Q, g['Fw']), ff, tf, bf); mm, T, Bi, Nc = frames(P, uvc, m['F'], N, tri, bc); nf = n[mm]; ok = fine[mm]; t = np.stack([(nf * T).sum(1), (nf * Bi).sum(1), (nf * Nc).sum(1)], 1); t[~ok] = 0, 0, 1; t = steep(t); im = np.zeros((px, px, 3)); im[..., 2] = 1; im[mm] = t; im = calm(im, mm, px / 1024 * 1.1); out[k] = im
        if k == poses[0]: s = lerp(cavity(g, Q, A), ff, tf, bf)[..., 0]; s = np.where(fine, s, 1); shade = s
    return out, shade, hit, uvc
def flat_places(sh, g):
    """Per texel: which piece, and its flat place in metres (pieces are boxes on the sheet)."""
    px = sh.px; y, x = np.mgrid[0:px, 0:px]; q = np.stack([(x + .5) / px, 1 - (y + .5) / px], -1) * sh.side; Id = np.full((px, px), -1); U = np.zeros((px, px, 2))
    for i in range(len(g['panels'])): b = ((q >= sh.at[i]) & (q < sh.at[i] + sh.hi[i] - sh.lo[i])).all(-1); Id[b] = i; U[b] = q[b] - sh.at[i] + sh.lo[i]
    return Id, U
def needlework(g, sh, rows):
    """Seams, twin-needle stitching, the rib of a collar, drawn as height (metres), dirt/shade and a trim mask, all at true size."""
    B_ = band_of(g['kind']); ribbed = g['kind'] in RIBBED; px = sh.px; Id, U = flat_places(sh, g); H = np.zeros((px, px)); S = np.ones((px, px)); trim = np.zeros((px, px)); texel = sh.side / px; soft = max(texel * .6, .0004)
    bump = lambda x, c, r: np.exp(-((x - c) / r) ** 2)
    for i, p in enumerate(g['panels']):
        p.inward = np.sign(sum(cross2(p.U[ids[:-1]], p.U[ids[1:]]).sum() for _, ids in p.curves)); m = np.flatnonzero(Id.ravel() == i); u = U.reshape(-1, 2)[m]
        for nm, ids in p.curves:
            L = p.U[ids]; l = arc(L); pts = resample(L, max(3, int(l / .0008)), L)[0]; s = np.linspace(0, l, len(pts)); dd, j = cKDTree(pts).query(u, distance_upper_bound=.065); ok = np.isfinite(dd); dd, j = dd[ok], j[ok]; t = np.gradient(pts, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); sg = np.sign(cross2(t[j], u[ok] - pts[j])) * p.inward; x = dd * sg; at = s[j]; k = m[ok]; h = np.zeros(len(x)); sh_ = np.ones(len(x)); tr = np.zeros(len(x)); stitch = lambda c, a=.00035, w=.0005: a * bump(x, c, max(w, soft)) * (.35 + .65 * (np.mod(at, .0036) < .0026) if texel < .0011 else .7)
            if nm in ('seam', 'set', 'centre', 'top'):
                w = max(.0009, soft); h += -.0007 * bump(x, 0, w) + .0005 * smoothstep(.0065, .005, np.abs(x)) + stitch(.0052); sh_ *= 1 - .30 * bump(x, 0, w * 1.3)
            elif nm in ('neck', 'arm', 'waist') or ribbed:
                D = B_[nm]; w = max(.0008, soft); h += -.0007 * bump(x, D, w) + stitch(D + .003); sh_ *= 1 - .34 * bump(x, D + .0006, w * 1.6); tr = smoothstep(D + texel * .6, D - texel * .6, x)
                if g['kind'] == 'gi': h += sum(stitch(c) for c in (.006, .014, .022, .030, .038)) * tr; sh_ *= 1 - .05 * tr      # a lapel is several layers, sewn through in rows
                elif texel < .0011: h += .00016 * np.cos(at * 2 * math.pi / (.0030 if nm in ('neck', 'arm') else .0046)) * tr
            else:
                D = B_[nm]; h += stitch(D - .001) + stitch(D - .0065) + .0004 * smoothstep(D, D - .0015, x); sh_ *= 1 - .22 * bump(x, D, max(.0012, soft * 1.5))
            H.ravel()[k] += h; S.ravel()[k] = np.minimum(S.ravel()[k], sh_); trim.ravel()[k] = np.maximum(trim.ravel()[k], tr)
    return H, S, trim
def finish(n, H, sh, px=None):
    d = height_to_n(H, sh.side / sh.px); return blend_n(n, d)
