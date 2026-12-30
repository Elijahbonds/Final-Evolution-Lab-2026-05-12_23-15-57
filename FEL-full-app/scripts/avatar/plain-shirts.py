#!/usr/bin/env python3
"""plain-shirts (lane/art-on, 2026-12-27): takes the printed crest out of the fabric copies' tops, and leaves the weave.

A shirt a player picked plain stays plain (the owner's kit designs gain no mark). PR 909's fabric copies print a gold crest on every top, in three maps:
the colour map (grey but for the crest, so the colour is the mask), the metal map, and a glow map that holds nothing else. The crest's place is filled with
the cloth round it: the light and shade grown in from the edges, the weave itself from the same shirt just beside. The glow map goes (5.6 MB of picture
memory a top on a computer). Nothing else in a file changes; run again, it does nothing.
  python3 scripts/avatar/plain-shirts.py <file.glb> ... [--check]      (needs numpy and Pillow)
"""
import io, json, struct, sys
import numpy as np
from PIL import Image

def gaussian_filter(a, s):
    r = int(3 * s + 1); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); n = [x + 2 * r for x in a.shape]
    out = np.pad(a, r, mode='edge')
    for ax in (0, 1):
        K = np.fft.rfft(k, n[ax] + 2 * r); sh = [1, 1]; sh[ax] = -1; out = np.take(np.fft.irfft(np.fft.rfft(out, n[ax] + 2 * r, axis=ax) * K.reshape(sh), n[ax] + 2 * r, axis=ax), range(r, r + n[ax]), axis=ax)
    return out[r:-r, r:-r]

def binary_dilation(m, iterations):
    for _ in range(iterations):
        p = np.pad(m, 1); m = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return m

