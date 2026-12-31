# pack.py: finished garments into one small "garment set" GLB in a kit body's own bind space (the same rule as kit-fit/graft.ts: a vertex is taken
# back through its own blended rest skin), with their pictures inside. The game swaps it in at load (lib/babylon/core/kitGarmentSet.ts).
from maps import *
CHEST = dict(w=.36, h=.36, top=1.400); BACK = dict(w=.3625, h=.5075, top=1.470)      # the print's two boxes in metres: a chest number about 9 cm tall, a back number about 18 (they were 5 and 12)
def print_uv(g, m):
    """The second map: chest box in the left half, back box in the right half, everything else parked on the clear corner. Returns the arrays grown where a point is both."""
    F = m['F']; n = len(m['Id']); uv = np.zeros((n, 2)); ok = np.zeros(n, bool)
    for i, b, u0 in ((0, CHEST, .25), (1, BACK, .75)):
        p = g['panels'][i]; c = np.abs(p.X[:, 0]) < .012; mid = p.U[c, 0].mean(); o = np.argsort(p.X[c, 4]); vy = np.interp(b['top'], p.X[c, 4][o], p.U[c, 1][o]); top = p.X[c, 4].max()
        if b['top'] > top: vy = p.U[c, 1].max() + b['top'] - top
        q = m['Id'] == i; uv[q, 0] = u0 + (m['UC'][q, 0] - mid) / b['w'] * .5; uv[q, 1] = (vy - m['UC'][q, 1]) / b['h']; ok[q] = (np.abs(uv[q, 0] - u0) < .245) & (uv[q, 1] > .01) & (uv[q, 1] < .99)
    good = ok[F].all(1) & (np.ptp(m['Id'][F], axis=1) == 0); a, b_ = F[good], F[~good]; used = np.unique(a); both = np.intersect1d(used, np.unique(b_)); new = np.arange(n); new[both] = n + np.arange(len(both)); src = np.r_[np.arange(n), both]; F2 = np.empty_like(F); F2[good] = a; F2[~good] = new[b_]; uv = uv[src]; park = np.ones(len(src), bool); park[used] = False; uv[park] = 0, 1; return src, F2, uv
def webp(a, q): f = io.BytesIO(); Image.fromarray(a).save(f, 'WEBP', quality=q, method=6); return f.getvalue()
def pictures(n, base, hit, q=(88, 90)):
    e = np.clip(np.round(encode_n(dilate(n, hit)) * 255), 0, 255).astype(np.uint8); b = np.clip(np.round(srgb(dilate(base[..., None], hit)) * 255), 0, 255).astype(np.uint8); return webp(e, q[0]), webp(np.repeat(b, 3, 2), q[1])
