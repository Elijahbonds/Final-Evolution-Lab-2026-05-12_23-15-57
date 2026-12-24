# build.py: hero-one, start to finish, no hand steps.
#   <blender python> -P build.py --data <folder with the unpacked CC0 packs: mpfb/ skins02/ system/> --work <scratch> --out <file.glb> [--quick] [--unmirrored]
# The game draws every body mirrored left to right (glTF's hand against the engine's), so the lettering is painted reversed; --unmirrored
# paints it to read right in the file itself.
import sys, os, time, pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from body import *; from skinfit import *; from skin_maps import *; from head import *; from shoes import *; from hair import *; from faces import *; from weights import soft_shoulders; import phone as ph
A = sys.argv[1:]; opt = lambda k, d=None: A[A.index(k) + 1] if k in A else d
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')); DATA, WORK, OUT = opt('--data'), opt('--work'), opt('--out'); os.makedirs(WORK, exist_ok=True); MIRROR = '--unmirrored' not in A; t0 = time.time()
def say(*a): print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)
def cached(name, fn):
    """Kept between runs of the same inputs: it does not notice a changed script (delete the work folder, or --re-<name>)."""
    f = f'{WORK}/{name}.pkl'
    if f'--re-{name}' not in A and os.path.exists(f): return pickle.load(open(f, 'rb'))
    v = fn(); pickle.dump(v, open(f, 'wb')); return v
b = build_body(APP, DATA + '/mpfb/data'); b['W'] = soft_shoulders(b, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'poses.json')); d = Dress(b, WORK + '/field.npz'); say('body')
J, H = cached('drape', lambda: (lambda h: (jersey(d, h), h))(shorts(d))); sk = Skin(b); say('drape')
J['over'] = H; ms = game_mesh(d, H, .0145, .012, 5); mj = game_mesh(d, J, .0120, .009, 4); mj['nf'] = len(mj['F']); ms['nf'] = len(ms['F']); UP = np.array([0, 1., 0])
legs = lambda W: W[:, B['LeftUpLeg']] + W[:, B['LeftLeg']] - W[:, B['RightUpLeg']] - W[:, B['RightLeg']]
import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
def down(S, depth):      # the fold goes straight down into the skin that ships, so where the two meet is as even as the edge
    def f(P, N, W): r = [S.find_nearest(Vector(p.tolist())) for p in P]; return np.array([np.array(q[0]) - np.array(q[1]) * depth for q in r]), W
    return f
S1 = BVHTree.FromPolygons(b['p'].tolist(), b['idx'].tolist())
for t in ('neck', 'arm'): mj = turn_in(lay_edge(mj, t, S1, .0030), t, [lambda P, N, W: (P - N * .0012, W), down(S1, .009)], (.0015, .006))
def cap(P, N, W): p, w = sk.on(P + UP * .034, .002, legs(W)); return p, W * .5 + w * .5
mj = turn_in(mj, 'hem', [lambda P, N, W: (P - N * .0025, W), lambda P, N, W: (P - N * .001 + UP * .016, W)], (.002, .010)); ms = turn_in(ms, 'hem', [lambda P, N, W: (P - N * .003, W), lambda P, N, W: (P - N * .004 + UP * .030, W), cap], (.002, .012, .014)); ms = turn_in(ms, 'waist', [lambda P, N, W: (P - N * .0075 - UP * .001, W)], (.003,))
# ── the skin that is left ──
cov = covered(d, [J, H], b); bare = ~(cov[b['idx']] > .034).all(1); feet = b['p'][:, 1] < SOCK_TOP - .012; bare &= ~feet[b['idx']].all(1)
N0 = vnormals(b['p'], b['idx'], b['weld']); P = b['p'] - N0 * (.008 * smoothstep(0, .010, cov) * (b['p'][:, 1] > 1.0))[:, None]
masks = {'lips': target_mask(b, ['mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-upperlip-volume-incr'], .22, .55), 'nose': target_mask(b, ['nose/nose-volume-incr', 'nose/nose-point-width-incr'], .2, .8), 'eyes': target_mask(b, ['eyes/l-eye-height2-incr', 'eyes/r-eye-height2-incr'], .1, .6), 'cheek': target_mask(b, ['cheek/l-cheek-volume-incr', 'cheek/r-cheek-volume-incr'], .2, .9)}
S0 = skin(b['p'], b['W'], d.M); Ns = vnormals(S0, b['idx'], b['weld']); V = np.r_[d.S, J['P'], H['P']]; FF = np.r_[d.F, J['Fw'] + len(d.S), H['Fw'] + len(d.S) + len(J['P'])]
def all_ao():
    ao = {g['name']: smooth(ray_ao(g['P'], vnormals(g['P'], g['Fw']), (V, FF), 40), adjacency(g['Fw'], len(g['P'])), 2) for g in (J, H)}; w = b['weld']; u, i = np.unique(w, return_index=True); a = np.zeros(w.max() + 1); a[u] = ray_ao(S0[i], Ns[i], (np.r_[S0, J['P'], H['P']], np.r_[b['idx'], J['Fw'] + len(S0), H['Fw'] + len(S0) + len(J['P'])]), 64); ao['skin'] = a[w]; return ao
