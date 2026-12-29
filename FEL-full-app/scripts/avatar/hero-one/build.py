# build.py: one finished character from one spec, start to finish, no hand steps. cast.sh runs it for a whole character (desktop, phone,
# far copies, checks).
#   <blender python> -P build.py --who specs/hero_one.json --data <folder with the unpacked CC0 packs> --work <scratch> --out <file.glb> [--phone <file.glb>] [--quick]
# The game draws every body mirrored left to right (glTF's hand against the engine's), so the lettering is painted reversed; --unmirrored
# paints it to read right in the file itself.
import sys, os, time, pickle, hashlib; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from body import *; from skinfit import *; from skin_maps import *; from head import *; from shoes import *; from locks import *; from faces import *; from hands import fuller; from weights import soft_shoulders; import phone as ph; import chart
A = sys.argv[1:]; opt = lambda k, d=None: A[A.index(k) + 1] if k in A else d
APP = os.path.abspath(os.path.join(HERE, '../../..')); DATA, WORK, OUT = opt('--data'), opt('--work'), opt('--out'); MIRROR = '--unmirrored' not in A; t0 = time.time()
who = json.load(open(opt('--who') if os.path.exists(opt('--who')) else os.path.join(HERE, opt('--who')))); ID = who['id']; WORK = f'{WORK}/{ID}'; os.makedirs(WORK, exist_ok=True); SZ = int(opt('--size', 1024 if '--quick' in A else 2048))
def say(*a): print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)
SRC = lambda *fs: ''.join(open(os.path.join(HERE, f)).read() for f in fs)
def cached(name, fn, *scripts, on=(), by=()):
    """Kept between runs, by what it was made from: the scripts named, this spec's sections in `on`, the meshes in `by`, and the picture size."""
    h = hashlib.sha256((SRC('hlib.py', *scripts) + json.dumps([who.get(k) for k in on], sort_keys=True) + str((SZ, MIRROR))).encode() + b''.join(np.ascontiguousarray(x).round(6).tobytes() for x in by)).hexdigest()[:12]; f = f'{WORK}/{name}-{h}.pkl'
    if os.path.exists(f): return pickle.load(open(f, 'rb'))
    v = fn(); [os.remove(f'{WORK}/{o}') for o in os.listdir(WORK) if o.startswith(name + '-') and o.endswith('.pkl')]; pickle.dump(v, open(f, 'wb')); return v
SHAPE = ('sex', 'race', 'body', 'face', 'kit', *[k for k in ('sculpt', 'cheek') if who.get(k)]); CLOTH = ('body.py', 'weights.py', 'cloth.py', 'garments.py')
import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector

# ── the person ──
def person(): b = build_body(APP, DATA + '/mpfb/data', who); b['W'] = soft_shoulders(b, os.path.join(HERE, 'poses.json')); del b['base']; return b
b = cached('body', person, 'body.py', 'weights.py', on=SHAPE); b = fuller(b); np.savez_compressed(f'{WORK}/body.npz', p=b['p'], W=b['W'], idx=b['idx'], sex='female' if who.get('sex') in ('woman', 'female') else 'male'); b['base'] = Base(DATA + '/mpfb/data'); FIELD = f'{WORK}/field-{hashlib.sha256((SRC("cloth.py", "garments.py", "body.py", "weights.py") + json.dumps([who.get(k) for k in SHAPE])).encode()).hexdigest()[:12]}.npz'; d = Dress(b, FIELD); say('body')
C, weld = b['c'], b['weld']; UP = np.array([0, 1., 0]); comp = components(b['idx'], len(b['uv'])); headc = comp[np.argmax(np.where(b['W'][:, B['Head']] > .9, b['p'][:, 1], 0))]; linc = [i for i in np.unique(comp[b['idx'][:, 0]]) if i != headc and C[comp == i][:, 1].min() > 1.49 and b['W'][comp == i][:, B['Head']].mean() > .5]; pocket = np.isin(comp, linc).astype(float); isf = np.isin(comp[b['idx'][:, 0]], [headc, *linc])      # the head, and the linings behind its lips and lids, which must go where they go

# ── the clothes: cut, sewn, draped, then laid on the skin that ships ──
CLOTHES = opt('--clothes') if who.get('role') == 'opponent' else None      # an opponent wears his own roster clothes, made by the tailor (rival_cloth.py); without the folder, the plain kit
if CLOTHES:
    from rival_cloth import rival_clothes, hung
    TOPS, WORN = cached('worn', lambda: rival_clothes(d, who, CLOTHES, SZ), 'rival_cloth.py', on=SHAPE); J, H = hung(d, WORN['desk'][0][0], TOPS), hung(d, WORN['desk'][1][0], 'shorts'); say('worn', TOPS, [[len(m['F']) for m, _ in v] for v in WORN.values()])
else: J, H = cached('drape', lambda: (lambda h: (jersey(d, h), h))(shorts(d)), *CLOTH, on=SHAPE)
sk = Skin(b); [os.remove(f'{WORK}/{o}') for o in os.listdir(WORK) if o.startswith('field-') and f'{WORK}/{o}' != FIELD and not os.path.islink(f'{WORK}/{o}')]; say('drape'); J['over'] = H      # one 48 MB cloth field a body is enough
legs = lambda W: W[:, B['LeftUpLeg']] + W[:, B['LeftLeg']] - W[:, B['RightUpLeg']] - W[:, B['RightLeg']]
def down(S, depth):      # the fold goes straight down into the skin that ships, so where the two meet is as even as the edge
    def f(P, N, W): r = [S.find_nearest(Vector(p.tolist())) for p in P]; return np.array([np.array(q[0]) - np.array(q[1]) * depth for q in r]), sk.on(P, 0)[1]      # and moves with that skin, or its lower edge comes up through it in teeth when the arm hangs
    return f
