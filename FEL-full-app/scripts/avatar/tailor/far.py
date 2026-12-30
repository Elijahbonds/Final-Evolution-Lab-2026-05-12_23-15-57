# far.py: the tailor's shirt for a body met face to face at the far copy's price: the Coast's townsfolk stand on their .lod2 bodies on a phone, whose shirt has 180 triangles.
# The rival's own finished phone shirt (carry.py) is thinned to that many, its smooth normals and its picture kept, let out where so wide a net would cut the skin, and written without anything the game does not
# read: never more triangles, bytes or picture memory than the shirt in the body file it takes the place of (clothFar.test.ts).
#   <blender python> scripts/avatar/tailor/far.py [--only quill,tusk,yara,lux]   → public/models/kits/sets/far/<id>.far.glb   (after carry.py)
import bpy; from arms import *; from carry import Lite; from sim import STAND, clip_pose; from mathutils.bvhtree import BVHTree; from mathutils import Vector; from PIL import ImageFilter
FOLK = 'quill,tusk,yara,lux'; TRIS, PX, QS = 178, 180, (92, 84, 74, 60)      # 180 px uncompressed, with its smaller copies, is 173 kB on the card; the old 512 px one is 175
def thin(P, F, n):
    me = bpy.data.meshes.new('s'); me.from_pydata(P.tolist(), [], F.tolist()); me.validate(); o = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(o); k = n / len(F); best = None
    for _ in range(12):      # the share asked for is not quite the share given
        o.modifiers.clear(); q = o.modifiers.new('d', 'DECIMATE'); q.ratio = k; q.use_collapse_triangulate = True; d = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); f = np.array([t.vertices[:] for t in d.polygons]); v = np.array([x.co[:] for x in d.vertices]); c = len(f); o.to_mesh_clear()
        if c <= n and (best is None or c > len(best[1])): best = v, f
        k *= (n / c) ** .9 if c > n else 1 + .4 * (n - c) / n
    bpy.data.objects.remove(o); return best
def shorts_of(who):
    """The shorts these people keep, from the body file, at the tailor's height, as a close net: their band stands off the skin and must stay under the shirt."""
    g = Glb(f'{APP}/public/models/rivals/{who}.lod2.glb'); w = Glb(f'{APP}/public/models/kits/sets/rivals/{who}.tailored.mobile.glb').worlds(); node = next(n for n in g.j['nodes'] if n.get('name', '').startswith('Kit_shorts') and 'mesh' in n); p = g.j['meshes'][node['mesh']]['primitives'][0]; a = p['attributes']; sk = g.j['skins'][node['skin']]; names = [g.j['nodes'][q]['name'] for q in sk['joints']]; ibm = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); M = np.stack([w[n] for n in names]) @ ibm
    P, J, W4, F = g.acc(a['POSITION']).astype(float), g.acc(a['JOINTS_0']).astype(int), g.acc(a['WEIGHTS_0']).astype(float), g.acc(p['indices']).reshape(-1, 3).astype(int); W4 = W4 / W4.sum(1, keepdims=True); T = np.einsum('nk,nkij->nij', W4, M[J]); P = np.einsum('nij,nj->ni', T[:, :3, :3], P) + T[:, :3, 3]; W = np.zeros((len(P), 22)); id_ = np.array([B[n] for n in names]); [np.add.at(W, (np.arange(len(P)), id_[J[:, k]]), W4[:, k]) for k in range(4)]
    f = np.unique(np.round(P, 5), axis=0, return_index=True, return_inverse=True); P, W, F = P[f[1]], W[f[1]], f[2].ravel()[F]
    for _ in range(3): P, F, W = subdivide(P, F, W)
    return P, W / W.sum(1, keepdims=True), F