ao = cached('ao', all_ao); say('ao')
lum = linear(sample(np.asarray(Image.open(DATA + '/skins02/skins/mindfront_skin_male_african_middleage/skin_male_african_middleage.png').convert('RGB'), float) / 255, b['uv'])).mean(1); hw = b['weld']; hu, hi_ = np.unique(hw, return_index=True); hv = np.zeros(hw.max() + 1); hv[hu] = (smoothstep(.034, .014, lum) * (b['p'][:, 1] > 1.56) * (1 - masks['eyes']) * (1 - masks['lips']))[hi_]; HF, _, hv = compact(hw[b['idx']], hv[:, None]); hq = np.zeros(hw.max() + 1); hq[np.unique(hw[b['idx']])] = smooth(hv, adjacency(HF, len(hv)), 9, .5)[:, 0]; masks['hair'] = smoothstep(.22, .85, hq[hw]); HAIR_AT = cap_points(b, smoothstep(.35, .60, hq[hw]) * (b['p'][:, 1] > 1.60))
hr = twists(b, smoothstep(.35, .60, hq[hw]) * (b['p'][:, 1] > 1.60)); fw = footwear(b, sk, .82)
SZ = 1024 if '--quick' in A else 2048
at, cloth = cached(f'clothmap{SZ}{int(MIRROR)}', lambda: bake((J, H), (mj, ms), SZ, MIRROR, ao)); mj['uv'], ms['uv'] = mesh_uv(at, J, mj), mesh_uv(at, H, ms); say('cloth maps')
sd = DATA + '/skins02/skins/mindfront_skin_male_african_middleage/skin_male_african_middleage'; src = {k: np.asarray(Image.open(sd + s + '.png').convert('RGB'), float) / 255 for k, s in (('base', ''), ('normal', '_NRM'), ('spec', '_SPEC'))}
from scipy.ndimage import grey_closing, gaussian_filter
src['smooth'] = np.stack([gaussian_filter(grey_closing(linear(src['base'][..., k]), 9), 6) for k in range(3)], -1); comp = components(b['idx'], len(b['uv'])); headc = comp[np.argmax(np.where(b['W'][:, B['Head']] > .9, b['p'][:, 1], 0))]; isf = comp[b['idx'][:, 0]] == headc; bh = base_places(b)
brow = mhclo(DATA + '/system/eyebrows/eyebrow012/eyebrow012.mhclo', bh); bimg = np.asarray(Image.open(DATA + '/system/eyebrows/eyebrow012/eyebrow012.png').convert('RGBA'), float) / 255
# the head: finer round the eyes, nose, mouth and ears
Ff = b['idx'][bare & isf]; ears = target_mask(b, ['ears/l-ear-scale-incr', 'ears/r-ear-scale-incr'], .2, .5); fine = np.maximum.reduce([masks['lips'], masks['nose'], masks['eyes']]); mk = (fine[Ff] > .25).all(1)
OPEN = .35     # assumption: his eyes at rest stand a third of the way to the 'wide' shape (they read as shut under the sunset); a blink still closes them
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
    k = np.maximum(np.ravel(lips) * smoothstep(.10, .50, N[:, 1]), np.ravel(pocket))[:, None]; n = N * (1 - k) + np.array([0, -.35, .94]) * k; return n / np.linalg.norm(n, axis=1, keepdims=True)