def into_cloth(m, tag):
    """For every point of an edge (np.unique order, as turn_in hands them over): the way from the edge down into the garment, evened out along it."""
    v = np.unique(loops_of(m, tag)); X = m['P'][v]; d = cKDTree(X).query(m['P'])[0]; far = m['P'][(d > .007) & (d < .024)]; G = far[cKDTree(far).query(X, k=6)[1]].mean(1) - X
    G /= np.linalg.norm(G, axis=1, keepdims=True); k = np.exp(-(np.linalg.norm(X[:, None] - X[None], axis=2) / .016) ** 2); G = k @ G; return G / np.linalg.norm(G, axis=1, keepdims=True)
def behind(m):
    """→ f(X, off): the points `off` behind the cloth nearest to X, each held to its own triangle, so what is folded in there stays there however the cloth moves."""
    t = BVHTree.FromPolygons(m['P'].tolist(), m['F'].tolist()); A, B_, C_, WA, WB, WC = (m[k][m['F'][:, i]].copy() for k in ('P', 'W') for i in range(3)); N_ = vnormals(m['P'], m['F'], m['w'])[m['F']]
    def f(X, off):
        r = [t.find_nearest(Vector(x.tolist())) for x in X]; q = np.array([tuple(a[0]) for a in r]); k = np.array([a[2] for a in r]); u, v, w = B_[k] - A[k], C_[k] - A[k], q - A[k]; uu, uv_, vv, wu, wv = ((a * c).sum(1) for a, c in ((u, u), (u, v), (v, v), (w, u), (w, v))); de = uu * vv - uv_ ** 2 + 1e-18; y, z = (vv * wu - uv_ * wv) / de, (uu * wv - uv_ * wu) / de
        b = np.clip(np.stack([1 - y - z, y, z], 1), 0, 1); b /= b.sum(1, keepdims=True); n = np.einsum('nk,nkd->nd', b, N_[k]); n /= np.linalg.norm(n, axis=1, keepdims=True); return q - n * off, WA[k] * b[:, :1] + WB[k] * b[:, 1:2] + WC[k] * b[:, 2:]
    return f
def cap(P, N, W): p, w = sk.on(P + UP * .034, .002, legs(W)); return p, W * .5 + w * .5
def tailor(S, hj, hs, lift_, ij=4, is_=5, like=None):
    """Both garments as game meshes: (spacing, edge spacing), their edges bound to the skin S and turned in."""
    ms = game_mesh(d, H, *hs, is_); mj = game_mesh(d, J, *hj, ij); mj['nf'] = len(mj['F']); ms['nf'] = len(ms['F'])
    if like: mj = follow(mj, like)
    mj = turn_in(lay_edge(mj, 'neck', S, lift_), 'neck', [lambda P, N, W: (P - N * .0013, W), down(S, .015)], (.0012, .0056))
    mj = lay_edge(mj, 'arm', S, lift_); G = into_cloth(mj, 'arm'); hid = behind(mj); fold = lambda P, N, W: (P + G * .013 - N * .0028, hid(P + G * .013, 0)[1])      # an armhole folds back down inside the shirt first, and meets the skin out of sight below its lip: bridged straight across, it ran level with the skin under the arm and showed as a ragged dark edge
    mj = turn_in(mj, 'arm', [lambda P, N, W: (P - N * .0013, W), fold, lambda P, N, W: down(S, .012)(*fold(P, N, W)[:1], N, W)], (.0012, .0016, .0020))
    mj = turn_in(mj, 'hem', [lambda P, N, W: (P - N * .0030 + UP * .0025, W)], (.004,)); ms = turn_in(ms, 'hem', [lambda P, N, W: (P - N * .003, W), lambda P, N, W: (P - N * .004 + UP * .030, W), cap], (.002, .012, .014)); ms = turn_in(ms, 'waist', [lambda P, N, W: (P - N * .0075 - UP * .001, W)], (.003,)); return mj, ms
wide = .0127; as_hung = dict(J), dict(H)
while not CLOTHES:      # a loose shirt on a broad back has more cloth: it is cut a little coarser until it is inside the bar's 8,000 triangles, edges and all
    J.clear(); J.update(as_hung[0]); H.clear(); H.update(as_hung[1])      # cutting eases the hung cloth a little: every try starts from it as it hung, or the second is another shirt
    mj, ms = tailor(BVHTree.FromPolygons(b['p'].tolist(), b['idx'].tolist()), (wide, .0095), (.0152, .0125), .0030)
    if len(mj['F']) <= 7950: break
    wide *= 1.02
if not CLOTHES: print('jersey', len(mj['F']), 'triangles at', round(wide * 1000, 2), 'mm')

