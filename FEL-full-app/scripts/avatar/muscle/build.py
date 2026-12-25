# build.py: the muscle layer, start to finish, no hand steps (docs/MUSCLE-VIEW.md).
#   <blender python> build.py maps --out public/models/muscle --work <scratch>
#       the shared pictures (colour, relief, which-muscle) and topology.npz, from the reference body and anatomy.py. Once.
#   <blender python> build.py body --who <file.glb | body.npz> --name <id> --out public/models/muscle --work <scratch>
#       one body's muscle layer: <id>.felm (all of it) and <id>.mobile.felm (a quarter of the triangles). The same pictures fit every body made
#       on the kit's base mesh, a man or a woman. A .glb whose skin was cut away under its clothes is completed from the kit body; a body.npz
#       (p, W and sex, at the kit's vertex order) is taken as it is.
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from field import *
import time, pickle
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.abspath(HERE + '/../../..'); A = sys.argv[2:]; opt = lambda k, d=None: A[A.index(k) + 1] if k in A else d
OUT, WORK = opt('--out', APP + '/public/models/muscle'), opt('--work', '/tmp/muscle'); os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True); t0 = time.time()
REF = APP + '/public/models/candidates/fel-kit-male.glb'; say = lambda *a: print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)
H_TOP = .016      # the relief's full scale (m) in the vertex byte
INSET = .0015     # the layer's bare surface lies this far under the skin

def half(P0, F0):
    """The left half of the body between jaw, wrist and ankle, welded: → faces, vertex → a kit vertex, positions."""
    w = weld_ids(P0); n = w.max() + 1; back = np.zeros(n, int); back[w] = np.arange(len(w)); P = P0[back]; F = w[F0]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    c = P[F].mean(1); keep = (c[:, 0] > 0) & (np.abs(P[F][..., 0]).max(1) > 1e-3) & (c[:, 0] < .664) & (c[:, 1] > .085) & (c[:, 1] < 1.508 - .34 * (c[:, 2] - .03)); F = F[keep]; F = F[pieces(F, np.zeros(len(F), int)) == 0]; F, u, P, back = compact(F, P, back); return F, P, back