pocket = ((comp != headc) & (b['p'][:, 1] > 1.49) & (b['W'][:, B['Head']] > .5)).astype(float); N0 = quiet(N0, 0 * pocket, pocket)
pk = Pack(APP, b); say('face pack fits to', pk.fit); b['targets'] = {**{k: v for k, v in b['targets'].items() if k == 'jawOpen'}, **{k: pk.body(k) for k in DESK}}; P = P + OPEN * (b['targets']['eyeWideLeft'] + b['targets']['eyeWideRight']); b['targets'] = rest_eyes(b['targets']); tn = list(b['targets']); at_ = [N0, b['uv'], b['W'], ao['skin'][:, None], *[masks[k][:, None] for k in masks], *[b['targets'][k] for k in tn]]; Pf, Ff, at_ = refine(P, Ff, N0, at_, mk); Ff, u, Pf, *at_ = compact(Ff, Pf, *at_); Nf, uf, Wf, aof = at_[:4]; mf = dict(zip(masks, at_[4:4 + len(masks)])); tf = dict(zip(tn, at_[4 + len(masks):])); Nf /= np.linalg.norm(Nf, axis=1, keepdims=True)
Nf2 = vnormals(Pf, Ff, weld_ids(Pf)); edge = np.unique(np.concatenate(boundary_loop(Ff))); keepn = np.zeros(len(Pf), bool); keepn[edge] = True; Nf = quiet(np.where(keepn[:, None], Nf, Nf2), mf['lips'], 0 * mf['lips']); lo, hi = uf.min(0), uf.max(0); uvf = (uf - lo) / (hi - lo) * (1 - 12 / 2048) + 6 / 2048
Fb = b['idx'][bare & ~isf]; uvb, sc = pack(b['uv'], Fb, 2048); say('faces: head', len(Ff), 'body', len(Fb), 'body uv scale', round(sc, 2))
fm = cached(f'facemap{SZ}', lambda: bake_skin(SZ, Pf, Nf, Ff, uvf, uf, src, mf, aof, (*brow[:3], bimg), face=True, crop_at=HAIR_AT)); say('face maps')
bm = cached(f'bodymap{SZ}', lambda: bake_skin(SZ, P, N0, Fb, uvb, b['uv'], src, {}, ao['skin'][:, None])); say('body maps')
eyes = eyeballs(b); em = eye_map(1024 if SZ > 1024 else 512); (lash, lasht), (mouth, moutht) = pk.part('lashes', DESK), pk.part('mouth', DESK); lash['p'] = lash['p'] + OPEN * sum(lasht[k] for k in ('eyeWideLeft', 'eyeWideRight') if k in lasht); lasht = rest_eyes(lasht); pub = APP + '/public/models/players/face-cc0/'; lim, tim = open(pub + 'lashes.webp', 'rb').read(), open(pub + 'teeth.webp', 'rb').read()
Fb2, _, Pb, Nb, ub, Wb = compact(Fb, P, N0, uvb, b['W'])
prims = [dict(name='Body_face', p=Pf, n=Nf, uv=uvf, idx=Ff, W=Wf, mat='skin.face', targets=tf), dict(name='Body', p=Pb, n=Nb, uv=ub, idx=Fb2, W=Wb, mat='skin'), dict(name='eyes', **eyes, mat='eyes'), dict(name='Hair_lashes', **lash, mat='hair.brows', targets=lasht), dict(name='mouth', **mouth, mat='teeth', targets=moutht)]
def worn_part(m, shorts, uv=None):
    """One garment as it is written. The shorts' band is always under the jersey and came through it when he bent: it is left out."""
    F = m['F']; n = vnormals(m['P'], F, m['w']); F = F[~(m['P'][F][..., 1] > TAIL + .045).all(1)] if shorts else F; F2, _, p, n, u, W = compact(F, m['P'], n, m['uv'] if uv is None else uv, m['W']); return dict(p=p, n=n, uv=u, idx=F2, W=W)
