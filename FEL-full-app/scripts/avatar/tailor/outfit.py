# outfit.py: garments from the tailor as one Closet outfit file, the way lib/babylon/creator/clothes/tailored.ts reads it: one mesh to draw, one picture set (base, normal, ORM), a colour
# class for every point so the player's colours land on it, and the point of the body each is held on (the Creator's bulk). For lane outfits: name the file in registry.ts, bring the shoe.
#   <blender python> scripts/avatar/tailor/outfit.py --id warmup_first --who male|female [--wear sweat,joggers] [--out <dir>] [--size 1024]
# → <out>/<id>-<who>.glb and .mobile.glb. Colours: the first garment is the main colour, the second the second one, ribs and collar the trim. Check: npx tsx scripts/outfit-validate.ts <file>
from finished import *; sys.path.insert(0, os.path.join(HERE, '../outfits')); import glb as closet
CHAN = ['primary', 'secondary', 'trim', 'metal', 'fixed', 'yoke']
def jpg(a, q): f = io.BytesIO(); Image.fromarray(np.clip(np.round(a * 255), 0, 255).astype(np.uint8)).save(f, 'JPEG', quality=q, subsampling=0); return f.getvalue()
def tile(d, g, k, m, px):
    """One garment's square of the sheet: base (light neutral cloth with its shade), normal, ORM, and where its points lie on it."""
    sh = Sheet(g, [m], px); n, shade, hit, uv = bake(d, g, m, sh, ('idle',)); H, S_, tr = needlework(g, sh, FINE); nn = finish(n['idle'], H, sh); nn = nn / np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-9); hit = hit | (raster(sh.uv(g['Id'], g['U']), g['F'], px)[0] >= 0)
    tone = dilate(np.clip(.80 * shade * S_, 0, 1)[..., None], hit)[..., 0]; nn = dilate(np.where(hit[..., None], nn, [0, 0, 1.]), hit); ao = dilate(np.clip(shade, 0, 1)[..., None], hit)[..., 0]
    return srgb(np.repeat(tone[..., None], 3, 2)), nn * .5 + .5, np.stack([ao, np.full_like(ao, .90), np.zeros_like(ao)], 2), uv
if __name__ == '__main__':
    oid, who, px = opt('--id', 'warmup_first'), opt('--who'), int(opt('--size', 1024)); wear_ = opt('--wear', 'sweat,joggers').split(','); work = opt('--work', os.path.expanduser('~/fel-tailor')); out = os.path.abspath(opt('--out', '.')); os.makedirs(out, exist_ok=True); assert who in KIT, 'the Closet dresses the two kit bodies'
    d = wearer(who); src = closet.body(KIT[who]); off = cKDTree(src['P']).query(d.R)[0].max(); assert off < 1e-3, ('the body stands elsewhere in this file', off); T = cKDTree(src['P'])
    for tier, i, p in (('', 0, px), ('.mobile', 1, px // 2)):
        ms, sheets, hide = [], [], {'neckY': 9., 'neckX': 9., 'handX': 9.}
        for n, k in enumerate(wear_):
            g = pickle.load(open(f'{work}/{who}.{k}.sim', 'rb')); m = pickle.load(open(f'{work}/{who}.{k}.nets', 'rb'))[i]; g['shape'] = m['shape']; b, nr, orm, uv = tile(d, g, k, m, p); sheets.append((b, nr, orm)); slot = 'shorts' if k in LEGS else 'tops'
            rib = np.array([nm in ('neck', 'arm') or (k in RIBBED and nm in ('cuff', 'hem')) for nm, _ in m['row']]); ch = np.where(rib, CHAN.index('trim'), CHAN.index('primary' if n == 0 else 'secondary')); u = uv.copy(); u[:, 0] = (u[:, 0] + n) / len(wear_)
            ms.append(dict(name=f'Kit_{slot}_{oid}', material=f"{'shorts' if slot == 'shorts' else 'jersey'}.{oid}", P=m['P'], N=m['N'], W=m['W'], UV=u, UV2=np.c_[(ch + .5) / len(CHAN), 0 * ch], F=m['F'], A=src['P'][T.query(m['P'])[1]], mask='TEXCOORD_1'))
            row = [q for q, _ in m['row']]; at = lambda nm: m['P'][[j for j, q in enumerate(row) if q == nm]]
            if slot == 'tops': c = at('neck'); hide['neckY'] = round(float(c[:, 1].min()) - .03, 4); hide['neckX'] = round(float(np.abs(c[:, 0]).max()) + .04, 4); hide['handX'] = round(float(np.abs((at('cuff') if 'cuff' in row else at('arm'))[:, 0]).min()) - .03, 4)
            else: hide['ankleY'] = round(float(at('hem')[:, 1].max()) + .03, 4)      # for a wearer with nothing on the feet; the game does not read it yet
        base, nr, orm = (np.concatenate([s[q] for s in sheets], 1) for q in range(3)); M = src['M']
        info = dict(id=oid, body=who, hide=hide, tris=int(sum(len(m['F']) for m in ms)), channels=CHAN, bulk='_FEL_ANCHOR', local=dict(scale=float(np.cbrt(np.linalg.det(M[:3, :3]))), offset=[float(v) for v in M[:3, 3]]))
        f = f'{out}/{oid}-{who}{tier}.glb'; closet.write(f, src, ms, {'base': jpg(base, 90), 'normal': jpg(nr, 92), 'orm': jpg(orm, 88)}, extras={'felOutfit': info}); print(f, info['tris'], 'triangles', os.path.getsize(f) // 1024, 'kB', hide, base.shape)
