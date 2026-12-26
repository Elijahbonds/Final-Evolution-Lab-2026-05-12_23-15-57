# tailor.py: the cutting table. A garment here is made one of two ways, both measured off the kit body itself, so the same
# script fits the male and the female body with no hand step:
#   shell(...)  the body's own surface, stood off the skin and cut along planes. It keeps the body's skin weights exactly, so it
#               bends as the body bends and the skin under it cannot come through in any pose.
#   Loft        rings laid round the body (a skirt panel, a collar, a cuff, a belt, a boot), with real thickness.
# Space: the body file's rest space, metres, +Y up, +Z front, the body's left at +X.
import numpy as np
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import glb

B = {n: i for i, n in enumerate(glb.BONES)}
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def sstep(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def vnormals(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, F[:, k], n)
    return unit(N)

def neighbours(F, n):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.unique(np.sort(e, 1), axis=0); return e

def smooth(x, E, it=1, keep=None):
    for _ in range(it):
        acc = np.zeros_like(x); cnt = np.zeros(len(x))
        np.add.at(acc, E[:, 0], x[E[:, 1]]); np.add.at(acc, E[:, 1], x[E[:, 0]]); np.add.at(cnt, E[:, 0], 1); np.add.at(cnt, E[:, 1], 1)
        y = (x + acc / np.maximum(cnt, 1).reshape(-1, *[1] * (x.ndim - 1))) / 2
        x = y if keep is None else np.where(keep.reshape(-1, *[1] * (x.ndim - 1)), x, y)
    return x

class Body:
    def __init__(s, path):
        d = glb.body(path); s.src = d
        _, first, inv = np.unique(np.round(d['P'] / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
        s.P = d['P'][first]; s.W = d['W'][first]; F = inv.reshape(-1)[d['F']]; s.F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
        s.E = neighbours(s.F, len(s.P)); s.N = vnormals(s.P, s.F); s.Ns = unit(smooth(s.N, s.E, 4)); s.J = d['joints']
        s.tree = BVHTree.FromPolygons([Vector(p) for p in s.P], s.F.tolist())
        w = lambda *names: s.W[:, [B[n] for n in names]].sum(1)
        s.arm = w('LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'); s.hand = w('LeftHand', 'RightHand'); s.head = w('Head'); s.neck = w('Neck')
        s.leg = w('LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'); s.foot = w('LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase')
        s.w = w
        # the trunk and legs without the arms: what a skirt, a belt or a strap is laid round
        tf = s.F[(s.arm[s.F] < .5).all(1)]; s.trunk = BVHTree.FromPolygons([Vector(p) for p in s.P], tf.tolist())
        # how far each vertex may stand off before it meets other skin (an armpit, between the thighs)
        s.room = np.full(len(s.P), 1.0)
        for i in range(len(s.P)):
            h = s.tree.ray_cast(Vector(s.P[i] + s.Ns[i] * 2e-3), Vector(s.Ns[i]), .12)
            if h[0] is not None: s.room[i] = h[3]
        between = lambda a, b: (np.abs(a - b) < .3) & (a + b > .7)
        med = lambda m, ax: float(np.median(s.P[m, ax]))
        L = s.L = {}
        def cross(wa, axis, lo, hi, sign=1):                  # where a bone's weight passes one half, going along an axis
            xs = np.arange(lo, hi, .005); m = [wa[(np.abs(s.P[:, axis] - x) < .006) & (s.P[:, 0] > .02 if axis == 0 else True)].mean() if ((np.abs(s.P[:, axis] - x) < .006)).any() else 0 for x in xs]
            m = np.array(m); k = np.argmax(m > .5) if sign > 0 else len(m) - 1 - np.argmax(m[::-1] > .5); return float(xs[k])
        L['wrist'] = cross(s.W[:, B['LeftHand']], 0, .3, 1.0)
        L['elbow'] = med(between(s.W[:, B['LeftArm']], s.W[:, B['LeftForeArm']]), 0)
        L['shoulder'] = med(between(s.W[:, B['LeftArm']], s.W[:, B['LeftShoulder']]), 0)
        L['armY'] = med(s.W[:, B['LeftForeArm']] > .8, 1); L['armZ'] = med(s.W[:, B['LeftForeArm']] > .8, 2)
        L['neck'] = med(between(s.neck, s.W[:, B['Spine2']]), 1)            # the base of the neck
        L['chin'] = med(between(s.neck, s.head), 1)
        L['waist'] = med(between(s.W[:, B['Hips']], s.W[:, B['Spine']]), 1)
        L['knee'] = med(between(s.W[:, B['LeftUpLeg']], s.W[:, B['LeftLeg']]), 1)
        L['ankle'] = med(between(s.W[:, B['LeftLeg']], s.W[:, B['LeftFoot']]), 1)
        h = s.tree.ray_cast(Vector((0, .3, float(np.median(s.P[s.W[:, B['Hips']] > .5, 2])))), Vector((0, 1, 0)), 1.5); L['crotch'] = h[0].y if h[0] is not None else L['knee'] + .3
        L['floor'] = float(s.P[:, 1].min()); L['top'] = float(s.P[:, 1].max())
        m = s.W[:, B['Spine2']] + s.W[:, B['Spine1']] > .6; L['chestZ'] = float(s.P[m, 2].max()); L['backZ'] = float(s.P[m, 2].min())
        L['armpit'] = float(np.percentile(s.P[between(s.W[:, B['LeftArm']], s.W[:, B['Spine2']] + s.W[:, B['Spine1']] + s.W[:, B['LeftShoulder']]) , 1], 8))

    def weights_at(s, pts):
        """Skin weights for points on (or near) the skin: the body's own, read at the nearest point of its surface."""
        out = np.zeros((len(pts), len(glb.BONES)))
        for i, p in enumerate(pts):
            loc, _, fi, _ = s.tree.find_nearest(Vector(p)); a, b, c = s.P[s.F[fi]]; v0, v1, v2 = b - a, c - a, np.array(loc) - a
            d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; den = d00 * d11 - d01 * d01 or 1e-12
            v = (d11 * d20 - d01 * d21) / den; w = (d00 * d21 - d01 * d20) / den; bc = np.clip([1 - v - w, v, w], 0, 1); out[i] = (s.W[s.F[fi]] * (bc / bc.sum())[:, None]).sum(0)
        return out

    def ring(s, c, u, v, n, tree=None, R=.6):
        """The body's outline in the plane through c spanned by unit u, v: n radii, the outermost skin met from outside, convex (a
        ring of cloth does not dip between the legs)."""
        tree = tree or s.trunk; ang = np.arange(n) * 2 * np.pi / n; pts = []
        for a in np.arange(96) * 2 * np.pi / 96:
            d = np.cos(a) * u + np.sin(a) * v; h = tree.ray_cast(Vector(c + d * R), Vector(-d), R)
            if h[0] is not None: q = np.array(h[0]) - c; pts.append([q @ u, q @ v])
        if len(pts) < 3: return np.full(n, np.nan)
        pts = np.array(pts); hull = _hull(pts); out = np.zeros(n)
        for i, a in enumerate(ang):
            d = np.array([np.cos(a), np.sin(a)]); best = 0
            for k in range(len(hull)):
                p, q = hull[k], hull[(k + 1) % len(hull)]; e = q - p; den = d[0] * e[1] - d[1] * e[0]
                if abs(den) < 1e-12: continue
                t = (p[0] * e[1] - p[1] * e[0]) / den; w_ = (p[0] * d[1] - p[1] * d[0]) / den
                if t > 0 and -1e-9 <= w_ <= 1 + 1e-9: best = max(best, t)
            out[i] = best
        return out

def _hull(p):
    p = p[np.lexsort((p[:, 1], p[:, 0]))]; cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); lo, up = [], []
    for q in p:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], q) <= 0: lo.pop()
        lo.append(q)
    for q in p[::-1]:
        while len(up) >= 2 and cr(up[-2], up[-1], q) <= 0: up.pop()
        up.append(q)
    return np.array(lo[:-1] + up[:-1])