for n, m in (('Kit_tops_hero_one', mj), ('Kit_shorts_hero_one', ms)): prims.append(dict(name=n, **worn_part(m, 'shorts' in n), mat='jersey.hero_one' if 'tops' in n else 'shorts.hero_one'))
SKINF0 = {'extensions': {'KHR_materials_specular': {'specularFactor': .65}}}      # skin reflects less than plastic (F0 .026)
mat = lambda n, t, **k: {'name': n, 'pbrMetallicRoughness': {'baseColorTexture': f'@{t}', 'metallicRoughnessTexture': f'@{t}_orm', 'roughnessFactor': 1, 'metallicFactor': 0}, 'normalTexture': f'@{t}_n', 'occlusionTexture': f'@{t}_orm', **k}
mats = [{'name': 'teeth', 'pbrMetallicRoughness': {'baseColorTexture': '@teeth', 'roughnessFactor': .35, 'metallicFactor': 0}}, mat('skin.face', 'face', **SKINF0), mat('skin', 'body', **SKINF0), {'name': 'eyes', 'pbrMetallicRoughness': {'baseColorTexture': '@eye', 'roughnessFactor': .3, 'metallicFactor': 0}}, {'name': 'hair.brows', 'alphaMode': 'BLEND', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': '@lash', 'roughnessFactor': .7, 'metallicFactor': 0}}, mat('jersey.hero_one', 'cloth', doubleSided=True), mat('shorts.hero_one', 'cloth', doubleSided=True)]
images = {'eye': em, 'lash': lim, 'teeth': tim}
for t, s in (('face', fm), ('body', bm), ('cloth', cloth)): images[t] = s['base']; images[t + '_n'] = s['normal']; images[t + '_orm'] = s['orm']
prims += [dict(name='Kit_shoes_hero_one', **fw, mat='shoes.hero_one'), dict(name='Hair_twists', **hr, mat='hair.twists')]; mats += [mat('shoes.hero_one', 'shoe'), mat('hair.twists', 'hair', extensions={'KHR_materials_specular': {'specularFactor': .4}})]; sm, hm = cached(f'shoemap{SZ}{int(MIRROR)}', lambda: shoe_maps(SZ // 2, sk, b, MIRROR)), hair_maps()
for t, s in (('shoe', sm), ('hair', hm)): images[t] = s['base']; images[t + '_n'] = s['normal']; images[t + '_orm'] = s['orm']
n = write_glb(OUT, prims, mats, images, b['rig'], extras={'athlete': 'hero_one'}); say('wrote', OUT, 'tris', n, {p['name']: len(p['idx']) for p in prims}, os.path.getsize(OUT) // 1024, 'KB')
if '--phone' in A:
    # ── the phone's file ──
    S = 2048; FP, BP, CP, SP, HP = (0, 0, 1120, 1648), (1120, 0, 928, 928), (0, 0, 1472, 1472), (1472, 0, 576, 576), (1472, 576, 576, 576); uvp = np.where((comp == headc)[:, None], ph.place((b['uv'] - lo) / (hi - lo) * (1 - 12 / 2048) + 6 / 2048, S, *FP), ph.place(uvb, S, *BP)); hand = np.minimum(1, sum(b['W'][:, B[x]] for x in ('LeftHand', 'RightHand')))
    pn = [k for k in PHONE]; full = dict(p=P, uv=uvp, idx=b['idx'][bare], W=b['W']); keep = np.maximum(np.maximum(masks['eyes'], masks['lips']), .55 * masks['nose']) + .25 * (comp == headc); keep = np.clip(keep - .6 * (hand > .5), 0, 1); sk2, st = ph.decimate(full, .56, keep, {**{k: b['targets'][k] for k in pn}, '_lips': masks['lips'][:, None] * 1., '_pocket': pocket[:, None]}); sk2['n'] = quiet(sk2['n'], np.clip(st.pop('_lips')[:, 0], 0, 1), np.clip(st.pop('_pocket')[:, 0], 0, 1)); say('phone skin', len(sk2['idx']))
    gm = []
    for g, h_, hb_, it in ((J, .0185, .0100, 4), (H, .0215, .0175, 5)):
        m = game_mesh(d, g, h_, hb_, it); m['nf'] = len(m['F'])
        if g is J:
            m = follow(m, mj); S2 = BVHTree.FromPolygons(sk2['p'].tolist(), sk2['idx'].tolist())
            for t in ('neck', 'arm'): m = turn_in(lay_edge(m, t, S2, .0040), t, [lambda P, N, W: (P - N * .0015, W), down(S2, .009)], (.0015, .006))
            m = turn_in(m, 'hem', [lambda P, N, W: (P - N * .0025, W), lambda P, N, W: (P - N * .001 + UP * .016, W)], (.002, .010))
        else: m = turn_in(m, 'hem', [lambda P, N, W: (P - N * .003, W), lambda P, N, W: (P - N * .004 + UP * .030, W), cap], (.002, .012, .014)); m = turn_in(m, 'waist', [lambda P, N, W: (P - N * .0075 - UP * .001, W)], (.003,))
        gm.append(m)
    at2, cloth2 = cached(f'clothphone{SZ}{int(MIRROR)}', lambda: bake((J, H), gm, SZ, MIRROR, ao)); cl = [worn_part(m, g is H, ph.place(mesh_uv(at2, g, m), S, *CP)) for g, m in zip((J, H), gm)]; say('phone cloth')      # its own map: folds and stripes painted for its own, coarser cloth
    fp = footwear(b, sk, .5); fp['uv'] = ph.place(fp['uv'], S, *SP); hp, hm2 = hair_cap(b, smoothstep(.35, .60, hq[hw]) * (b['p'][:, 1] > 1.60), hr, HP[2]); hp['uv'] = ph.place(hp['uv'], S, *HP); worn = join([*cl, fp, hp]); ey = eyeballs(b, 16, 7)
    A1, A2 = ph.sheet(S, [(fm, *FP), (bm, *BP)]), ph.sheet(S, [(cloth2, *CP), (sm, *SP), (hm2, *HP)]); im2 = {'eye': np.asarray(Image.fromarray(em).resize((512, 512), Image.LANCZOS))}
    for t, m in (('skin', A1), ('worn', A2)): im2[t] = m['base']; im2[t + '_n'] = m['normal']; im2[t + '_orm'] = m['orm']
    out2 = opt('--phone'); n = write_glb(out2, [dict(name='Body', **sk2, mat='skin', targets=st), dict(name='eyes', **ey, mat='eyes'), dict(name='Kit_hero_one', **worn, mat='jersey.hero_one')], [mat('skin', 'skin', **SKINF0), {'name': 'eyes', 'pbrMetallicRoughness': {'baseColorTexture': '@eye', 'roughnessFactor': .3, 'metallicFactor': 0}}, mat('jersey.hero_one', 'worn', doubleSided=True)], im2, b['rig'], extras={'athlete': 'hero_one'}, quality={k: 100 for k in im2}); say('wrote', out2, 'tris', n, len(sk2['idx']), [len(c['idx']) for c in cl], len(fp['idx']), len(hp['idx']), len(ey['idx']))