def read(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 20 + n + 8
    return j, b[o:o + struct.unpack('<I', b[20 + n:24 + n])[0]]

def source(j, t):
    x = j['textures'][t]; e = x.get('extensions', {})
    return e['EXT_texture_webp']['source'] if 'EXT_texture_webp' in e else e['KHR_texture_basisu']['source'] if 'KHR_texture_basisu' in e else x.get('source')

def view(j, d, i):
    v = j['bufferViews'][j['images'][i]['bufferView']]; s = v.get('byteOffset', 0); return d[s:s + v['byteLength']]

def fill(a, mask, dy, dx):
    """`a` (h, w, c) with the masked place filled: the slow light from the cloth round it, the weave from (dy, dx) away."""
    w = (~mask).astype(float); out = a.copy(); soft = np.clip(gaussian_filter(binary_dilation(mask, iterations=2).astype(float), 1.5) * 1.5, 0, 1); soft[mask] = 1
    for c in range(a.shape[2]):
        x = a[..., c]; low = sum(gaussian_filter(x * w, s) * k for s, k in ((6, 1), (14, .05), (30, .002))) / np.maximum(1e-9, sum(gaussian_filter(w, s) * k for s, k in ((6, 1), (14, .05), (30, .002))))
        weave = np.roll(x - low, (-dy, -dx), (0, 1)); out[..., c] = x * (1 - soft) + (low + weave) * soft
    return out

def webp(a):
    f = io.BytesIO(); Image.fromarray(np.clip(np.rint(a), 0, 255).astype(np.uint8)).save(f, 'WEBP', quality=88, method=6); return f.getvalue()

def plain(f, check):
    j, d = read(f); used = {p.get('material') for m in j['meshes'] for p in m['primitives']}; new, gone, done = {}, set(), []
    for k, m in enumerate(j['materials']):
        p = m.get('pbrMetallicRoughness', {}); e = m.get('emissiveTexture')
        if not e or 'baseColorTexture' not in p or not (j['images'][source(j, e['index'])].get('name') or '').endswith('_gold'): continue
        ci, oi, gi = source(j, p['baseColorTexture']['index']), source(j, p['metallicRoughnessTexture']['index']), source(j, e['index']); done.append(m['name'])
        if check: continue
        col = np.asarray(Image.open(io.BytesIO(view(j, d, ci))).convert('RGB')).astype(float); orm = np.asarray(Image.open(io.BytesIO(view(j, d, oi))).convert('RGB')).astype(float)
        gold = np.asarray(Image.open(io.BytesIO(view(j, d, gi))).convert('RGB')).astype(float)
        seen = (col.max(2) - col.min(2) > 40) | (gold.max(2) - gold.min(2) > 60); ys, xs = np.nonzero(seen); keep = np.zeros_like(seen)
        y0, y1, x0, x1 = (int(np.percentile(ys, .5)), int(np.percentile(ys, 99.5)), int(np.percentile(xs, .5)), int(np.percentile(xs, 99.5))); keep[y0 - 12:y1 + 13, x0 - 12:x1 + 13] = True   # the crest, not a stray fleck
        mask = binary_dilation(((col.max(2) - col.min(2) > 14) | (gold.max(2) > 40) | (orm[..., 2] > 60)) & keep, iterations=4)
        h = y1 - y0 + 26; flip = -1 if y0 - h > 0 and 'compression' in m['name'] else 1   # the weave: from the cloth below the crest (above it, where the top lies upside down in the map)
        fc = fill(col, mask, flip * h, 0); near = binary_dilation(mask, 3); fc[near] = fc[near].mean(1, keepdims=True); new[ci] = webp(fc); fo = fill(orm, mask, flip * h, 0); fo[..., 2] = np.where(mask, 0, fo[..., 2]); new[oi] = webp(fo)
        del m['emissiveTexture']; m.pop('emissiveFactor', None); gone.add(gi)
    if check or not done: return done
    # the glow maps out of the file: images and textures counted again, the data packed again (a view the file's own compression points into moves with it)
    texgone = {t for t in range(len(j['textures'])) if source(j, t) in gone}; tmap, imap = {}, {}
    for t in range(len(j['textures'])):
        if t not in texgone: tmap[t] = len(tmap)
    for i in range(len(j['images'])):
        if i not in gone: imap[i] = len(imap)
    dead = {j['images'][i]['bufferView'] for i in gone}; swap = {j['images'][i]['bufferView']: x for i, x in new.items()}; out = bytearray(); vmap, views = {}, []
    for v, bv in enumerate(j['bufferViews']):
        if v in dead: continue
        mo = bv.get('extensions', {}).get('EXT_meshopt_compression') or bv.get('extensions', {}).get('KHR_meshopt_compression'); at = mo if mo else bv; vmap[v] = len(views); views.append(bv)
        if at.get('buffer', 0) != 0: continue
        s = at.get('byteOffset', 0); data = swap.get(v, d[s:s + at['byteLength']]); out += b'\0' * (-len(out) % 16); at['byteOffset'] = len(out); at['byteLength'] = len(data); out += data
    j['bufferViews'] = views; j['images'] = [x for i, x in enumerate(j['images']) if i in imap]; j['textures'] = [x for t, x in enumerate(j['textures']) if t in tmap]
    for x in j['textures']:
        for s in [x, *x.get('extensions', {}).values()]:
            if 'source' in s: s['source'] = imap[s['source']]
    def walk(x, key=''):
        if isinstance(x, dict):
            if key.lower().endswith('texture') and 'index' in x: x['index'] = tmap[x['index']]
            for k, v in x.items():
                if k == 'bufferView': x[k] = vmap[v]
                else: walk(v, k)
        elif isinstance(x, list):
            for v in x: walk(v, key)
    for part in ('materials', 'accessors', 'images', 'meshes'): walk(j.get(part, []))
    j['buffers'][0]['byteLength'] = len(out); t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4); out += b'\0' * (-len(out) % 4)
    open(f, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
    return done

if __name__ == '__main__':
    files = [a for a in sys.argv[1:] if not a.startswith('--')]; check = '--check' in sys.argv; left = 0
    for f in files: r = plain(f, check); left += len(r); print(f, ('carries a crest: ' if check else 'plain now: ') + ', '.join(r) if r else 'plain')
    sys.exit(1 if check and left else 0)
