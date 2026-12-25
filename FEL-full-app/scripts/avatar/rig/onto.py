# onto.py (lane/rig-bar): the extended skeleton on a character that is already finished, without building it again. Only joints and weights change:
# every map, face shape and triangle is copied as it is, so a before and an after differ by the skeleton alone. The file says which file it was
# made from (`felRig.from`, its sha256): rigExtras.test.ts fails when the body beside it is another one. The builder can call `onto` itself.
#   python -P onto.py <in.glb> <out.glb> --who <spec.json> --data <the CC0 packs' mpfb/data>      (or --body <build.py's body-*.pkl>)
import sys, os, pickle, hashlib; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../hero-one'))
from hlib import *; import rig_step as rs
def body_of(who, data, body=None):
    from hands import fuller      # the build's own next step: it opens the resting hand and sets body.CURL, which the finger joints are worked out from
    if body: return fuller(pickle.load(open(body, 'rb')))
    from body import build_body; w = json.load(open(who)); b = build_body(os.path.join(HERE, '../../..'), data, w); b.pop('base', None); return fuller(b)
def onto(src, out, b):
    raw = open(src, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; g = json.loads(raw[20:20 + n]); bin_ = bytearray(raw[20 + n + 8:]); G = Glb(src); sk = g['skins'][0]; names = [g['nodes'][q]['name'] for q in sk['joints']]; assert sorted(names) == sorted(BONES), 'this file has its joints already'
    mine = [i for i, nd in enumerate(g['nodes']) if 'mesh' in nd]; prims = []
    for i in mine: d = G.prim(g['nodes'][i]['name']); prims.append(dict(name=g['nodes'][i]['name'], p=d['p'], W=dense_w(d['j'], d['w'])))
    P2, R = rs.extend(prims, b['rig'], b, b['who'], False); order = [names.index(x) for x in BONES]      # our column → the file's joint slot
    slot = np.array([*[names.index(x) for x in R.names[:22]], *range(22, len(R.names))])
    for i, pr in zip(mine, P2):
        A = g['meshes'][g['nodes'][i]['mesh']]['primitives'][0]['attributes']; j, w = top4(pr['W']); wide = g['accessors'][A['WEIGHTS_0']]['componentType'] == 5123; top = 65535 if wide else 255; wq = np.round(w * top).astype(np.int64); wq[np.arange(len(wq)), wq.argmax(1)] += top - wq.sum(1); j = np.where(wq > 0, slot[j], 0)
        for k, v, ct in (('JOINTS_0', j.astype(np.uint8), 5121), ('WEIGHTS_0', wq.astype(np.uint16 if wide else np.uint8), 5123 if wide else 5121)):
            a = g['accessors'][A[k]]; assert a['componentType'] == ct and (k[0] == 'J' or a.get('normalized')) and a['type'] == 'VEC4' and a['count'] == len(v); bv = g['bufferViews'][a['bufferView']]; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); size = v.dtype.itemsize * 4; st = bv.get('byteStride') or size; buf = np.frombuffer(v.tobytes(), np.uint8).reshape(len(v), size); dst = np.frombuffer(bin_, np.uint8); ix = o + np.arange(len(v))[:, None] * st + np.arange(size); dst = np.array(dst); dst[ix] = buf; bin_ = bytearray(dst.tobytes())
    at = {x: sk['joints'][names.index(x)] for x in BONES}; from scipy.spatial.transform import Rotation
    for x in R.names[22:]:
        i, p = R.names.index(x), R.names.index(R.parent[x]); L = np.linalg.inv(R.bind[p]) @ R.bind[i]; nd = {'name': x, 'translation': [float(v) for v in L[:3, 3]], 'rotation': [float(v) for v in Rotation.from_matrix(L[:3, :3] / np.linalg.norm(L[:3, :3], axis=0)).as_quat()]}
        at[x] = len(g['nodes']); g['nodes'].append(nd); g['nodes'][at[R.parent[x]]].setdefault('children', []).append(at[x]); sk['joints'].append(at[x])
    old = G.acc(sk['inverseBindMatrices']).reshape(-1, 16).astype(np.float32); new = np.r_[old, R.ibm[22:].transpose(0, 2, 1).astype(np.float32).reshape(-1, 16)].astype(np.float32)
    while len(bin_) % 4: bin_ += b'\0'
    g['bufferViews'].append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': new.nbytes}); bin_ += new.tobytes(); g['accessors'].append({'bufferView': len(g['bufferViews']) - 1, 'componentType': 5126, 'count': len(new), 'type': 'MAT4'}); sk['inverseBindMatrices'] = len(g['accessors']) - 1
    arm = next(nd for nd in g['nodes'] if 'athlete' in nd.get('extras', {})); arm['extras']['felRig'] = {**b['felRig'], 'from': hashlib.sha256(raw).hexdigest()}; g['buffers'][0]['byteLength'] = len(bin_); js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(out, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(bin_)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(bin_)) + b'BIN\0' + bytes(bin_)); print('wrote', out, len(R.names), 'joints', len(js) + len(bin_) - len(raw), 'bytes more')
if __name__ == '__main__':
    A = sys.argv[1:]; opt = lambda k: A[A.index(k) + 1] if k in A else None; onto(A[0], A[1], body_of(opt('--who'), opt('--data'), opt('--body')))
