# build.py: one tailored outfit, start to finish, no hand steps (docs/OUTFITS.md §6 has the install and the commands).
#   <python with bpy> scripts/avatar/outfits/build.py <outfit_id> [--body male|female|both] [--size 1024] [--out public/models/outfits]
# For each kit body: cut the parts (the outfit's own module, e.g. adventurer_first.py) -> unwrap -> bake the maps in Cycles (normal
# with the weave and the quilting, ambient occlusion, base, roughness/metal, the colour mask) -> write
#   <out>/<id>/<id>-<body>.glb          1024 maps: the intake file (scripts/outfit-validate.ts) AND the file the game draws
#   <out>/<id>/<id>-<body>.mobile.glb   the same cloth with 512 maps (the phone rows' texture budget)
#   <out>/<id>/<id>-<body>.mask.png     R main, G second, B trim, A metal
# HOW THE COLOURS LAND. The base map is a neutral cloth (weave, wear, baked shade) and each vertex says which colour channel it
# belongs to in TEXCOORD_1.x: (k + .5) / 6 for k = main, second, trim, metal, fixed, yoke (the main colour, or the trim under the 'Shoulders' trim option). The game multiplies the base by the player's
# colour for that channel (lib/babylon/creator/clothes/tailored.ts); `fixed` is leather, which keeps the colour painted in the base.
import sys, os, io, json, math, time, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, bmesh
from PIL import Image
import glb, tailor
from tailor import vnormals, unit

A = sys.argv[1:]; opt = lambda k, d=None: A[A.index(k) + 1] if k in A else d
APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'))
OID = A[0]; SIZE = int(opt('--size', 1024)); OUT = opt('--out', os.path.join(APP, 'public/models/outfits')); BODIES = ['male', 'female'] if opt('--body', 'both') == 'both' else [opt('--body')]
CHAN = ['primary', 'secondary', 'trim', 'metal', 'fixed', 'yoke']
SLOT_MAT = {'tops': 'jersey', 'coat': 'jersey', 'layer': 'jersey', 'shorts': 'shorts', 'shoes': 'shoes', 'socks': 'sock', 'gloves': 'gloves'}
# material kinds: base colour (linear; a tinted channel's base is a light neutral the player's colour multiplies), roughness, metal, bump recipe
MATS = {
    'wool':    dict(base=(.80, .80, .80), rough=.92, metal=0, bump='weave'),
    'wool2':   dict(base=(.50, .50, .50), rough=.94, metal=0, bump='weave'),
    'twill':   dict(base=(.70, .70, .70), rough=.88, metal=0, bump='twill'),
    'quilt':   dict(base=(.86, .86, .86), rough=.80, metal=0, bump='quilt'),
    'braid':   dict(base=(.92, .92, .92), rough=.62, metal=0, bump='braid'),
    'leather': dict(base=(.105, .052, .026), rough=.50, metal=0, bump='leather'),
    'suede':   dict(base=(.20, .115, .060), rough=.86, metal=0, bump='weave'),
    'sole':    dict(base=(.020, .016, .014), rough=.90, metal=0, bump='leather'),
    'metal':   dict(base=(.95, .95, .95), rough=.40, metal=.55, bump='none'),
}
WEAVE_K = math.pi / .0034
UV_LENGTH = .40
t0 = time.time()
def say(*a): print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)
to_b = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)          # this file's space -> Blender's (z up)

def sharpen(p):
    """Split a part along its hard edges, so a belt's corner is a corner and a sleeve is round."""
    bm = bmesh.new(); src = bm.verts.layers.int.new('src'); vs = []
    for i, q in enumerate(p['P']): v = bm.verts.new(q); v[src] = i; vs.append(v)
    fl = bm.faces.layers.int.new('src')
    for k, f in enumerate(p['F']):
        try: bm.faces.new([vs[j] for j in f])[fl] = k
        except ValueError: pass
    bm.normal_update()
    if p['sharp'] < 180:
        hard = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(p['sharp'])]
        if hard: bmesh.ops.split_edges(bm, edges=hard)
    bm.verts.index_update(); s = np.array([v[src] for v in bm.verts]); F = np.array([[v.index for v in f.verts] for f in bm.faces], np.int64); kept = np.array([f[fl] for f in bm.faces]); bm.free()
    return p['P'][s], F, p['W'][s], p['uvw'][kept], (None if p.get('uvf') is None else np.asarray(p['uvf'])[kept])

