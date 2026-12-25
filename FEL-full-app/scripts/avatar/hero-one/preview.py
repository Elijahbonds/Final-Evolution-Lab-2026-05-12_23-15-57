# preview.py: Blender (Cycles, CPU) pictures of a built file without the game. The game's own pictures are the judge; this is the fast loop.
#   python -P preview.py <file.npz|glb> <out.jpg> [--views face,waist,full] [--pose bind|rest|up|crouch|<poses.json>#<clip@share> from scripts/probes/hero-one/poses.ts] [--px 700] [--spp 24]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hlib import *
import bpy, addon_utils, math, tempfile
from mathutils import Vector
A = sys.argv[1:]; opt = lambda k, d: A[A.index(k) + 1] if k in A else d
SRC, OUT = A[0], A[1]; PX = int(opt('--px', 640)); SPP = int(opt('--spp', 20)); VIEWS = opt('--views', 'face,waist,full').split(','); POSE = opt('--pose', 'rest'); CLAY = '--clay' in A; SHAPES = {k: float(v) for k, v in (q.split('=') for q in opt('--shapes', '').split(',') if q)}; CLEAN = '--clean' in A; CHART = '--chart' in A      # --shapes faceLong=.75,browRaise=1; --clean: the face without painted stubble; --chart: a checker on the skin's chart, whole body, no skin and no clothes shown
R = lambda ax, deg: axis_angle(ax, math.radians(deg)); X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
POSES = {
    'bind': {},
    'rest': {'LeftArm': R(Z, -68) @ R(Y, -8), 'RightArm': R(Z, 68) @ R(Y, 8), 'LeftForeArm': R(Y, -22), 'RightForeArm': R(Y, 22), 'LeftUpLeg': R(Z, 5), 'RightUpLeg': R(Z, -5)},
    'up': {'LeftArm': R(Z, 62), 'RightArm': R(Z, -62), 'LeftShoulder': R(Z, 18), 'RightShoulder': R(Z, -18), 'LeftUpLeg': R(Z, 5), 'RightUpLeg': R(Z, -5)},
    'crouch': {'Spine': R(X, 22), 'Spine1': R(X, 12), 'LeftUpLeg': R(X, -88) @ R(Z, 14), 'RightUpLeg': R(X, -88) @ R(Z, -14), 'LeftLeg': R(X, 105), 'RightLeg': R(X, 105), 'LeftArm': R(Y, -60) @ R(Z, -45), 'RightArm': R(Y, 60) @ R(Z, 45), 'LeftForeArm': R(Y, -40), 'RightForeArm': R(Y, 40)},
    'layup': {'LeftArm': R(Z, -60), 'RightArm': R(Z, -75), 'RightShoulder': R(Z, -20), 'RightUpLeg': R(X, -95), 'RightLeg': R(X, 95), 'LeftUpLeg': R(X, 12), 'Spine1': R(Y, 12)},
}
def game_pose(s): f, k = s.split('#'); q = json.load(open(f))[k]; return np.stack([np.array([*q[b][:12], 0, 0, 0, 1], float).reshape(4, 4) for b in BONES])   # scripts/probes/hero-one/poses.ts
g = Glb(SRC); bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable('cycles'); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP; sc.cycles.use_denoising = False; sc.cycles.seed = 1; sc.cycles.transparent_max_bounces = 64      # hair is a stack of see-through layers
try: sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
except Exception: pass
sc.view_settings.view_transform = 'AgX' if '--agx' in A else 'Standard'
tmp = tempfile.mkdtemp(); imgs = []
for i, im in enumerate(g.j.get('images', [])):
    v = g.j['bufferViews'][im['bufferView']]; q = Image.open(io.BytesIO(g.bin[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])); f = f'{tmp}/{i}.png'; q.save(f); imgs.append(f)
if CLEAN:
    k = next(m for m in g.j['materials'] if m['name'].startswith('skin') and 'clean' in m.get('extras', {}).get('felDress', {})); c_ = k['extras']['felDress']['clean']; hold = {'base': k['pbrMetallicRoughness']['baseColorTexture'], 'normal': k['normalTexture'], 'orm': k['pbrMetallicRoughness']['metallicRoughnessTexture']}
    for w_, t_ in hold.items():
        f = imgs[g.j['textures'][t_['index']]['extensions']['EXT_texture_webp']['source']]; im = Image.open(f).convert('RGB'); x0, y0, x1, y1 = c_['rect'] or (0, 0, 1, 1); b_ = [round(v * im.size[0]) for v in (x0, y0, x1, y1)]; im.paste(Image.open(os.path.join(os.path.dirname(SRC), c_[w_])).convert('RGB').resize((b_[2] - b_[0], b_[3] - b_[1])), b_[:2]); im.save(f)
