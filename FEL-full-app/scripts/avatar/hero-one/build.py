# build.py: one finished character from one spec, start to finish, no hand steps. cast.sh runs it for a whole character (desktop, phone,
# far copies, checks).
#   <blender python> -P build.py --who specs/hero_one.json --data <folder with the unpacked CC0 packs> --work <scratch> --out <file.glb> [--phone <file.glb>] [--quick]
# The game draws every body mirrored left to right (glTF's hand against the engine's), so the lettering is painted reversed; --unmirrored
# paints it to read right in the file itself.
import sys, os, time, pickle, hashlib; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from body import *; from skinfit import *; from skin_maps import *; from head import *; from shoes import *; from locks import *; from faces import *; from weights import soft_shoulders; import phone as ph
A = sys.argv[1:]; opt = lambda k, d=None: A[A.index(k) + 1] if k in A else d
APP = os.path.abspath(os.path.join(HERE, '../../..')); DATA, WORK, OUT = opt('--data'), opt('--work'), opt('--out'); MIRROR = '--unmirrored' not in A; t0 = time.time()
who = json.load(open(opt('--who') if os.path.exists(opt('--who')) else os.path.join(HERE, opt('--who')))); ID = who['id']; WORK = f'{WORK}/{ID}'; os.makedirs(WORK, exist_ok=True); SZ = 1024 if '--quick' in A else 2048
def say(*a): print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)
SRC = lambda *fs: ''.join(open(os.path.join(HERE, f)).read() for f in fs)
def cached(name, fn, *scripts, on=(), by=()):
    """Kept between runs, by what it was made from: the scripts named, this spec's sections in `on`, the meshes in `by`, and the picture size."""
    h = hashlib.sha256((SRC('hlib.py', *scripts) + json.dumps([who.get(k) for k in on], sort_keys=True) + str((SZ, MIRROR))).encode() + b''.join(np.ascontiguousarray(x).round(6).tobytes() for x in by)).hexdigest()[:12]; f = f'{WORK}/{name}-{h}.pkl'
    if os.path.exists(f): return pickle.load(open(f, 'rb'))
    v = fn(); [os.remove(f'{WORK}/{o}') for o in os.listdir(WORK) if o.startswith(name + '-') and o.endswith('.pkl')]; pickle.dump(v, open(f, 'wb')); return v
SHAPE = ('sex', 'race', 'body', 'face', 'kit'); CLOTH = ('body.py', 'weights.py', 'cloth.py', 'garments.py')
import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector

# ── the person ──
def person(): b = build_body(APP, DATA + '/mpfb/data', who); b['W'] = soft_shoulders(b, os.path.join(HERE, 'poses.json')); del b['base']; return b
b = cached('body', person, 'body.py', 'weights.py', on=SHAPE); b['base'] = Base(DATA + '/mpfb/data'); d = Dress(b, f'{WORK}/field-{hashlib.sha256((SRC("cloth.py", "garments.py", "body.py", "weights.py") + json.dumps([who.get(k) for k in SHAPE])).encode()).hexdigest()[:12]}.npz'); say('body')
C, weld = b['c'], b['weld']; UP = np.array([0, 1., 0]); comp = components(b['idx'], len(b['uv'])); headc = comp[np.argmax(np.where(b['W'][:, B['Head']] > .9, b['p'][:, 1], 0))]; isf = comp[b['idx'][:, 0]] == headc

# ── the clothes: cut, sewn, draped, then laid on the skin that ships ──
J, H = cached('drape', lambda: (lambda h: (jersey(d, h), h))(shorts(d)), *CLOTH, on=SHAPE); sk = Skin(b); say('drape'); J['over'] = H
legs = lambda W: W[:, B['LeftUpLeg']] + W[:, B['LeftLeg']] - W[:, B['RightUpLeg']] - W[:, B['RightLeg']]
def down(S, depth):      # the fold goes straight down into the skin that ships, so where the two meet is as even as the edge
    def f(P, N, W): r = [S.find_nearest(Vector(p.tolist())) for p in P]; return np.array([np.array(q[0]) - np.array(q[1]) * depth for q in r]), W
    return f