def material(kind):
    d = MATS[kind]; m = bpy.data.materials.new(kind); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; Lk = nt.links.new
    for n in list(N): N.remove(n)
    out = N.new('ShaderNodeOutputMaterial'); bsdf = N.new('ShaderNodeBsdfPrincipled'); em = N.new('ShaderNodeEmission'); img = N.new('ShaderNodeTexImage'); N.active = img
    geo = N.new('ShaderNodeNewGeometry'); bump = N.new('ShaderNodeBump'); bump.inputs['Distance'].default_value = .0012; bump.inputs['Strength'].default_value = 1
    def noise(scale, detail=2.0, rough=.55):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; Lk(geo.outputs['Position'], n.inputs['Vector']); return n.outputs['Fac']
    def math_(op, a, b=None, v=None):
        n = N.new('ShaderNodeMath'); n.operation = op
        for k, x in enumerate((a, b)):
            if x is None: continue
            if isinstance(x, (int, float)): n.inputs[k].default_value = x
            else: Lk(x, n.inputs[k])
        return n.outputs[0]
    sep = N.new('ShaderNodeSeparateXYZ'); Lk(geo.outputs['Position'], sep.inputs[0]); x, y, z = sep.outputs
    b = d['bump']; shade = None
    if b == 'weave':                                        # a woollen twill: two sets of diagonal ribs 3.4 mm apart, broken up by the yarn's own unevenness
        r1 = math_('ABSOLUTE', math_('SINE', math_('MULTIPLY', math_('ADD', math_('ADD', x, y), z), WEAVE_K))); r2 = math_('ABSOLUTE', math_('SINE', math_('MULTIPLY', math_('ADD', math_('SUBTRACT', x, y), math_('MULTIPLY', z, -1)), WEAVE_K * .5)))
        h = math_('ADD', math_('ADD', math_('MULTIPLY', r1, .50), math_('MULTIPLY', r2, .22)), math_('ADD', math_('MULTIPLY', noise(700, 3), .22), math_('MULTIPLY', noise(26, 2), .55))); shade = noise(9, 2)
    elif b == 'twill': h = math_('ADD', math_('MULTIPLY', math_('SINE', math_('MULTIPLY', math_('ADD', math_('ADD', x, y), z), 2600)), .22), math_('MULTIPLY', noise(30, 2), 2.0)); shade = noise(12, 2)
    elif b == 'quilt':
        k = 105; a_ = math_('ABSOLUTE', math_('SINE', math_('MULTIPLY', math_('ADD', x, z), k))); b_ = math_('ABSOLUTE', math_('SINE', math_('MULTIPLY', math_('SUBTRACT', x, z), k)))
        pil = math_('POWER', math_('MULTIPLY', a_, b_), .45); h = math_('ADD', math_('MULTIPLY', pil, 3.2), math_('MULTIPLY', noise(600, 2), .3)); shade = pil
    elif b == 'braid': h = math_('ADD', math_('MULTIPLY', math_('SINE', math_('MULTIPLY', math_('ADD', math_('ADD', x, y), z), 1500)), .8), math_('MULTIPLY', noise(300, 2), .4))
    elif b == 'leather':
        v = N.new('ShaderNodeTexVoronoi'); v.feature = 'DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value = 420; Lk(geo.outputs['Position'], v.inputs['Vector'])
        h = math_('ADD', math_('ADD', math_('MULTIPLY', math_('MINIMUM', v.outputs['Distance'], .10), 1.4), math_('MULTIPLY', noise(1400, 2), .12)), math_('MULTIPLY', noise(40, 3), .7)); shade = noise(22, 3)   # grain cells, pores, slow creases
    else: h = None
    if h is not None: Lk(h, bump.inputs['Height']); Lk(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = d['rough']
    # the three flat passes are emission colours, switched by build.py through these value nodes
    col = N.new('ShaderNodeCombineColor'); base = d['base']
    if shade is not None:                                   # the cloth is not one flat value: a slow drift of shade, as a worn coat has
        f = math_('ADD', .86, math_('MULTIPLY', shade, .28))
        for k in range(3): Lk(math_('MULTIPLY', f, base[k]), col.inputs[k])
    else:
        for k in range(3): col.inputs[k].default_value = base[k]
    rm = N.new('ShaderNodeCombineColor'); rm.inputs[0].default_value = 0; rm.inputs[1].default_value = d['rough']; rm.inputs[2].default_value = d['metal']
    if b == 'leather': Lk(math_('ADD', d['rough'] - .06, math_('MULTIPLY', noise(60, 3), .12)), rm.inputs[1])
    m['fel_base'] = col.name; m['fel_rm'] = rm.name; m['fel_em'] = em.name; m['fel_bsdf'] = bsdf.name; m['fel_out'] = out.name; m['fel_img'] = img.name
    Lk(bsdf.outputs[0], out.inputs[0]); return m

def bake_all(ob, mats, chan_of_mat, size, body_ob):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.render.bake.margin = max(4, size // 128); sc.render.bake.use_clear = True
    if sc.world is None: sc.world = bpy.data.worlds.new('w')
    img = bpy.data.images.new('bake', size, size, alpha=False, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    for m in mats: m.node_tree.nodes[m['fel_img']].image = img
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    def grab():
        a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a); return np.flipud(a.reshape(size, size, 4)[..., :3]).copy()
    def emit(source):
        for m in mats:
            nt = m.node_tree; em = nt.nodes[m['fel_em']]; out = nt.nodes[m['fel_out']]
            for l in list(em.inputs[0].links): nt.links.remove(l)
            if isinstance(source, str): nt.links.new(nt.nodes[m[source]].outputs[0], em.inputs[0])
            else: em.inputs[0].default_value = (*source(m), 1)
            nt.links.new(em.outputs[0], out.inputs[0])
        sc.cycles.samples = 2; bpy.ops.object.bake(type='EMIT'); return grab()
    out = {}
    sc.cycles.samples = 6; bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT'); out['normal'] = grab(); say('  normal')
    body_ob.hide_render = False; sc.cycles.samples = 48; bpy.ops.object.bake(type='AO'); out['ao'] = grab(); say('  ao')
    out['base'] = emit('fel_base'); out['rm'] = emit('fel_rm')
    one = {'primary': (1, 0, 0), 'yoke': (1, 0, 0), 'secondary': (0, 1, 0), 'trim': (0, 0, 1), 'metal': (1, 1, 0), 'fixed': (0, 0, 0)}
    out['mask'] = emit(lambda m: one[chan_of_mat[m.name]]); say('  flats')
    for m in mats:
        nt = m.node_tree; nt.links.new(nt.nodes[m['fel_bsdf']].outputs[0], nt.nodes[m['fel_out']].inputs[0])
    return out

def png(a, mode='RGB', size=None, jpeg=False):
    im = Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8), mode)
    if size and size != im.size[0]: im = im.resize((size, size), Image.LANCZOS)
    b = io.BytesIO()
    if jpeg: im.convert('RGB').save(b, 'JPEG', quality=90, subsampling=0)
    else: im.save(b, 'PNG', optimize=True)
    return b.getvalue()
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)

