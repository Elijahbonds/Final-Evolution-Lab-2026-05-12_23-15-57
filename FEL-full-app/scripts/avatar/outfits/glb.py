# glb.py: read the kit body and write an outfit file, with nothing between us and the bytes (numpy only).
# The outfit file is written here rather than by Blender's exporter so its skin is the body's own 22 joints and inverse bind
# matrices, byte for byte, and its mesh and material names are exactly the intake contract's (docs/OUTFITS.md §5).
import json, struct
import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm',
         'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']

def read(path):
    b = open(path, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]
    return json.loads(b[20:20 + n]), b[28 + n:]

def acc(g, bin_, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); nc = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride', 0)
    if stride and stride != dt.itemsize * nc:
        raw = np.frombuffer(bin_, np.uint8, stride * (a['count'] - 1) + dt.itemsize * nc, off)
        out = np.stack([np.frombuffer(raw[k * stride:k * stride + dt.itemsize * nc].tobytes(), dt) for k in range(a['count'])])
    else: out = np.frombuffer(bin_, dt, a['count'] * nc, off).reshape(a['count'], nc)
    if a.get('normalized'): out = out.astype(np.float64) / np.iinfo(dt).max
    return out

def trs(n):
    if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
    t = n.get('translation', [0, 0, 0]); x, y, z, w = n.get('rotation', [0, 0, 0, 1]); s = n.get('scale', [1, 1, 1])
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(s); M[:3, 3] = t; return M

def world(g):
    par = {c: i for i, n in enumerate(g['nodes']) for c in n.get('children', [])}; W = {}
    def w(i):
        if i not in W: W[i] = (w(par[i]) if i in par else np.eye(4)) @ trs(g['nodes'][i])
        return W[i]
    return [w(i) for i in range(len(g['nodes']))], par

