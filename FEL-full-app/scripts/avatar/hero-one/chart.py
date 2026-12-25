# chart.py: the skin chart every finished body shares (docs/CAST-ONE.md "The skin chart"). Cut where nobody looks: down the sides of the
# chest, the inside of the arms and the legs, one side of the neck. Chest, back, outer arms, neck and legs are each one clean sheet, all at
# one density, so a tattoo is as sharp on a calf as on a forearm. The head, with the linings behind its lips and lids, keeps the kit's own chart on a map of its own.
#   python -P chart.py [--look out.jpg]      makes chart.npz (once; committed, so every machine and every body uses the same one)
# The build reads it with chart(b): per face, the three corners' places. It is made on the kit's own body, never on a character.
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from hlib import *; from cloth import components
import math
FILE = os.path.join(HERE, 'chart.npz'); NECK, ARM, HIP = 1.440, .175, .905      # assumption: where neck, arms and legs come off the torso, all three under a jersey or shorts
def read(b):
    """→ (which faces the chart covers, their corners' places 0..1). The faces are the kit's, so one file fits every body made on it."""
    z = np.load(FILE); assert z['faces'] == len(b['idx']), 'the chart was made for another mesh'; f = np.zeros(len(b['idx']), bool); f[z['f']] = True; return f, z['uv'].astype(float) / 65535
def split(F, uv, *attrs):
    """Corners' places → a mesh with a point for each (point, place): the same attributes, cut along the chart's own seams. → (F, uv, source ids)"""
    key = np.c_[F.reshape(-1), np.round(uv.reshape(-1, 2) * 65535).astype(int)]; u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return inv.reshape(-1, 3), uv.reshape(-1, 2)[first], u[:, 0]