# ── the skin that is left ──
cov = covered(d, [J, H], b); arm_ = sum(b['W'][:, B[s_ + 'Arm']] + b['W'][:, B[s_ + 'ForeArm']] for s_ in ('Left', 'Right'));
if CLOTHES: cov = np.where(arm_ > .5 if TOPS == 'jersey' else b['W'][:, B['LeftForeArm']] + b['W'][:, B['RightForeArm']] > .3, 0, cov)      # a bare arm that hangs beside a loose shirt is not under it
bare = ~(cov[b['idx']] > (.034 + (.045 * smoothstep(.10, .45, arm_)[b['idx']] if CLOTHES else 0))).all(1);      # one looks a hand's width up a loose sleeve: the arm is there
feet = C[:, 1] < SOCK_TOP - .012; bare &= ~feet[b['idx']].all(1)
N0 = vnormals(b['p'], b['idx'], weld); cw = np.zeros(weld.max() + 1); cw[weld] = cov; cw = np.minimum(cw, smooth(cw, adjacency(weld[b['idx']], len(cw)), 3, .6))[weld]; sink = np.zeros(weld.max() + 1); sink[weld] = smoothstep(.009, .024, cw) * (C[:, 1] > 1.0); sink = smooth(sink, adjacency(weld[b['idx']], len(sink)), 5, .6)[weld]; P = b['p'] - N0 * ((.012 if CLOTHES else .008) * sink)[:, None]
if CLOTHES: low_ = np.zeros(weld.max() + 1); low_[weld] = smoothstep(.002, .014, cw) * (C[:, 1] <= 1.0) * (C[:, 1] > .40); P = P - N0 * (.012 * smooth(low_, adjacency(weld[b['idx']], len(low_)), 2, .5)[weld])[:, None]      # he never changes his clothes: the thigh gives way inside the leg of the shorts, so a stride does not bring it out
if CLOTHES: from rival_cloth import give_way; P, still = cached('giveway', lambda: give_way(P, b['W'], b['idx'], weld, cov, [m for v in WORN.values() for m, _ in v]), 'rival_cloth.py', on=SHAPE, by=(P,)); bare &= ~still[b['idx']].all(1)
if CLOTHES: from fold import in_a_fold; f_ = np.flatnonzero(bare); bare[f_[cached('infold', lambda: in_a_fold(P, b['W'], b['idx'][f_], [WORN['desk'][0][0], WORN['phone'][0][0]]), 'fold.py', 'rival_cloth.py', on=SHAPE, by=(P, bare.astype(float)))]] = False
# above: under the cloth it slopes down, but not at the edge itself: there the turned-in edge must meet skin that is still up, or the fold shows as a ragged dark band
tm = lambda n, lo, hi: target_mask(b, n, lo, hi)
masks = {'lips': tm(['mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-upperlip-volume-incr'], .22, .55), 'nose': tm(['nose/nose-volume-incr', 'nose/nose-point-width-incr'], .2, .8), 'eyes': tm(['eyes/l-eye-height2-incr', 'eyes/r-eye-height2-incr'], .1, .6), 'cheek': tm(['cheek/l-cheek-volume-incr', 'cheek/r-cheek-volume-incr'], .2, .9), 'ears': tm(['ears/l-ear-scale-incr', 'ears/r-ear-scale-incr'], .42, .72)}
S0 = skin(b['p'], b['W'], d.M); Ns = vnormals(S0, b['idx'], weld); V = np.r_[d.S, J['P'], H['P']]; FF = np.r_[d.F, J['Fw'] + len(d.S), H['Fw'] + len(d.S) + len(J['P'])]
def all_ao():
    ao = {g['name']: smooth(ray_ao(g['P'], vnormals(g['P'], g['Fw']), (V, FF), 40), adjacency(g['Fw'], len(g['P'])), 2) for g in (J, H)}; u, i = np.unique(weld, return_index=True); a = np.zeros(weld.max() + 1); a[u] = ray_ao(S0[i], Ns[i], (np.r_[S0, J['P'], H['P']], np.r_[b['idx'], J['Fw'] + len(S0), H['Fw'] + len(S0) + len(J['P'])]), 64); ao['skin'] = a[weld]; return ao
ao = cached('ao', all_ao, *CLOTH, 'cloth_maps.py', on=SHAPE, by=(J['P'], H['P']) if CLOTHES else ()); say('ao')

# ── hair, shoes, cloth maps ──
locked = who['hair']['style'] == 'locs'; braided = who['hair']['style'] in ('braids', 'locs'); SKN = ('skin_maps.py', 'body.py', 'hands.py'); HON = (*SHAPE, 'hair', 'beard'); EXTRA = ['locs.py'] * locked
LEAN = who.get('role') in ('opponent', 'himself')      # nobody dresses an opponent, or the owner's own body, or shapes their face: no builder shapes, no skin kept under the clothes, no clean-face pictures
NOHAIR = who['hair']['style'] == 'none'      # a body that is given its hair in the game (lib/babylon/creator/hair): no hair part, and a face with no crop or beard painted on it
if NOHAIR: who = {**who, 'beard': None}
NONE = lambda: (dict(p=np.zeros((0, 3)), n=np.zeros((0, 3)), uv=np.zeros((0, 2)), idx=np.zeros((0, 3), int), W=np.zeros((0, 22))), np.zeros((8, 8, 4), np.uint8), np.full((8, 8, 3), [128, 128, 255], np.uint8))
def hair_of(desk):
    if NOHAIR: return NONE()
    if locked: from locs import locs; return locs(b, who, desk)
    if not braided: return coils(b, who) if desk else coils(b, who, layers=4, split=0, strips=0, tile=288, size=.0050, low=.40, high=.72)
    return braids(b, who) if desk else braids(b, who, sides=4, step=.0125, hang=14, fuzz=False, tex=576)
def facing(m):      # every triangle turned the way its own normals point. Her braids were made inside out (90 % of them), so a renderer that trusts the order lit their backs
    I = m['idx']; x = np.cross(m['p'][I[:, 1]] - m['p'][I[:, 0]], m['p'][I[:, 2]] - m['p'][I[:, 0]]); bad = (x * m['n'][I].sum(1)).sum(1) < 0; m = dict(m); m['idx'] = np.where(bad[:, None], I[:, ::-1], I); say('hair turned to face out', int(bad.sum()), 'of', len(I)); return m
