# glb.py <module> <stem of a built body> <out.glb> [--png]: the body on its bones with its clips, as one glTF file: one mesh, one material. Maps go in as
# WebP (the computer's file) or as PNG for phone.mts to turn into KTX2. The water's place in the flow is TEXCOORD_1 (metres across, metres down) and
# TEXCOORD_2 (how thin, and what the point is: 0 stone, 1 water, 2 the ball, 3 an eye); lib/babylon/creatures/stormWater.ts reads them. Same input, same bytes.
import sys, os, io, json, struct, importlib, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
import hang, move
def order(F, n, cache=24):
    """Triangles in an order the graphics chip's cache likes: near ones together."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import reverse_cuthill_mckee
    a = np.r_[F[:, 0], F[:, 1], F[:, 2]]; b = np.r_[F[:, 1], F[:, 2], F[:, 0]]; p = reverse_cuthill_mckee(coo_matrix((np.ones(len(a)), (a, b)), (n, n)).tocsr(), symmetric_mode=False); r = np.empty(n, np.int64); r[p] = np.arange(n); G = r[F]; return p, G[np.argsort(G.min(1), kind='stable')]
def build(mod, stem, out, png=False):
    M = importlib.import_module(mod); z = np.load(stem + '.npz'); rig = move.Rig(M.BONES); raw = move.Rig(M.BONES); J, W = hang.weights(M, z); P = M.parts(); K = getattr(M, 'SCALE', 1.); V, N, U = z['V'] * K, z['N'], z['U']; rig.at = rig.at * K; fxi = rig.ix['Fx']; rig.off = rig.off * K; flag = np.where(z['wet'] > 0, 1, 0).astype(float); mats = np.array([{'ember': 2, 'glass': 2, 'eye': 3, 'pupil': 3}.get(p.mat, 0) for p in P] + [1]); flag = np.where(z['part'] >= 0, mats[z['part']], 1).astype(float)
    p, F = order(z['F'], len(V)); w8 = np.round(W[p] * 255).astype(int); w8[np.arange(len(p)), w8.argmax(1)] += 255 - w8.sum(1); bufs = []; views = []; acc = []; off = 0
    def view(b, target=None):
        nonlocal off
        b = bytes(b); pad = -len(b) % 4; v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(b)}; v.update({'target': target} if target else {}); views.append(v); bufs.append(b + b'\0' * pad); off += len(b) + pad; return len(views) - 1
    def access(a, ct, ty, norm=False, target=None, mm=False):
        d = {'bufferView': view(np.ascontiguousarray(a).tobytes(), target), 'componentType': ct, 'count': len(a), 'type': ty}
        if norm: d['normalized'] = True
        if mm: d['min'] = np.atleast_1d(a.min(0)).tolist(); d['max'] = np.atleast_1d(a.max(0)).tolist()
        acc.append(d); return len(acc) - 1
    f4 = lambda a: np.asarray(a, np.float32); nn = np.where(np.linalg.norm(N, axis=1, keepdims=True) < .5, (0, 1., 0), N); nn /= np.linalg.norm(nn, axis=1, keepdims=True); Q = z['Q'].astype(float).copy()
    if len(getattr(M, 'EYES', ())):       # on stone the first number is free: how much of its glow is the eyes' own light, so it goes out with them
        near = np.isin(z['part'], [i for i, q in enumerate(P) if q.mat == 'board' or q.name.startswith('brow')]); Q[z['part'] >= 0, 2] = 0; l = np.min([np.linalg.norm(z['V'] - e, axis=1) for e in M.EYES], 0); Q[near, 2] = np.clip(1.6 * np.exp(-np.clip(l[near] - .15, 0, None) / .085), 0, 1)
    at = {'POSITION': access(f4(V[p]), 5126, 'VEC3', target=34962, mm=True), 'NORMAL': access(f4(nn[p]), 5126, 'VEC3', target=34962), 'TEXCOORD_0': access(f4(U[p]), 5126, 'VEC2', target=34962), 'TEXCOORD_1': access(f4(Q[p][:, :2]), 5126, 'VEC2', target=34962), 'TEXCOORD_2': access(f4(np.c_[np.clip(Q[p][:, 2], 0, 4), flag[p]]), 5126, 'VEC2', target=34962), 'JOINTS_0': access(J[p].astype(np.uint8), 5121, 'VEC4', target=34962), 'WEIGHTS_0': access(w8.astype(np.uint8), 5121, 'VEC4', True, 34962)}
    ind = access(F.astype(np.uint16 if len(V) < 65535 else np.uint32).ravel(), 5123 if len(V) < 65535 else 5125, 'SCALAR', target=34963); nb = len(rig.names); pre = M.NAME + '_'
    ibm = np.tile(np.eye(4), (nb, 1, 1)); ibm[:, :3, 3] = -rig.at; ib = access(f4(ibm.transpose(0, 2, 1)).reshape(nb, 16), 5126, 'MAT4')
    nodes = [{'name': M.NAME + '_body', 'children': [1, 2]}, {'name': M.NAME, 'mesh': 0, 'skin': 0}] + [{'name': pre + n, 'translation': [round(float(x), 5) for x in rig.off[i]]} for i, n in enumerate(rig.names)]
    for i, q in enumerate(rig.par):
        if q >= 0: nodes[2 + q].setdefault('children', []).append(2 + i)
    anims = []; times = {}
    def clock(n, T=None):
        k = (n, T)
        if k not in times: times[k] = access(f4(np.arange(n) / move.FPS) if T is None else f4([0, T]), 5126, 'SCALAR', mm=True)
        return times[k]
    for name, (T, tr, loops) in M.clips().items():
        R, X, S = M.pose(raw, T, tr, loops, name == 'hit'); lit = X[:, fxi].copy(); X = X * K; X[:, fxi] = lit; n = len(R); ch = []; sa = []
        def put(i, path, a, ct, ty, norm=False, rest=None):
            still = np.abs(a.astype(float) - a[0]).max() <= (1 if norm else 2e-5)
            if still and rest is not None and np.abs(a[0].astype(float) - rest).max() <= (1 if norm else 1e-5): return
            sa.append({'input': clock(2, (n - 1) / move.FPS) if still else clock(n), 'output': access(a[[0, -1]] if still else a, ct, ty, norm), 'interpolation': 'LINEAR'}); ch.append({'sampler': len(sa) - 1, 'target': {'node': 2 + i, 'path': path}})
        for i in range(nb):
            put(i, 'rotation', np.round(np.clip(move.quat(R[:, i]), -1, 1) * 32767).astype(np.int16), 5122, 'VEC4', True, np.array([0, 0, 0, 32767.])); put(i, 'translation', f4(X[:, i]), 5126, 'VEC3', rest=rig.off[i]); put(i, 'scale', f4(np.maximum(S[:, i], .02)), 5126, 'VEC3', rest=np.ones(3))
        anims.append({'name': pre + name, 'samplers': sa, 'channels': ch})
    images = []
    for k in ('color', 'normal', 'orm', 'glow'):
        im = Image.open(f'{stem}.{k}.png').convert('RGB'); b = io.BytesIO(); im.save(b, 'PNG') if png else im.save(b, 'WEBP', quality={'color': 88, 'normal': 92, 'orm': 84, 'glow': 84}[k], method=6); images.append({'name': f'{M.NAME}_{k}', 'bufferView': view(b.getvalue()), 'mimeType': 'image/png' if png else 'image/webp'})
    tex = [{'sampler': 0, 'source': i} if png else {'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(4)]
    g = {'asset': {'version': '2.0', 'generator': 'scripts/creatures/storm', 'copyright': 'Final Evolution Lab. An original creature of this game.'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes, 'skins': [{'inverseBindMatrices': ib, 'joints': list(range(2, 2 + nb)), 'skeleton': 2}],
         'meshes': [{'name': M.NAME, 'primitives': [{'attributes': at, 'indices': ind, 'material': 0}]}], 'materials': [{'name': M.NAME, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 2}}, 'normalTexture': {'index': 1}, 'occlusionTexture': {'index': 2}, 'emissiveTexture': {'index': 3}, 'emissiveFactor': [1, 1, 1]}],
         'textures': tex, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'images': images, 'animations': anims, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': off}]}
    if not png: g['extensionsUsed'] = g['extensionsRequired'] = ['EXT_texture_webp']
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); bn = b''.join(bufs); open(out, 'wb').write(struct.pack('<III', 0x46546c67, 2, 28 + len(js) + len(bn)) + struct.pack('<II', len(js), 0x4e4f534a) + js + struct.pack('<II', len(bn), 0x4e4942) + bn)
    print(out, f'{os.path.getsize(out) / 1024:.0f} KB,', len(F), 'triangles,', len(V), 'points,', nb, 'bones; clips', ', '.join(f"{k} {v[0]:g}s" for k, v in M.clips().items()))
if __name__ == '__main__': build(sys.argv[1], sys.argv[2], sys.argv[3], '--png' in sys.argv)