# ── parts ──
def part(name, P, F, W, chan, mat, slot, sharp=40, Bp=None, uvw=1.0, uvf=None):
    """uvw: how much of the maps this part's faces get, against a seen outer face at 1 (one number, or one per face): the inside
    of a hem and the trousers under a coat do not need the texels a yoke does."""
    F = np.asarray(F, np.int64); return dict(name=name, P=np.asarray(P, float), F=F, W=W, chan=chan, mat=mat, slot=slot, sharp=sharp, Bp=Bp, uvw=np.broadcast_to(np.asarray(uvw, float), (len(F),)).copy(), uvf=uvf)   # uvf: its own unwrap, [face, corner, 2] in metres (a lofted piece knows its own flat pattern)

def stand(body, off, off_cap=.42, relax=0):
    """The body's surface stood `off` metres off the skin (per vertex), relaxed so the cloth bridges the hollows under it."""
    o = np.minimum(np.broadcast_to(off, (len(body.P),)).astype(float), body.room * off_cap); o = smooth(o, body.E, 2)
    Pd = body.P + body.Ns * o[:, None]
    if relax: Pr = smooth(Pd, body.E, relax); d = ((Pr - body.P) * body.Ns).sum(1); Pd = Pr + body.Ns * np.maximum(o - d, 0)[:, None]
    return Pd, o