hr, hair_im, hair_n = cached('hair', lambda: hair_of(True), *SKN, 'locks.py', *EXTRA, on=HON); hr = facing(hr) if len(hr['idx']) else hr; rows = (lambda R: [cKDTree(np.concatenate([resample(R[i][:, :3], 90, R[i][:, :3])[0] for i in np.argsort(who['hair']['braids']['from'])[k::2]])) for k in (0, 1)])(rows_of(b, who)[0]) if braided and not locked else None; say('hair', len(hr['idx']))
fw = footwear(b, sk, .82)
if CLOTHES: from types import SimpleNamespace; at = SimpleNamespace(print={}); (mj, topmap), (ms, legmap) = WORN['desk']
else: at, cloth = cached('clothmap', lambda: bake((J, H), (mj, ms), SZ, MIRROR, ao, who), *CLOTH, 'skinfit.py', 'cloth_maps.py', on=SHAPE, by=(mj['P'], ms['P'])); mj['uv'], ms['uv'] = mesh_uv(at, J, mj), mesh_uv(at, H, ms); say('cloth maps')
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
masks['pocket'] = pocket; mx = np.abs(C[:, 0]); masks['corner'] = .5 * smoothstep(.008, .013, mx) * smoothstep(.030, .026, mx) * smoothstep(1.5310, 1.5338, C[:, 1]) * smoothstep(1.5402, 1.5382, C[:, 1]) * (C[:, 2] > .13)      # the lower lip's inner edge out to the corners, where `lips` has faded out
N0 = quiet(N0, 0 * pocket, pocket); pk = Pack(APP, b); b['targets0'] = sculpted(b); b['targets'] = {**b['targets0'], **{k: pk.body(k) for k in DESK}}; P = P + OPEN * (b['targets']['eyeWideLeft'] + b['targets']['eyeWideRight']); b['targets'] = rest_eyes(b['targets']); P = P + sum(w * b['targets'][k] for k, w in who.get('rest', {}).items()); tn = list(b['targets'])
long_ = lambda F, P, m: np.max([np.linalg.norm(P[F[:, i]] - P[F[:, (i + 1) % 3]], axis=1) for i in range(3)], 0) > m
hv = comp == headc; lo, hi = b['uv'][hv].min(0), b['uv'][hv].max(0); fuv = (b['uv'] - lo) / (hi - lo) * (1 - 12 / 2048) + 6 / 2048
def spare(F, uv, n=128):
    """The largest empty square on the head's sheet: the linings' own small places go there."""
    from scipy.ndimage import distance_transform_cdt; t = np.pad(raster(uv, F, n, n)[0] >= 0, 1, constant_values=True); d = distance_transform_cdt(~t, 'chessboard'); y, x = np.unravel_index(d.argmax(), d.shape); r = d.max() - 1.5; return np.array([(x - 1 + .5 - r) / n, (y - 1 + .5 - r) / n]), 2 * r / n