def make(look=None):
    import bpy, bmesh
    d = Glb(os.path.join(HERE, '../../../public/models/candidates/fel-kit-male.glb')).prim('Body'); P, F, w = d['p'], d['idx'], weld_ids(d['p']); W = dense_w(d['j'], d['w']); comp = components(F, len(P)); fc = comp[F[:, 0]]; ids, cnt = np.unique(fc, return_counts=True); head = [i for i in ids if W[np.unique(F[fc == i])].sum(0).argmax() == B['Head'] and (fc == i).sum() > 5000][0]
    main = [i for i in ids if W[np.unique(F[fc == i])].sum(0).argmax() == B['Spine2']][0]; m = P[F].mean(1); lab = np.where(np.isin(fc, [i for i in ids if W[np.unique(F[fc == i])].sum(0).argmax() == B['Head']]), -1, 100 + fc); x, y, z = m.T; sk = fc == main; s = np.sign(x)
    lab[sk] = 0; lab[sk & (y > NECK) & (np.abs(x) < .12)] = 1; lab[sk & (np.abs(x) > ARM) & (y > 1.1)] = np.where(s > 0, 2, 3)[sk & (np.abs(x) > ARM) & (y > 1.1)]; lab[sk & (y < HIP)] = np.where(s > 0, 4, 5)[sk & (y < HIP)]
    # how far round a tube each face is, from the side it is cut on (0 = right at the cut, +-pi = opposite)
    turn = np.zeros(len(F))
    for k in range(6):
        q = lab == k; a = m[q]
        if k in (2, 3): c = np.stack([np.interp(np.abs(a[:, 0]), *line_(np.abs(a[:, 0]), a[:, j])) for j in (1, 2)], 1); u, v = -(a[:, 1] - c[:, 0]), (a[:, 2] - c[:, 1])      # arms: cut underneath in the T, the side that hangs against the body
        elif k in (4, 5): c = np.stack([np.interp(a[:, 1], *line_(a[:, 1], a[:, j])) for j in (0, 2)], 1); u, v = -(a[:, 0] - c[:, 0]) * (1 if k == 4 else -1), a[:, 2] - c[:, 1]      # legs: inside
        elif k == 1: c = np.stack([np.interp(a[:, 1], *line_(a[:, 1], a[:, j])) for j in (0, 2)], 1); u, v = a[:, 0] - c[:, 0], a[:, 2] - c[:, 1]      # the neck: under his left ear
        else: continue
        turn[q] = np.arctan2(v, -u)      # jumps from -pi to pi at the cut
    side = np.zeros(len(F)); t0 = lab == 0; nz = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])[:, 2]; mid = np.interp(y, *line_(y[t0], z[t0])); side[t0] = np.where(z[t0] > mid[t0], 1, -1)      # the torso: a front and a back, joined over the shoulders
    # no slivers: a face standing alone among another sheet's joins it
    ew = np.sort(np.concatenate([w[F[:, [0, 1]]], w[F[:, [1, 2]]], w[F[:, [2, 0]]]]), 1); own = np.tile(np.arange(len(F)), 3); o_ = np.lexsort(ew.T); a_, b_ = o_[:-1], o_[1:]; tw = (ew[a_] == ew[b_]).all(1); pr = np.stack([own[a_[tw]], own[b_[tw]]], 1); nb = [[] for _ in F]
    for i, j in pr: nb[i].append(j); nb[j].append(i)
    for _ in range(6):
        for f in np.flatnonzero(sk):
            q = [k for k in nb[f] if sk[k]]
            if len(q) < 2: continue
            for v in (lab, side):
                t = [v[k] for k in q]; best_ = max(set(t), key=t.count)
                if t.count(best_) >= 2 and best_ != v[f] and (v is lab or lab[f] == 0): v[f] = best_
            if 1 <= lab[f] <= 5:      # the cut runs as straight as the mesh allows
                t = [turn[k] for k in q if lab[k] == lab[f]]
                if len(t) >= 2 and all(abs(turn[f] - x_) > math.pi for x_ in t if abs(x_) > 2) and sum(abs(x_) > 2 for x_ in t) >= 2: turn[f] -= 2 * math.pi * np.sign(turn[f])
    use = lab >= 0; fi = np.flatnonzero(use); G = w[F[fi]]; ok = (G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2]); fi, G = fi[ok], G[ok]; n = w.max() + 1; Q = np.zeros((n, 3)); Q[w] = P
    me = bpy.data.meshes.new('chart'); me.from_pydata(Q.tolist(), [], G.tolist()); bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); old = {}
    KF = np.sort(F, 1); eo = {}
    for f in np.flatnonzero(lab >= 100):      # hands and feet keep the kit's own seams
        for a_, b_ in ((0, 1), (1, 2), (2, 0)): e = tuple(sorted((w[F[f, a_]], w[F[f, b_]]))); eo.setdefault(e, set()).add(tuple(sorted((F[f, a_], F[f, b_]))))
    for e in bm.edges:
        if len(e.link_faces) != 2: e.seam = True; continue
        a_, b_ = (fi[f.index] for f in e.link_faces); la, lb = lab[a_], lab[b_]; q = tuple(sorted(v.index for v in e.verts)); my = np.mean([v.co[1] for v in e.verts])
        e.seam = bool(la != lb or (1 <= la <= 5 and abs(turn[a_] - turn[b_]) > math.pi) or (la == 0 and side[a_] != side[b_] and my < 1.40) or (la >= 100 and len(eo.get(q, ())) > 1))
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('chart', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True); me.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=False, correct_aspect=False, margin=0); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.minimize_stretch(fill_holes=False, blend=.0, iterations=60); bpy.ops.object.mode_set(mode='OBJECT')
    U = np.zeros(len(me.loops) * 2); o.data.uv_layers.active.data.foreach_get('uv', U); U = U.reshape(-1, 3, 2); seam = {tuple(sorted(e.vertices)) for e in o.data.edges if e.use_seam}
    # islands: faces joined by unseamed edges. Each to its true size in metres, turned to stand up straight
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    ed = {}; I, J_ = [], []
    for f, t in enumerate(G):
        for a_, b_ in ((0, 1), (1, 2), (2, 0)):
            e = tuple(sorted((t[a_], t[b_])))
            if e in seam: continue
            if e in ed: I.append(f); J_.append(ed[e])
            else: ed[e] = f
    nc, isl = connected_components(coo_matrix((np.ones(len(I)), (I, J_)), (len(G), len(G))), directed=False); A3 = np.linalg.norm(np.cross(Q[G[:, 1]] - Q[G[:, 0]], Q[G[:, 2]] - Q[G[:, 0]]), axis=1) / 2; ar = lambda u: ((u[:, 1] - u[:, 0])[:, 0] * (u[:, 2] - u[:, 0])[:, 1] - (u[:, 1] - u[:, 0])[:, 1] * (u[:, 2] - u[:, 0])[:, 0]) / 2
    box = []
    for i in range(nc):
        q = isl == i; u = U[q]; a = ar(u)
        if a.sum() < 0: u = u * [-1, 1]
        u = u * math.sqrt(A3[q].sum() / max(abs(a).sum(), 1e-12)); pt = u.reshape(-1, 2); c, s_ = np.cov((pt - pt.mean(0)).T), None; ev, R = np.linalg.eigh(c); R = R[:, ::-1]; R[:, 1] *= np.sign(np.linalg.det(R)); u = (u - pt.mean(0)) @ R; U[q] = u - u.reshape(-1, 2).min(0); box.append(U[q].reshape(-1, 2).max(0))
    hand, foot = (np.isin(lab[fi], [100 + i for i in ids if np.abs(P[np.unique(F[fc == i])][:, 0]).max() > .8]), (lab[fi] >= 100) & (y[fi] < .2))
    U = U * np.where(hand, 1.2, np.where(foot, .8, 1.))[:, None, None]      # assumption: hands a little finer (they are seen close), feet and their soles a little coarser
    out = fit([U[isl == i] for i in range(nc)]); out = np.concatenate(out)[np.argsort(np.argsort(isl, kind='stable'))]; assert out.min() >= 0 and out.max() <= 1
    # quality: how even the density is, and how far any spot is stretched
    out[..., 1] = 1 - out[..., 1]      # a picture's rows run down: without this the chart is the body in a mirror, and writing drawn on it comes out backwards
    a = np.abs(ar(out)); dens = np.sqrt(a / np.maximum(A3, 1e-12)) * 2048 / 100; big = A3 > 1e-7; print('islands', nc, 'px per cm at 2048: mean', round(float(np.average(dens[big], weights=A3[big])), 1), '5% / 95%', np.percentile(np.repeat(dens[big], np.maximum(1, (A3[big] * 1e6 / 4)).astype(int)), [5, 95]).round(1), 'filled', round(float(a.sum()), 2), 'flipped faces', int((ar(out) > 0).sum()), 'smallest island', int(np.bincount(isl).min()))
    np.savez_compressed(FILE, faces=len(F), f=fi.astype(np.uint16), uv=np.round(out * 65535).astype(np.uint16)); print(os.path.getsize(FILE) // 1024, 'KB', len(fi), 'faces')
    if look:
        from PIL import ImageDraw; im = Image.new('RGB', (1400, 1400), 'white'); dr = ImageDraw.Draw(im); col = np.array([[230, 120, 90], [90, 170, 120], [100, 140, 220], [220, 190, 80], [170, 110, 200], [90, 190, 200]])
        for f in range(len(out)): dr.polygon([tuple(p * 1400) for p in out[f]], fill=tuple(int(c) for c in (col[lab[fi[f]]] if lab[fi[f]] < 6 else [150, 150, 150])), outline=(255, 255, 255) if f % 1 else None)
        im.save(look)
def line_(t, v):
    """The middle of a tube along it: where → value, halfway between its two sides."""
    k = np.linspace(t.min(), t.max(), 24); h = (k[1] - k[0]); r = [((v[np.abs(t - q) < h].max() + v[np.abs(t - q) < h].min()) / 2) if (np.abs(t - q) < h).any() else np.nan for q in k]; r = np.array(r); g = np.isfinite(r); return k[g], r[g]
def fit(shapes, G=256, gap=1, tries=220):
    """The islands (triangles in metres) in one square at the largest one scale found: each a small picture, set down where nothing is yet."""
    from PIL import ImageDraw; from scipy.signal import fftconvolve; from scipy.ndimage import binary_dilation
    def pic(u): im = Image.new('1', tuple(np.ceil(u.reshape(-1, 2).max(0)).astype(int) + 2)); dr = ImageDraw.Draw(im); [dr.polygon([tuple(q) for q in t], fill=1, outline=1) for t in u]; return binary_dilation(np.pad(np.asarray(im), gap), iterations=gap)
    def turned(u, k): r = math.radians(k); u = u @ np.array([[math.cos(r), math.sin(r)], [-math.sin(r), math.cos(r)]]); return u - u.reshape(-1, 2).min(0)
    rng = np.random.default_rng(5); size = np.array([np.prod(u.reshape(-1, 2).max(0)) for u in shapes]); big = list(np.argsort(-size)); tot = sum(np.abs((u[:, 1] - u[:, 0])[:, 0] * (u[:, 2] - u[:, 0])[:, 1] - (u[:, 1] - u[:, 0])[:, 1] * (u[:, 2] - u[:, 0])[:, 0]).sum() / 2 for u in shapes); sc = G * math.sqrt(.55 / tot); best = None
    def attempt(order, rot, s):
        full = np.zeros((G, G)); at = {}
        for i in order:
            m = pic(turned(shapes[i], rot[i]) * s); h, w = m.shape
            if h > G or w > G: return None
            c = np.round(fftconvolve(full, m[::-1, ::-1].astype(float), mode='valid')) if full.any() else np.zeros((G - h + 1, G - w + 1)); ok = np.argwhere(c < .5)
            if not len(ok): return None
            y, x = ok[np.argmin(ok[:, 0] * 1.0 + ok[:, 1] * .02)]; full[y:y + h, x:x + w] += m; at[i] = (x + gap, y + gap)
        return at
    for t in range(tries):
        order = big[:]; rot = {i: float(rng.choice([0, 90, 180, 270])) + (float(rng.uniform(-12, 12)) if t % 3 == 0 and i in big[:5] else 0) for i in range(len(shapes))}
        for _ in range(int(rng.integers(0, 5))): j = int(rng.integers(0, 7)); order[j], order[j + 1] = order[j + 1], order[j]
        while (q := attempt(order, rot, sc)): best = (sc, q, dict(rot)); sc *= 1.012
    s, at, rot = best; return [(turned(u, rot[i]) * s + np.array(at[i])) / G for i, u in enumerate(shapes)]
if __name__ == '__main__': make(sys.argv[sys.argv.index('--look') + 1] if '--look' in sys.argv else None)