def sew(maps, lines, parts, P, F, fp, uv, lf, size):
    """Stitched seams, sewn into the baked maps: each line of the design (a hem, a belt's edge) is found on its part's surface, and
    a row of stitches (3.2 mm of thread, 2 mm of gap, in a shallow groove) is drawn where it lies in the map: raised in the normal
    map, lighter in the base, the groove a little darker. Returns how many stitches landed."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    from PIL import ImageDraw, ImageFilter
    th = Image.new('L', (size, size), 0); gr = Image.new('L', (size, size), 0); dt, dg = ImageDraw.Draw(th), ImageDraw.Draw(gr); names = [p['name'] for p in parts]; count = 0
    for name, pts in lines:
        if name not in names: continue
        fi = np.nonzero(fp == names.index(name))[0]; tree = BVHTree.FromPolygons([Vector(p) for p in P], F[fi].tolist())
        seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; s_ = np.arange(0, seg[-1], .0008); q = np.stack([np.interp(s_, seg, pts[:, k]) for k in range(3)], 1); px = []
        for p in q:
            loc, _, k, d = tree.find_nearest(Vector(p)); f = fi[k]; a, b, c = P[F[f]]; v0, v1, v2 = b - a, c - a, np.array(loc) - a
            d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; den = d00 * d11 - d01 * d01 or 1e-12; v = (d11 * d20 - d01 * d21) / den; w = (d00 * d21 - d01 * d20) / den
            t = (1 - v - w) * uv[lf[f, 0]] + v * uv[lf[f, 1]] + w * uv[lf[f, 2]]; px.append((t[0] * size, (1 - t[1]) * size, d))
        for i in range(len(px) - 1):
            (x0, y0, d0), (x1, y1, d1) = px[i], px[i + 1]
            if max(d0, d1) > .012 or abs(x1 - x0) + abs(y1 - y0) > 6: continue
            dg.line([(x0, y0), (x1, y1)], fill=255, width=max(2, size // 700))
            if (s_[i] % .0052) < .0032: dt.line([(x0, y0), (x1, y1)], fill=255, width=max(1, size // 1100)); count += (s_[i] % .0052) < .0008
    T = np.asarray(th.filter(ImageFilter.GaussianBlur(.55)), np.float32) / 255; Gv = np.asarray(gr.filter(ImageFilter.GaussianBlur(1.1)), np.float32) / 255
    h = T * 1.0 - Gv * .55; gy, gx = np.gradient(h); n = maps['normal'] * 2 - 1; k = 1.6
    n[..., 0] -= k * gx; n[..., 1] += k * gy; n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6); maps['normal'] = n * .5 + .5
    b = maps['base']; maps['base'] = b * (1 - .22 * Gv[..., None]) + T[..., None] * (.07 + .45 * b); maps['ao'] = maps['ao'] * (1 - .25 * Gv[..., None])
    say('  sewn:', count, 'stitches on', len(lines), 'seams'); return count

def build(sex):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body = tailor.Body(os.path.join(APP, f'public/models/candidates/fel-kit-{sex}.glb')); design = importlib.import_module(OID); parts = design.build(body); say(sex, 'cut', len(parts), 'parts,', sum(len(p['F']) for p in parts), 'triangles')
    # one object, a material slot per kind of cloth
    kinds = sorted({(p['mat'], p['chan']) for p in parts}); P, F, W, fm, fp, vp, n, fw, own = [], [], [], [], [], [], 0, [], []
    for pi, p in enumerate(parts):
        p_, f_, w_, fw_, uf_ = sharpen(p); fw.append(fw_); own.append(uf_); P.append(p_); F.append(f_ + n); W.append(w_); fm += [kinds.index((p['mat'], p['chan']))] * len(f_); fp += [pi] * len(f_); vp += [pi] * len(p_); n += len(p_)
    P = np.concatenate(P); F = np.concatenate(F); W = np.concatenate(W); fm = np.array(fm); fp = np.array(fp); vp = np.array(vp); fw = np.concatenate(fw); N = vnormals(P, F)
    if '--parts' in A: print('  ' + ', '.join(f"{p['name']} {int((fp == i).sum())}" for i, p in enumerate(parts)))
    me = bpy.data.meshes.new('outfit'); me.from_pydata(to_b(P).tolist(), [], F.tolist()); me.update(); ob = bpy.data.objects.new('outfit', me); bpy.context.scene.collection.objects.link(ob)
    mats = []; chan_of = {}
    for k, (mk, ch) in enumerate(kinds): m = material(mk); m.name = f'{mk}.{ch}'; chan_of[m.name] = ch; me.materials.append(m); mats.append(m)
    me.polygons.foreach_set('material_index', fm.tolist()); me.polygons.foreach_set('use_smooth', [True] * len(F))
    me.normals_split_custom_set_from_vertices(to_b(N).tolist()) if hasattr(me, 'normals_split_custom_set_from_vertices') else None
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); me.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0035, area_weight=0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    # the texels go where the eye goes: each island is scaled by its faces' share (the inside of a hem, trousers under a coat), then
    # everything is packed again, tight (smart project alone left two thirds of the map empty)
    from bpy_extras import mesh_utils
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); lf = np.array([list(pl.loop_indices) for pl in me.polygons])
    Pb = P[F]; area = np.linalg.norm(np.cross(Pb[:, 1] - Pb[:, 0], Pb[:, 2] - Pb[:, 0]), axis=1) / 2
    # a lofted piece brings its own flat pattern (metres): laid in at the scale Blender gave the pieces it unwrapped
    has = np.array([own[i] is not None for i in fp]); e1 = uv[lf[:, 1]] - uv[lf[:, 0]]; e2 = uv[lf[:, 2]] - uv[lf[:, 0]]; ua = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
    k_uv = math.sqrt(float(ua[~has].sum() / area[~has].sum()))
    for i, uf in enumerate(own):
        if uf is None: continue
        # a long piece (a belt, a hem's piping, a yoke) is cut into lengths: one strip a metre long would set the scale of the whole map
        uf = uf.copy(); c = np.floor((uf[..., 0].min(1) + 1e-6) / UV_LENGTH); uf[..., 0] -= (c * UV_LENGTH)[:, None]; uf[..., 1] += (c * (np.ptp(uf[..., 1]) + .05))[:, None]
        uv[lf[fp == i].reshape(-1)] = (uf.reshape(-1, 2) * k_uv + [3.0 * i, 0]).astype(np.float32)
    me.uv_layers.active.data.foreach_set('uv', uv.reshape(-1))
    isls = mesh_utils.mesh_linked_uv_islands(me)
    for isl in isls:
        isl = np.array(isl); k = math.sqrt(float((fw[isl] * area[isl]).sum() / max(area[isl].sum(), 1e-12))); lo = lf[isl].reshape(-1); c = uv[lo].mean(0); uv[lo] = c + (uv[lo] - c) * k
    me.uv_layers.active.data.foreach_set('uv', uv.reshape(-1)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    try: bpy.ops.uv.pack_islands(rotate=True, margin=.0025, shape_method='CONCAVE')
    except TypeError: bpy.ops.uv.pack_islands(rotate=True, margin=.0025)
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); lv = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', lv)
    lf = np.array([list(pl.loop_indices) for pl in me.polygons]); assert (lv[lf] == F).all(), 'Blender reordered the mesh'
    e1 = uv[lf[:, 1]] - uv[lf[:, 0]]; e2 = uv[lf[:, 2]] - uv[lf[:, 0]]; ua = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2; seen = fw > .9
    say('  unwrapped: uv area', round(float(ua.sum()), 3), '| a seen face gets', round(1000 * math.sqrt(float(area[seen].sum() / max(ua[seen].sum(), 1e-9))) / SIZE, 2), 'mm a texel at', SIZE)
    if '--uv-only' in A:
        from PIL import ImageDraw
        im = Image.new('RGB', (1024, 1024), 'black'); dr = ImageDraw.Draw(im)
        for k, l3 in enumerate(lf): dr.polygon([(float(uv[l][0]) * 1024, (1 - float(uv[l][1])) * 1024) for l in l3], fill=(90, 90, 90) if fw[k] < .9 else (200, 200, 200), outline=(255, 120, 0) if own[fp[k]] is None else (0, 160, 255))
        im.save(os.path.join(OUT, f'uv-{sex}.png'))
    if '--uv-only' in A:
        ext = np.ptp(uv[lf], axis=1).max(1); ratio = ua / np.maximum(area, 1e-12)
        for i, p in enumerate(parts):
            m = fp == i; print(f"   {p['name']:16s} faces {int(m.sum()):5d} uvA {ua[m].sum():.4f} A {area[m].sum():.4f} k {math.sqrt(ua[m].sum() / max(area[m].sum(), 1e-9)):.2f} maxext {ext[m].max():.3f}")
    if '--uv-only' in A: print('  islands', len(isls), 'uv box', uv.min(0), uv.max(0)); return
    hr = design.hide(body); hid = design.hidden(body); bf = body.F[~hid[body.F].all(1)]
    bme = bpy.data.meshes.new('body'); bme.from_pydata(to_b(body.P).tolist(), [], bf.tolist()); bob = bpy.data.objects.new('body', bme); bpy.context.scene.collection.objects.link(bob)
    maps = bake_all(ob, mats, chan_of, SIZE, bob)
    # the final vertices: one per (vertex, uv) pair
    key = np.concatenate([lv[:, None], np.round(uv * 8192).astype(np.int64)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    # THE BULK MAP (docs/OUTFITS.md §9): where each vertex is held on the body, in rest space. Cloth: the skin nearest to the vertex.
    # A hard piece (the design's HARD groups): ONE point for the whole group, the skin nearest to its middle, so it moves rigidly.
    from mathutils import Vector
    anchor = np.array([body.tree.find_nearest(Vector(q))[0][:] for q in P]); hard = getattr(design, 'HARD', {}); names = [p['name'] for p in parts]
    for g, members in hard.items():
        m = np.isin(vp, [names.index(k) for k in members if k in names])
        if m.any(): anchor[m] = np.array(body.tree.find_nearest(Vector(P[m].mean(0)))[0][:])
    say('  bulk map:', len(anchor), 'anchors,', len(hard), 'hard groups, furthest cloth vertex from its skin', round(float(np.linalg.norm(anchor - P, axis=1).max() * 1000)), 'mm')
    # THE SWING (docs/OUTFITS.md §9): per vertex, up to four of the outfit's OWN swing bones and their weights (zero on a vertex that does not swing)
    sw = getattr(body, 'swing', None); SJ = np.zeros((len(P), 4)); SW = np.zeros((len(P), 4))
    if sw:
        for i, p in enumerate(parts):
            m = vp == i; r = sw['weights'](p['name'], P[m])
            if r is not None: SJ[m], SW[m] = r
        say('  swing:', len(sw['info']['chains']), 'chains,', int((SW.sum(1) > 0).sum()), 'vertices swing,', len(sw['info']['capsules']), 'capsules', [(c['bone'], c['r']) for c in sw['info']['capsules']])
    v_of = lv[first]; P2 = P[v_of]; N2 = N[v_of]; W2 = W[v_of]; A2 = anchor[v_of]; SJ2 = SJ[v_of]; SW2 = SW[v_of]; UV2 = np.stack([uv[first][:, 0], 1 - uv[first][:, 1]], 1); F2 = inv[lf]; part_of = vp[v_of]
    if '--report' in A:                                     # how dark each part was baked (a part far below the rest is a fault: faces inside other cloth, or a cup the light cannot reach)
        aoc = maps['ao'][..., 0]; px = np.clip((uv[lf].mean(1) * [1, 1] * SIZE).astype(int), 0, SIZE - 1); fa = aoc[SIZE - 1 - px[:, 1], px[:, 0]]
        for i, p in enumerate(parts):
            m = (fp == i) & (fw > .9)
            if m.any(): print(f"   ao {p['name']:16s} mean {fa[m].mean():.2f} p10 {np.percentile(fa[m], 10):.2f} min {fa[m].min():.2f}")
    sewn = sew(maps, getattr(design, 'STITCH', []), parts, P, F, fp, uv, lf, SIZE)
    ao = maps['ao'][..., :1]; base = srgb(np.clip(maps['base'] * (.42 + .58 * ao), 0, 1)); orm = np.concatenate([ao, maps['rm'][..., 1:3]], 2)
    mk = maps['mask']; metal = np.minimum(mk[..., 0], mk[..., 1]); mask = np.stack([mk[..., 0] - metal, mk[..., 1] - metal, mk[..., 2], metal], 2)
    d = os.path.join(OUT, OID); os.makedirs(d, exist_ok=True); stem = f'{OID}-{sex}'
    open(os.path.join(d, stem + '.mask.png'), 'wb').write(png(mask, 'RGBA'))
    meshes = []
    for slot in ('coat', 'tops', 'layer', 'shorts', 'shoes', 'socks', 'gloves'):
        pis = [i for i, p in enumerate(parts) if p['slot'] == slot]
        if not pis: continue
        vm = np.isin(part_of, pis); idx = -np.ones(len(P2), int); idx[vm] = np.arange(vm.sum()); fsel = F2[vm[F2[:, 0]]]
        ch = np.array([CHAN.index(parts[i]['chan']) for i in part_of[vm]])
        meshes.append(dict(name=f'Kit_{slot}_{OID}', material=f'{SLOT_MAT[slot]}.{OID}', mask=stem + '.mask.png', P=P2[vm], N=N2[vm], UV=UV2[vm], UV2=np.stack([(ch + .5) / len(CHAN), np.full(len(ch), .5)], 1), W=W2[vm], A=A2[vm], SJ=SJ2[vm] if sw else None, SW=SW2[vm] if sw else None, F=idx[fsel]))
    M = body.src['M']; info = dict(id=OID, body=sex, hide=hr, tris=int(len(F2)), channels=CHAN, bodyTop=round(body.L['top'], 4), bulk='_FEL_ANCHOR', local=dict(scale=float(np.cbrt(np.linalg.det(M[:3, :3]))), offset=[float(v) for v in M[:3, 3]]))
    if sw: info['swing'] = sw['info']
    for suffix, size in (('', SIZE), ('.mobile', 512)):                  # the roughness/metal/occlusion map carries no fine detail: half size on the big file
        images = {'base': png(base, size=size, jpeg=True), 'normal': png(maps['normal'], size=size, jpeg=True), 'orm': png(orm, size=max(512, size // 2), jpeg=True)}
        glb.write(os.path.join(d, stem + suffix + '.glb'), body.src, meshes, images, extras={'felOutfit': info})
    say(sex, 'written', {m['name']: len(m['F']) for m in meshes}, 'total', len(F2), 'verts', len(P2), os.path.getsize(os.path.join(d, stem + '.glb')) // 1024, 'KB')
    if '--keep-maps' in A:
        for k, a in (('base', base), ('normal', maps['normal']), ('orm', orm), ('ao', np.repeat(ao, 3, 2))): open(os.path.join(opt('--keep-maps'), f'{stem}.{k}.png'), 'wb').write(png(a))

for sex in BODIES: build(sex)