at_sp, sp_w = spare(b['idx'][isf & ~(pocket[b['idx'][:, 0]] > .5)], fuv)
for j, i in enumerate(linc): q = b['uv'][comp == i]; g2 = sp_w / 2; fuv[comp == i] = at_sp + [(j % 2) * g2, (j // 2) * g2] + (q - q.min(0)) / np.ptp(q, 0).max() * g2 * .86 + g2 * .07
SPLIT = who.get('split', [.0085, 9.])      # the longest edge left on the face, and on the skull under the hair (9: left as it is), on the computer file
def on_join(F):
    """The faces that lie along the line where the head meets the neck. Head and neck are two pieces there: one more point on one of them alone, even on the straight line between two others, drew a row of pale dots under the jaw."""
    k = lambda F: (lambda e: e[..., 0].astype(np.int64) * (weld.max() + 1) + e[..., 1])(np.sort(np.stack([weld[F][:, [0, 1]], weld[F][:, [1, 2]], weld[F][:, [2, 0]]], 1), 2)); return np.isin(k(F), np.intersect1d(k(b['idx'][isf]), k(b['idx'][~isf]))).any(1)
Ff = b['idx'][bare & isf]; fine = np.maximum.reduce([masks['lips'], masks['nose'], masks['eyes']]); under = hair_edge(C, who) > .012; mk = ((fine[Ff] > .25).all(1) | (long_(Ff, P, SPLIT[0]) & ~under[Ff].all(1) | long_(Ff, P, SPLIT[1]) & under[Ff].all(1))) & (pocket[Ff].max(1) < .5); mk &= ~on_join(Ff); at_ = [N0, b['uv'], b['W'], C, ao['skin'][:, None], *[masks[k][:, None] for k in masks], *[b['targets'][k] for k in tn], fuv]
Pf, Ff, at_ = refine(P, Ff, N0, at_, mk); Ff, u, Pf, *at_ = compact(Ff, Pf, *at_); Nf, uf, Wf, Cf, aof = at_[:5]; mf = dict(zip(masks, at_[5:5 + len(masks)])); tf = dict(zip(tn, at_[5 + len(masks):])); uvf = at_[-1]; Nf /= np.linalg.norm(Nf, axis=1, keepdims=True)
def rim_kept(Pn, Fn, Nn): Nv = vnormals(Pn, Fn, weld_ids(Pn)); e = np.unique(np.concatenate(boundary_loop(Fn))); k = np.zeros(len(Pn), bool); k[e] = True; return np.where(k[:, None], Nn, Nv)
Nf = quiet(rim_kept(Pf, Ff, Nf), np.maximum(mf['lips'], mf['corner']), mf['pocket'])
def from_cut(P, F, reach=.034):
    """0 where the head is cut from the neck, 1 a few centimetres above it: a shade painted on the head alone must be gone at the join."""
    w = np.unique(P.round(6), axis=0, return_inverse=True)[1].ravel(); G = np.sort(np.concatenate([w[F][:, [0, 1]], w[F][:, [1, 2]], w[F][:, [2, 0]]]), 1); e, n = np.unique(G, axis=0, return_counts=True); edge = np.isin(w, e[n == 1].ravel()) & ((P[:, 2] < .06) | (P[:, 1] < 1.50))
    return smoothstep(.002, reach, cKDTree(P[edge]).query(P)[0]) if edge.any() else np.ones(len(P))
if locked:
    from locs import roots; L_ = who['hair']['locs']; grid = cKDTree(roots(b, who, L_.get('gap', .0150))[0]); side = smoothstep(.040, .066, np.abs(Cf[:, 0])); thick = cKDTree(hr['p'][::3]).query_ball_point(Pf + Nf * .020, .034, return_length=True) * 1.; thick /= max(np.percentile(thick[side > .5], 70), 1); mf['under_hair'] = (smoothstep(0, 1.1, thick) * side * from_cut(Pf, Ff))[:, None]; print('under the locs', np.percentile(thick, [50, 80, 95]))      # one soft shade, never a stripe under each loc
else: grid = None
if who['skin'].get('side'): mf['side'] = (smoothstep(.034, .062, np.abs(Cf[:, 0])) * from_cut(Pf, Ff))[:, None]
fm = cached('facemap', lambda: bake_skin(SZ, Pf, Nf, Ff, uvf, uf, src, mf, aof, Cf, who, b, face=True, brows=(*brow[:3], bimg), rows=rows, scalp=not NOHAIR, parts=grid), *SKN, on=(*HON, 'skin', *[k for k in who if k.startswith('brow')]), by=(Pf, uvf, *([mf['under_hair']] if locked else []))); say('face maps: head', len(Ff))
# the same face without the painted crop and beard, for another cut, no hair, or a clean jaw: three pictures beside the file, fetched only when wanted
clean = {} if LEAN else cached('faceclean', lambda: bake_skin(SZ, Pf, Nf, Ff, uvf, uf, src, {k: v for k, v in mf.items() if k != 'under_hair'}, aof, Cf, {**who, 'beard': None}, b, face=True, brows=(*brow[:3], bimg), scalp=False), *SKN, on=(*HON, 'skin', *[k for k in who if k.startswith('brow')]), by=(Pf, uvf)); say('face maps without stubble')
# ── the body, on the chart every finished body shares (chart.py): its bare parts divided again where a limb's outline would show corners ──
cf, cuv = chart.read(b); Fs, uvb, from_ = chart.split(b['idx'][cf], cuv); see = bare[cf]; hid = (cov[b['idx']] > .004).any(1)[cf] | feet[b['idx']].any(1)[cf]; hand = np.minimum(1, sum(b['W'][:, B[x]] for x in ('LeftHand', 'RightHand')))
def plain_body():
    """The skin the clothes hide, at its full height: plain, and its chest smoothed like a shop figure's. It ships as Body_under, never drawn in play."""
    Q = b['p'].copy(); G = weld[b['idx']]; n = weld.max() + 1; A = adjacency(G, n); q = np.zeros((n, 3)); q[weld] = Q; c = np.zeros((n, 3)); c[weld] = C; cv = np.zeros(n); cv[weld] = cov; k = smoothstep(.02, .05, cv) * smoothstep(1.10, 1.14, c[:, 1]) * smoothstep(1.36, 1.32, c[:, 1]) * smoothstep(.02, .06, c[:, 2])
    k = np.maximum(k, smoothstep(.02, .05, cv) * smoothstep(.98, .95, c[:, 1]) * smoothstep(.78, .82, c[:, 1]) * smoothstep(.085, .06, np.abs(c[:, 0])))[:, None]; s = np.stack([smooth(q[:, j], A, 14, .6) for j in range(3)], 1); return (q * (1 - k) + s * k)[weld]
Pu = plain_body(); Nu = vnormals(Pu, b['idx'], weld); own = cached('aobare', lambda: (lambda u, i, v: ray_ao(S0[i], Ns[i], (S0, b['idx']), 48)[v.ravel()])(*np.unique(weld, return_index=True, return_inverse=True)), 'cloth.py', 'cloth_maps.py', on=SHAPE); t_ = smoothstep(0, .03, cov); aou = ao['skin'] * (1 - t_) + own * t_
tb = [k for k in NAMED if np.linalg.norm(b['targets0'][k][from_[np.unique(Fs[see])]], axis=1).max() > 3e-4]      # the shapes that reach the neck
mk = (long_(Fs, P[from_], who.get('body_split', .0135)) & (hand[from_][Fs].max(1) < .5))[see] & ~on_join(from_[Fs[see]]); Pb, Fb2, ab = refine(P[from_], Fs[see], N0[from_], [N0[from_], uvb, b['W'][from_], C[from_], aou[from_][:, None], b['uv'][from_], t_[from_][:, None], *[b['targets0'][k][from_] for k in tb]], mk); Fb2, _, Pb, *ab = compact(Fb2, Pb, *ab); Nb, ub, Wb, Cb, aob, ob, pb = ab[:7]; tbody = dict(zip(tb, ab[7:]))
Nb = Nb / np.linalg.norm(Nb, axis=1, keepdims=True); Nb = rim_kept(Pb, Fb2, Nb)
Fu, _, Pun, Nun, uu, Wu, Cu, au, ou, pu = compact(Fs[hid], Pu[from_], Nu[from_], uvb, b['W'][from_], C[from_], aou[from_][:, None], b['uv'][from_], t_[from_][:, None]); under = dict(p=Pun, n=Nun, uv=uu, idx=Fu, W=Wu); fork = lambda p, a=.17, z=.09: smoothstep(a, z, np.linalg.norm(p - [0, .85, 0], axis=1))      # kept fine where the legs meet: one long edge from leg to leg tears when they part
under, _ = ph.decimate(under, min(1, 3000 / len(Fu)), fork(Pun)); J2 = lambda x, y: np.r_[x, y]
bm = cached('bodymap', lambda: bake_skin(SZ, J2(Pun, Pb), J2(Nun, Nb), J2(Fu, Fb2 + len(Pun)), J2(uu, ub), J2(ou, ob), src, {'plain': J2(pu, pb)}, J2(au, aob), J2(Cu, Cb), who, b), *SKN, 'chart.py', on=(*HON, 'skin'), by=(Pb, ub, Pun)); say('body maps: body', len(Fb2), 'under the clothes', len(Fu), 'neck shapes', tb)

# ── eyes, lashes, the mouth's inside ──
eyes = eyeballs(b); em = eye_map(1024 if SZ > 1024 else 512, who.get('iris'), who.get('eye_white', 1.)); (lash, lasht), (mouth, moutht) = pk.part('lashes', DESK), pk.part('mouth', DESK); lash['p'] = lash['p'] + OPEN * sum(lasht[k] for k in ('eyeWideLeft', 'eyeWideRight') if k in lasht); lasht = rest_eyes(lasht); mouth['p'] = mouth['p'] + np.array([0, 0, -.0035]); pub = APP + '/public/models/players/face-cc0/'; tim = np.asarray(Image.open(pub + 'teeth.webp').convert('RGB'), float) / 255; tt, tb = raster(mouth['uv'], mouth['idx'], tim.shape[1], tim.shape[0]); tm_ = tt >= 0; dim = np.ones(tm_.shape); dim[tm_] = 1 - .94 * smoothstep(.011, .018, np.abs(lerp(mouth['p'], mouth['idx'], tt, tb)[tm_][:, 0])); tim = (srgb(linear(tim) * dilate(dim[..., None], tm_)) * 255 + .5).astype(np.uint8)      # dark toward the corners, as a mouth is: there the teeth showed through closed lips as a white sliver
(lash, lasht), lim = lid_shade(b, Pf, Ff[mf['pocket'][:, 0][Ff].max(1) < .5], tf, lash, lasht, Image.open(pub + 'lashes.webp').convert('RGBA'), C, Cf)

# ── the hair goes with the head's shape ──
riding = lambda h: ride(h['p'], b['p'], b['idx'][isf], {k: b['targets0'][k] for k in NAMED}); hairt = {} if NOHAIR else riding(hr); say('shapes on the hair', {k: round(float(np.linalg.norm(v, axis=1).max() * 1000), 1) for k, v in hairt.items()})

# ── written down ──
def worn_part(m, shorts, uv=None):
    """One garment as it is written. The shorts' band is always under the jersey and came through it when he bent: it is left out."""
    if CLOTHES: F2, _, p, n, u, W = compact(m['F'], m['P'], m['N'], m['uv'] if uv is None else uv, m['W']); return dict(p=p, n=n, uv=u, idx=F2, W=W)      # (the tailor's own normals: those of the garment as it is worn)
    F = m['F']; n = vnormals(m['P'], F, m['w']); F = F[~(m['P'][F][..., 1] > TAIL + .045).all(1)] if shorts else F; F2, _, p, n, u, W = compact(F, m['P'], n, m['uv'] if uv is None else uv, m['W']); return dict(p=p, n=n, uv=u, idx=F2, W=W)
SKINF0 = {'extensions': {'KHR_materials_specular': {'specularFactor': .65}}}      # skin reflects less than plastic (F0 .026)
CLOTHF0 = {'extensions': {'KHR_materials_specular': {'specularFactor': .16}}}      # knit cloth: at a grazing sun the eyelets flashed as white dots
mat = lambda n, t, **k: {'name': n, 'pbrMetallicRoughness': {'baseColorTexture': f'@{t}', 'metallicRoughnessTexture': f'@{t}_orm', 'roughnessFactor': 1, 'metallicFactor': 0}, 'normalTexture': f'@{t}_n', 'occlusionTexture': f'@{t}_orm', **k}
rnd = lambda v: [round(float(x), 4) for x in v]; mean = lambda im: rnd(linear(im[..., :3].reshape(-1, 3)[::7].astype(float) / 255).mean(0)); keys = kit_keys(who); HAIR = 'hair.' + who['hair']['style']
def dress_note(what, scale=None):      # what lane hero-closet needs to colour a file by name (heroOneDress.ts reads extras.felDress). `sat`: which of the three painted colours is the saturated one there: the jersey itself (main) on the kit, the flash (trim) on the shoes
    return {'extras': {'felDress': {k: v for k, v in what.items() if k != 'print' or v}}}      # a shirt with no place for a number says nothing about one: an empty note turned every opponent away at the spawn
prn = lambda f=lambda r: r: {k: rnd(f(v)) for k, v in at.print.items()}
flat = lambda n, t, r, **k: {'name': n, 'pbrMetallicRoughness': {'baseColorTexture': f'@{t}', 'roughnessFactor': r, 'metallicFactor': 0}, **k}
hair_mat = {**flat(HAIR, 'hair', .85 if not braided else .62, alphaMode='MASK', alphaCutoff=.42, doubleSided=True), 'extensions': {'KHR_materials_specular': {'specularFactor': .16 if braided else .10}}, 'normalTexture': '@hair_n', **dress_note({'hair': rnd(who['hair']['ink'])})}
skin_note = dress_note({'skin': rnd(who['skin']['tone'])}); CLEAN = {'base': '.clean.webp', 'normal': '.clean_n.webp', 'orm': '.clean_orm.webp'}; face_note = lambda rect: dress_note({'skin': rnd(who['skin']['tone']), **({'face': {'rect': rect}} if LEAN and NOHAIR else {} if LEAN else {'clean': {**{k: ID + v for k, v in CLEAN.items()}, 'rect': rect}})})      # `clean`: the face without painted stubble; `rect`: where it goes on this file's sheet (null = the whole of it); `face`: the same place for a body without those pictures, so the game can paint a hairline and a beard's bed there
for k, v in ({} if LEAN else CLEAN).items(): Image.fromarray(clean[k]).save(os.path.join(os.path.dirname(OUT), ID + v), 'WEBP', quality=88, method=6)
def written(path, prims, mats, images, phone, **k):
    """The last step before a file is written: always the kit's own 22 joints. The finer skeleton is a second file beside it, made from the finished one
    by scripts/avatar/rig/onto.py (cast.sh), so a body and its finer twin are the same skin and cloth."""
    rig = b['rig']
    if LEAN: prims = [{**p, 'targets': {k: v for k, v in (p.get('targets') or {}).items() if k not in NAMED}} for p in prims if p['name'] != 'Body_under']
    if phone and who.get('phone_hood'): prims = [{**p, 'targets': {k: v * (who['phone_hood'] if k == 'eyesHooded' else 1) for k, v in p['targets'].items()}} if p.get('targets') else p for p in prims]      # a coarse lid must not sink into the eye at the slider's end
    prims = [p for p in prims if len(p['idx'])]; used = {p['mat'] for p in prims}; mats = [m for m in mats if m['name'] in used]; images = {t: m for t, m in images.items() if any(f'"@{t}"' in json.dumps(q, default=float) for q in mats)}
    top_ = max(p['p'][:, 1].max() for p in prims if p['name'].startswith('Body')); k['scale'] = round(float((who['height'] + .015) / (top_ + .015)), 4) if who.get('height') else None      # height: an opponent stands as tall as the roster has them: the whole figure, joints and all, as today's bodies do it (15 mm: the soles)
    return write_glb(path, prims, mats, images, rig, extras={'athlete': ID, 'finished': 2, **({'role': who['role']} if LEAN else {}), **({'felRig': b['felRig']} if b.get('felRig') else {})}, **k)
eye_mat = flat('eyes', 'eye', .16, extensions={'KHR_materials_specular': {'specularFactor': .3}}, extras={'felDress': {'iris': rnd(IRIS_MEAN(who.get('iris')))}, 'felEye': {'coat': .14, 'glint': .7}}); lash_mat = flat('hair.brows', 'lash', .7, alphaMode='BLEND', doubleSided=True)
prims = [dict(name='Body_face', p=Pf, n=Nf, uv=uvf, idx=Ff, W=Wf, mat='skin.face', targets=tf), dict(name='Body', p=Pb, n=Nb, uv=ub, idx=Fb2, W=Wb, mat='skin', targets=tbody), dict(name='Body_under', **under, mat='skin'), dict(name='eyes', **eyes, mat='eyes'), dict(name='Hair_lashes', **lash, mat='hair.brows', targets=lasht), dict(name='mouth', **mouth, mat='teeth', targets=moutht),
         dict(name=f'Kit_tops_{ID}', **worn_part(mj, False), mat=f'jersey.{ID}'), dict(name=f'Kit_shorts_{ID}', **worn_part(ms, True), mat=f'shorts.{ID}'), dict(name=f'Kit_shoes_{ID}', **fw, mat=f'shoes.{ID}'), dict(name='Hair_' + who['hair']['style'], **hr, mat=HAIR, targets=hairt)]
SHOE = [{'part': 'shoes', 'rect': [0, 0, 1, .335], 'sat': 'trim'}, {'part': 'soles', 'rect': None}]
mats = [flat('teeth', 'teeth', .6, extensions={'KHR_materials_specular': {'specularFactor': .35}}), mat('skin.face', 'face', **SKINF0, **face_note(None)), mat('skin', 'body', **SKINF0, **skin_note), eye_mat, lash_mat, mat(f'jersey.{ID}', 'top' if CLOTHES else 'cloth', doubleSided=True, **CLOTHF0, **dress_note({'keys': keys, 'zones': [{'part': 'tops', 'rect': None, 'sat': 'main'}], 'print': prn()})), mat(f'shorts.{ID}', 'legs' if CLOTHES else 'cloth', doubleSided=True, **CLOTHF0, **dress_note({'keys': keys, 'zones': [{'part': 'shorts', 'rect': None, 'sat': 'main'}]})), mat(f'shoes.{ID}', 'shoe', **dress_note({'keys': {'main': [.76, .765, .77], 'panel': keys['panel'], 'trim': keys['main']}, 'zones': SHOE})), hair_mat]
def square2(im):      # a map whose sides are powers of two: only such a one has all its smaller copies on every device (his hair was 2040 across, the lashes 320 high)
    if im is None: return None
    a = np.asarray(im); w, h = (2 ** round(np.log2(x)) for x in (a.shape[1], a.shape[0])); return a if (w, h) == (a.shape[1], a.shape[0]) else np.asarray(Image.fromarray(a).resize((w, h), Image.LANCZOS))
images = {'eye': em, 'lash': square2(lim), 'teeth': tim, 'hair': square2(hair_im), 'hair_n': square2(hair_n)}
for t, s in (('face', fm), ('body', bm), *((('top', topmap), ('legs', legmap)) if CLOTHES else (('cloth', cloth),)), ('shoe', sm)): images[t] = s['base']; images[t + '_n'] = s['normal']; images[t + '_orm'] = s['orm']
n = written(OUT, prims, mats, images, False); say('wrote', OUT, 'tris', n, {p['name']: len(p['idx']) for p in prims}, os.path.getsize(OUT) // 1024, 'KB')
def no_specks(im):
    """A hair picture without its loose crumbs: at a phone's size they read as dots on the forehead, not as hairs."""
    from scipy.ndimage import label; l, n = label(im[..., 3] > 100); size = np.bincount(l.ravel()); small = size < .00012 * l.size; small[0] = False; o = im.copy(); o[..., 3][small[l]] = 0; return o
if '--phone' in A:
    # ── the phone's file: the same person, fewer triangles, three materials (skin, eyes, everything worn and the hair), two squares of maps ──
    S = 2048; FP, BP, CP, SP, HP = (0, 0, 1024, 1504), (1024, 0, 1024, 1024), (0, 0, 1472, 1472), (1472, 0, 576, 576), (1472, 576, 576, 576)
    if CLOTHES: TP, LP, SP, HP = (0, 0, 1344, 1344), (1344, 0, 704, 704), (1344, 704, 576, 576), (1984, 1984, 64, 64)      # the top and the shorts each on their own square
    n0 = len(P); al_ = np.r_[np.arange(n0), from_]; uvp = np.r_[ph.place(fuv, S, *FP), ph.place(uvb, S, *BP)]; Fp = np.r_[b['idx'][bare & isf], Fs[see] + n0]; Np = vnormals(P, b['idx'], weld); arms = smoothstep(.13, .16, np.abs(C[:, 0])) * smoothstep(.42, .30, np.abs(C[:, 0])); neck = smoothstep(1.40, 1.44, C[:, 1]) * smoothstep(1.56, 1.50, C[:, 1])
    pn = [*NAMED, *PHONE]; keep = np.maximum(np.maximum(masks['eyes'], masks['lips']), .55 * masks['nose']) + .22 * (comp == headc) - who.get('phone', {}).get('scalp', .30) * (hair_edge(C, who) > .02); pit = smoothstep(.11, .13, np.abs(C[:, 0])) * smoothstep(.215, .195, np.abs(C[:, 0])) * smoothstep(1.26, 1.29, C[:, 1]) * smoothstep(1.41, 1.38, C[:, 1]); keep = np.maximum(keep, .7 * pit); keep = np.maximum(keep, .50 * (comp == headc) * (1 - ear_free(C, (1.35, 1.95))));      # (a ring round the ear stays fine: the fitted hood leaves out every triangle that touches the ear, and drew its cloth over the hole)
    keep = np.clip(np.maximum(keep, np.maximum(.34 * arms, .62 * neck)) - .6 * (hand > .5), 0, 1); full = dict(p=P[al_], n=Np[al_], uv=uvp, idx=Fp, W=b['W'][al_]); rows_p = lambda v: v[al_]
    uk = who.get('phone', {}).get('under', [1000, .30, .10])      # the skin under the clothes: triangles, and how much of it is kept round the torso, out to how far (the paint chart and the hood's neck read their shape off it)
    sk2, st = ph.decimate(full, who.get('phone', {}).get('skin', .64), keep[al_], {**{k: b['targets'][k][al_] for k in pn}, '_lips': np.maximum(masks['lips'], masks['corner'])[al_][:, None] * 1., '_pocket': pocket[al_][:, None]}); un2, _ = ph.decimate({**under, 'uv': ph.place(under['uv'], S, *BP)}, min(1, uk[0] / len(under['idx'])), np.maximum(fork(under['p'], .22, .12), uk[1] * smoothstep(uk[2], uk[2] - .03, np.abs(under['p'][:, 0])) * smoothstep(1.0, 1.08, under['p'][:, 1]))); sk2['n'] = quiet(sk2['n'], np.clip(st.pop('_lips')[:, 0], 0, 1), np.clip(st.pop('_pocket')[:, 0], 0, 1)); say('phone skin', len(sk2['idx']))
    if not CLOTHES: gj, gs = tailor(BVHTree.FromPolygons(sk2['p'].tolist(), sk2['idx'].tolist()), (.0185, .0100), (.0225, .0180), .0048, like=mj)
    if CLOTHES: at2 = at; cl = [worn_part(m, False, ph.place(m['uv'], S, *q)) for (m, _), q in zip(WORN['phone'], (TP, LP))]
    else: at2, cloth2 = cached('clothphone', lambda: bake((J, H), (gj, gs), SZ, MIRROR, ao, who), *CLOTH, 'skinfit.py', 'cloth_maps.py', on=SHAPE, by=(gj['P'], gs['P'])); cl = [worn_part(m, g is H, ph.place(mesh_uv(at2, g, m), S, *CP)) for g, m in zip((J, H), (gj, gs))]; say('phone cloth')      # its own map: folds and stripes painted for its own, coarser cloth
    fp = footwear(b, sk, .5); fp['uv'] = ph.place(fp['uv'], S, *SP); hp, hi2, hn2 = cached('hairphone', lambda: hair_of(False), *SKN, 'locks.py', *EXTRA, on=HON); hp = facing(hp) if len(hp['idx']) else hp; hi2 = no_specks(hi2) if not braided and not NOHAIR else hi2; hp['uv'] = np.c_[hp['uv'][:, 0], hp['uv'][:, 1] % 1.0 if braided else hp['uv'][:, 1]]; hp = {**hp, 'uv': ph.place(hp['uv'], S, *HP)}; worn = join([*cl, fp]); head2 = sk2['idx'][(sk2['p'][sk2['idx']][:, :, 1] > b['p'][b['idx'][isf]][:, 1].min()).all(1)]; hpt = {} if NOHAIR else ride(hp['p'], sk2['p'], head2, {k: st[k] for k in NAMED}); ey = eyeballs(b, 16, 7)
    # the hair shares the clothes' material on a phone, which shines more than hair does: its sheet is rough and a little shaded to make up for it. assumption: by eye against the desktop's
    A1, A2 = ph.sheet(S, [(fm, *FP), (bm, *BP)]), ph.sheet(S, [*([(WORN['phone'][0][1], *TP), (WORN['phone'][1][1], *LP)] if CLOTHES else [(cloth2, *CP)]), (sm, *SP), ({'base': hi2, 'orm': np.full((8, 8, 3), [215, 215, 0], np.uint8), **({'normal': hn2} if hn2 is not None else {})}, *HP)]); al = np.full((S, S), 255, np.uint8); al[HP[1]:HP[1] + HP[3], HP[0]:HP[0] + HP[2]] = np.asarray(Image.fromarray(hi2[..., 3]).resize(HP[2:], Image.LANCZOS)); A2['base'] = np.dstack([A2['base'], al])
    im2 = {'eye': np.asarray(Image.fromarray(em).resize((512, 512), Image.LANCZOS))}
    for t, m in (('skin', A1), ('worn', A2)): im2[t] = m['base']; im2[t + '_n'] = m['normal']; im2[t + '_orm'] = m['orm']
    at.print = at2.print; box = lambda r, z: [(z[0] + r[0] * z[2]) / S, (z[1] + r[1] * z[3]) / S, (z[0] + r[2] * z[2]) / S, (z[1] + r[3] * z[3]) / S]; whole = [0, 0, 1, 1]; jr = cl[0]['uv']; worn_note = dress_note({'keys': keys, 'hair': rnd(who['hair']['ink']), 'zones': [{'part': 'hair', 'rect': rnd(box(whole, HP))}, {'part': 'shoes', 'rect': rnd(box([0, 0, 1, .335], SP)), 'sat': 'trim'}, {'part': 'soles', 'rect': rnd(box([0, .335, 1, 1], SP))}, {'part': 'tops', 'rect': rnd([*jr.min(0), *jr.max(0)]), 'sat': 'main'}, {'part': 'shorts', 'rect': None, 'sat': 'main'}], 'print': prn(lambda r: box(r, CP))})
    out2 = opt('--phone'); n = written(out2, [dict(name='Body', **sk2, mat='skin', targets=st), dict(name='eyes', **ey, mat='eyes'), dict(name=f'Kit_{ID}', **worn, mat=f'jersey.{ID}'), dict(name='Hair_' + who['hair']['style'], **hp, mat=f'jersey.{ID}', targets=hpt), dict(name='Body_under', **un2, mat='skin')], [mat('skin', 'skin', **SKINF0, **face_note(rnd(box(whole, FP)))), eye_mat, mat(f'jersey.{ID}', 'worn', **CLOTHF0, doubleSided=True, alphaMode='MASK', alphaCutoff=.42, **worn_note)], im2, True, quality={k: 100 for k in im2}); say('wrote', out2, 'tris', n, len(sk2['idx']), [len(c['idx']) for c in cl], len(fp['idx']), len(hp['idx']), len(ey['idx']), 'under', len(un2['idx']))
