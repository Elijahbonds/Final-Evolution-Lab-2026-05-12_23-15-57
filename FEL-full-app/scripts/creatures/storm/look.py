# look.py: photographs of a set of parts or a mesh, by Blender's Cycles (bpy). Views are the monster's own: front is +Z.
import numpy as np, time
try: import bpy, mathutils
except ImportError: pass
MAT = {  # base colour (linear-ish sRGB hex), roughness, metal, glow
    'stone': ('#5f7386', .42, 0, 0), 'slate2': ('#76899a', .4, 0, 0), 'dark': ('#27313d', .3, 0, 0), 'paint': ('#7a4038', .35, 0, 0), 'paint2': ('#3f6d72', .35, 0, 0), 'white': ('#d9dccf', .5, 0, 0),
    'iron': ('#4a3a33', .45, .6, 0), 'rim': ('#e0602a', .4, .2, .05), 'water': ('#a9cfe0', .06, 0, .06), 'eye': ('#ffe9b0', .3, 0, 5), 'ember': ('#ff9a3c', .4, 0, 5), 'cloud': ('#5b6a7d', .75, 0, 0), 'black': ('#000000', 1, 0, 0)}
def lin(h): c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def reset(w, h, spp):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.device = 'CPU'; s.render.threads_mode = 'FIXED'; s.render.threads = 3
    s.render.resolution_x = w; s.render.resolution_y = h; s.view_settings.view_transform = 'Standard'; s.cycles.max_bounces = 4; return s
def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; c, r, me, g = MAT[name]; c = [*lin(c), 1]
    b.inputs['Base Color'].default_value = c; b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = me; b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = g; return m
def add(name, V, F, mat, smooth=True):
    V = np.asarray(V); me = bpy.data.meshes.new(name); me.from_pydata(np.c_[V[:, 0], -V[:, 2], V[:, 1]].tolist(), [], np.asarray(F).tolist()); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(material(mat) if isinstance(mat, str) else mat); return o
def light(kind, at, to, power, col, size=2):
    l = bpy.data.lights.new('l', kind); l.energy = power; l.color = lin(col)
    if kind == 'AREA': l.size = size
    if kind == 'SUN': l.angle = .15
    o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); a = mathutils.Vector((at[0], -at[2], at[1])); b = mathutils.Vector((to[0], -to[2], to[1])); o.location = a; o.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler(); return o
def storm_light(bg='#5d6470', floor=True):
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = [*lin(bg), 1]; w.node_tree.nodes['Background'].inputs[1].default_value = .75
    light('SUN', (3, 6, 4), (0, 0, 0), 2.2, '#dfe8f4'); light('AREA', (-4, 3.5, -3.5), (0, 1.8, 0), 420, '#9cc4ff', 2.5); light('AREA', (4, 2, -3), (0, 1.8, 0), 160, '#ffd9a8', 2)
    if floor: add('floor', [(-30, 0, -30), (30, 0, -30), (30, 0, 30), (-30, 0, 30)], [(3, 2, 1, 0)], floor_mat())
def floor_mat():
    m = bpy.data.materials.new('floor'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = [*lin('#565b62'), 1]; b.inputs['Roughness'].default_value = .5; return m
def camera(at, to, fov=30, ortho=None):
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); s.camera = o
    a = mathutils.Vector((at[0], -at[2], at[1])); b = mathutils.Vector((to[0], -to[2], to[1])); o.location = a; o.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler(); c.angle = np.radians(fov); c.clip_end = 500
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    return o
def shoot(path): s = bpy.context.scene; s.render.filepath = path; t = time.time(); bpy.ops.render.render(write_still=True); return time.time() - t
VIEWS = {'front': (0, 1.9, 9.5), 'side': (9.5, 1.9, 0), 'back': (0, 1.9, -9.5), 'three': (5.6, 2.6, 7.4)}