def texsrc(t): x = g.j['textures'][t['index']]; return x.get('source', x.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
def material(m):
    M = bpy.data.materials.new(m['name']); M.use_nodes = True; nt = M.node_tree; bs = nt.nodes['Principled BSDF']; pb = m.get('pbrMetallicRoughness', {}); L = nt.links
    def tex(t, col):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(imgs[texsrc(t)], check_existing=True)
        if not col: n.image.colorspace_settings.name = 'Non-Color'
        s = t.get('extensions', {}).get('KHR_texture_transform')
        return n
    if CHART: n = nt.nodes.new('ShaderNodeTexChecker'); n.inputs[1].default_value = (.12, .3, .62, 1); n.inputs[2].default_value = (.8, .8, .78, 1); n.inputs[3].default_value = 82; u = nt.nodes.new('ShaderNodeTexCoord'); L.new(u.outputs[2], n.inputs[0]); L.new(n.outputs[0], bs.inputs['Base Color']); return M
    f = pb.get('baseColorFactor', [1, 1, 1, 1]); bs.inputs['Base Color'].default_value = (.6, .6, .6, 1) if CLAY else f; bs.inputs['Roughness'].default_value = pb.get('roughnessFactor', 1); bs.inputs['Metallic'].default_value = pb.get('metallicFactor', 0)
    if 'baseColorTexture' in pb and not CLAY:
        n = tex(pb['baseColorTexture'], True); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; L.new(n.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = f; L.new(mx.outputs[2], bs.inputs['Base Color'])
        if m.get('alphaMode', 'OPAQUE') != 'OPAQUE': L.new(n.outputs[1], bs.inputs['Alpha'])
    if 'metallicRoughnessTexture' in pb:
        n = tex(pb['metallicRoughnessTexture'], False); s = nt.nodes.new('ShaderNodeSeparateColor'); L.new(n.outputs[0], s.inputs[0]); L.new(s.outputs[1], bs.inputs['Roughness'])
    if 'normalTexture' in m:
        n = tex(m['normalTexture'], False); q = nt.nodes.new('ShaderNodeNormalMap'); q.inputs[0].default_value = m['normalTexture'].get('scale', 1); L.new(n.outputs[0], q.inputs[1]); L.new(q.outputs[0], bs.inputs['Normal'])
    bs.inputs['Specular IOR Level'].default_value = .5 * m.get('extensions', {}).get('KHR_materials_specular', {}).get('specularFactor', 1)
    if m['name'].startswith('skin'): bs.inputs['Subsurface Weight'].default_value = 0.12; bs.inputs['Subsurface Radius'].default_value = (.012, .004, .002); bs.inputs['Subsurface Scale'].default_value = 1
    if m['name'].startswith('eyes'): bs.inputs['Coat Weight'].default_value = 1; bs.inputs['Coat Roughness'].default_value = .03
    return M
mats = [material(m) for m in g.j.get('materials', [])]
lo = np.array([9.] * 3); hi = -lo; pts = {}
for n in g.j['nodes']:
    if 'mesh' not in n: continue
    if CHART != (n['name'] in ('Body', 'Body_under')) and (CHART or n['name'] == 'Body_under'): continue      # the skin under the clothes is never pictured
    d = g.prim(n['name']); d['p'] = d['p'] + sum((v * d['targets'][k] for k, v in SHAPES.items() if k in d['targets']), 0 * d['p'])
    if not pts: rig = Rig(d['ibm']); M = game_pose(POSE) if '.json#' in POSE else rig.pose(POSES[POSE])
    p, nr = skin(d['p'], dense_w(d['j'], d['w']), M, d['n']); pts[n['name']] = p; lo = np.minimum(lo, p.min(0)); hi = np.maximum(hi, p.max(0))
    c = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    me = bpy.data.meshes.new(n['name']); me.from_pydata(c(p).tolist(), [], d['idx'].tolist()); 
    u = me.uv_layers.new(name='uv'); uv = d['uv'][d['idx'].ravel()] if d['uv'] is not None else np.zeros((d['idx'].size, 2)); u.data.foreach_set('uv', np.stack([uv[:, 0], 1 - uv[:, 1]], 1).ravel())
    me.normals_split_custom_set_from_vertices(c(nr).tolist()); mt = g.j['meshes'][n['mesh']]['primitives'][0].get('material'); me.materials.append(mats[mt]) if mt is not None else None
    bpy.context.collection.objects.link(bpy.data.objects.new(n['name'], me))
head = skin(rig.at[[B['Head']]], np.eye(22)[[B['Head']]], M)[0]; hips = skin(rig.at[[B['Hips']]], np.eye(22)[[B['Hips']]], M)[0]; chest = skin(rig.at[[B['Spine2']]], np.eye(22)[[B['Spine2']]], M)[0]
def light(name, loc, e, size, col):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = e; l.size = size; l.color = col; o = bpy.data.objects.new(name, l); o.location = loc; o.rotation_euler = (Vector((0, 0, 1.2)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
dark = opt('--off', '').split(','); light_ = light; light = lambda n, *a: None if n in dark else light_(n, *a)
light('key', (-1.8, -2.6, 3.0), 170, 1.0, (1, .95, .88)); light('rim', (2.2, 2.2, 2.6), 160, .8, (.85, .92, 1)); light('fill', (2.6, -2.2, 1.4), 35, 2.5, (.8, .88, 1))
import warnings; warnings.filterwarnings("ignore"); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.36, .40, .46, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, float(lo[1]))); fl = bpy.data.materials.new('f'); fl.use_nodes = True; fl.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.12, .2, .3, 1); bpy.context.object.data.materials.append(fl)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); sc.camera = co; cam.sensor_fit = 'VERTICAL'
mid = (lo + hi) / 2
V = {   # target, distance, yaw (0 = in front), pitch, vertical fov, aspect
    'face': (head + [0, .09, .02], 1.0, 32, 2, 20, 1), 'front': (head + [0, .09, .02], 1.0, 0, 0, 20, 1), 'side': (head + [0, .09, 0], 1.0, 90, 0, 20, 1), 'headback': (head + [0, .09, 0], 1.0, 200, 8, 20, 1), 'eye': (head + [0, .10, .05], .6, 18, 0, 13, 1),
    'waist': (chest + [0, -.05, 0], 2.0, 28, 4, 27, .85), 'waistf': (chest + [0, -.05, 0], 2.0, 0, 2, 27, .85), 'waistb': (chest + [0, -.05, 0], 2.0, 200, 6, 27, .85), 'arm': (chest + [.2, .1, 0], 1.2, 70, 8, 27, 1),
    'armhole': (chest + [.17, -.01, .02], .62, 34, 6, 27, 1), 'armhole2': (chest + [-.17, -.01, .02], .62, -34, 6, 27, 1),
    'strap': (chest + [.10, .18, .05], .55, 20, 25, 27, 1), 'strapb': (chest + [-.10, .16, -.05], .6, 200, 25, 27, 1),
    'neck': (head + [0, -.02, 0], .8, 75, 5, 14, 1), 'neckb': (head + [0, -.03, 0], .8, 205, 8, 14, 1), 'chin': (head + [0, .0, .04], .8, 30, -25, 14, 1),
    'hips': (hips + [0, -.15, 0], 1.7, 25, 2, 27, .85), 'hipsb': (hips + [0, -.15, 0], 1.7, 205, 2, 27, .85), 'under': (hips + [0, -.2, 0], 1.5, 20, -28, 27, .85),
    'full': (mid, 4.6, 24, 6, 27, .55), 'fullb': (mid, 4.6, 204, 6, 27, .55), 'fulls': (mid, 4.6, 90, 6, 27, .55), 'play': (mid, 9, 30, 28, 14, .7),
    'shoe': (np.array([.09, lo[1] + .07, .06]), .8, 62, 18, 27, 1.3), 'shoes': (np.array([0, lo[1] + .08, .05]), .95, 20, 25, 27, 1.3), 'shoeb': (np.array([0, lo[1] + .08, .05]), .95, 160, 15, 27, 1.3), 'hand': (None, .5, 40, 10, 27, 1), 'fingers': (None, .48, 15, 62, 27, 1), 'nails': (None, .5, 75, 30, 27, 1),
}
shots = []
for v in VIEWS:
    t, dist, yaw, pit, fov, asp = V[v]
    if t is None: t = skin(rig.at[[B['LeftHand']]] + (0 if v == 'hand' else np.array([[.11, -.02, .02]])), np.eye(22)[[B['LeftHand']]], M)[0]
    y, q = math.radians(yaw), math.radians(pit); d = np.array([math.sin(y) * math.cos(q), math.sin(q), math.cos(y) * math.cos(q)]); e = t + d * dist
    co.location = (e[0], -e[2], e[1]); co.rotation_euler = (Vector((t[0], -t[2], t[1])) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.angle = math.radians(fov); sc.render.resolution_y = PX; sc.render.resolution_x = int(PX * asp); sc.render.filepath = f'{tmp}/{v}.png'; sc.render.image_settings.file_format = 'PNG'
    import contextlib
    bpy.ops.render.render(write_still=True); shots.append(Image.open(sc.render.filepath).convert('RGB'))
W_ = sum(s.width for s in shots); o = Image.new('RGB', (W_, PX)); x = 0
for s in shots: o.paste(s, (x, 0)); x += s.width
o.save(OUT, quality=90); print('preview', OUT)