def body(path):
    """The kit body's skin mesh at rest, in the file's world space (metres, +Y up, +Z front): positions, triangles, 22-bone weights."""
    g, bin_ = read(path); W, par = world(g)
    ni = next(i for i, n in enumerate(g['nodes']) if n.get('name') == 'Body'); node = g['nodes'][ni]; skin = g['skins'][node['skin']]
    names = [g['nodes'][j]['name'] for j in skin['joints']]; ibm = acc(g, bin_, skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
    P, F, Wt, UV = [], [], [], []; base = 0
    for p in g['meshes'][node['mesh']]['primitives']:
        at = p['attributes']; pos = acc(g, bin_, at['POSITION']).astype(float); J = acc(g, bin_, at['JOINTS_0']); w = acc(g, bin_, at['WEIGHTS_0']).astype(float)
        full = np.zeros((len(pos), len(BONES)))
        for k in range(4): np.add.at(full, (np.arange(len(pos)), [BONES.index(names[j]) for j in J[:, k]]), w[:, k])
        P.append(pos); Wt.append(full / full.sum(1, keepdims=True)); F.append(acc(g, bin_, p['indices']).reshape(-1, 3).astype(np.int64) + base); base += len(pos)
    P = np.concatenate(P); Wt = np.concatenate(Wt); F = np.concatenate(F)
    # rest = the skinned position with every joint at its bind: joint world x inverse bind is one matrix for all joints at rest
    M = W[skin['joints'][0]] @ ibm[0]; P = P @ M[:3, :3].T + M[:3, 3]
    joints = {names[k]: np.linalg.inv(ibm[k])[:3, 3] @ M[:3, :3].T + M[:3, 3] for k in range(len(names))}
    return dict(P=P, F=F, W=Wt, joints=joints, gltf=g, bin=bin_, skin=skin, names=names, M=M, world=W, par=par)

def pad4(b, fill=b'\0'): return b + fill * (-len(b) % 4)

def write(path, src, meshes, images, extras=None):
    """meshes: [{name, material, P, N, UV, UV2, W(22 cols), F}] in the body's rest space (UV2.x = the colour channel, see build.py); images: {'base'|'normal'|'orm': png or jpg bytes}.
    The skeleton is the body file's own joint nodes and inverse bind matrices (src = body(...))."""
    g0 = src['gltf']; sk = src['skin']; nodes = []; remap = {}
    def take(i):                                   # the joint nodes and their ancestors, transforms kept
        if i in remap: return remap[i]
        n = g0['nodes'][i]; k = len(nodes); remap[i] = k
        nodes.append({q: n[q] for q in ('name', 'translation', 'rotation', 'scale', 'matrix') if q in n}); return k
    chain = []
    for j in sk['joints']:
        i = j; up = [i]
        while i in src['par']: i = src['par'][i]; up.append(i)
        chain.append(up[::-1])
    for up in chain:
        for a in up: take(a)
    for i, k in list(remap.items()):
        ch = [remap[c] for c in g0['nodes'][i].get('children', []) if c in remap]
        if ch: nodes[k]['children'] = ch
    roots = [remap[i] for i in remap if i not in src['par']]
    blob = bytearray(); views = []; accs = []
    def view(data, target=None):
        off = len(blob); blob.extend(pad4(data)); v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['target'] = target
        views.append(v); return len(views) - 1
    def accessor(a, ctype, typ, target=None, mm=False, norm=False):
        a = np.ascontiguousarray(a); d = {'bufferView': view(a.tobytes(), target), 'componentType': ctype, 'count': len(a), 'type': typ}
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        if norm: d['normalized'] = True
        accs.append(d); return len(accs) - 1
    ibm = acc(g0, src['bin'], sk['inverseBindMatrices']).astype(np.float32); Minv = np.linalg.inv(src['M'])
    skin = {'joints': [remap[j] for j in sk['joints']], 'inverseBindMatrices': accessor(ibm, 5126, 'MAT4')}
    order = [BONES.index(n) for n in src['names']]          # file joint k is bone BONES[order[k]]
    back = np.argsort(order)
    imgs, texs, mats, gm, matix = [], [], [], [], {}
    for key in ('base', 'normal', 'orm'):
        data = images[key]; mime = 'image/png' if data[:4] == b'\x89PNG' else 'image/jpeg'
        imgs.append({'name': key, 'mimeType': mime, 'bufferView': view(data)}); texs.append({'name': key, 'source': len(imgs) - 1, 'sampler': 0})
    for m in meshes:
        P = (m['P'] @ Minv[:3, :3].T + Minv[:3, 3]).astype(np.float32); N = m['N'] @ Minv[:3, :3].T; ln = np.linalg.norm(N, axis=1, keepdims=True); N = np.where(ln > 1e-9, N / np.maximum(ln, 1e-9), [0, 1, 0]).astype(np.float32)   # (a vertex of zero-area faces only has no normal)
        Wb = m['W']; top = np.argsort(-Wb, 1)[:, :4]; w = np.take_along_axis(Wb, top, 1); w = w / w.sum(1, keepdims=True); top = np.where(w > 0, top, top[:, :1])
        at = {'POSITION': accessor(P, 5126, 'VEC3', 34962, mm=True), 'NORMAL': accessor(N, 5126, 'VEC3', 34962), 'TEXCOORD_0': accessor(m['UV'].astype(np.float32), 5126, 'VEC2', 34962),
              'JOINTS_0': accessor(back[top].astype(np.uint8), 5121, 'VEC4', 34962), 'WEIGHTS_0': accessor(w.astype(np.float32), 5126, 'VEC4', 34962),
              'TEXCOORD_1': accessor(m['UV2'].astype(np.float32), 5126, 'VEC2', 34962)}
        if m.get('A') is not None:                          # the bulk map: each vertex's anchor on the body, in the same space as POSITION (docs/OUTFITS.md §9)
            at['_FEL_ANCHOR'] = accessor((m['A'] @ Minv[:3, :3].T + Minv[:3, 3]).astype(np.float32), 5126, 'VEC3', 34962)
        if m.get('SJ') is not None:                         # the swing: the outfit's own bones for each vertex (NOT joints of the skin: the skin stays the body's 22)
            at['_FEL_SWING_J'] = accessor(m['SJ'].astype(np.uint8), 5121, 'VEC4', 34962); at['_FEL_SWING_W'] = accessor(np.round(np.clip(m['SW'], 0, 1) * 255).astype(np.uint8), 5121, 'VEC4', 34962, norm=True)
        if m['material'] not in matix:
            matix[m['material']] = len(mats)
            mats.append({'name': m['material'], 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 2}}, 'normalTexture': {'index': 1},
                         'occlusionTexture': {'index': 2}, 'extras': {'felMask': m.get('mask', '')}})
        gm.append({'name': m['name'], 'primitives': [{'attributes': at, 'indices': accessor(m['F'].astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'material': matix[m['material']]}]})
        nodes.append({'name': m['name'], 'mesh': len(gm) - 1, 'skin': 0}); roots.append(len(nodes) - 1)
    g = {'asset': {'version': '2.0', 'generator': 'FEL scripts/avatar/outfits'}, 'scene': 0, 'scenes': [{'nodes': roots, 'extras': extras or {}}], 'nodes': nodes, 'meshes': gm, 'skins': [skin], 'materials': mats,
         'textures': texs, 'images': imgs, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = pad4(json.dumps(g, separators=(',', ':')).encode(), b' ')
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob))); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js); f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(bytes(blob))
