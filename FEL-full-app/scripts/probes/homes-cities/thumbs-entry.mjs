// lane/homes-cities: one picture of every thing and part on the shelf, from the kit itself (thumbs.mjs packs them into one sheet).
import { Engine, Scene, ArcRotateCamera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4 } from '@babylonjs/core';
import { homeSkin, heldView, loadHomeKit } from '@/lib/homes/view';
import { buildThing } from '@/lib/homes/build';
import { THINGS } from '@/lib/homes/catalog';
import { TransformNode } from '@babylonjs/core';
(async () => {
  const canvas = document.getElementById('c'), engine = new Engine(canvas, true, { preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: false }), scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  const h = new HemisphericLight('h', Vector3.Up(), scene); h.intensity = 0.95; h.groundColor = new Color3(0.55, 0.5, 0.46); const s = new DirectionalLight('s', new Vector3(-0.5, -1, -0.8), scene); s.intensity = 0.9;
  const kit = await loadHomeKit(false, true), skin = homeSkin(scene, false, false), v = heldView(scene, skin, new TransformNode('r', scene)), cam = new ArcRotateCamera('c', 1.05, 1.15, 5, Vector3.Zero(), scene); cam.fov = 0.5; cam.minZ = 0.05;
  await scene.whenReadyAsync();
  window.__one = (k) => {
    v.draw(buildThing(kit, { k, col: THINGS[k]?.col ?? (k === 'wall_door' ? 14 : k === 'fence' || k === 'gate' ? 1 : 0), t: 0 }, 19)); let lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const m of v.root.getChildMeshes()) { m.refreshBoundingInfo(); const b = m.getBoundingInfo().boundingBox; lo = lo.map((q, i) => Math.min(q, b.minimum.asArray()[i])); hi = hi.map((q, i) => Math.max(q, b.maximum.asArray()[i])); }
    cam.target.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); cam.radius = (Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 / Math.sin(0.25)) * 0.92; scene.render(); scene.render(); return canvas.toDataURL('image/png');
  };
  window.__ready = true;
})().catch((e) => { window.__ready = String(e?.stack ?? e); });
