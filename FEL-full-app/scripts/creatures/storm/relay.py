"""A phone body's points, fewer: the same triangles in the same places with its painted map laid out in fewer pieces (a point on a cut is
stored, and bent by the bones, once per side), and at most N bones to a point. phone.mts calls it with raw arrays.
  python relay.py <dir>     reads mesh.npz-like raw files + map.png there, writes them back"""
import sys, os, json, numpy as np, bpy
from PIL import Image
D = sys.argv[1]; J = json.load(open(f'{D}/in.json')); A = {k: np.fromfile(f'{D}/{k}.bin', t).reshape(-1, c) for k, (t, c) in J['arrays'].items()}
F = np.fromfile(f'{D}/index.bin', '<u4').reshape(-1, 3).astype(np.int64); IM = np.asarray(Image.open(f'{D}/map.png').convert('RGBA')).astype(np.float32); SIZE = IM.shape[0]; ANGLE = J.get('angle', 70); NB = J.get('bones', 2)
P, N, U0 = A['POSITION'], A['NORMAL'], A['TEXCOORD_0']
# one point per place and side: a cut's two edges carry nearly the same normal, a thin sheet's two faces do not
key = np.c_[np.round(P * 1e5), np.round(A['TEXCOORD_1'] * 1e3), np.round(A['TEXCOORD_2'] * 1e3), A['JOINTS_0'], np.round(A['WEIGHTS_0'] * 1e3)]
_, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); far = (N * N[first][inv]).sum(1) < .7
_, first, inv = np.unique(np.c_[inv, far], axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); T = inv[F]; live = np.array([len(set(t)) == 3 for t in T]); assert live.all(), f'{(~live).sum()} triangles closed up'
nn = np.zeros((len(first), 3)); np.add.at(nn, inv, N); nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9); turned = np.degrees(np.arccos(np.clip((nn[inv] * N).sum(1), -1, 1)))
bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('m'); me.from_pydata(P[first].tolist(), [], T.tolist()); assert len(me.polygons) == len(T); o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True); me.uv_layers.new(name='uv')
# the pieces: every triangle starts alone; the two neighbours sharing the longest edge for their size join, as long as the joined piece still
# faces one way (every triangle within ANGLE of it) and is a sheet with one rim (so it can be laid flat without a fold)
X = P[first]; fn = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); ar3 = np.linalg.norm(fn, axis=1); un = fn / np.maximum(ar3, 1e-12)[:, None]; COS = np.cos(np.radians(ANGLE))
import heapq
E = {}
for f, t in enumerate(T):
    for k in range(3): E.setdefault((min(t[k], t[(k + 1) % 3]), max(t[k], t[(k + 1) % 3])), []).append(f)
link = [dict() for _ in T]; faces = [[f] for f in range(len(T))]; ax = fn.copy(); alive = np.ones(len(T), bool); ver = [0] * len(T); lab = np.arange(len(T)); heap = []; rim = [sum(np.linalg.norm(X[t[k]] - X[t[(k + 1) % 3]]) for k in range(3)) for t in T]
for (u, v), fs in E.items():
    if len(fs) == 2: a, b = fs; l = np.linalg.norm(X[u] - X[v]); link[a][b] = link[a].get(b, 0) + l; link[b][a] = link[b].get(a, 0) + l
q_ = un * ar3[:, None]   # which way the stone faces around a triangle, not the triangle's own jag
for _ in range(J.get('smooth', 4)): q_ = q_ + .5 * np.array([sum((q_[g] for g in link[f]), np.zeros(3)) for f in range(len(T))])
un = q_ / np.maximum(np.linalg.norm(q_, axis=1, keepdims=True), 1e-12); ax = un * ar3[:, None]
def sheet(fs):   # one piece, one rim: points - edges + triangles = 1
    t = T[fs]; e = {(min(q[k], q[(k + 1) % 3]), max(q[k], q[(k + 1) % 3])) for q in t for k in range(3)}; return len(np.unique(t)) - len(e) + len(t) == 1
def push(a, b): heapq.heappush(heap, (-link[a][b] / min(rim[a], rim[b]), a, b, ver[a], ver[b]))
def join(a, b):
    faces[a] = faces[a] + faces[b]; ax[a] = ax[a] + ax[b]; rim[a] += rim[b] - 2 * link[a][b]; alive[b] = False; ver[a] += 1; del link[a][b]
    for c, l in link[b].items():
        if c == a: continue
        link[a][c] = link[a].get(c, 0) + l; link[c].pop(b, None); link[c][a] = link[a][c]
    for c in link[a]: link[c][a] = link[a][c]
if J.get('keep', 1):   # start from the pieces it has
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    m_ = np.array([[fs[0], fs[1]] for fs in E.values() if len(fs) == 2]); r_ = np.r_[F[:, 0], F[:, 1]]; c_ = np.r_[F[:, 1], F[:, 2]]; _, isl = connected_components(coo_matrix((np.ones(len(r_)), (r_, c_)), (len(P), len(P))), directed=False); isl = isl[F[:, 0]]; go = True
    for i in np.unique(isl):
        fs = list(np.nonzero(isl == i)[0]); a = fs[0]; left = set(fs[1:])
        while left:
            c = next((x for x in link[a] if x in left), None)
            if c is None:
                if not left: break
                a = left.pop(); continue
            join(a, c); left.discard(c)
for a in np.nonzero(alive)[0]:
    for b in link[a]:
        if a < b: push(a, b)