def cap(P, N, W): p, w = sk.on(P + UP * .034, .002, legs(W)); return p, W * .5 + w * .5
def tailor(S, hj, hs, lift_, ij=4, is_=5, like=None):
    """Both garments as game meshes: (spacing, edge spacing), their edges bound to the skin S and turned in."""
    ms = game_mesh(d, H, *hs, is_); mj = game_mesh(d, J, *hj, ij); mj['nf'] = len(mj['F']); ms['nf'] = len(ms['F'])
    if like: mj = follow(mj, like)
    for t in ('neck', 'arm'): mj = turn_in(lay_edge(mj, t, S, lift_), t, [lambda P, N, W: (P - N * .0013, W), down(S, .011)], (.0012, .0042))
    mj = turn_in(mj, 'hem', [lambda P, N, W: (P - N * .0025, W), lambda P, N, W: (P - N * .001 + UP * .016, W)], (.002, .010)); ms = turn_in(ms, 'hem', [lambda P, N, W: (P - N * .003, W), lambda P, N, W: (P - N * .004 + UP * .030, W), cap], (.002, .012, .014)); ms = turn_in(ms, 'waist', [lambda P, N, W: (P - N * .0075 - UP * .001, W)], (.003,)); return mj, ms
mj, ms = tailor(BVHTree.FromPolygons(b['p'].tolist(), b['idx'].tolist()), (.0127, .0095), (.0152, .0125), .0030)

# ── the skin that is left ──
cov = covered(d, [J, H], b); bare = ~(cov[b['idx']] > .034).all(1); feet = C[:, 1] < SOCK_TOP - .012; bare &= ~feet[b['idx']].all(1)
N0 = vnormals(b['p'], b['idx'], weld); cw = np.zeros(weld.max() + 1); cw[weld] = cov; cw = np.minimum(cw, smooth(cw, adjacency(weld[b['idx']], len(cw)), 3, .6))[weld]; P = b['p'] - N0 * (.008 * smoothstep(.006, .018, cw) * (C[:, 1] > 1.0))[:, None];      # under the cloth it slopes down, but not at the edge itself: there the turned-in edge must meet skin that is still up, or the fold shows as a ragged dark band
tm = lambda n, lo, hi: target_mask(b, n, lo, hi)
masks = {'lips': tm(['mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-upperlip-volume-incr'], .22, .55), 'nose': tm(['nose/nose-volume-incr', 'nose/nose-point-width-incr'], .2, .8), 'eyes': tm(['eyes/l-eye-height2-incr', 'eyes/r-eye-height2-incr'], .1, .6), 'cheek': tm(['cheek/l-cheek-volume-incr', 'cheek/r-cheek-volume-incr'], .2, .9), 'ears': tm(['ears/l-ear-scale-incr', 'ears/r-ear-scale-incr'], .42, .72)}
S0 = skin(b['p'], b['W'], d.M); Ns = vnormals(S0, b['idx'], weld); V = np.r_[d.S, J['P'], H['P']]; FF = np.r_[d.F, J['Fw'] + len(d.S), H['Fw'] + len(d.S) + len(J['P'])]
def all_ao():
    ao = {g['name']: smooth(ray_ao(g['P'], vnormals(g['P'], g['Fw']), (V, FF), 40), adjacency(g['Fw'], len(g['P'])), 2) for g in (J, H)}; u, i = np.unique(weld, return_index=True); a = np.zeros(weld.max() + 1); a[u] = ray_ao(S0[i], Ns[i], (np.r_[S0, J['P'], H['P']], np.r_[b['idx'], J['Fw'] + len(S0), H['Fw'] + len(S0) + len(J['P'])]), 64); ao['skin'] = a[weld]; return ao
ao = cached('ao', all_ao, *CLOTH, 'cloth_maps.py', on=SHAPE); say('ao')

# ── hair, shoes, cloth maps ──
braided = who['hair']['style'] == 'braids'; SKN = ('skin_maps.py', 'body.py'); HON = (*SHAPE, 'hair', 'beard')
def hair_of(desk):
    if not braided: return coils(b, who) if desk else coils(b, who, layers=4, split=0, strips=0, tile=288, size=.0050, low=.40, high=.72)
    return braids(b, who) if desk else braids(b, who, sides=4, step=.0125, hang=14, fuzz=False, tex=576)