def shrink(a, k): h = a.shape[0] // k; return a.reshape(h, k, h, k, *a.shape[2:]).mean((1, 3))
def write_set(path, kit, items):
    """items: [dict(target, items, slot, P, N, W, uv, uv2|None, F, normal, base, note)]"""
    g = Glb(kit); bufs = []; views = []; accs = []; off = 0; out = {'asset': {'version': '2.0', 'generator': 'FEL scripts/avatar/tailor/pack.py'}, 'extensionsUsed': ['EXT_texture_webp'], 'images': [], 'textures': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'materials': [], 'meshes': [], 'skins': [], 'nodes': [], 'scenes': [{'nodes': [0]}], 'scene': 0}
    def view(b, t=None):
        nonlocal off
        pad = -off % 4; bufs.append(b'\0' * pad); off += pad; views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), **({'target': t} if t else {})}); bufs.append(b); off += len(b); return len(views) - 1
    def acc(a, typ, ct, t=None, mm=False): d = {'bufferView': view(a.tobytes(), t), 'componentType': ct, 'count': len(a), 'type': typ, **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if mm else {})}; accs.append(d); return len(accs) - 1
    root = next(i for i, n in enumerate(g.j['nodes']) if n.get('name') == 'Hips'); rig = [i for i, n in enumerate(g.j['nodes']) if n.get('name') in B]; new = {q: i + 1 for i, q in enumerate(rig)}; out['nodes'].append({'name': 'Human.rig', 'children': [new[root]]})
    for q in rig: n = {k: v for k, v in g.j['nodes'][q].items() if k in ('name', 'translation', 'rotation', 'scale', 'matrix')}; c = [new[x] for x in g.j['nodes'][q].get('children', []) if x in new]; out['nodes'].append({**n, **({'children': c} if c else {})})
    worlds = g.worlds(); tex = {}
    for it in items:
        node = g.node(it['target']); sk = g.j['skins'][node['skin']]; names = [g.j['nodes'][q]['name'] for q in sk['joints']]; ibm = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); M = np.stack([worlds[nm] for nm in names]) @ ibm
        W = it['W'][:, [B[nm] for nm in names]]; j = np.argsort(-W, 1, kind='stable')[:, :4]; w = np.take_along_axis(W, j, 1); w /= w.sum(1, keepdims=True); T = np.einsum('nk,nkij->nij', w, M[j]); I = np.linalg.inv(T); P = np.einsum('nij,nj->ni', I[:, :3, :3], it['P']) + I[:, :3, 3]; N = np.einsum('nij,nj->ni', I[:, :3, :3], it['N']); N /= np.linalg.norm(N, axis=1, keepdims=True)
        A = {'POSITION': acc(P.astype(np.float32), 'VEC3', 5126, 34962, True), 'NORMAL': acc(N.astype(np.float32), 'VEC3', 5126, 34962), 'TEXCOORD_0': acc(it['uv'].astype(np.float32), 'VEC2', 5126, 34962), 'JOINTS_0': acc(np.where(w > 0, j, 0).astype(np.uint8), 'VEC4', 5121, 34962), 'WEIGHTS_0': acc(w.astype(np.float32), 'VEC4', 5126, 34962)}
        if it.get('uv2') is not None: A['TEXCOORD_1'] = acc(it['uv2'].astype(np.float32), 'VEC2', 5126, 34962)
        F = it['F'].astype(np.uint16 if len(P) < 65536 else np.uint32).reshape(-1, 1); ti = []
        for k in ('base', 'normal', 'folds'):
            if it.get(k) is None: ti.append(None); continue
            if id(it[k]) not in tex: out['images'].append({'name': f"{it['name']}_{k}", 'mimeType': 'image/webp', 'bufferView': view(it[k])}); out['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(out['images']) - 1}}}); tex[id(it[k])] = len(out['textures']) - 1
            ti.append(tex[id(it[k])])
        mat = f"{'shorts' if it['slot'] == 'shorts' else 'jersey'}.{it['items'][0]}"; out['materials'].append({'name': mat, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .85, 'baseColorTexture': {'index': ti[0]}}, **({'normalTexture': {'index': ti[1]}} if ti[1] is not None else {}), **({'extras': {'felFolds': ti[2]}} if ti[2] is not None else {})})
        out['skins'].append({'joints': [new[q] for q in sk['joints']], 'inverseBindMatrices': acc(ibm.transpose(0, 2, 1).astype(np.float32).reshape(-1, 16), 'MAT4', 5126)})
        out['meshes'].append({'name': it['name'], 'primitives': [{'attributes': A, 'indices': acc(F, 'SCALAR', 5123 if F.dtype == np.uint16 else 5125, 34963), 'material': len(out['materials']) - 1}], 'extras': {'felKitGarment': {'target': it.get('on', it['target']), 'mode': it.get('mode', 'replace'), 'slot': it['slot'], 'items': it['items'], 'material': mat, 'tailored': it['note']}}}); out['nodes'].append({'name': it['name'], 'mesh': len(out['meshes']) - 1, 'skin': len(out['skins']) - 1}); out['nodes'][0]['children'].append(len(out['nodes']) - 1)
    pad = -off % 4; bufs.append(b'\0' * pad); off += pad; out.update(accessors=accs, bufferViews=views, buffers=[{'byteLength': off}]); js = json.dumps(out, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); blob = b''.join(bufs); open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(blob)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(blob)) + b'BIN\0' + blob); return 28 + len(js) + len(blob)
