// lane/homes-cities: the kit and the homes on their own in an empty scene (no city, no mode), for the eye. Built by look.mjs with esbuild.
import { Engine, Scene, ArcRotateCamera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4, MeshBuilder, StandardMaterial, ShadowGenerator, ImageProcessingConfiguration } from '@babylonjs/core';
import { homeSkin, homeView, loadHomeKit } from '@/lib/homes/view';
import { HOME_TEMPLATES } from '@/lib/homes/templates';
import { emptyBuild } from '@/lib/homes/doc';
import { THING_KINDS, THINGS } from '@/lib/homes/catalog';
import { trophiesOf } from '@/lib/homes/trophies';
(async () => {
  const q = new URLSearchParams(location.search), phone = q.get('phone') === '1', what = q.get('what') ?? 'cottage', inside = q.get('in') === '1';
  const canvas = document.getElementById('c'), engine = new Engine(canvas, true, { preserveDrawingBuffer: true }), scene = new Scene(engine);
  scene.clearColor = new Color4(0.78, 0.86, 0.92, 1);
  const hemi = new HemisphericLight('h', Vector3.Up(), scene); hemi.intensity = 0.85; hemi.groundColor = new Color3(0.5, 0.44, 0.4);
  const sun = new DirectionalLight('s', new Vector3(-0.6, -1, -0.5), scene); sun.intensity = 1.15; sun.diffuse = new Color3(1, 0.9, 0.75); sun.position = new Vector3(30, 50, 25);
  scene.imageProcessingConfiguration.toneMappingEnabled = false;
  const kit = await loadHomeKit(phone), skin = homeSkin(scene, phone, inside), view = homeView(scene, kit, skin, phone, 'look');
  let doc;
  if (what === 'things') {
    doc = emptyBuild('home.look'); let x = -14, z = -10, row = 0;
    for (const k of THING_KINDS) { const w = THINGS[k].w + 0.7; if (x + w > 15) { x = -14; z += 4.2; } doc.items.push({ id: `i.${k}`, k, at: [x + w / 2, 0, z], t: 0, col: THINGS[k].col }); x += w; }
  } else doc = HOME_TEMPLATES.find((t) => t.id === what).make();
  view.draw(doc, { mode: inside ? 'inside' : 'yard', trophies: trophiesOf({ flags: { 'chapter.ch01.done': true, 'sanctuary.ribbons': 2 }, mastery: [{ mode: 'a', name: 'Ones', tier: 3 }, { mode: 'b', name: 'Threes', tier: 1 }, { mode: 'c', name: 'Skate', tier: 4 }] }), night: Number(q.get('night') ?? 0) });
  if (!inside) { const g = MeshBuilder.CreateGround('g', { width: 60, height: 60 }, scene); const m = new StandardMaterial('g', scene); m.diffuseColor = new Color3(0.47, 0.68, 0.37); m.specularColor = Color3.Black(); g.material = m; g.receiveShadows = true;
    const sh = new ShadowGenerator(2048, sun); sh.usePercentageCloserFiltering = true; sh.bias = 0.002; for (const mm of scene.meshes) if (/solid/.test(mm.name)) sh.addShadowCaster(mm); }
  const n = (k, d) => Number(q.get(k) ?? d);
  const cam = new ArcRotateCamera('cam', (n('a', 60) * Math.PI) / 180, (n('b', 65) * Math.PI) / 180, n('r', 26), new Vector3(n('x', 0), n('y', 1.5), n('z', 0)), scene); cam.fov = 0.8; cam.minZ = 0.1;
  await scene.whenReadyAsync(); for (let i = 0; i < 3; i++) scene.render();
  window.__shot = (o) => { cam.alpha = (o.a * Math.PI) / 180; cam.beta = (o.b * Math.PI) / 180; cam.radius = o.r; cam.target.set(o.x ?? 0, o.y ?? 1.5, o.z ?? 0); cam.rebuildAnglesAndRadius; scene.render(); scene.render(); };
  window.__ready = { tris: view.tris(), meshes: scene.meshes.filter((m) => /look_/.test(m.name)).length };
})().catch((e) => { window.__ready = { err: String(e?.stack ?? e) }; });
