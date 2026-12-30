// RICH-NATURE test page (lane/rich-nature, 2026-12-30). The small test scene, twice: `on` = the nature set through its own switch
// (art.natureOne set to 1 here, on this page only), off = today's kit models on today's kind of ground, on the same spots. The page
// exposes `shot({ on, tier, views, w, h })` → the pictures and what the set costs (draws, triangles, texture memory, build time), and `fly({ on, tier })` for a live look.
import { Color3, Color4, DirectionalLight, Engine, HemisphericLight, Mesh, Scene, SceneLoader, StandardMaterial, TransformNode, UniversalCamera, Vector3, VertexData } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { groundTextureFor, TILE_M } from '@/lib/babylon/visual/groundTextures';
import { LATE_SUN, SHOWCASE_RECT, SHOWCASE_VIEWS, mountNatureShowcase, showcaseLayout, showcaseSky, type NatureKind, type NatureShowcase } from '@/lib/babylon/visual/nature';

setFeelUser(true); setFeelSession(null);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: false });
const layout = showcaseLayout();
/** Today's file for each kind (the Coast's own choices where it has one), stood at the size the Coast stands them (zoneLayout: palms 4.4 to 5.6, zoneDressing: bushes 1.4 to 1.6). */
const OLD: Partial<Record<NatureKind, string>> = { palmTall: 'tree_palmTall', palmFeather: 'tree_palmBend', shadeTree: 'tree_oak', bloomTree: 'tree_default', cypress: 'tree_pineTallA', bush: 'plant_bushLarge', bushBloom: 'plant_bush', stone: 'rock_largeA' };

async function oldLook(scene: Scene): Promise<void> {
  const hemi = new HemisphericLight('h', new Vector3(0, 1, 0), scene); hemi.intensity = 0.75; hemi.groundColor = new Color3(0.5, 0.42, 0.34);
  const sun = new DirectionalLight('s', new Vector3(-LATE_SUN.sunTo[0], -LATE_SUN.sunTo[1], -LATE_SUN.sunTo[2]), scene); sun.intensity = 1.2; sun.diffuse = new Color3(1, 0.86, 0.66);
  // the ground as the Coast lays it: flat, the app's sand picture, tinted per vertex for grass and path
  const { x0, z0, width, depth } = SHOWCASE_RECT, n = 48, pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = x0 + (i / n) * width, z = z0 + (j / n) * depth, m = layout.surfaceAt(x, z), k = Math.max(m.sand ?? 0, m.grass ?? 0, m.dirt ?? 0, m.paving ?? 0);
    const c = k === m.paving ? [0.62, 0.6, 0.58] : k === m.grass ? [0.42, 0.62, 0.3] : k === m.dirt ? [0.66, 0.5, 0.36] : [1, 0.95, 0.82];
    pos.push(x, 0, z); nor.push(0, 1, 0); uv.push(i / n, j / n); col.push(c[0], c[1], c[2], 1);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  const g = new Mesh('old_ground', scene), vd = new VertexData(); vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.colors = col; vd.indices = idx; vd.applyToMesh(g);
  const gm = new StandardMaterial('old_ground', scene); gm.diffuseTexture = groundTextureFor(scene, 'sand', width / TILE_M.sand, depth / TILE_M.sand); gm.specularColor = Color3.Black(); g.material = gm;
  for (const [kind, file] of Object.entries(OLD) as [NatureKind, string][]) {
    const res = await SceneLoader.ImportMeshAsync('', '/models/props/nature/', `${file}.glb`, scene), root = res.meshes[0];
    const parts = res.meshes.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0); let top = 0;
    for (const m of parts) { m.computeWorldMatrix(true); top = Math.max(top, m.getBoundingInfo().boundingBox.maximumWorld.y); }
    void top; const k = kind === 'bush' || kind === 'bushBloom' ? 1.5 : kind === 'stone' ? 1.2 : 4.8;
    for (const p of layout.placements) {
      if (p.kind !== kind) continue;
      const t = new TransformNode('old', scene); t.position.set(p.x, 0, p.z); t.rotation.y = p.yaw ?? 0; const s = k * (p.scale ?? 1); t.scaling.set(s, s * (p.tall ?? 1), s);
      for (const m of parts) { const inst = m.createInstance('old_i'); inst.parent = t; }
    }
    root.setEnabled(false); for (const m of parts) m.isVisible = false;
  }
}

