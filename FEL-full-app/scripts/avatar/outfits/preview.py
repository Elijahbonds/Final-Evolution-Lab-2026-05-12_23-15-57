# preview.py: a quick look at the parts on the body inside Blender (flat colours by channel), before any map is baked.
# It is the cutting-table mirror only: an outfit is judged in the game's renderer (scripts/probes/outfits), never here.
import numpy as np, bpy, math
from PIL import Image
COL = {'primary': (.36, .20, .10), 'secondary': (.12, .17, .15), 'trim': (.72, .55, .22), 'metal': (.8, .75, .5), 'fixed': (.16, .10, .07), 'yoke': (.30, .16, .08), 'skin': (.62, .45, .36)}

def obj(name, P, F, col, smooth=True):
    to = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
    me = bpy.data.meshes.new(name); me.from_pydata(to(np.asarray(P)).tolist(), [], np.asarray(F).tolist()); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    m = bpy.data.materials.new(name); m.use_nodes = True; bsdf = m.node_tree.nodes['Principled BSDF']; bsdf.inputs['Base Color'].default_value = (*col, 1); bsdf.inputs['Roughness'].default_value = .7
    me.materials.append(m); return o

def sheet(body, parts, out, views=((0, 'front'), (55, '3q'), (90, 'side'), (180, 'back')), size=(420, 700), samples=12, pose=None, lookat=(0, .9, 0), dist=3.6, hide_body=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = size
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .58, .62, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (math.radians(50), 0, math.radians(30)); sc.collection.objects.link(sun)
    Pb = body.P if pose is None else pose(body.P, body.W)
    F = body.F if hide_body is None else body.F[~hide_body[body.F].all(1)]
    obj('body', Pb, F, COL['skin'])
    for p in parts: obj(p['name'], p['P'] if pose is None else pose(p['P'], p['W']), p['F'], COL[p['chan']], smooth=p['sharp'] > 60)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 70
    ims = []
    for yaw, _ in views:
        a = math.radians(yaw); cam.location = (lookat[0] + dist * math.sin(a), -lookat[2] - dist * math.cos(a), lookat[1] + .15); cam.rotation_euler = (math.radians(88), 0, a)
        sun.rotation_euler = (math.radians(50), 0, a + math.radians(30))
        sc.render.filepath = f'{out}.{yaw}.png'; bpy.ops.render.render(write_still=True); ims.append(Image.open(sc.render.filepath).convert('RGB'))
    W = Image.new('RGB', (size[0] * len(ims), size[1]))
    for i, im in enumerate(ims): W.paste(im, (i * size[0], 0))
    W.save(out + '.png'); return out + '.png'
