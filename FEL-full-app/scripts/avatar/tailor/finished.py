# finished.py: the tailor's jersey (or T-shirt) and shorts on a FINISHED character: a copy of the character's file with those two parts and their pictures
# in place of its own, same part and material names, the kit's three painted colours and the dress code of docs/HERO-CLOSET.md section 4 and 5.
#   <blender python> -P scripts/avatar/tailor/make.py --who hero_one        (drapes on ~/fel-bodies/hero_one.body.npz, body_only.py)
#   <blender python> -P scripts/avatar/tailor/finished.py --who hero_one --top jersey --file <hero-one.glb> --spec <specs/hero_one.json> --out <file OUTSIDE public>
# The character's own file and its phone sheet belong to lane cast-one: this makes a proof and a recipe, it does not overwrite them.
import sys, os, pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make import *; from cloth_maps import stamp, GLYPH
def painted(d, g, k, m, K, px):
    """The kit: a dyed body with dark side panels edged in the trim's colour, a dark rib with a trim line, the team's letters and the number, all placed on the flat pattern."""
    sh = Sheet(g, [m], px); n, shade, hit, uv = bake(d, g, m, sh, ('idle',)); H, S, tr = needlework(g, sh, FINE); Id, U = flat_places(sh, g); MAIN, INK, TRIM_ = (np.array(K[x]) for x in ('main', 'panel', 'trim')); col = np.tile(MAIN if k != 'shorts' else np.array(K.get('shorts', K['main'])), (px, px, 1)); ppm = px / sh.side; aa = lambda v: np.clip(v * ppm + .5, 0, 1); mix = lambda c, f: col * (1 - f[..., None]) + c * f[..., None]; pr = {}; num = str(K['number'])
    for i, p in enumerate(g['panels']):
        q = Id == i; u = U[q]; c = col[q]; x, y = u.T; mx = lambda c, a, f: c * (1 - f[:, None]) + a * f[:, None]; h = np.zeros(len(u))
        def dist(names, pick=lambda ids: True): L = [resample(p.U[ids], 500, p.U[ids])[0] for nm, ids in p.curves if nm in names and pick(ids)]; return cKDTree(np.concatenate(L)).query(u)[0] if L else np.full(len(u), 9.)
        if k == 'jersey' or k == 'shorts':
            side = dist(('seam',), lambda ids: p.X[ids, 4].mean() < 1.30 and (k == 'jersey' or np.abs(p.X[ids, 3]).mean() > .10)); w = .036 if k == 'jersey' else .030; c = mx(c, INK, aa(w - side)); f = aa(.0028 - np.abs(side - w - .0028)); c = mx(c, TRIM_, f); h += f * .0003
        if p.kind == 'body':
            mid = np.abs(p.X[:, 0]) < .012; cx = p.U[mid, 0].mean(); o = np.argsort(p.X[mid, 4]); Y = lambda t: float(np.interp(t, p.X[mid, 4][o], p.U[mid, 1][o])); fr = p.name == 'front'
            marks = ([('FEL', Y(1.290), .046), (num, Y(1.185), .100)] if fr else [('FEL', Y(1.350), .040), (num, Y(1.205), .190)]) if k == 'jersey' else [('FEL', Y(1.270), .050)] if fr else []
            for tx, cy, h_ in marks:
                w_ = (len(tx) * 6 + 1.3 * (len(tx) - 1)) * h_ / 20 + .0042; a = sh.uv(np.array([i, i]), np.array([[cx - w_, cy + h_ / 2 + .0042], [cx + w_, cy - h_ / 2 - .0042]])).ravel(); pr.update({('front' if fr else 'back'): a} if tx == num else {} if fr else {'name': a})
                if k == 'jersey': c = mx(c, INK, stamp(x, y, tx, cx, cy, h_, ppm, True, grow=.0042))
                c = mx(c, TRIM_, stamp(x, y, tx, cx, cy, h_, ppm, True))
        if k == 'shorts' and p.name == 'front_L': j = (p.X[:, 4] < .66) & (p.X[:, 3] > .125); a = p.U[j].mean(0) if j.any() else p.U.mean(0); c = mx(c, TRIM_, stamp(x, y, 'FEL', a[0] - .03, p.U[:, 1].min() + .075, .028, ppm, True))
        col[q] = c; H[q] += h
        band = dist(('neck', 'arm', 'waist')); D = {'neck': .009, 'arm': .006, 'waist': .018}; col[q] = mx(mx(col[q], INK, tr[q]), TRIM_, aa(.0014 - np.abs(band - (.018 if k == 'shorts' else .0125))) * tr[q])
    nn = finish(n['idle'], H, sh); hit = hit | (raster(sh.uv(g['Id'], g['U']), g['F'], px)[0] >= 0); wear_ = np.clip(shade * S, 0, 1); base = np.clip(np.round(srgb(dilate(col * wear_[..., None], hit)) * 255), 0, 255).astype(np.uint8); orm = np.zeros((px, px, 3)); orm[..., 0] = np.clip(wear_, .4, 1); orm[..., 1] = .84 - .04 * tr
    e = np.clip(np.round(encode_n(dilate(nn, hit)) * 255), 0, 255).astype(np.uint8); return uv, dict(base=webp(base, 90), normal=webp(e, 88), orm=webp(np.clip(np.round(shrink(dilate(orm, hit), 2) * 255), 0, 255).astype(np.uint8), 82)), {k_: [round(float(v), 4) for v in a] for k_, a in pr.items()}