def let_out(r, m, band, gap=.005, most=.012, over=.03):
    """These people stand, look round and cheer: the net is let out where the skin would come through it in those poses alone. Fitted to a dunk, so wide a net stood off all over."""
    BP, G, WB = subdivide(r.R, r.F, r.W); WB = WB / WB.sum(1, keepdims=True); e = np.unique(np.sort(np.r_[m['F'][:, :2], m['F'][:, 1:], m['F'][:, ::2]], 1), axis=0); n = len(m['P']); who_ = [np.r_[np.arange(n), e[:, k], m['F'][:, k]] for k in range(2)]; A = adjacency(m['F'], n); out = np.zeros(n); nn = vnormals(m['P'], m['F'])
    for _ in range(3):
        need = np.zeros(n)
        for L in [key_poses()['idle'], STAND] + [clip_pose(k) for k in ('run@0.2', 'run@0.8', 'bball_mc_defend_stance@0.5')]:
            M = posed(r.b['rig'], L); q = skin(BP, WB, M); nq = vnormals(q, G); p = skin(m['P'] + nn * out[:, None], m['W'], M); x = np.r_[p, (p[e[:, 0]] + p[e[:, 1]]) / 2, p[m['F']].mean(1)]; dd, i = cKDTree(q).query(x); h = ((x - q[i]) * nq[i]).sum(1); own = np.minimum(WB[i], np.r_[m['W'], (m['W'][e[:, 0]] + m['W'][e[:, 1]]) / 2, m['W'][m['F']].mean(1)]).sum(1) > .3; v = np.where(own & (np.abs(h) > .5 * dd) & (dd < .04), gap - h, 0); [np.maximum.at(need, c, v) for c in who_]
        out = np.minimum(out + np.maximum(need, 0) * .8, most)
    SP, SW, SF = band; top = SP[:, 1].max(); lim = np.where(m['P'][:, 1] < top + .06, over, 0)
    for _ in range(6):      # then off the shorts, each of their points against the shirt's own triangles
        need = np.zeros(n)
        for L in [key_poses()['idle'], STAND]:
            M = posed(r.b['rig'], L); q = skin(SP, SW, M); p = skin(m['P'] + nn * out[:, None], m['W'], M); tree = BVHTree.FromPolygons(p.tolist(), m['F'].tolist())
            for x in q[SP[:, 1] > m['P'][:, 1].min() + .01]:
                c, nf, i, dd = tree.find_nearest(Vector(x), .05)
                if i is None: continue
                h = (Vector(x) - c).dot(nf); t = m['F'][i]
                if h > -.009 and abs(h) > .5 * dd: need[t] = np.maximum(need[t], h + .009)
        out = np.maximum(out, np.minimum(out + need * .8, lim))
    out = np.maximum(out, smooth(out[:, None], A, 1, .5)[:, 0]); m['P'] = m['P'] + nn * out[:, None]; print(f'  let out: mean {out.mean() * 1000:.1f} mm, most {out.max() * 1000:.0f}')
def cost(who):
    """What the shirt in the body file weighs: its points, its triangles and its picture, bytes."""
    g = Glb(f'{APP}/public/models/rivals/{who}.lod2.glb'); j = g.j; p = next(j['meshes'][n['mesh']]['primitives'][0] for n in j['nodes'] if n.get('name', '').startswith('Kit_tops') and 'mesh' in n); acc = [j['accessors'][a] for a in p['attributes'].values()]; view = {a['bufferView']: a['count'] * j['bufferViews'][a['bufferView']].get('byteStride', 0) for a in acc}; m = j['materials'][p['material']]; t = j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]; return sum(view.values()) + 2 * j['accessors'][p['indices']]['count'] + j['bufferViews'][j['images'][t['extensions']['KHR_texture_basisu']['source']]['bufferView']]['byteLength']
def small(who, out):
    """The finest net and picture that weigh no more than the shirt they take the place of."""
    for tris in range(TRIS, 119, -8):
        for q in QS:
            if one(who, out, tris, q) <= cost(who): return
    raise SystemExit(f'{who}: no shirt light enough')
