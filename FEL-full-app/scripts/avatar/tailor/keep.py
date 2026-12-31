# keep.py: a set file with some of its garments as they were. make.py and carry.py write all of a body's clothes at once; when only one was meant to change, this puts the others back, byte for byte
# (their points, their triangles and their pictures), out of the file as it was before. The two files must hold the same garments with the same number of points.
#   python3 scripts/avatar/tailor/keep.py <old dir> <new dir> <out dir> --new tee       every *.tailored(.mobile).glb and *.arms(.mobile).bin: that cloth from the new file, all else from the old
import sys, os, json, struct, glob
def glb(p): b = open(p, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]; return json.loads(b[20:20 + n]), b[28 + n:]
def views_of(j, m):
    """The buffer views one garment of a set uses: its points, triangles and bones, and its pictures."""
    p = j['meshes'][m]['primitives'][0]; acc = list(p['attributes'].values()) + [p['indices']] + [j['skins'][n['skin']]['inverseBindMatrices'] for n in j['nodes'] if n.get('mesh') == m]; mat = j['materials'][p['material']]
    tex = [mat['pbrMetallicRoughness']['baseColorTexture']['index']] + ([mat['normalTexture']['index']] if 'normalTexture' in mat else []) + ([mat['extras']['felFolds']] if 'felFolds' in mat.get('extras', {}) else [])
    return {j['accessors'][a]['bufferView'] for a in acc} | {j['images'][j['textures'][t]['extensions']['EXT_texture_webp']['source']]['bufferView'] for t in tex}, [a for a in acc]
def merge(old, new, out, cloth):
    (a, A), (b, B) = glb(old), glb(new); assert [m['name'] for m in a['meshes']] == [m['name'] for m in b['meshes']] and len(a['bufferViews']) == len(b['bufferViews']), old; take, acc = set(), set(); j = json.loads(json.dumps(a))
    for i, m in enumerate(b['meshes']):
        if m['extras']['felKitGarment']['tailored']['cloth'] != cloth: continue
        va, xa = views_of(a, i); vb, xb = views_of(b, i); assert va == vb and xa == xb, (old, m['name']); take |= vb; acc |= set(xb); j['meshes'][i] = m
    for i in acc: assert a['accessors'][i]['count'] == b['accessors'][i]['count']; j['accessors'][i] = b['accessors'][i]
    parts, off = [], 0
    for i, v in enumerate(j['bufferViews']): s, D = (b['bufferViews'][i], B) if i in take else (a['bufferViews'][i], A); d = D[s['byteOffset']:s['byteOffset'] + s['byteLength']]; pad = -off % 4; parts += [b'\0' * pad, d]; off += pad; j['bufferViews'][i] = {**s, 'byteOffset': off}; off += len(d)
    pad = -off % 4; parts.append(b'\0' * pad); off += pad; j['buffers'] = [{'byteLength': off}]; h = json.dumps(j, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(out, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(h) + off) + struct.pack('<I', len(h)) + b'JSON' + h + struct.pack('<I', off) + b'BIN\0' + b''.join(parts)); return len(take)
def arms(old, new, out, cloth):
    def read(p): b = open(p, 'rb').read(); n = struct.unpack_from('<I', b, 4)[0]; h = json.loads(b[8:8 + n]); B = b[8 + n:]; return [(e, B[e['at']:(h[i + 1]['at'] if i + 1 < len(h) else len(B))]) for i, e in enumerate(h)]
    a, b = read(old), read(new); assert [(e['cloth'], e['n']) for e, _ in a] == [(e['cloth'], e['n']) for e, _ in b], old; head, body = [], b''
    for x, y in zip(a, b): e, d = y if y[0]['cloth'] == cloth else x; head.append({**e, 'at': len(body)}); body += d
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(out, 'wb').write(b'FELA' + struct.pack('<I', len(h)) + h + body)
if __name__ == '__main__':
    o, n, d = sys.argv[1:4]; cloth = sys.argv[sys.argv.index('--new') + 1]; k = 0
    for f in sorted(glob.glob(f'{n}/**/*', recursive=True)):
        r = os.path.relpath(f, n)
        if '.gi.' in r or 'uniforms' in r or not os.path.exists(f'{o}/{r}'): continue
        if '.tailored' in r and r.endswith('.glb'): merge(f'{o}/{r}', f, f'{d}/{r}', cloth); k += 1
        elif '.arms' in r and r.endswith('.bin'): arms(f'{o}/{r}', f, f'{d}/{r}', cloth); k += 1
    print(k, 'files:', cloth, 'from the new, all else as it was')