while heap:
    _, a, b, va, vb = heapq.heappop(heap)
    if not (alive[a] and alive[b]) or ver[a] != va or ver[b] != vb: continue
    n = ax[a] + ax[b]; n = n / max(np.linalg.norm(n), 1e-12); fs = faces[a] + faces[b]
    if (un[fs] @ n).min() < (COS if min(len(faces[a]), len(faces[b])) > 6 else -.2) or not sheet(fs): continue
    join(a, b)
    for c in link[a]: push(min(a, c), max(a, c))
for a in np.nonzero(alive)[0]: lab[faces[a]] = a
ek = {tuple(sorted(e.vertices)): e for e in me.edges}
for k, fs in E.items(): ek[(int(k[0]), int(k[1]))].use_seam = len({lab[f] for f in fs}) > 1 or len(fs) != 2
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=4 / SIZE, margin_method='FRACTION', shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
n = len(me.loops); uv = np.empty(n * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); vi = np.empty(n, np.int64); me.loops.foreach_get('vertex_index', vi); assert (vi.reshape(-1, 3) == T).all()
_, f2, i2 = np.unique(np.c_[vi, np.round(uv * 2e4).astype(np.int64)], axis=0, return_index=True, return_inverse=True); i2 = i2.ravel(); src = first[vi[f2]]; NF = i2.reshape(-1, 3); NU = uv[f2]; NU = np.c_[NU[:, 0], 1 - NU[:, 1]]   # a file's map starts at the top
# the map, moved: every texel of the new layout reads the old one
out = np.zeros((SIZE, SIZE, 4), np.float32); have = np.zeros((SIZE, SIZE), bool); near = np.full((SIZE, SIZE), -9.)
def read(q):
    q = q * SIZE - .5; i = np.floor(q).astype(int); f = q - i; g = lambda dx, dy: IM[np.clip(i[:, 1] + dy, 0, SIZE - 1), np.clip(i[:, 0] + dx, 0, SIZE - 1)]
    return (g(0, 0) * (1 - f[:, :1]) + g(1, 0) * f[:, :1]) * (1 - f[:, 1:]) + (g(0, 1) * (1 - f[:, :1]) + g(1, 1) * f[:, :1]) * f[:, 1:]
for t in range(len(NF)):
    a, b, c = NU[NF[t]] * SIZE; ar = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(ar) < 1e-9: continue
    x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c) - 2), 0).astype(int); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c) + 2), SIZE).astype(int); X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
    w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / ar; w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / ar; w0 = 1 - w1 - w2; m = np.minimum(np.minimum(w0, w1), w2)
    e = np.sqrt(abs(ar)); ok = (m * e > -2) & (np.minimum(m, 0) > near[y0:y1, x0:x1]); W = np.clip(np.stack([w0[ok], w1[ok], w2[ok]], 1), 0, 1); W /= W.sum(1, keepdims=True); yy, xx = np.nonzero(ok)
    out[y0 + yy, x0 + xx] = read(W @ U0[F[t]]); have[y0 + yy, x0 + xx] = True; near[y0 + yy, x0 + xx] = np.minimum(m, 0)[ok]
from scipy.ndimage import distance_transform_edt
_, (iy, ix) = distance_transform_edt(~have, return_indices=True); out = out[iy, ix]
# bones: the strongest N, made whole again
R = {k: v[src].copy() for k, v in A.items()}; R['NORMAL'] = nn[inv[src]]; R['TEXCOORD_0'] = NU; w = R['WEIGHTS_0'].astype(float); o_ = np.argsort(-w, 1, kind='stable'); w = np.take_along_axis(w, o_, 1); j = np.take_along_axis(R['JOINTS_0'], o_, 1); lost = w[:, NB:].sum(1); w[:, NB:] = 0; w /= w.sum(1, keepdims=True); j = np.where(w > 0, j, 0); R['WEIGHTS_0'], R['JOINTS_0'] = w, j
for k, (t, c) in J['arrays'].items(): R[k].astype(t).tofile(f'{D}/{k}.bin')
NF.astype('<u4').tofile(f'{D}/index.bin'); Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8), 'RGBA').save(f'{D}/map.png')
e, g = NU[NF[:, 1]] - NU[NF[:, 0]], NU[NF[:, 2]] - NU[NF[:, 0]]; e0, g0 = U0[F[:, 1]] - U0[F[:, 0]], U0[F[:, 2]] - U0[F[:, 0]]; ar = lambda a, b: float(np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2)
cover = np.zeros((SIZE, SIZE), np.int32)
for t in range(len(NF)):   # does any triangle lie on another in the new map?
    a, b, c = NU[NF[t]] * SIZE; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int); X_, Y_ = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); s_ = lambda p, q: (q[0] - p[0]) * (Y_ - p[1]) - (q[1] - p[1]) * (X_ - p[0]); e_ = np.stack([s_(a, b), s_(b, c), s_(c, a)]); cover[y0:y1, x0:x1] += ((e_ > 0).all(0) | (e_ < 0).all(0))
print(json.dumps(dict(began=int(len(np.unique(isl))), pieces=int(alive.sum()), overlap=round(float((cover > 1).sum() / max((cover > 0).sum(), 1)), 4), points=[len(P), len(src)], places=len(first), triangles=len(NF), map_used=[round(ar(e0, g0), 2), round(ar(e, g), 2)], normal_turned_p99=round(float(np.percentile(turned, 99)), 1), bone_weight_lost_max=round(float(lost.max()), 3), points_losing_5pc=int((lost > .05).sum()))))