def surface(body, off, keep, relax=10):
    """A BVH of the stood-off surface where `keep` (per vertex): what a lofted piece (a yoke, a cape) is laid on by ray casts."""
    Pd, _ = stand(body, off, relax=relax); return BVHTree.FromPolygons([Vector(p) for p in Pd], body.F[keep[body.F].all(1)].tolist())

def shell(body, name, keep, off, chan, mat, slot, cuts=(), drop=None, rim=.002, sharp=180, off_cap=.42, relax=0):
    """The body's surface where `keep` (per vertex), stood `off` metres off the skin (per vertex), cut along planes. cuts: (point,
    normal, clear) with clear=True removing what the normal points at, or False to only score the cloth there so `drop` (a
    predicate on face centres) can take a clean-edged piece out. The open edges are turned in toward the skin (`rim` above it).
    `relax`: smoothing passes that let the cloth hang off the body's high points instead of following every hollow."""
    Pd, o = stand(body, off, off_cap, relax)
    fm = keep[body.F].all(1); used = np.unique(body.F[fm]); idx = -np.ones(len(body.P), int); idx[used] = np.arange(len(used))
    bm = bmesh.new(); L = [bm.verts.layers.float.new(k) for k in 'xyzo']
    vs = []
    for i in used:
        v = bm.verts.new(Pd[i]); bp = body.P[i]
        for k in range(3): v[L[k]] = bp[k]
        v[L[3]] = o[i]; vs.append(v)
    for f in body.F[fm]:
        try: bm.faces.new([vs[idx[j]] for j in f])
        except ValueError: pass
    for co, no, clear in cuts:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=Vector(co), plane_no=Vector(no), clear_outer=bool(clear), clear_inner=False)
    if drop is not None:
        dead = [f for f in bm.faces if drop(np.array(f.calc_center_median()))]
        bmesh.ops.delete(bm, geom=dead, context='FACES')
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    lone = [v for v in bm.verts if not v.link_faces]
    if lone: bmesh.ops.delete(bm, geom=lone, context='VERTS')
    bm.verts.ensure_lookup_table(); bm.verts.index_update()
    P = np.array([v.co[:] for v in bm.verts]); Bp = np.array([[v[L[0]], v[L[1]], v[L[2]]] for v in bm.verts]); F = [[v.index for v in f.verts] for f in bm.faces]
    edge = [(e.verts[0].index, e.verts[1].index) if e.link_loops[0].vert == e.verts[0] else (e.verts[1].index, e.verts[0].index) for e in bm.edges if len(e.link_faces) == 1]
    bm.free(); F = np.array(F, np.int64)
    if rim is not None and len(edge):                      # turn the open edges in: thickness you can see at every hem
        ev = np.unique(np.array(edge)); new = {v: len(P) + k for k, v in enumerate(ev)}; d = unit(P[ev] - Bp[ev]); P = np.concatenate([P, Bp[ev] + d * rim]); Bp = np.concatenate([Bp, Bp[ev]])
        F = np.concatenate([F, np.array([[b, a, new[a]] for a, b in edge] + [[b, new[a], new[b]] for a, b in edge], np.int64)])
    return part(name, P, F, body.weights_at(Bp), chan, mat, slot, sharp=sharp, Bp=Bp), [(a, b) for a, b in edge]