let live: { scene: Scene; show: NatureShowcase | null } | null = null;
async function build(on: boolean, tier: string): Promise<{ scene: Scene; show: NatureShowcase | null; cam: UniversalCamera; buildMs: number }> {
  live?.show?.dispose(); live?.scene.dispose();
  const scene = new Scene(engine); scene.metadata = { felTier: tier }; scene.clearColor = new Color4(0.5, 0.62, 0.8, 1); scene.skipPointerMovePicking = true;
  const cam = new UniversalCamera('c', new Vector3(0, 2, -10), scene); cam.minZ = 0.1; cam.maxZ = 2000; cam.fov = 0.9;
  showcaseSky(scene);
  if (on) setFeelOverride('art.natureOne', 1); else resetFeelOverride('art.natureOne');
  const t0 = performance.now(), show = mountNatureShowcase(scene, { layout });   // no `force`: the switch decides
  if (on && !show) throw new Error('art.natureOne is 1 and nothing mounted');
  if (!on) { if (show) throw new Error('art.natureOne is 0 and the set mounted'); await oldLook(scene); }
  const buildMs = performance.now() - t0; live = { scene, show }; return { scene, show, cam, buildMs };
}
const aim = (cam: UniversalCamera, view: string): void => { const v = SHOWCASE_VIEWS[view]; cam.position.set(...v.eye); cam.setTarget(new Vector3(...v.look)); cam.fov = v.fov ?? 0.9; };

type W = { shot: unknown; fly: unknown; sway: unknown };
(window as unknown as W).shot = async (o: { on: boolean; tier: string; views: string[]; w: number; h: number }) => {
  engine.stopRenderLoop(); canvas.style.width = o.w + 'px'; canvas.style.height = o.h + 'px'; engine.setSize(o.w, o.h);
  const { scene, show, cam, buildMs } = await build(o.on, o.tier); await scene.whenReadyAsync(); const out: Record<string, unknown> = { buildMs: Math.round(buildMs) };
  for (const view of o.views) {
    aim(cam, view); show?.field.update(cam.position, true);
    for (let i = 0; i < 3; i++) scene.render();
    const counter = (engine as unknown as { _drawCalls: { current: number } })._drawCalls, before = counter.current; scene.render(); const draws = counter.current - before;
    out[view] = { url: canvas.toDataURL('image/jpeg', 0.9), draws, stats: show ? show.field.stats() : null, groundTris: show?.ground.triangles ?? null, groundTexMB: show ? +(show.ground.textureBytes / 1048576).toFixed(2) : null };
  }
  return out;
};
/** Does the wind move it? The share of the picture that changed between two frames a second apart. Today's models are the control: 0. */
(window as unknown as W).sway = async (o: { on: boolean; tier: string }) => {
  engine.stopRenderLoop(); canvas.style.width = '640px'; canvas.style.height = '360px'; engine.setSize(640, 360);
  const { scene, show, cam } = await build(o.on, o.tier); await scene.whenReadyAsync(); aim(cam, 'promenade'); show?.field.update(cam.position, true);
  // the wind runs on the engine's frame clock, which only a begun frame moves (as the app's render loop does)
  const grab = (): Uint8ClampedArray => { engine.beginFrame(); scene.render(); engine.endFrame(); const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d')!; g.drawImage(canvas, 0, 0); return g.getImageData(0, 0, 640, 360).data; };
  grab(); const a = grab(); let b = a; for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 80)); b = grab(); } let moved = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) moved++;
  return +(moved / (a.length / 4)).toFixed(4);
};
(window as unknown as W).fly = async (o: { on: boolean; tier: string }) => {
  const { scene, cam } = await build(o.on, o.tier); aim(cam, 'promenade'); cam.attachControl(canvas, true); cam.speed = 0.4; cam.keysUp = [87]; cam.keysDown = [83]; cam.keysLeft = [65]; cam.keysRight = [68];
  engine.runRenderLoop(() => scene.render());
};
const q = new URLSearchParams(location.search); if (q.has('fly')) void (window as unknown as { fly: (o: unknown) => void }).fly({ on: q.get('fly') !== '0', tier: q.get('tier') ?? 'desktop' });