def pieces(F, part):
    """Faces joined edge to edge within one part → the number of their piece, 0 the biggest."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); _, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); f = np.tile(np.arange(len(F)), 3); o = np.argsort(inv, kind='stable'); i, f = inv[o], f[o]; k = (i[1:] == i[:-1]) & (part[f[1:]] == part[f[:-1]])
    n, l = connected_components(coo_matrix((np.ones(k.sum()), (f[1:][k], f[:-1][k])), shape=(len(F),) * 2), directed=False); c = np.bincount(l); rank = np.empty(n, int); rank[np.argsort(-c, kind='stable')] = np.arange(n); return rank[l]

def unwrap(P, F):
    """Three sheets (trunk and shoulder, arm, leg), laid flat by Blender. → uv per face corner."""
    import bpy, bmesh
    c = P[F].mean(1)      # the leg's sheet starts along the groin and under the seat
    N = vnormals(P, F); part = np.zeros(len(F), int); part[c[:, 1] < np.where(c[:, 2] > .02, .845 + .75 * c[:, 0], .835)] = 2; part[c[:, 0] > .318] = 1
    for _ in range(6):      # no crumbs
        e = {}; [e.setdefault(tuple(sorted((f[k], f[(k + 1) % 3]))), []).append(i) for i, f in enumerate(F.tolist()) for k in range(3)]; vote = np.zeros((len(F), 3)); 
        for q in e.values():
            if len(q) == 2: vote[q[0], part[q[1]]] += 1; vote[q[1], part[q[0]]] += 1
        part = np.where(vote.max(1) >= 2, vote.argmax(1), part)
    l = pieces(F, part); part = np.where(l < 3, part, 0)
    ang = np.mod(np.arctan2(-(c[:, 0] - .088), -(c[:, 2] - .03)) - .55 + np.pi, 2 * np.pi) - np.pi; Nf = N[F].mean(1)
    leg = part == 2; side = np.where(leg, ang > 0, c[:, 2] > np.where(c[:, 0] > .2, -.022, -.012)); cut = np.where(leg, np.abs(ang) < 1.6, (part == 0) | (Nf[:, 0] - Nf[:, 1] > .3))      # the leg opens along the back of its inner side; the arm along its underside; the trunk is a front and a back
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('m'); me.from_pydata(P.tolist(), [], F.tolist()); me.update(); ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True); me.uv_layers.new(name='uv')
    ed = {tuple(sorted(x.vertices)): x for x in me.edges}
    for k, q in e.items():
        if len(q) == 2: a, b = q; ed[k].use_seam = bool(part[a] != part[b] or (side[a] != side[b] and cut[a] and cut[b]))
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', margin=.004) if '--slim' in A else bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.004)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin=.006, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); return uv.reshape(-1, 3, 2), part

def split(F, uv):
    """uv per corner → vertices that own one uv each. → faces, vertex → old vertex, uv."""
    key = np.c_[F.ravel(), np.round(uv.reshape(-1, 2) * 1e6).astype(int)]; u, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return inv.reshape(-1, 3), u[:, 0], uv.reshape(-1, 2)[i]

def shade(r, Q, W):
    """Field → colour (srgb 0..1), relief (m)."""
    ac, al, d = r['across'], r['along'], r['id']; seed = d * 7.31
    n = lambda fa, fl, s: np.clip((noise3(np.stack([ac * fa, al * fl, seed], 1), 1, s) - .5) * 2.6, -1, 1)      # stretched along the fibres; -1..1 (the noise itself is 0..1: read as signed, every muscle came out smooth)
    wob = (noise3(Q, 45, 3) - .5) * .0024; ac = ac + wob
    fb = n(52, 3, 14); f0, f1, f2, f3 = n(120, 5, 10), n(270, 9, 11), n(620, 16, 12), n(1300, 30, 13); fib = .42 * fb + .36 * f0 + .36 * f1 + .30 * f2 + .15 * f3;      # bundles you can see from across the room, and the threads in them
    crack = smoothstep(.05, .55, -(.6 * f1 + .4 * f2 + .25 * f0))
    sep = np.exp(-(np.abs(n(64, 2.4, 15)) / .09) ** 2) * .75 + np.exp(-(np.abs(n(150, 4, 16)) / .08) ** 2) * .4      # the thin dark lines between one bundle and the next
    on = d >= 0; ten = np.clip(r['tendon'], 0, 1); sheet = r['sheet']; white = np.clip(np.maximum(ten * (.86 + .30 * f2), sheet * (.80 + .45 * f1)), 0, 1); sep = np.clip(sep, 0, 1) * (1 - white) * on; belly = r['belly']; c3 = lambda *x: linear(np.array(x))
    mu = c3(.475, .148, .130); lite = c3(.735, .355, .290); deep = c3(.150, .036, .040); cream = c3(.800, .725, .620); fascia = c3(.470, .340, .290)
    hue = np.random.RandomState(5).rand(len(MUSCLES) + 1)[d]; big = fbm(Q, 9, 21, 3)
    k = np.clip(.50 + .72 * fib + .32 * (belly - .5) + .25 * big + .22 * (hue - .5), 0, 1)[:, None]; col = mu * (1 - k) + lite * k; col = col * (1 - .42 * crack[:, None]) + deep * .42 * crack[:, None]; col = col * (1 - .36 * sep[:, None])
    cw = cream * (1 + .30 * f2[:, None] + .16 * f3[:, None] + .12 * f1[:, None]) * (1 - .18 * np.clip(big, 0, 1))[:, None]; col = col * (1 - white[:, None]) + cw * white[:, None]
    bare = fascia * (1 + .35 * fbm(Q, 60, 22, 4) + .25 * big)[:, None]; shin = (smoothstep(.45, .40, Q[:, 1]) * smoothstep(.10, .16, Q[:, 1]))[:, None]; bare = bare * (1 - .5 * shin) + cream * .80 * .5 * shin; so = np.where(on, r['solid'], 0)[:, None]; col = col * so + bare * (1 - so)
    g = r['gap']; groove = 1 - .82 * np.exp(-(g / .0017) ** 1.3) - .18 * np.exp(-(g / .007)); fall = 1 - .42 * np.exp(-(g / .0085) ** 1.4); col = col * (fall * (.18 + .82 * groove))[:, None] + deep * .30 * (1 - groove[:, None])      # a muscle turns away at its sides, not only in the gap
    h = r['h'] + np.where(on, (1 - .7 * white) * (.00075 * fib + .00016 * f3) + white * .00014 * f2 - .0005 * sep, .00025 * fbm(Q, 120, 23, 3)) - .0012 * np.exp(-(g / .0014) ** 1.2)
    return srgb(col), h, groove

def maps():
    d = Glb(REF).prim('Body'); F, P, back = half(d['p'], d['idx']); uvc, part = unwrap(P, F); SF, sv, uv = split(F, uvc); say('sheets', [int((part == i).sum()) for i in range(3)], 'verts', len(P), '->', len(sv))
    # the reference surface, split fine and rounded: what the pictures are painted on
    Pf, Ff, UV = P, F, uvc
    def finer(P, F, UV):      # P welded; uv per corner follows by hand
        m = lambda X: np.stack([(X[:, 0] + X[:, 1]) / 2, (X[:, 1] + X[:, 2]) / 2, (X[:, 2] + X[:, 0]) / 2], 1); e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); ue, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel().reshape(3, -1).T + len(P); Q = np.concatenate([P, P[ue].mean(1)]); u = m(UV)
        a, b, c = F.T; x, y, z = inv.T; return Q, np.concatenate([np.stack(t, 1) for t in ((a, x, z), (x, b, y), (z, y, c), (x, y, z))]), np.concatenate([np.stack(t, 1) for t in ((UV[:, 0], u[:, 0], u[:, 2]), (u[:, 0], UV[:, 1], u[:, 1]), (u[:, 2], u[:, 1], UV[:, 2]), (u[:, 0], u[:, 1], u[:, 2]))])
    def lap(P, F, lam):      # rounds the facets; the open rim (midline, jaw, wrist, ankle) keeps to itself
        e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); s = np.sort(e, 1); u, c = np.unique(s, axis=0, return_counts=True); rim = np.unique(u[c == 1]); Q = smooth(P, adjacency(F, len(P)), 1, lam); Q[rim] = P[rim]; return Q
    for i in range(3): Pf, Ff, UV = finer(Pf, Ff, UV); Pf = lap(Pf, Ff, .45) if i < 2 else Pf
    Nf = vnormals(Pf, Ff); mid = np.abs(Pf[:, 0]) < 1e-5; Nf[mid, 0] = 0; Nf /= np.linalg.norm(Nf, axis=1, keepdims=True); say('fine surface', len(Pf)); full = d['p']; PT = patches(full, d['idx']); say('patches')
    S = int(opt('--size', 2048)); UF = np.arange(len(Ff) * 3).reshape(-1, 3); tri, bc = raster(UV.reshape(-1, 2) * [1, -1] + [0, 1], UF, S); on = tri >= 0; T = tri[on]; b = bc[on]; Q = (Pf[Ff[T]] * b[..., None]).sum(1); NQ = (Nf[Ff[T]] * b[..., None]).sum(1); NQ /= np.linalg.norm(NQ, axis=1, keepdims=True); say('texels', on.sum(), round(on.mean(), 3), 'covered; texel', round(float(np.sqrt(np.linalg.norm(np.cross(Pf[Ff[:, 1]] - Pf[Ff[:, 0]], Pf[Ff[:, 2]] - Pf[Ff[:, 0]]), axis=1).sum() / 2 / on.sum())) * 1000, 2), 'mm')
    r = field(PT, Q, NQ); col, h, groove = shade(r, Q, S); say('field')
    put = lambda x, fill=0.: (lambda im: (im.__setitem__(on, x), im)[1])(np.full((S, S) + x.shape[1:], fill, float))
    # relief → a tangent normal in the picture's own frame: slopes measured on the surface itself (each texel's own metres)
    Him = dilate(put(h[:, None]), on, 24)[..., 0]; Pim = dilate(put(Q), on, 24); dx = lambda X: (np.roll(X, -1, 1) - np.roll(X, 1, 1)) / 2; dy = lambda X: (np.roll(X, 1, 0) - np.roll(X, -1, 0)) / 2; Tu, Tv = dx(Pim)[on], dy(Pim)[on]; hu, hv = dx(Him)[on], dy(Him)[on]
    lu, lv = np.maximum(np.linalg.norm(Tu, axis=1), 1e-5), np.maximum(np.linalg.norm(Tv, axis=1), 1e-5); bad = (lu > .006) | (lv > .006); gu, gv = np.where(bad, 0, hu / lu), np.where(bad, 0, hv / lv); gu, gv = np.clip(gu, -1.6, 1.6), np.clip(gv, -1.6, 1.6); n = np.stack([-gu, -gv, np.ones_like(gu)], 1); n /= np.linalg.norm(n, axis=1, keepdims=True)
    c8 = dilate(put(col), on, 24); n8 = dilate(put(np.c_[n[:, 0] * .5 + .5, n[:, 1] * .5 + .5, groove]), on, 24); idm = np.zeros((S, S), np.uint8); idm[on] = r['id'] + 1; bel = put(r['belly'] * (1 - .75 * np.clip(r['tendon'], 0, 1)) * (1 - .6 * r['sheet']))
    np.savez_compressed(WORK + '/maps.npz', col=c8, nrm=n8, ids=idm, bel=bel, on=on)
    from scipy.ndimage import grey_dilation
    idd = np.where(on, idm, grey_dilation(idm, 9)); u8 = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)
    for s, tag in ((S, ''), (S // 2, '.mobile')):
        rs = lambda x: x if s == S else np.asarray(Image.fromarray(x).resize((s, s), Image.BOX)); Image.fromarray(rs(u8(c8))).save(f'{OUT}/muscle.color{tag}.webp', quality=88, method=6); Image.fromarray(rs(u8(n8))).save(f'{OUT}/muscle.relief{tag}.webp', quality=90, method=6)
        i2 = idd if s == S else idd[::2, ::2]; Image.fromarray(np.dstack([i2, rs(u8(dilate(bel[..., None], on, 12)[..., 0])), np.zeros_like(i2)])).save(f'{OUT}/muscle.which{tag}.webp', lossless=True, method=6)
    # the vertices' own numbers: relief, muscle, belly (kit topology, once and four times as fine)
    tops = {}; Pl, Fl, Ul = P, F, uvc; src = np.arange(len(P))[:, None] * [1, 1]; mix = src
    for lvl in range(2):
        if lvl: e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); ue = np.unique(e, axis=0); Pl, Fl, Ul = finer(P, F, uvc); mix = np.r_[src, ue]
        SF, sv, su = split(Fl, Ul); n_ = len(Pl); Nl = vnormals(Pl, Fl); q = field(PT, Pl, Nl); hs = q['h']; tops[lvl] = dict(F=SF, sv=sv, uv=su, mix=mix, W=Fl, h=hs, id=q['id'] + 1, bel=q['belly'])
    c = P; rim = np.minimum.reduce([(.664 - P[:, 0]) / .02, (P[:, 1] - .085) / .02, (1.508 - .34 * (P[:, 2] - .03) - P[:, 1]) / .02]); np.savez_compressed(HERE + '/topology.npz', back=back, rim=rim.astype(np.float32), **{f'{k}{l}': (v.astype(np.float32) if v.dtype.kind == 'f' else v.astype(np.int32)) for l, t in tops.items() for k, v in t.items()})
    import json; f_ = f'{OUT}/muscles.json'; old = json.load(open(f_)) if os.path.exists(f_) else {}; json.dump({**old, 'muscles': [dict(id=m['id'], name=m['name'], keys=m['keys']) for m in MUSCLES]}, open(f_, 'w'), indent=0); say('maps', {f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in sorted(os.listdir(OUT))})

def kit(sex):
    d = Glb(f'{APP}/public/models/candidates/fel-kit-{sex}.glb').prim('Body'); return dict(female=sex == 'female', p=d['p'], W=dense_w(d['j'], d['w']), idx=d['idx'], at=np.linalg.inv(d['ibm'])[:, :3, 3])

def person(who):
    """→ a whole body in the kit's vertex order, with its weights and joints, and a word on how it was got."""
    from weights import soft_shoulders
    if who.endswith('.npz'): z = np.load(who); k = kit(str(z['sex']) if 'sex' in z else 'male'); return {**k, 'p': z['p'], 'W': z['W']}, 'whole body as given'
    if os.path.basename(who).startswith('fel-kit-'): b = kit('female' if 'female' in who else 'male'); how = 'the kit body, shoulders softened'
    else:
        d = Glb(who).prim('Body'); fits = {}
        for sex in ('male', 'female'): k = kit(sex); g, i = cKDTree(k['p']).query(d['p']); fits[sex] = (float(np.median(g)), float((g < .0015).mean()), k)
        sex = min(fits, key=lambda q: fits[q][0]); mid, same, b = fits[sex]; how = f'its skin is cut away under the clothes: completed from the {sex} kit body ({same:.0%} of the skin left is the same to 1.5 mm, median {mid * 1000:.2f} mm)'
        if same < .6: raise SystemExit(f'{who}: {how}. Too far off: this body needs its body.npz (see docs/MUSCLE-VIEW.md, "what a new body brings").')
    b['W'] = soft_shoulders(dict(p=b['p'], W=b['W'], idx=b['idx'], weld=weld_ids(b['p'])), HERE + '/../hero-one/poses.json'); return b, how