def decimate(body, p, ratio):
    """Fewer triangles on a shell (Blender's collapse; `ratio` > 1 is a triangle count), its weights read again from the skin under it."""
    me = bpy.data.meshes.new('d'); me.from_pydata(p['P'].tolist(), [], p['F'].tolist()); ob = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(ob)
    if ratio > 1: ratio = min(1.0, ratio / len(p['F']))          # a triangle count, not a share
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = ratio; ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2 = ev.to_mesh()
    P = np.array([v.co[:] for v in m2.vertices]); F = np.array([pl.vertices[:] for pl in m2.polygons if len(pl.vertices) == 3], np.int64); ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    Bp = np.array([body.tree.find_nearest(Vector(q))[0][:] for q in P]); return {**p, 'P': P, 'F': F, 'Bp': Bp, 'W': body.weights_at(Bp), 'uvw': np.full(len(F), float(p['uvw'].mean())), 'uvf': None}

def grid_faces(ny, nx, closed):
    F = []
    for j in range(ny - 1):
        for i in range(nx if closed else nx - 1):
            a, b = j * nx + i, j * nx + (i + 1) % nx; c, d = a + nx, b + nx; F += [[a, b, d], [a, d, c]]
    return np.array(F, np.int64)

def grid_uv(G, closed=False):
    """A grid's flat pattern, in metres: per face corner (the order grid_faces makes them), and the u of each column / v of each row."""
    ny, nx = G.shape[:2]; Gx = np.concatenate([G, G[:, :1]], 1) if closed else G
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Gx, axis=1), axis=2).mean(0))]; v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))]; out = []
    for j in range(ny - 1):
        for i in range(nx if closed else nx - 1):
            a, b, c, d = (u[i], v[j]), (u[i + 1], v[j]), (u[i], v[j + 1]), (u[i + 1], v[j + 1]); out += [[a, b, d], [a, d, c]]
    return np.array(out), u, v

def slab(G, t, closed=False, flip=False, centre=None):
    """A sheet of cloth from a grid of points G[ny, nx, 3] (its outer face), `t` thick, closed all round. Returns P, F and each
    vertex's (row, col) so the caller can weight and colour it. `centre` (a point, or one per grid point): the side that is NOT out."""
    ny, nx = G.shape[:2]; P0 = G.reshape(-1, 3); F0 = grid_faces(ny, nx, closed)
    if centre is not None: flip = float((vnormals(P0, F0) * (P0 - np.asarray(centre).reshape(-1, 3))).sum()) < 0
    U0, uu, vv = grid_uv(G, closed)
    if flip: F0 = F0[:, ::-1]; U0 = U0[:, ::-1]
    N = vnormals(P0, F0); tt = np.broadcast_to(t, (ny, nx)).reshape(-1, 1) if not np.isscalar(t) else t; P1 = P0 - N * tt; n = len(P0); F = [F0, F0[:, ::-1] + n]
    tm = float(np.mean(t)); UV = [U0, U0[:, ::-1] * .5 + 7.0]                                   # the inner face: its own small island
    def strip(idx, uvs, out):                               # the rim between the two faces along an edge; in the pattern it is the edge carried outward
        a, b = np.array(idx[:-1]), np.array(idx[1:]); q = np.concatenate([np.stack([a, b + n, b], 1), np.stack([a, a + n, b + n], 1)]); F.append(q)
        ua, ub = np.array(uvs[:-1], float), np.array(uvs[1:], float); o = np.array(out, float) * tm; UV.append(np.concatenate([np.stack([ua, ub + o, ub], 1), np.stack([ua, ua + o, ub + o], 1)]))
    cu = list(range(nx)) + ([nx] if closed else [])
    row = lambda j: [j * nx + i for i in range(nx)] + ([j * nx] if closed else []); col = lambda i: [j * nx + i for j in range(ny)]
    rowuv = lambda j: [(uu[i], vv[j]) for i in cu]; coluv = lambda i: [(uu[i], vv[j]) for j in range(ny)]
    o = -1 if flip else 1
    strip(row(0)[::-o], rowuv(0)[::-o], (0, -1)); strip(row(ny - 1)[::o], rowuv(ny - 1)[::o], (0, 1))
    if not closed: strip(col(0)[::o], coluv(0)[::o], (-1, 0)); strip(col(nx - 1)[::-o], coluv(nx - 1)[::-o], (1, 0))
    slab.uv = np.concatenate(UV)
    rc = np.stack(np.meshgrid(np.arange(ny), np.arange(nx), indexing='ij'), -1).reshape(-1, 2)
    return np.concatenate([P0, P1]), np.concatenate(F), np.concatenate([rc, rc])