def one(who, out, TRIS, Q):
    name, cloth, Pb, F, T = next(q for q in packed(f'{APP}/public/models/kits/sets/rivals/{who}.tailored.mobile.glb') if q[0].startswith('Kit_tops')); g = Glb(f'{APP}/public/models/kits/sets/rivals/{who}.tailored.mobile.glb'); mesh = next(m for m in g.j['meshes'] if m['name'] == name); a = mesh['primitives'][0]['attributes']; e = mesh['extras']['felKitGarment']; uv = g.acc(a['TEXCOORD_0']).astype(float); skin_ = next(g.j['skins'][n['skin']] for n in g.j['nodes'] if n.get('name') == name); W = np.zeros((len(Pb), 22)); J = g.acc(a['JOINTS_0']).astype(int); w4 = g.acc(a['WEIGHTS_0']).astype(float); id_ = np.array([B[g.j['nodes'][q]['name']] for q in skin_['joints']]); [np.add.at(W, (np.arange(len(Pb)), id_[J[:, k]]), w4[:, k]) for k in range(4)]
    P = np.einsum('nij,nj->ni', T[:, :3, :3], Pb) + T[:, :3, 3]; F = F[:len(F) - e['tailored']['inner']]; w = np.unique(np.round(P, 5), axis=0, return_inverse=True)[1].ravel(); f = np.unique(w, return_index=True)[1]; Fw = w[F]; ok = (Fw[:, 0] != Fw[:, 1]) & (Fw[:, 1] != Fw[:, 2]) & (Fw[:, 0] != Fw[:, 2]); F, Fw = F[ok], Fw[ok]; Pw, Ww = P[f], W[f]; Nw = vnormals(smooth(Pw, adjacency(Fw, len(Pw)), 2, .5), Fw)
    used = np.unique(Fw); at = np.full(len(Pw), -1); at[used] = np.arange(len(used)); v, t = thin(Pw[used], at[Fw], TRIS); tree = BVHTree.FromPolygons(Pw.tolist(), Fw.tolist())
    def on(x, faces=None):      # the place on the dense shirt nearest a point: triangle and shares
        _, _, i, _ = (tree if faces is None else faces[0]).find_nearest(Vector(x)); i = i if faces is None else faces[1][i]; q = Pw[Fw[i]]; M = np.c_[q[1] - q[0], q[2] - q[0]]; b = np.linalg.lstsq(M, np.asarray(x) - q[0], rcond=None)[0]; b = np.clip(np.r_[1 - b.sum(), b], 0, 1); return i, b / b.sum()
    at_ = [on(x) for x in v]; Wv = np.stack([b @ Ww[Fw[i]] for i, b in at_]); Nv = np.stack([b @ Nw[Fw[i]] for i, b in at_]); n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); back = (n * Nv[t].mean(1)).sum(1) < 0; t[back] = t[back][:, ::-1]
    # the pieces of the picture: each triangle belongs to the one under its middle, and reads all its corners there
    isl = connected_components(coo_matrix((np.ones(2 * len(F)), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (len(P), len(P))), directed=False)[1][F[:, 0]]; mine = np.array([isl[on(v[q].mean(0))[0]] for q in t]); part = {k: (lambda i: (BVHTree.FromPolygons(Pw.tolist(), Fw[i].tolist()), i))(np.flatnonzero(isl == k)) for k in np.unique(mine)}; key = {}; src = []; UV = []; tri = np.empty_like(t)
    for q in range(len(t)):
        for c in range(3):
            h = (t[q, c], mine[q])
            if h not in key: i, b = on(v[t[q, c]], part[mine[q]]); key[h] = len(src); src.append(t[q, c]); UV.append(b @ uv[F[i]])
            tri[q, c] = key[h]
    # let out off this rival's own skin
    d = REF; r = Lite(f'{APP}/public/models/rivals/{who}.glb', d.b); e1 = np.sort(np.r_[t[:, :2], t[:, 1:], t[:, ::2]], 1); u, k = np.unique(e1, axis=0, return_counts=True); rim = np.zeros(len(v), bool); rim[u[k == 1]] = True; Wd = dense_w(*top4(Wv / Wv.sum(1, keepdims=True)))
    m = dict(w=np.arange(len(v)), P=v.copy(), N=Nv, W=Wd, F=t, row=[('hem', 1) if q else ('in', 0) for q in rim], chart=np.zeros(len(v)), lift_ok=np.ones(len(v), bool), sleeve=np.ones(len(v))); let_out(r, m, shorts_of(who)); N = Nv / np.linalg.norm(Nv, axis=1, keepdims=True)
    im = g.j['images'][g.j['textures'][g.j['materials'][mesh['primitives'][0]['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['extensions']['EXT_texture_webp']['source']]; b = open(f'{APP}/public/models/kits/sets/rivals/{who}.tailored.mobile.glb', 'rb').read(); V = g.j['bufferViews'][im['bufferView']]; o = 28 + struct.unpack('<I', b[12:16])[0] + V.get('byteOffset', 0); pic = Image.open(io.BytesIO(b[o:o + V['byteLength']])).convert('RGB').resize((PX, PX), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 90, 0)); z = io.BytesIO(); pic.save(z, 'WEBP', quality=Q, method=6)
    src = np.array(src); size = write_far(f'{out}/{who}.far.glb', f'{APP}/public/models/kits/sets/rivals/{who}.tailored.mobile.glb', dict(name=name, items=e['items'], P=m['P'][src], N=N[src], W=m['W'][src], uv=np.array(UV), F=tri, base=z.getvalue(), note=dict(side=e['tailored']['side'], tris=len(tri), inner=0, cloth=cloth, **({'armsOut': True} if e['tailored'].get('armsOut') else {})))); print(who, cloth, len(tri), 'triangles', len(src), 'points', len(z.getvalue()), 'picture', size, 'bytes of', cost(who), flush=True); return size
def write_far(path, body, it):
    """A set file with only what parseGarmentSet reads: no rest pose, no bounds, weights as bytes. `body`: the set the shirt was read from. Its skeleton stands at the tailor's one height, the rival's own file at theirs;
    through the wrong one the shirt comes out a tenth too small, inside the body. The bind matrices are the same in both."""
    g = Glb(body); node = g.node(it['name']); sk = g.j['skins'][node['skin']]; names = [g.j['nodes'][q]['name'] for q in sk['joints']]; ibm = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); worlds = g.worlds(); M = np.stack([worlds[n] for n in names]) @ ibm; W = it['W'][:, [B[n] for n in names]]; j = np.argsort(-W, 1, kind='stable')[:, :4]; w = np.take_along_axis(W, j, 1); w /= w.sum(1, keepdims=True)
    q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); w = q / 255; T = np.einsum('nk,nkij->nij', w, M[j]); I = np.linalg.inv(T); P = np.einsum('nij,nj->ni', I[:, :3, :3], it['P']) + I[:, :3, 3]; N = np.einsum('nij,nj->ni', I[:, :3, :3], it['N']); N /= np.linalg.norm(N, axis=1, keepdims=True)
    keep = np.unique(j[q > 0]); new = np.zeros(len(names), int); new[keep] = np.arange(len(keep)); lo = P.min(0); box = float(np.ptp(P, 0).max()); pad = lambda a, t: np.c_[a, np.zeros(len(a), a.dtype)].astype(t).tobytes(); bufs = [pad(np.round((P - lo) / box * 65535).astype(int), '<u2'), pad(np.round(N * 127).astype(int), 'i1'), np.round(np.clip(it['uv'], 0, 1) * 65535).astype('<u2').tobytes(), np.where(q > 0, new[j], 0).astype('u1').tobytes(), q.astype('u1').tobytes(), it['F'].astype('<u2').tobytes(), it['base']]; views = []; off = 0; blob = b''
    for b in bufs: views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), **({'byteStride': (8, 4)[len(views)]} if len(views) < 2 else {})}); b += b'\0' * (-len(b) % 4); blob += b; off += len(b)
    n = len(P); acc = [dict(bufferView=i, componentType=c, count=k, type=t, **x) for i, (c, k, t, x) in enumerate([(5123, n, 'VEC3', {'normalized': True, 'extras': {'felBox': [[round(float(x), 5) for x in lo], round(box, 5)]}}), (5120, n, 'VEC3', {'normalized': True}), (5123, n, 'VEC2', {'normalized': True}), (5121, n, 'VEC4', {}), (5121, n, 'VEC4', {'normalized': True}), (5123, it['F'].size, 'SCALAR', {})])]; mat = f"jersey.{it['items'][0]}"
    js = dict(asset={'version': '2.0'}, images=[{'mimeType': 'image/webp', 'bufferView': 6}], textures=[{'extensions': {'EXT_texture_webp': {'source': 0}}}], materials=[{'name': mat, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}}}], meshes=[{'name': it['name'], 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2, 'JOINTS_0': 3, 'WEIGHTS_0': 4}, 'indices': 5, 'material': 0}], 'extras': {'felKitGarment': {'target': it['name'], 'mode': 'replace', 'slot': 'tops', 'items': it['items'], 'material': mat, 'tailored': it['note']}}}], skins=[{'joints': list(range(1, len(keep) + 1))}], nodes=[{'mesh': 0, 'skin': 0}] + [{'name': names[k]} for k in keep], accessors=acc, bufferViews=views, buffers=[{'byteLength': len(blob)}])
    h = json.dumps(js, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(h) + len(blob)) + struct.pack('<I', len(h)) + b'JSON' + h + struct.pack('<I', len(blob)) + b'BIN\0' + blob); return 28 + len(h) + len(blob)
if __name__ == '__main__':
    out = opt('--out', f'{APP}/public/models/kits/sets/far'); os.makedirs(out, exist_ok=True); REF = wearer('male'); [small(w, out) for w in opt('--only', FOLK).split(',')]