def put_in(src, out, parts):
    """The file again with some parts' geometry and pictures swapped; everything else byte for byte, what is no longer used left out."""
    g = Glb(src); J = g.j; keep = {}; bufs = [g.bin]; off = len(g.bin)
    def view(b, t=None):
        nonlocal off
        pad = -off % 4; bufs.append(b'\0' * pad); off += pad; J['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), **({'target': t} if t else {})}); bufs.append(b); off += len(b); return len(J['bufferViews']) - 1
    def acc(a, typ, ct, t, mm=False, norm=False): J['accessors'].append({'bufferView': view(a.tobytes(), t), 'componentType': ct, 'count': len(a), 'type': typ, **({'normalized': True} if norm else {}), **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if mm else {})}); return len(J['accessors']) - 1
    def tex(b): J['images'].append({'mimeType': 'image/webp', 'bufferView': view(b)}); J['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(J['images']) - 1}}}); return len(J['textures']) - 1
    for node, m, uv, pics, note in parts:
        n = g.node(node); names = [J['nodes'][q]['name'] for q in J['skins'][n['skin']]['joints']]; pr = J['meshes'][n['mesh']]['primitives'][0]; W = m['W'][:, [B[x] for x in names]]; j = np.argsort(-W, 1, kind='stable')[:, :4]; w = np.take_along_axis(W, j, 1); w /= w.sum(1, keepdims=True); wq = np.round(w * 65535).astype(np.int64); wq[:, 0] += 65535 - wq.sum(1); P = m['P'].astype(np.float32); F = m['F'].astype(np.uint16).reshape(-1, 1)
        pr['attributes'] = {'POSITION': acc(P, 'VEC3', 5126, 34962, True), 'NORMAL': acc(m['N'].astype(np.float32), 'VEC3', 5126, 34962), 'TEXCOORD_0': acc(uv.astype(np.float32), 'VEC2', 5126, 34962), 'JOINTS_0': acc(np.where(w > 0, j, 0).astype(np.uint8), 'VEC4', 5121, 34962), 'WEIGHTS_0': acc(wq.astype(np.uint16), 'VEC4', 5123, 34962, norm=True)}; pr['indices'] = acc(F, 'SCALAR', 5123, 34963); pr.pop('targets', None); J['meshes'][n['mesh']].pop('weights', None)
        M = J['materials'][pr['material']]; M['pbrMetallicRoughness'].update(baseColorTexture={'index': tex(pics['base'])}, metallicRoughnessTexture={'index': tex(pics['orm'])}); M['normalTexture'] = {'index': tex(pics['normal'])}; M.pop('occlusionTexture', None) if 'occlusionTexture' not in M else M.update(occlusionTexture={'index': M['pbrMetallicRoughness']['metallicRoughnessTexture']['index']}); M['doubleSided'] = True; M.setdefault('extras', {}).setdefault('felDress', {}).update(note)
    J['buffers'] = [{'byteLength': off}]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); blob = b''.join(bufs); blob += b'\0' * (-len(blob) % 4); J['buffers'][0]['byteLength'] = len(blob); open(out, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(blob)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(blob)) + b'BIN\0' + blob); return 28 + len(js) + len(blob)
if __name__ == '__main__':
    who = opt('--who'); top = opt('--top', 'jersey'); work = opt('--work', os.path.expanduser('~/fel-tailor')); K = json.load(open(opt('--spec')))['kit']; out = opt('--out'); d = wearer(who); parts = []; keys = {a: [round(float(x), 4) for x in K[a]] for a in ('main', 'panel', 'trim')}
    for k, slot in ((top, 'tops'), ('shorts', 'shorts')):
        g = pickle.load(open(f'{work}/{who}.{k}.sim', 'rb')); m = pickle.load(open(f'{work}/{who}.{k}.nets', 'rb'))[0]; g['shape'] = m['shape']; t = m.get('tuck'); m['F'] = m['F'] if not t else np.r_[m['F'][:t[0]], m['F'][sum(t):]]; uv, pics, pr = painted(d, g, k, m, K, 2048); parts.append((f'Kit_{slot}_{who}', m, uv, pics, {'keys': keys, 'zones': [{'part': slot, 'rect': None, 'sat': 'main'}], **({'print': pr} if {'front', 'back', 'name'} <= set(pr) else {})})); print(k, len(m['F']), 'triangles', {a: len(b) // 1024 for a, b in pics.items()}, 'kB', pr, flush=True)
    print(out, put_in(opt('--file'), out, parts) // 1024, 'kB')