def slab_inner(F, n_half):
    """Per face of a slab: 1 for the outer face and the rim, .3 for the inner face (all three corners on the inner sheet)."""
    return np.where((np.asarray(F) >= n_half).all(1), .3, 1.0)

def sheet(G, t=.004, lip=.007, closed=False, centre=None):
    """One layer of cloth from a grid G[ny, nx, 3] with a FOLDED HEM at every open edge: the edge turns down `t` and back in
    under itself by `lip`. Half the triangles of a slab, and (drawn two-sided) the same from every side. Returns P, F, (row, col)
    per vertex and the per-face map share (the turned-under lip is rarely seen)."""
    ny, nx = G.shape[:2]; P0 = G.reshape(-1, 3); F0 = grid_faces(ny, nx, closed)
    U0, uu, vv = grid_uv(G, closed)
    if centre is not None and float((vnormals(P0, F0) * (P0 - np.asarray(centre).reshape(-1, 3))).sum()) < 0: F0 = F0[:, ::-1]; U0 = U0[:, ::-1]
    N = vnormals(P0, F0); ix = lambda j, i: j * nx + i % nx
    loops = []                                              # (vertex, the neighbour toward the inside) round each open edge
    if closed:
        loops.append(([(ix(0, i), ix(1, i)) for i in range(nx)], True)); loops.append(([(ix(ny - 1, i), ix(ny - 2, i)) for i in range(nx)], True))
    else:
        run = [(ix(0, i), ix(1, min(max(i, 1), nx - 2))) for i in range(nx)] + [(ix(j, nx - 1), ix(j, nx - 2)) for j in range(1, ny - 1)] \
            + [(ix(ny - 1, i), ix(ny - 2, min(max(i, 1), nx - 2))) for i in range(nx - 1, -1, -1)] + [(ix(j, 0), ix(j, 1)) for j in range(ny - 2, 0, -1)]
        loops.append((run, True))
    P = [P0]; F = [F0]; W = [np.ones(len(F0))]; src = [np.arange(len(P0))]; n = len(P0); UV = [U0]; uvof = lambda q: np.stack([uu[q % nx], vv[q // nx]], 1)
    for run, cyc in loops:
        b = np.array([a for a, _ in run]); inn = np.array([c for _, c in run]); m = len(b); d_in = unit(P0[inn] - P0[b]); d_in = unit(d_in - (d_in * N[b]).sum(1, keepdims=True) * N[b])
        P1 = P0[b] - N[b] * t; P2 = P1 + d_in * lip; a1 = n + np.arange(m); a2 = n + m + np.arange(m); P += [P1, P2]; src += [b, b]; n += 2 * m
        k = np.arange(m if cyc else m - 1); k2 = (k + 1) % m
        ub = uvof(b); uo = unit(ub - uvof(inn)); un = ub[k2].copy()
        if closed: un[k2 == 0, 0] = uu[nx]                  # round the seam of a closed ring
        lay = {id(b): (ub[k], un), id(a1): (ub[k] + uo[k] * t, un + uo[k2] * t), id(a2): (ub[k] + uo[k] * (t + lip), un + uo[k2] * (t + lip))}
        for A, Bq, ref in ((b, a1, -d_in), (a1, a2, -N[b])):
            (uA, uA2), (uB, uB2) = lay[id(A)], lay[id(Bq)]; fu = np.concatenate([np.stack([uA, uA2, uB2], 1), np.stack([uA, uB2, uB], 1)])
            f = np.concatenate([np.stack([A[k], A[k2], Bq[k2]], 1), np.stack([A[k], Bq[k2], Bq[k]], 1)]); Pc = np.concatenate(P)
            fn = np.cross(Pc[f[:, 1]] - Pc[f[:, 0]], Pc[f[:, 2]] - Pc[f[:, 0]]); r = np.concatenate([ref[k], ref[k]]); bad = (fn * r).sum(1) < 0; f[bad] = f[bad][:, ::-1]; fu[bad] = fu[bad][:, ::-1]
            F.append(f); UV.append(fu); W.append(np.full(len(f), 1.0 if ref is not None and Bq is a1 else .3))
    src = np.concatenate(src); rc = np.stack([src // nx, src % nx], 1)
    sheet.uv = np.concatenate(UV); return np.concatenate(P), np.concatenate(F), rc, np.concatenate(W)

def rrect(c, u, v, w, h, rad, per=3):
    """A rounded rectangle's outline (w x h, corner radius rad) in the plane (u, v) about c: a buckle's wire runs round it."""
    pts = []
    for su, sv, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        cc = c + su * (w / 2 - rad) * u + sv * (h / 2 - rad) * v
        for k in range(per + 1): a = np.radians(a0 + 90 * k / per); pts.append(cc + rad * (np.cos(a) * u + np.sin(a) * v))
    return np.array(pts)

def bevel_box(c, ax, ay, az, bev, seg=2):
    """A box with its edges rounded off (Blender's bevel): a pouch, a stud, a keeper."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2.0)
    for v in bm.verts: v.co = Vector(c + v.co.x * ax + v.co.y * ay + v.co.z * az)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=seg, profile=.5, affect='EDGES'); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.verts.index_update(); P = np.array([v.co[:] for v in bm.verts]); F = np.array([[v.index for v in f.verts] for f in bm.faces], np.int64); bm.free()
    return P, outward(P, F)

def tube(path, r, sides=4, normal=None, closed=False):
    """Piping along a line of points (a hem's edge)."""
    path = np.asarray(path); n = len(path); T = unit(np.roll(path, -1, 0) - np.roll(path, 1, 0)) if closed else unit(np.gradient(path, axis=0))
    up = unit(normal if normal is not None else np.tile([0, 1., 0], (n, 1))); side = unit(np.cross(T, up)); up = unit(np.cross(side, T)); P = []
    for k in range(sides): a = 2 * np.pi * (k + .5) / sides; P.append(path + r * (np.cos(a) * side + np.sin(a) * up))
    P = np.stack(P, 1).reshape(-1, 3); F = []; U = []; pp = np.concatenate([path, path[:1]]) if closed else path; sl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pp, axis=0), axis=1))]; w = 2 * r * np.sin(np.pi / sides)
    for i in range(n if closed else n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides; c, d = ((i + 1) % n) * sides + k, ((i + 1) % n) * sides + (k + 1) % sides; F += [[a, c, d], [a, d, b]]
            ua, ub, uc, ud = (sl[i], k * w), (sl[i], (k + 1) * w), (sl[i + 1], k * w), (sl[i + 1], (k + 1) * w); U += [[ua, uc, ud], [ua, ud, ub]]
    tube.uv = np.array(U)
    return P, np.array(F, np.int64), np.repeat(np.arange(n), sides)

def chains(edges):
    """Boundary edges (a, b) as ordered runs of vertex ids."""
    nxt = {}
    for a, b in edges: nxt.setdefault(a, []).append(b)
    starts = set(nxt) - {b for _, b in edges}; out = []; seen = set()
    def walk(a):
        run = [a]
        while a in nxt and nxt[a]:
            b = nxt[a].pop();
            if (a, b) in seen: break
            seen.add((a, b)); run.append(b); a = b
            if b == run[0]: break
        return run
    for a in list(starts): out.append(walk(a))
    for a in list(nxt):
        while nxt[a]: out.append(walk(a))
    return [r for r in out if len(r) > 1]

def box(c, ax, ay, az):
    """A box centred c with half-axes ax, ay, az (vectors)."""
    P = np.array([c + sx * ax + sy * ay + sz * az for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)])
    F = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
    if np.linalg.det(np.stack([ax, ay, az])) < 0: F = F[:, ::-1]
    return P, F

def outward(P, F):
    """Wind a convex piece's faces to face away from its middle."""
    c = P.mean(0); n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); bad = (n * (P[F].mean(1) - c)).sum(1) < 0; F = F.copy(); F[bad] = F[bad][:, ::-1]; return F

def frame(c, u, v, n, w, h, bar, depth):
    """A buckle: a rectangular frame of four bars in the plane (u, v) facing n, w x h outside, with a prong."""
    items = []
    for su in (-1, 1): items.append(box(c + su * (w / 2 - bar / 2) * u, u * bar / 2, v * h / 2, n * depth / 2))
    for sv in (-1, 1): items.append(box(c + sv * (h / 2 - bar / 2) * v, u * w / 2, v * bar / 2, n * depth / 2))
    items.append(box(c + n * depth * .3, u * w / 2, v * bar * .3, n * depth * .3))
    P, F = join([(p, outward(p, f)) for p, f in items]); return P, F

def join(items):
    P, F, n = [], [], 0
    for p, f in items: P.append(p); F.append(f + n); n += len(p)
    return np.concatenate(P), np.concatenate(F)
