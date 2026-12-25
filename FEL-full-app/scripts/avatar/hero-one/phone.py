# phone.py: the same character for a phone: fewer triangles, three materials (skin, eyes, everything worn), every map packed into two
# squares. phone.mts turns the maps into KTX2 afterwards.
from hlib import *
import math
def decimate(m, ratio, keep, targets=None):
    """Blender's edge collapse on the welded mesh (UV seams kept), then weights and face shapes read back off the full mesh."""
    import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
    w = weld_ids(m['p']); n = w.max() + 1; P = np.zeros((n, 3)); P[w] = m['p']; K = np.zeros(n); K[w] = keep; F = w[m['idx']]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F = F[ok]; I = m['idx'][ok]
    me = bpy.data.meshes.new('d'); me.from_pydata(P.tolist(), [], F.tolist()); uv = me.uv_layers.new(name='uv'); L = np.array([l.vertex_index for l in me.loops]).reshape(-1, 3); assert len(L) == len(F) and (L == F).all(); uv.data.foreach_set('uv', m['uv'][I].reshape(-1, 2).astype(np.float32).ravel()); o = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(o); vg = o.vertex_groups.new(name='k')
    for i in range(n): vg.add([i], float(1 - K[i]), 'REPLACE')
    md = o.modifiers.new('d', 'DECIMATE'); md.ratio = ratio; md.vertex_group = 'k'; md.vertex_group_factor = 6.0; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); q.calc_loop_triangles(); V = np.zeros(len(q.vertices) * 3, np.float32); q.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(float); U = np.zeros(len(q.loops) * 2, np.float32); q.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2).astype(float); T = np.zeros(len(q.loop_triangles) * 3, np.int32); q.loop_triangles.foreach_get('loops', T); lv = np.zeros(len(q.loops), np.int32); q.loops.foreach_get('vertex_index', lv); T = T.reshape(-1, 3); bpy.data.objects.remove(o)
    key = np.c_[lv, np.round(U * 32768).astype(int)]; u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); p = V[lv[first]]; F2 = inv[T]; F2 = F2[(F2[:, 0] != F2[:, 1]) & (F2[:, 1] != F2[:, 2]) & (F2[:, 0] != F2[:, 2])]
    t = BVHTree.FromPolygons(P.tolist(), F.tolist()); f = np.zeros(len(p), int); 
    for i, x in enumerate(p): f[i] = t.find_nearest(Vector(x.tolist()))[2]
    a, b, c = (P[F[f, k]] for k in range(3)); v0, v1, v2 = b - a, c - a, p - a; d00, d01, d11, d20, d21 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1), (v2 * v0).sum(1), (v2 * v1).sum(1); den = d00 * d11 - d01 * d01 + 1e-18; y = np.clip((d11 * d20 - d01 * d21) / den, 0, 1); z = np.clip((d00 * d21 - d01 * d20) / den, 0, 1); x = np.clip(1 - y - z, 0, 1); bc = np.stack([x, y, z], 1); bc /= bc.sum(1, keepdims=True); g = lambda X: np.einsum('nk,nkd->nd', bc, X[I[f]])
    W = g(m['W']); n = g(m['n']) if 'n' in m else vnormals(p, F2, weld_ids(p)); return dict(p=p, n=n / np.linalg.norm(n, axis=1, keepdims=True), uv=U[first], idx=F2, W=W / W.sum(1, keepdims=True)), {k: g(v) for k, v in (targets or {}).items()}
def sheet(size, items):
    """items: (maps dict, x, y, w, h) in pixels → one maps dict."""
    out = {k: np.zeros((size, size, 3), np.uint8) for k in ('base', 'normal', 'orm')}; out['normal'][:] = [128, 128, 255]; out['orm'][:] = [255, 200, 0]
    for m, x, y, w, h in items:
        for k in out:
            if k in m: out[k][y:y + h, x:x + w] = np.asarray(Image.fromarray(m[k][..., :3]).resize((w, h), Image.LANCZOS))
    return out
def place(uv, size, x, y, w, h): return np.stack([(x + uv[:, 0] * w) / size, (y + uv[:, 1] * h) / size], 1)
