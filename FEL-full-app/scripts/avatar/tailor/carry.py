# carry.py: the tailor's garments on the 24 rivals, without 24 drapes. Every rival has the kit body's skin, point for point, in another shape: so each point of the finished
# garment moves by what the skin beside it moved from the kit body to the rival, standing; the weights go along, and the same let-out and layering as on the kit body follow.
#   npx tsx scripts/avatar/tailor/prints.mts <prints dir>                     the rivals' own prints and colours (rivalWear.mts) as pictures
#   <blender python> -P scripts/avatar/tailor/carry.py --prints <dir> [--only blaze,ace] [--out public/models/kits/sets/rivals]
# Their colour, bands and print are painted at true size on the flat pattern; on computers the folds are the kit set's own pictures (`share`). Cargo trousers and jean shorts stay theirs.
import sys, os, pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make import *
class Lite:
    """A body with only what the fitting asks for."""
    def __init__(s, f, ref):
        b = Glb(f).prim('Body'); w = ref['weld']; n = w.max() + 1; P = np.zeros((n, 3)); W = np.zeros((n, 22)); P[w] = b['p']; W[w] = dense_w(b['j'], b['w']); used = np.unique(w[ref['idx']]); s.F = np.searchsorted(used, w[ref['idx']]); s.R, s.W = P[used], W[used]; s.b = {'rig': Rig(b['ibm'])}
def carried(d, r, m):
    Mi = posed(d.b['rig'], key_poses()['idle']); Mr = posed(r.b['rig'], key_poses()['idle']); A, V = skin(d.R, d.W, Mi), skin(r.R, r.W, Mr); X = skin(m['P'], m['W'], Mi); D = V - A
    arm = lambda W: sum(W[:, B[s + b]] for s in ('Left', 'Right') for b in ('Arm', 'ForeArm', 'Hand')); leg = lambda W, s: W[:, B[s + 'UpLeg']] + W[:, B[s + 'Leg']]; own = np.c_[arm(d.W), leg(d.W, 'Left'), leg(d.W, 'Right')]; mine = np.c_[arm(m['W']), leg(m['W'], 'Left'), leg(m['W'], 'Right')]
    dd, i = cKDTree(A).query(X, k=48); q = np.exp(-(dd / (dd[:, :1] * .8 + .022)) ** 2) * np.exp(-(np.abs(own[i] - mine[:, None]).max(2) / .35) ** 2) + 1e-12; Y = X + np.einsum('nk,nkd->nd', q / q.sum(1, keepdims=True), D[i]); w = m['w']; n = w.max() + 1; f = np.unique(w, return_index=True)[1]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; Ad = adjacency(F, n); mv = smooth((Y - X)[f], Ad, 4, .5)[w]
    o = {k: v for k, v in m.items()}; o['P'] = unskin(X + mv, m['W'], Mr); return shaded(r, o)
SEWN = {}
hexl = lambda h: linear(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255)
def dressed(d, g, k, m, px, wear, prints, half):
    """The rival's own cloth: ground colour, bands and print, darker tones of the one colour as theirs always were (wearFit and team colours still go over it)."""
    from scipy.ndimage import map_coordinates
    key = (id(g), k, half)
    if key not in SEWN:      # the cloth itself is one for all rivals of a build
        sh = Sheet(g, [m], px); n, shade, hit, uv = bake(d, g, m, sh, ('idle',)); H, S, tr = needlework(g, sh, FINE); nn = finish(n['idle'], H, sh); tone = np.clip(shade * S, 0, 1) * (1 - .34 * tr); Id, U = flat_places(sh, g)
        if half: tone = np.clip(tone * np.clip(1 + .62 * nn[..., 1] - .55 * (1 - nn[..., 2]), .55, 1.22) * .94, 0, 1)
        SEWN[key] = (sh, tone, Id, U, hit | (raster(sh.uv(g['Id'], g['U']), g['F'], px)[0] >= 0), uv, {})
    sh, tone, Id, U, hit, uv, near = SEWN[key]; tone = tone.copy(); ink_ = np.zeros(tone.shape); base = hexl('#f2f2f2') if k in LEGS else hexl(wear['shirt']); line_ = np.zeros(tone.shape); ppm = px / sh.side; aa = lambda v: np.clip(v * ppm + .5, 0, 1)
    for i, p in enumerate(g['panels']):
        q = Id == i; u = U[q]; t = np.ones(len(u)); edge = lambda names, pick=lambda ids: True: near[i, names] if (i, names) in near else near.setdefault((i, names), (lambda L: np.minimum(cKDTree(np.concatenate(L)).query(u, workers=4, distance_upper_bound=.12)[0], 9.) if L else np.full(len(u), 9.))([resample(p.U[ids], 400, p.U[ids])[0] for nm, ids in p.curves if nm in names and pick(ids)]))
        for b in wear['bands' if k not in LEGS else 'bottomBands']:
            ink = b['ink'] * .8
            if b['kind'] == 'hem': t *= 1 - ink * aa(b['width'] - edge(('hem',)))
            elif b['kind'] == 'sleeve': t *= 1 - ink * aa(b['width'] - edge(('cuff',)))
            elif b['kind'] == 'stripe': s = edge(('seam',), lambda ids: np.abs(p.X[ids, 3]).mean() > .10); w = .10 * b['half']; gap = .10 * b.get('gap', 0); t *= 1 - ink * aa(w - s) * (1 - aa(gap - s))
        if p.kind == 'body' and prints.get(p.name):
            box = CHEST if p.name == 'front' else BACK; mid = np.abs(p.X[:, 0]) < .012; o = np.argsort(p.X[mid, 4]); y = p.X[mid, 4][o]; v = p.U[mid, 1][o]; top = np.interp(box['top'], y, v) if box['top'] <= y[-1] else v[-1] + box['top'] - y[-1]; W_ = .26 if d.woman else .31; a = np.asarray(Image.open(prints[p.name]).convert('RGBA'), float)[..., 3] / 255; c = (u[:, 0] - p.U[mid, 0].mean()) / W_ + .5; c = 1 - c; r = (top + (.02 if p.name == 'front' else -.02) - u[:, 1]) / W_      # drawn mirrored: the game mirrors bodies
            from scipy.ndimage import gaussian_filter, grey_dilation
            soft = max(.01, 1024 / (W_ * ppm) * .35); a2 = gaussian_filter(grey_dilation(a, footprint=np.hypot(*np.ogrid[-9:10, -9:10]) <= 9.), soft); a = gaussian_filter(a, soft); a = map_coordinates(a, [r * 1023, c * 1023], order=1, cval=0); ink_[q] = a; line_[q] = map_coordinates(a2, [r * 1023, c * 1023], order=1, cval=0)
        tone[q] = tone[q] * t
    col = tone[..., None] * base; col = col * (1 - line_[..., None]) + hexl('#17130b') * line_[..., None]; col = col * (1 - ink_[..., None]) + hexl('#ffd21e') * tone[..., None] * ink_[..., None]      # shorts stay white: the game tints them. Every rival's print is gold in a black line, as they ship
    if half: col, hit = shrink(np.where(hit[..., None], col, base), 4 if k in LEGS else 2), shrink(hit.astype(float), 4 if k in LEGS else 2) > .5
    return uv, webp(np.clip(np.round(srgb(dilate(col, hit)) * 255), 0, 255).astype(np.uint8), 86), sh