hr, hair_im, hair_n = cached('hair', lambda: hair_of(True), *SKN, 'locks.py', on=HON); rows = cKDTree(np.concatenate([resample(r[:, :3], 90, r[:, :3])[0] for r in rows_of(b, who)[0]])) if braided else None; say('hair', len(hr['idx']))
fw = footwear(b, sk, .82)
at, cloth = cached('clothmap', lambda: bake((J, H), (mj, ms), SZ, MIRROR, ao, who), *CLOTH, 'skinfit.py', 'cloth_maps.py', on=SHAPE, by=(mj['P'], ms['P'])); mj['uv'], ms['uv'] = mesh_uv(at, J, mj), mesh_uv(at, H, ms); say('cloth maps')
sm = cached('shoemap', lambda: shoe_maps(SZ // 2, sk, b, MIRROR, who), 'shoes.py', on=('kit',))

# ── the head: finer round the features and wherever its outline would show corners ──
src = skin_source(DATA, who); bh = base_places(b); BR = who.get('brow_style', 'eyebrow012'); brow = mhclo(f'{DATA}/system/eyebrows/{BR}/{BR}.mhclo', bh); bimg = np.asarray(Image.open(f'{DATA}/system/eyebrows/{BR}/{BR}.png').convert('RGBA'), float) / 255
OPEN = who.get('open_eyes', .35)     # assumption: eyes at rest stand a third of the way to the 'wide' shape (they read as shut under the sunset); a blink still closes them
def rest_eyes(t):
    """The face shapes measured from the opened lids: a blink or squint first gives the opening back."""
    t = dict(t)
    for s in ('Left', 'Right'):
        w = t.get('eyeWide' + s)
        if w is None: continue
        for k in ('eyeBlink' + s, 'eyeSquint' + s):
            if k in t: t[k] = t[k] - OPEN * w * (1 if 'Blink' in k else .5)
        t['eyeWide' + s] = (1 - OPEN) * w
    return t
def quiet(N, lips, pocket):
    """No light on the mouth's inside. The rim light stands behind him and casts no shadow, so it lit the wet top of the lower lip and
    the pockets behind the lids and lips (the white line at the mouth's corner): those normals look forward and down instead."""
    k = np.maximum(np.clip(np.ravel(lips) * 2.2, 0, 1) * smoothstep(.02, .34, N[:, 1]), np.ravel(pocket))[:, None]; n = N * (1 - k) + np.array([0, -.35, .94]) * k; return n / np.linalg.norm(n, axis=1, keepdims=True)
pocket = ((comp != headc) & (C[:, 1] > 1.49) & (b['W'][:, B['Head']] > .5)).astype(float); N0 = quiet(N0, 0 * pocket, pocket); pk = Pack(APP, b); b['targets'] = {**{k: v for k, v in b['targets'].items() if k == 'jawOpen'}, **{k: pk.body(k) for k in DESK}}; P = P + OPEN * (b['targets']['eyeWideLeft'] + b['targets']['eyeWideRight']); b['targets'] = rest_eyes(b['targets']); P = P + sum(w * b['targets'][k] for k, w in who.get('rest', {}).items()); tn = list(b['targets'])
long_ = lambda F, P, m: np.max([np.linalg.norm(P[F[:, i]] - P[F[:, (i + 1) % 3]], axis=1) for i in range(3)], 0) > m
Ff = b['idx'][bare & isf]; fine = np.maximum.reduce([masks['lips'], masks['nose'], masks['eyes']]); under = hair_edge(C, who) > .012; mk = (fine[Ff] > .25).all(1) | (long_(Ff, P, .0085) & ~under[Ff].all(1)); at_ = [N0, b['uv'], b['W'], C, ao['skin'][:, None], *[masks[k][:, None] for k in masks], *[b['targets'][k] for k in tn]]
Pf, Ff, at_ = refine(P, Ff, N0, at_, mk); Ff, u, Pf, *at_ = compact(Ff, Pf, *at_); Nf, uf, Wf, Cf, aof = at_[:5]; mf = dict(zip(masks, at_[5:5 + len(masks)])); tf = dict(zip(tn, at_[5 + len(masks):])); Nf /= np.linalg.norm(Nf, axis=1, keepdims=True)
def rim_kept(Pn, Fn, Nn): Nv = vnormals(Pn, Fn, weld_ids(Pn)); e = np.unique(np.concatenate(boundary_loop(Fn))); k = np.zeros(len(Pn), bool); k[e] = True; return np.where(k[:, None], Nn, Nv)
Nf = quiet(rim_kept(Pf, Ff, Nf), mf['lips'], 0 * mf['lips']); lo, hi = uf.min(0), uf.max(0); uvf = (uf - lo) / (hi - lo) * (1 - 12 / 2048) + 6 / 2048
fm = cached('facemap', lambda: bake_skin(SZ, Pf, Nf, Ff, uvf, uf, src, mf, aof, Cf, who, b, face=True, brows=(*brow[:3], bimg), rows=rows), *SKN, on=(*HON, 'skin', 'brow'), by=(Pf, uvf)); say('face maps: head', len(Ff))
# ── the body: its bare parts divided again where a limb's outline would show corners ──
Fb = b['idx'][bare & ~isf]; uvb, sc = pack(b['uv'], Fb, 2048); hand = np.minimum(1, sum(b['W'][:, B[x]] for x in ('LeftHand', 'RightHand'))); mk = long_(Fb, P, .0135) & (hand[Fb].max(1) < .5) & (pocket[Fb].max(1) < .5); Pb, Fb2, (Nb, ub, Wb, Cb, aob, ob) = refine(P, Fb, N0, [N0, uvb, b['W'], C, ao['skin'][:, None], b['uv']], mk); Fb2, _, Pb, Nb, ub, Wb, Cb, aob, ob = compact(Fb2, Pb, Nb, ub, Wb, Cb, aob, ob); Nb = Nb / np.linalg.norm(Nb, axis=1, keepdims=True); kpk = (Cb[:, 1] > 1.49) & (Wb[:, B['Head']] > .5); Nb = np.where(kpk[:, None], Nb, rim_kept(Pb, Fb2, Nb))
bm = cached('bodymap', lambda: bake_skin(SZ, Pb, Nb, Fb2, ub, ob, src, {}, aob, Cb, who, b), *SKN, on=(*HON, 'skin'), by=(Pb, ub)); say('body maps: body', len(Fb2), 'uv scale', round(sc, 2))

# ── eyes, lashes, the mouth's inside ──
eyes = eyeballs(b); em = eye_map(1024 if SZ > 1024 else 512, who.get('iris')); (lash, lasht), (mouth, moutht) = pk.part('lashes', DESK), pk.part('mouth', DESK); lash['p'] = lash['p'] + OPEN * sum(lasht[k] for k in ('eyeWideLeft', 'eyeWideRight') if k in lasht); lasht = rest_eyes(lasht); mouth['p'] = mouth['p'] + np.array([0, 0, -.0035]); pub = APP + '/public/models/players/face-cc0/'; tim = open(pub + 'teeth.webp', 'rb').read(); (lash, lasht), lim = lid_shade(b, Pf, Ff, tf, lash, lasht, Image.open(pub + 'lashes.webp').convert('RGBA'), C, Cf)

# ── written down ──
def worn_part(m, shorts, uv=None):
    """One garment as it is written. The shorts' band is always under the jersey and came through it when he bent: it is left out."""
    F = m['F']; n = vnormals(m['P'], F, m['w']); F = F[~(m['P'][F][..., 1] > TAIL + .045).all(1)] if shorts else F; F2, _, p, n, u, W = compact(F, m['P'], n, m['uv'] if uv is None else uv, m['W']); return dict(p=p, n=n, uv=u, idx=F2, W=W)
SKINF0 = {'extensions': {'KHR_materials_specular': {'specularFactor': .65}}}      # skin reflects less than plastic (F0 .026)
CLOTHF0 = {'extensions': {'KHR_materials_specular': {'specularFactor': .4}}}      # knit cloth: at a grazing sun the eyelets flashed as white dots
mat = lambda n, t, **k: {'name': n, 'pbrMetallicRoughness': {'baseColorTexture': f'@{t}', 'metallicRoughnessTexture': f'@{t}_orm', 'roughnessFactor': 1, 'metallicFactor': 0}, 'normalTexture': f'@{t}_n', 'occlusionTexture': f'@{t}_orm', **k}
rnd = lambda v: [round(float(x), 4) for x in v]; mean = lambda im: rnd(linear(im[..., :3].reshape(-1, 3)[::7].astype(float) / 255).mean(0)); keys = kit_keys(who); HAIR = 'hair.' + who['hair']['style']
def dress_note(what, scale=None):      # what lane hero-closet needs to colour a file by name (heroOneDress.ts reads extras.felDress)
    return {'extras': {'felDress': what}}
prn = lambda f=lambda r: r: {k: rnd(f(v)) for k, v in at.print.items()}
flat = lambda n, t, r, **k: {'name': n, 'pbrMetallicRoughness': {'baseColorTexture': f'@{t}', 'roughnessFactor': r, 'metallicFactor': 0}, **k}
hair_mat = {**flat(HAIR, 'hair', .85 if not braided else .62, alphaMode='MASK', alphaCutoff=.42, doubleSided=True), 'extensions': {'KHR_materials_specular': {'specularFactor': .30 if braided else .10}}, 'normalTexture': '@hair_n', **dress_note({'hair': rnd(who['hair']['ink'])})}
skin_note = dress_note({'skin': rnd(who['skin']['tone'])}); eye_mat = flat('eyes', 'eye', .07, extensions={'KHR_materials_specular': {'specularFactor': .5}}, **dress_note({'iris': rnd(IRIS_MEAN(who.get('iris')))})); lash_mat = flat('hair.brows', 'lash', .7, alphaMode='BLEND', doubleSided=True)
prims = [dict(name='Body_face', p=Pf, n=Nf, uv=uvf, idx=Ff, W=Wf, mat='skin.face', targets=tf), dict(name='Body', p=Pb, n=Nb, uv=ub, idx=Fb2, W=Wb, mat='skin'), dict(name='eyes', **eyes, mat='eyes'), dict(name='Hair_lashes', **lash, mat='hair.brows', targets=lasht), dict(name='mouth', **mouth, mat='teeth', targets=moutht),
         dict(name=f'Kit_tops_{ID}', **worn_part(mj, False), mat=f'jersey.{ID}'), dict(name=f'Kit_shorts_{ID}', **worn_part(ms, True), mat=f'shorts.{ID}'), dict(name=f'Kit_shoes_{ID}', **fw, mat=f'shoes.{ID}'), dict(name='Hair_' + who['hair']['style'], **hr, mat=HAIR)]
SHOE = [{'part': 'shoes', 'rect': [0, 0, 1, .335]}, {'part': 'soles', 'rect': None}]
mats = [flat('teeth', 'teeth', .35), mat('skin.face', 'face', **SKINF0, **skin_note), mat('skin', 'body', **SKINF0, **skin_note), eye_mat, lash_mat, mat(f'jersey.{ID}', 'cloth', doubleSided=True, **CLOTHF0, **dress_note({'keys': keys, 'zones': [{'part': 'tops', 'rect': None}], 'print': prn()})), mat(f'shorts.{ID}', 'cloth', doubleSided=True, **CLOTHF0, **dress_note({'keys': keys, 'zones': [{'part': 'shorts', 'rect': None}]})), mat(f'shoes.{ID}', 'shoe', **dress_note({'keys': {'main': [.76, .765, .77], 'panel': keys['panel'], 'trim': keys['main']}, 'zones': SHOE})), hair_mat]
images = {'eye': em, 'lash': lim, 'teeth': tim, 'hair': hair_im, 'hair_n': hair_n}
for t, s in (('face', fm), ('body', bm), ('cloth', cloth), ('shoe', sm)): images[t] = s['base']; images[t + '_n'] = s['normal']; images[t + '_orm'] = s['orm']
n = write_glb(OUT, prims, mats, images, b['rig'], extras={'athlete': ID}); say('wrote', OUT, 'tris', n, {p['name']: len(p['idx']) for p in prims}, os.path.getsize(OUT) // 1024, 'KB')
if '--phone' in A:
    # ── the phone's file: the same person, fewer triangles, three materials (skin, eyes, everything worn and the hair), two squares of maps ──
    S = 2048; FP, BP, CP, SP, HP = (0, 0, 1120, 1648), (1120, 0, 928, 928), (0, 0, 1472, 1472), (1472, 0, 576, 576), (1472, 576, 576, 576)
    uvp = np.where((comp == headc)[:, None], ph.place((b['uv'] - lo) / (hi - lo) * (1 - 12 / 2048) + 6 / 2048, S, *FP), ph.place(uvb, S, *BP)); Np = vnormals(P, b['idx'], weld); arms = smoothstep(.13, .16, np.abs(C[:, 0])) * smoothstep(.42, .30, np.abs(C[:, 0])); neck = smoothstep(1.40, 1.44, C[:, 1]) * smoothstep(1.56, 1.50, C[:, 1])
    pn = [k for k in PHONE]; keep = np.maximum(np.maximum(masks['eyes'], masks['lips']), .55 * masks['nose']) + .22 * (comp == headc) - .30 * (hair_edge(C, who) > .02); keep = np.clip(np.maximum(keep, np.maximum(.34 * arms, .62 * neck)) - .6 * (hand > .5), 0, 1); full = dict(p=P, n=Np, uv=uvp, idx=b['idx'][bare], W=b['W'])
    sk2, st = ph.decimate(full, who.get('phone', {}).get('skin', .64), keep, {**{k: b['targets'][k] for k in pn}, '_lips': masks['lips'][:, None] * 1., '_pocket': pocket[:, None]}); sk2['n'] = quiet(sk2['n'], np.clip(st.pop('_lips')[:, 0], 0, 1), np.clip(st.pop('_pocket')[:, 0], 0, 1)); say('phone skin', len(sk2['idx']))
    gj, gs = tailor(BVHTree.FromPolygons(sk2['p'].tolist(), sk2['idx'].tolist()), (.0185, .0100), (.0225, .0180), .0048, like=mj)
    at2, cloth2 = cached('clothphone', lambda: bake((J, H), (gj, gs), SZ, MIRROR, ao, who), *CLOTH, 'skinfit.py', 'cloth_maps.py', on=SHAPE, by=(gj['P'], gs['P'])); cl = [worn_part(m, g is H, ph.place(mesh_uv(at2, g, m), S, *CP)) for g, m in zip((J, H), (gj, gs))]; say('phone cloth')      # its own map: folds and stripes painted for its own, coarser cloth
    fp = footwear(b, sk, .5); fp['uv'] = ph.place(fp['uv'], S, *SP); hp, hi2, hn2 = cached('hairphone', lambda: hair_of(False), *SKN, 'locks.py', on=HON); hp['uv'] = np.c_[hp['uv'][:, 0], hp['uv'][:, 1] % 1.0 if braided else hp['uv'][:, 1]]; hp = {**hp, 'uv': ph.place(hp['uv'], S, *HP)}; worn = join([*cl, fp, hp]); ey = eyeballs(b, 16, 7)
    # the hair shares the clothes' material on a phone, which shines more than hair does: its sheet is rough and a little shaded to make up for it. assumption: by eye against the desktop's
    A1, A2 = ph.sheet(S, [(fm, *FP), (bm, *BP)]), ph.sheet(S, [(cloth2, *CP), (sm, *SP), ({'base': hi2, 'orm': np.full((8, 8, 3), [215, 215, 0], np.uint8), **({'normal': hn2} if hn2 is not None else {})}, *HP)]); al = np.full((S, S), 255, np.uint8); al[HP[1]:HP[1] + HP[3], HP[0]:HP[0] + HP[2]] = np.asarray(Image.fromarray(hi2[..., 3]).resize(HP[2:], Image.LANCZOS)); A2['base'] = np.dstack([A2['base'], al])
    im2 = {'eye': np.asarray(Image.fromarray(em).resize((512, 512), Image.LANCZOS))}
    for t, m in (('skin', A1), ('worn', A2)): im2[t] = m['base']; im2[t + '_n'] = m['normal']; im2[t + '_orm'] = m['orm']
    at.print = at2.print; box = lambda r, z: [(z[0] + r[0] * z[2]) / S, (z[1] + r[1] * z[3]) / S, (z[0] + r[2] * z[2]) / S, (z[1] + r[3] * z[3]) / S]; whole = [0, 0, 1, 1]; jr = cl[0]['uv']; worn_note = dress_note({'keys': keys, 'hair': rnd(who['hair']['ink']), 'zones': [{'part': 'hair', 'rect': rnd(box(whole, HP))}, {'part': 'shoes', 'rect': rnd(box([0, 0, 1, .335], SP))}, {'part': 'soles', 'rect': rnd(box([0, .335, 1, 1], SP))}, {'part': 'tops', 'rect': rnd([*jr.min(0), *jr.max(0)])}, {'part': 'shorts', 'rect': None}], 'print': prn(lambda r: box(r, CP))})
    out2 = opt('--phone'); n = write_glb(out2, [dict(name='Body', **sk2, mat='skin', targets=st), dict(name='eyes', **ey, mat='eyes'), dict(name=f'Kit_{ID}', **worn, mat=f'jersey.{ID}')], [mat('skin', 'skin', **SKINF0, **skin_note), eye_mat, mat(f'jersey.{ID}', 'worn', **CLOTHF0, doubleSided=True, alphaMode='MASK', alphaCutoff=.42, **worn_note)], im2, b['rig'], extras={'athlete': ID}, quality={k: 100 for k in im2}); say('wrote', out2, 'tris', n, len(sk2['idx']), [len(c['idx']) for c in cl], len(fp['idx']), len(hp['idx']), len(ey['idx']))
