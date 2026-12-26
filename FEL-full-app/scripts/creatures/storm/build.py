# build.py <module> <out.glb> [--phone] [--size 2048] [--quick]: the high sculpt to a game body. Cuts each part down to its share of triangles, drops
# what no pose can show, lays out the map, reads the sculpt at every texel (colour, relief, creases, sky, the ember's light), hangs it on the bones and
# writes one mesh, one material. The clips come from the module's own clips (clips.py). Same input, same bytes.
import sys, os, importlib, time, json, argparse, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from numba import njit, prange
from PIL import Image
import sdf, stuff, water
from stuff import full, grad
ap = argparse.ArgumentParser(); ap.add_argument('mod'); ap.add_argument('out'); ap.add_argument('--phone', action='store_true'); ap.add_argument('--size', type=int, default=0); ap.add_argument('--quick', action='store_true'); ap.add_argument('--maps', default=''); ap.add_argument('--norig', action='store_true')
A = ap.parse_args(); M = importlib.import_module(A.mod); SIZE = A.size or getattr(M, 'MAPS', (2048, 1024))[A.phone]; T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.0f}s]', *a, flush=True)
P = [p for p in M.parts() if p.kw['tris'][A.phone]]; ALL = M.parts(); PK = stuff.packed(ALL); IX = {p.name: i for i, p in enumerate(ALL)}; BN = [b[0] for b in M.BONES]
kinds = np.array([stuff.KIND[p.mat] for p in ALL]); seeds = np.array([stuff.seed_of(p) for p in ALL]); tints = np.array([p.kw.get('tint', 0.) for p in ALL])
def tri(F): F = np.asarray(F); return np.concatenate([F[:, :3], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F
@njit(parallel=True)
def buried(X, skip, Rs, Ts, ro, to, box):
    o = np.empty(len(X))
    for i in prange(len(X)): o[i] = stuff.scene_d(Rs, Ts, ro, to, box, X[i, 0], X[i, 1], X[i, 2], skip)
    return o
bpy.ops.wm.read_factory_settings(use_empty=True)
def pieces(F, n, least):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e = np.r_[F[:, [0, 1]], F[:, [1, 2]]]; k, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False); c = np.bincount(lab[F[:, 0]], minlength=k); return F[c[lab[F[:, 0]]] > least * c.max()]
def body(name, V, F):
    use = np.unique(F); m = np.full(len(V), -1); m[use] = np.arange(len(use)); me = bpy.data.meshes.new(name); me.from_pydata(V[use].tolist(), [], m[F].tolist()); me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def cut(V, F, want):
    """Fewer triangles, the shape kept: twice, as the first pass stops at what it may not fold."""
    for w_ in (.0015, .003, .006, .010, .015, .02):
        if len(F) <= want * 1.02: break
        o = body('cut', V, F); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = want / len(F); w = o.modifiers.new('w', 'WELD'); w.merge_threshold = w_; t = o.modifiers.new('t', 'TRIANGULATE'); g = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        V = np.empty(len(g.vertices) * 3); g.vertices.foreach_get('co', V); V = V.reshape(-1, 3); n = len(F); F = np.empty(len(g.loops), np.int64); g.loops.foreach_get('vertex_index', F); F = F.reshape(-1, 3); bpy.data.objects.remove(o); F = pieces(F, len(V), .01)
    return V, F
UPB = {b[0]: b[1] for b in M.BONES}
def hidden(p, V):
    """What the body hides however it moves: inside a part on the same bone, or deep in the joint next to it. Two limbs that only touch at rest hide nothing."""
    bad = np.zeros(len(V), bool)
    for near, dp in ((lambda b: b == p.bone, -.07 if p.mat != 'dark' else -.03), (lambda b: b != p.bone and (UPB.get(b) == p.bone or UPB.get(p.bone) == b), -.13)):
        q = [o for o in P if o is not p and near(o.bone) and o.mat not in ('leaf', 'flower')]
        if q: bad |= buried(V, -1, *stuff.packed(q)) < dp
    return bad
obs = []; LV = []; LF = []; LU = []; LW = []
for p in P:
    want = p.kw['tris'][A.phone] * (1 if A.phone else getattr(M, 'SHARE', 1.)); small = p.mat in ('rim', 'eye', 'iron', 'leaf', 'flower', 'ember'); V, F = stuff.high(p, (.011 if small else .016) * (1.5 if A.quick or (A.phone and not small) else 1)); F = tri(F)
    if p.name != 'sprig' and p.mat != 'dark': F = pieces(F, len(V), .04)      # crumbs the cuts left hanging in the air
    # down to its share while it is still a closed skin (it cuts clean), then what the body hides is dropped, then the rest of the way
    V, F = cut(V, F, want * 1.6); bad = hidden(p, V)[F].all(1); F = F if bad.all() else F[~bad]; F = pieces(F, len(V), .05 if p.mat != 'dark' else .01) if p.name != 'sprig' else F; V, F = cut(V, F, want); obs.append(body(p.name, V, F))
say('cut to', sum(len(o.data.polygons) for o in obs))
def charts(X, t, R, least):
    """Which way each face mostly looks (six ways, the part's own axes), tidied: no crumbs, every chart one piece."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    n = np.cross(X[t[:, 1]] - X[t[:, 0]], X[t[:, 2]] - X[t[:, 0]]); ar = np.linalg.norm(n, axis=1); n /= np.maximum(ar[:, None], 1e-12); m = len(t)
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); f = np.tile(np.arange(m), 3); o = np.lexsort((e[:, 1], e[:, 0])); same = (e[o][1:] == e[o][:-1]).all(1); fa, fb = f[o][:-1][same], f[o][1:][same]; L = np.linalg.norm(X[e[o][:-1][same][:, 0]] - X[e[o][:-1][same][:, 1]], axis=1); J = coo_matrix((np.r_[L, L], (np.r_[fa, fb], np.r_[fb, fa])), (m, m)).tocsr()
    q = n * ar[:, None]
    for _ in range(3): q = q + .5 * (J.astype(bool).astype(float) @ q)
    q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-12); D = np.vstack([R.T, -R.T]); s = q @ D.T; c = s.argmax(1)
    for _ in range(6): one = np.zeros((m, 6)); one[np.arange(m), c] = 1; c = (J @ one * 14 + s * .5).argmax(1)
    for _ in range(60):
        keep = c[fa] == c[fb]; k, lab = connected_components(coo_matrix((np.ones(keep.sum()), (fa[keep], fb[keep])), (m, m)), directed=False); size = np.bincount(lab, ar, k) / ar.sum(); cnt = np.bincount(lab, minlength=k); small = np.flatnonzero((size < least) | (cnt < 4)); small = small[np.argsort(size[small])]
        done = True
        for i in small[:1 if len(small) < 12 else len(small) // 3]:
            w = np.zeros(k); x = lab[fa] == i; y = lab[fb] == i; np.add.at(w, lab[fb][x & ~y], L[x & ~y]); np.add.at(w, lab[fa][y & ~x], L[y & ~x])
            if w.max() > 0: c[lab == i] = c[np.flatnonzero(lab == w.argmax())[0]]; done = False
        if done: break
    return lab
nch = 0
for o, p in zip(obs, P):
    me = o.data; nv = len(me.vertices); X = np.empty(nv * 3); me.vertices.foreach_get('co', X); X = X.reshape(-1, 3); n = len(me.loops); vi = np.empty(n, np.int64); me.loops.foreach_get('vertex_index', vi); t = vi.reshape(-1, 3); r = p.R[0]; lab = charts(X, t, r[6:15].reshape(3, 3).T if p.mat not in ('iron',) else np.eye(3), .02 if A.phone else .012); nch += lab.max() + 1
    ne = len(me.edges); ev = np.empty(ne * 2, np.int64); me.edges.foreach_get('vertices', ev); le = np.empty(n, np.int64); me.loops.foreach_get('edge_index', le); lo = np.full(ne, -1); hi = np.full(ne, -1); lf = np.repeat(lab, 3); lo[le] = lf; hi[le[::-1]] = lf[::-1]; me.edges.foreach_set('use_seam', lo != hi); me.uv_layers.new(name='uv')
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.001); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT'); uv = np.empty(n * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    a3 = np.linalg.norm(np.cross(X[t[:, 1]] - X[t[:, 0]], X[t[:, 2]] - X[t[:, 0]]), axis=1).sum(); q = uv.reshape(-1, 3, 2); e, f = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; a2 = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]).sum(); uv = uv * np.sqrt(a3 / a2) * p.kw.get('fine', 1.) * .1; me.uv_layers[0].data.foreach_set('uv', uv.astype(np.float32).ravel())
say('charts', nch)
bpy.ops.object.select_all(action='DESELECT')
for o in obs: o.select_set(True)
bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=(4 if A.phone else 6) / SIZE, margin_method='FRACTION', shape_method='CONCAVE' if not A.quick else 'AABB'); bpy.ops.object.mode_set(mode='OBJECT')
VV = []; FF = []; UU = []; WW = []; NN = []; o0 = 0
for o, p in zip(obs, P):
    me = o.data; n = len(me.loops); uv = np.empty(n * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); vi = np.empty(n, np.int64); me.loops.foreach_get('vertex_index', vi); X = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', X); X = X.reshape(-1, 3); t = vi.reshape(-1, 3)
    c = np.cross(X[t[:, 1]] - X[t[:, 0]], X[t[:, 2]] - X[t[:, 0]]); N = np.zeros_like(X)
    for k in range(3): np.add.at(N, t[:, k], c)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12); key = np.c_[vi, np.round(uv * 1e6).astype(np.int64)]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); VV.append(X[vi[first]]); NN.append(N[vi[first]]); UU.append(uv[first]); FF.append(inv.reshape(-1, 3) + o0); WW.append(np.full(len(first), IX[p.name])); o0 += len(first)
V, F, U, W, N = map(np.concatenate, (VV, FF, UU, WW, NN)); say('uv fill', round(float(np.abs(np.cross(U[F[:, 1]] - U[F[:, 0]], U[F[:, 2]] - U[F[:, 0]])).sum() / 2) if False else float(np.abs((U[F[:, 1]] - U[F[:, 0]])[:, 0] * (U[F[:, 2]] - U[F[:, 0]])[:, 1] - (U[F[:, 1]] - U[F[:, 0]])[:, 1] * (U[F[:, 2]] - U[F[:, 0]])[:, 0]).sum() / 2), 2)); say('laid out', len(F), 'triangles', len(V), 'points, map from', U.min(0).round(3), 'to', U.max(0).round(3))

# ── the map: every texel reads the sculpt ─────────────────────────────────────────────────────────────────
@njit
def texels(U, F, n):
    I = np.full((n, n), -1, np.int64); B = np.zeros((n, n, 3)); best = np.full((n, n), -9.)
    for f in range(len(F)):
        a, b, c = U[F[f, 0]] * n, U[F[f, 1]] * n, U[F[f, 2]] * n; ar = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(ar) < 1e-9: continue
        l = max(np.hypot(b[0] - a[0], b[1] - a[1]), np.hypot(c[0] - b[0], c[1] - b[1]), np.hypot(a[0] - c[0], a[1] - c[1])); pad = 1.6 * l / abs(ar)
        for y in range(max(int(min(a[1], b[1], c[1])) - 2, 0), min(int(max(a[1], b[1], c[1])) + 3, n)):
            for x in range(max(int(min(a[0], b[0], c[0])) - 2, 0), min(int(max(a[0], b[0], c[0])) + 3, n)):
                px, py = x + .5, y + .5; u = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / ar; v = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / ar; w = 1 - u - v; m = min(u, v, w)
                if m < -pad or m <= best[y, x]: continue
                best[y, x] = m; I[y, x] = f; u = max(u, 0.); v = max(v, 0.); w = max(w, 0.); s = u + v + w; B[y, x, 0] = u / s; B[y, x, 1] = v / s; B[y, x, 2] = w / s
    return I, B
@njit(parallel=True)
def reach(X, Nn, who, kinds, seeds, Rs, Ts, ro, to, far):
    """Along the low body's normal to the sculpt's own skin."""
    O = X.copy(); bad = np.zeros(len(X), np.bool_)
    for i in prange(len(X)):
        q = who[i]; d = 0.; R = Rs[ro[q]:ro[q + 1]]; T = Ts[to[q]:to[q + 1]]; t = 0.
        for _ in range(20):
            d = full(R, T, kinds[q], seeds[q], X[i, 0] + Nn[i, 0] * t, X[i, 1] + Nn[i, 1] * t, X[i, 2] + Nn[i, 2] * t); t = min(max(t - d * .75, -far), far)
            if abs(d) < 2e-4: break
        x, y, z = X[i, 0] + Nn[i, 0] * t, X[i, 1] + Nn[i, 1] * t, X[i, 2] + Nn[i, 2] * t
        if abs(d) > 1.5e-3:                 # the straight way missed: walk to the nearest skin instead
            x, y, z = X[i]
            for _ in range(16):
                d = full(R, T, kinds[q], seeds[q], x, y, z); gx, gy, gz = grad(R, T, kinds[q], seeds[q], x, y, z, .004); x -= gx * d * .7; y -= gy * d * .7; z -= gz * d * .7
                if abs(d) < 3e-4: break
        O[i, 0] = x; O[i, 1] = y; O[i, 2] = z; bad[i] = abs(d) > 4e-3
    return O, bad
I, B = texels(U, F, SIZE); hit = I >= 0; fi = F[I[hit]]; b = B[hit][..., None]; Pt = (V[fi] * b).sum(1); Nt = (N[fi] * b).sum(1); Nt /= np.maximum(np.linalg.norm(Nt, axis=1, keepdims=True), 1e-9); who = W[fi[:, 0]]; say('texels', hit.sum(), f'{hit.mean():.0%} of the map')
X, miss = reach(Pt, Nt, who, kinds, seeds, *PK[:4], .09 if A.phone else .05); eps = .0060 if A.phone else .0030; H = stuff.grads(X, who, kinds, seeds, *PK[:4], eps); dot = (H * Nt).sum(1); flip = dot < -.35; H += Nt * np.clip(.18 - dot, 0, None)[:, None]; H /= np.maximum(np.linalg.norm(H, axis=1, keepdims=True), 1e-9); H = np.nan_to_num(H); miss |= flip; say('read the relief;', f'{miss.mean():.2%} missed,', f'{flip.mean():.2%} turned away')
O, Ao = stuff.shade(X, H, who, kinds, seeds, tints, *PK, np.array([*M.BALLC, .3]) if hasattr(M, 'BALLC') else np.zeros(4), np.array(getattr(M, 'EYES', np.zeros((0, 3))), float)); 
g = np.zeros((SIZE, SIZE)); w = np.zeros((SIZE, SIZE)); g[hit] = np.where(miss, 0, Ao); w[hit] = ~miss      # the sky's reach is slow: smooth it over a few texels of its own island
from scipy.ndimage import gaussian_filter
Ao = np.where(w[hit] > 0, .35 * Ao, .35 * 1) + .65 * (gaussian_filter(g, 1.6) / np.maximum(gaussian_filter(w, 1.6), 1e-3))[hit]; say('painted')
t = I[hit]; a, bb, c = V[F[t, 0]], V[F[t, 1]], V[F[t, 2]]; e1, e2 = bb - a, c - a; ua, ub, uc = U[F[t, 0]], U[F[t, 1]], U[F[t, 2]]; d1, d2 = ub - ua, uc - ua; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]
fn = np.cross(e1, e2); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True) ** 2, 1e-18); g1 = np.cross(e2, fn); g2 = np.cross(fn, e1); gu = g1 * d1[:, :1] + g2 * d2[:, :1]; gv = g1 * d1[:, 1:] + g2 * d2[:, 1:]      # the map's own gradients on the triangle; the game's shader builds its frame from the same
Tn = gu - Nt * (gu * Nt).sum(1, keepdims=True); Bt = gv - Nt * (gv * Nt).sum(1, keepdims=True); k = 1 / np.maximum(np.maximum(np.linalg.norm(Tn, axis=1), np.linalg.norm(Bt, axis=1)), 1e-12)[:, None]; Q = np.stack([Tn * k, Bt * k, Nt], -1); Q += np.eye(3) * 1e-6; tn = np.linalg.solve(Q, H[..., None])[..., 0]; tn[:, 2] = np.maximum(tn[:, 2], .12); tn /= np.linalg.norm(tn, axis=1, keepdims=True); tn = np.nan_to_num(tn, nan=0.)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - .055)
def sheet(vals, fill):
    im = np.zeros((SIZE, SIZE, 3), np.float32); im[:] = fill; im[hit] = vals; got = hit.copy(); got[hit] = ~miss      # what the reading missed is filled from its neighbours
    for _ in range(10):         # the colour runs on past each island's edge
        s = np.zeros_like(im); n = np.zeros((SIZE, SIZE, 1), np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)): g = np.roll(np.roll(got, dy, 0), dx, 1); s += np.roll(np.roll(im, dy, 0), dx, 1) * g[..., None]; n += g[..., None]
        new = ~got & (n[..., 0] > 0); im[new] = (s / np.maximum(n, 1))[new]; got |= new
    return Image.fromarray((np.clip(im[::-1], 0, 1) * 255 + .5).astype(np.uint8))
# the water's own corner: one flat patch, its look is made in the shader (and this is the plain water a failed shader leaves)
corner = np.argwhere(~hit); free = None
for y in range(8, SIZE - 8, 4):
    for x in range(SIZE - 9, 8, -4):
        if not hit[y - 8:y + 8, x - 8:x + 8].any(): free = (x, y); break
    if free: break
maps = {'color': sheet(srgb(O[:, :3]), (.35, .4, .45)), 'normal': sheet(tn * .5 + .5, (.5, .5, 1)), 'orm': sheet(np.c_[Ao, O[:, 3], O[:, 4]], (1, .6, 0)), 'glow': sheet(srgb(np.clip(O[:, 5:], 0, 1)), (0, 0, 0))}
WV, WF, WQ, WC, WK = M.flows(ALL, A.phone); say('water', len(WF), 'triangles; free corner', free)
if free:
    x, y = free; y2 = SIZE - 1 - y
    for n, c in (('color', (150, 196, 214)), ('normal', (128, 128, 255)), ('orm', (255, 40, 0)), ('glow', (14, 22, 28))): maps[n].paste(c, (x - 7, y2 - 7, x + 8, y2 + 8))
wn = np.zeros_like(WV); c = np.cross(WV[WF[:, 1]] - WV[WF[:, 0]], WV[WF[:, 2]] - WV[WF[:, 0]])
for q in range(3): np.add.at(wn, WF[:, q], c)
wn /= np.maximum(np.linalg.norm(wn, axis=1, keepdims=True), 1e-12)
np.savez(A.out.replace('.glb', '.npz'), V=np.vstack([V, WV]), F=np.vstack([F, WF + len(V)]), N=np.vstack([N, wn]), U=np.vstack([np.c_[U[:, 0], 1 - U[:, 1]], np.tile([(free[0] + .5) / SIZE, 1 - (free[1] + .5) / SIZE] if free else [0, 0], (len(WV), 1))]), Q=np.vstack([np.c_[np.zeros((len(V), 3))], WQ]), wet=np.r_[np.zeros(len(V)), np.ones(len(WV))], part=np.r_[W, np.full(len(WV), -1)], C=np.vstack([V, WC]), tag=np.r_[np.full(len(V), 'body'), WK].astype('U8'))
for n, im in maps.items(): im.save(A.out.replace('.glb', f'.{n}.png'))
say('done', len(F) + len(WF), 'triangles')