def shirt(f):
    """The colour of the shirt a rival's own file wears (the middle of its picture): what ships is the truth, not the table it was once made from."""
    g = Glb(f); j = g.j; n = next(q for q in j['nodes'] if 'mesh' in q and q.get('name', '').startswith('Kit_tops_')); m = j['materials'][j['meshes'][n['mesh']]['primitives'][0]['material']]; t = j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]; v = j['bufferViews'][j['images'][t.get('extensions', {}).get('EXT_texture_webp', t)['source']]['bufferView']]
    b = open(f, 'rb').read(); o = 28 + struct.unpack('<I', b[12:16])[0] + v.get('byteOffset', 0); return '#%02x%02x%02x' % tuple(np.median(np.asarray(Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB')).reshape(-1, 3), 0).astype(int))
if __name__ == '__main__':
    P_ = opt('--prints'); wears = json.load(open(f'{P_}/wear.json')); out = opt('--out', f'{APP}/public/models/kits/sets/rivals'); os.makedirs(out, exist_ok=True); work = opt('--work', os.path.expanduser('~/fel-tailor')); only = opt('--only', '').split(',') if '--only' in A_ else list(wears); ds, G = {}, {}; t0 = time.time()
    for who in only:
        w = wears[who]; sex = w['sex']; top = 'jersey' if w['top'] == 'tank' else 'tee'; f = f'{APP}/public/models/rivals/{who}.glb'; w['shirt'] = shirt(f)
        if sex not in ds: ds[sex] = wearer(sex)
        d = ds[sex]; r = Lite(f, d.b); r.woman = sex == 'female'; kinds = [('shorts', 'Kit_shorts_' + w['bottomId'], 'shorts', w['bottomId'])] + [(top, 'Kit_tops_' + w['topId'], 'tops', w['topId'])]; sets = {'': [], '.mobile': []}; nets_ = {}
        for k, *_ in kinds:
            if (sex, k) not in G: G[sex, k] = (pickle.load(open(f'{work}/{sex}.{k}.sim', 'rb')), pickle.load(open(f'{work}/{sex}.{k}.nets', 'rb'))); G[sex, k][0]['shape'] = G[sex, k][1][0]['shape']
            nets_[k] = [carried(d, r, G[sex, k][1][i]) for i in (0, 2)]
        for i in (0, 1):
            for k in nets_: off_the_skin(r, nets_[k][i], *((.0028, .009) if i == 0 else (.0055, .020)))
            room_for_arms(r, nets_[top][i])
            nets_['shorts'][i].pop('tuck', None); lie_over(r, nets_['shorts'][i], [nets_[top][i]]); tuck(nets_['shorts'][i], [nets_[top][i]])
        for k, node, slot, item in kinds:
            for i, tier in enumerate(('', '.mobile')):
                m = nets_[k][i]; base_net = G[sex, k][1][0 if i == 0 else 2]; uv, pic, sh = dressed(d, G[sex, k][0], k, base_net, 768 if i == 1 and k not in LEGS else 1024, w, {q: f'{P_}/{who}-{q}.png' for q in ('front', 'back') if os.path.exists(f'{P_}/{who}-{q}.png')} if k not in LEGS else {}, i == 1); inner_last(m)
                sets[tier].append(dict(name=node, target=node, slot=slot, items=[item], P=m['P'], N=m['N'], W=m['W'], uv=uv, uv2=None, F=m['F'], base=pic, note=dict(side=round(sh.side, 4), tris=len(m['F']), inner=m['inner'], cloth=k, **({'armsOut': True} if k in SPORTS else {}), **({'tuck': m['tuck']} if 'tuck' in m else {}), **({'share': [f"/models/kits/sets/fel-kit-{sex}.tailored.glb", ITEMS[k][0]]} if i == 0 else {}))))
        print(who, sex, top, [write_set(f'{out}/{who}.tailored{t}.glb', f, s) // 1024 for t, s in sets.items()], 'kB', round(time.time() - t0), 's', flush=True)