def body():
    who, name = opt('--who'), opt('--name'); b, how = person(who); say(name, how); T = np.load(HERE + '/topology.npz'); ref = kit('male')['p']; back = T['back']; backR = cKDTree(ref).query(ref[back] * [-1, 1, 1])[1]; p = b['p']; W = b['W']; info = {}
    for lvl, tag in ((1, ''), (0, '.mobile')):
        mix, sv, F, uv, Wf, h, idn, bel = (T[f'{k}{lvl}'] for k in ('mix', 'sv', 'F', 'uv', 'W', 'h', 'id', 'bel')); a, c = mix.T; half_ = lambda X, k: (X[k[a]] + X[k[c]]) / 2; L, R = half_(p, back), half_(p, backR); wl, wr = half_(W, back), half_(W, backR); n = len(L); mid = np.abs(half_(ref, back)[:, 0]) < 1e-5
        # one closed trunk for the normals: the right half's midline is the left half's
        ir = np.where(mid, np.arange(n), np.arange(n) + n); FF = np.r_[Wf, ir[Wf][:, ::-1]]; X = np.r_[L, R]; 
        if lvl: Xs = smooth(X, adjacency(FF, 2 * n), 2, .4); e = np.sort(np.concatenate([FF[:, [0, 1]], FF[:, [1, 2]], FF[:, [2, 0]]]), 1); u, k = np.unique(e, axis=0, return_counts=True); Xs[np.unique(u[k == 1])] = X[np.unique(u[k == 1])]; X = Xs
        # the chest is the muscle's own surface, not the breast's: eased flat under it, never outward
        r0 = half_(ref, back); dd = np.linalg.norm((r0 - CHEST) * [1, 1, .5], axis=1); full = smoothstep(.10, .045, dd) * smoothstep(.008, .03, r0[:, 0]); full = np.r_[full, full]; inn = full > .001
        from scipy.sparse import coo_matrix, diags; from scipy.sparse.linalg import spsolve
        e = np.concatenate([FF[:, [0, 1]], FF[:, [1, 2]], FF[:, [2, 0]]]); e = np.r_[e, e[:, ::-1]]; w = 1 / np.maximum(np.linalg.norm(X[e[:, 0]] - X[e[:, 1]], axis=1), 1e-5); AA = coo_matrix((w, e.T), shape=(2 * n, 2 * n)).tocsr(); LL = (diags(np.asarray(AA.sum(1)).ravel()) - AA).tocsr(); k = np.flatnonzero(inn); o = np.flatnonzero(~inn); Y = X.copy(); Y[k] = spsolve(LL[k][:, k].tocsc(), -LL[k][:, o] @ X[o]); X = X + (Y - X) * full[:, None] * (.9 if who_female(b) else .35)
        N = vnormals(X, FF); X = X - N * INSET; rim = (T['rim'][a] + T['rim'][c]) / 2
        rf = half_(ref, back); es = np.sort(np.concatenate([Wf[:, [0, 1]], Wf[:, [1, 2]], Wf[:, [2, 0]]]), 1); ue, kc = np.unique(es, axis=0, return_counts=True); bd = np.unique(ue[kc == 1]); bd = bd[rf[bd, 0] > .004]
        iw, ia, ne = bd[rf[bd, 0] > .5], bd[rf[bd, 1] < .3], bd[(rf[bd, 1] > 1.3) & (rf[bd, 0] < .3)]; b1, b0 = np.polyfit(L[ne, 2], L[ne, 1], 1); cuts = [float(L[iw, 0].mean()), float(L[ia, 1].mean()), float(b0), float(b1)]      # where the person's own skin starts again: wrist x, ankle y, neck y = a + b z
        s2 = np.r_[sv, ir[sv]]; idx = np.r_[F, F[:, ::-1] + len(sv)]; Wa = np.r_[wl, wr][s2]; q = np.r_[sv, sv]; j, w4 = top4(Wa); wq = np.round(w4 * 255).astype(int); wq[np.arange(len(wq)), wq.argmax(1)] += 255 - wq.sum(1); V = X[s2]; lo = V.min(0); sc = float((V.max(0) - lo).max()) / 65535; u8 = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)
        head = np.array([0x4d4c4546, 1, len(V), idx.size], '<u4').tobytes() + np.array([*lo, sc, H_TOP, *cuts], '<f4').tobytes() + b['at'].astype('<f4').tobytes(); u16 = lambda x: np.round(x).astype('<u2'); uu = np.r_[uv, uv] * [1, -1] + [0, 1]
        data = head + np.c_[u16((V - lo) / sc), np.zeros(len(V), '<u2')].astype('<u2').tobytes() + u16(np.clip(uu, 0, 1) * 65535).tobytes() + np.c_[np.round(N[s2] * 127).astype(np.int8), np.zeros(len(V), np.int8)].tobytes() + j.astype(np.uint8).tobytes() + wq.astype(np.uint8).tobytes() + np.c_[u8(h[q] / H_TOP), idn[q].astype(np.uint8), u8(bel[q]), u8(rim[q])].tobytes() + idx.astype('<u2').tobytes(); assert len(V) < 65536
        open(f'{OUT}/{name}{tag}.felm', 'wb').write(data); info[tag or 'full'] = (len(V), len(idx), len(data) // 1024); np.savez(f'{WORK}/{name}{tag}.npz', P=V, N=N[s2], F=idx, uv=uu, W=Wa, h=h[q], id=idn[q])
        import json; from hlib import BONES; f = f'{OUT}/muscles.json'; J = json.load(open(f)); J['bones'] = list(BONES); J.setdefault('bodies', {})[name] = dict(face=[round(float(x), 4) for x in face(who, b)]); json.dump(J, open(f, 'w'), indent=0)
    say(name, 'cuts', np.round(cuts, 3), 'vertices, triangles, KB:', info)

CHEST = np.array([.090, 1.250, .143])      # the height of the chest on the reference body
def who_female(b): return bool(b.get('female'))

def face(who, b):
    """How the stage knows whose layer this is: the box round the head's own skin (it is in every version of a body's file, dressed or not)."""
    P, W = b['p'], b['W']
    if who.endswith('.glb') and not os.path.basename(who).startswith('fel-kit-'):
        G = Glb(who); q = [G.prim(n) for n in ('Body', 'Body_face') if any(x.get('name') == n for x in G.j['nodes'])]; P = np.concatenate([d['p'] for d in q]); W = np.concatenate([dense_w(d['j'], d['w']) for d in q])
    h = P[W[:, BONES.index('Head')] > .6]; return [*h.min(0), *h.max(0)]

if __name__ == '__main__': {'maps': maps, 'body': body}.get(sys.argv[1], lambda: None)()
