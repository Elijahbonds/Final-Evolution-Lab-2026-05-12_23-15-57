// RICH-STREET test page (lane/rich-street, 2026-12-30). The nature set's test scene with street furniture, twice: `on` = the street
// set through its own switch (art.streetOne set to 1 here, on this page only); off = the same spots dressed the way the city dresses
// a pavement today: plain coloured boxes (the lamp is cityView.propMaster's two boxes to the centimetre; the rest follow the city
// dressing kit's box pieces; kinds the city has no piece for are left out). Planting and ground are the nature set's on both sides.
import { Color3, Color4, DirectionalLight, Engine, HemisphericLight, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, UniversalCamera, Vector3 } from '@babylonjs/core';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { LATE_SUN, mountNatureShowcase, rollingHeight, showcaseLayout, showcaseSky } from '@/lib/babylon/visual/nature';
import { STREET_VIEWS, mountStreetShowcase, streetShowcaseLayout, type StreetKind, type StreetShowcase } from '@/lib/babylon/visual/street';

setFeelUser(true); setFeelSession(null);
const canvas = document.getElementById('c') as HTMLCanvasElement, engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: false }), layout = showcaseLayout();
type Box = [w: number, h: number, d: number, y: number, z: number, hex: string];
const OLD: Partial<Record<StreetKind, Box[]>> = {
  lamp: [[0.16, 5.4, 0.16, 2.7, 0, '#2E3136'], [0.6, 0.35, 0.6, 5.575, 0, '#FFE2A0']],
  bench: [[1.8, 0.45, 0.5, 0.225, 0, '#8A6A48'], [1.8, 0.45, 0.1, 0.675, -0.22, '#6E5238']],
  bin: [[0.5, 0.9, 0.5, 0.45, 0, '#3A4A44']],
  bollard: [[0.2, 0.9, 0.2, 0.45, 0, '#3A3D44']],
  planter: [[1.7, 0.6, 0.64, 0.3, 0, '#9A968C'], [1.4, 0.5, 0.44, 0.85, 0, '#4E7A3A']],
  fence: [[2.4, 0.08, 0.08, 1.1, 0, '#8A8E92'], [0.08, 1.1, 0.08, 0.55, 0, '#8A8E92']],
  signPost: [[0.1, 2.7, 0.1, 1.35, 0, '#8A8E92'], [0.66, 0.66, 0.06, 2.34, 0.04, '#1E60AA']],
};
function oldStreet(scene: Scene): void {
  const hemi = new HemisphericLight('h', new Vector3(0, 1, 0), scene); hemi.intensity = 0.75; hemi.groundColor = new Color3(0.5, 0.42, 0.34);
  const sun = new DirectionalLight('s', new Vector3(-LATE_SUN.sunTo[0], -LATE_SUN.sunTo[1], -LATE_SUN.sunTo[2]), scene); sun.intensity = 1.2; sun.diffuse = new Color3(1, 0.86, 0.66);
  const heightAt = rollingHeight(layout.surfaceAt), mats = new Map<string, StandardMaterial>(), masters = new Map<string, Mesh>();
  const mat = (hex: string): StandardMaterial => { let m = mats.get(hex); if (!m) { m = new StandardMaterial('old_' + hex, scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = Color3.Black(); if (hex === '#FFE2A0') m.emissiveColor = m.diffuseColor.scale(0.6); mats.set(hex, m); } return m; };
  for (const p of streetShowcaseLayout()) {
    const boxes = OLD[p.kind]; if (!boxes) continue;
    const t = new TransformNode('old', scene); t.position.set(p.x, heightAt(p.x, p.z), p.z); t.rotation.y = p.yaw ?? 0;
    boxes.forEach((b, i) => {
      const key = `${p.kind}${i}`; let m = masters.get(key);
      if (!m) { m = MeshBuilder.CreateBox(key, { width: b[0], height: b[1], depth: b[2] }, scene); m.material = mat(b[5]); m.isVisible = false; masters.set(key, m); }
      const inst = m.createInstance('old_i'); inst.parent = t; inst.position.set(0, b[3], b[4]);
    });
  }
}
let live: { scene: Scene; dispose: () => void } | null = null;
async function build(on: boolean, tier: string): Promise<{ scene: Scene; show: StreetShowcase | null; cam: UniversalCamera; buildMs: number; update: (e: Vector3) => void }> {
  live?.dispose(); live?.scene.dispose();
  const scene = new Scene(engine); scene.metadata = { felTier: tier }; scene.clearColor = new Color4(0.5, 0.62, 0.8, 1); scene.skipPointerMovePicking = true;
  const cam = new UniversalCamera('c', new Vector3(0, 2, -10), scene); cam.minZ = 0.1; cam.maxZ = 2000; cam.fov = 0.9; showcaseSky(scene);
  if (on) setFeelOverride('art.streetOne', 1); else resetFeelOverride('art.streetOne');
  const t0 = performance.now(), show = mountStreetShowcase(scene, { layout });   // no `force`: the switch decides
  if (on && !show) throw new Error('art.streetOne is 1 and nothing mounted'); if (!on && show) throw new Error('art.streetOne is 0 and the set mounted');
  const buildMs = performance.now() - t0, nat = show ? show.nature : mountNatureShowcase(scene, { layout, force: true })!; if (!on) oldStreet(scene);
  live = { scene, dispose: () => (show ? show.dispose() : nat.dispose()) };
  return { scene, show, cam, buildMs, update: (e) => { nat.field.update(e, true); show?.street.update(e, true); } };
}
const aim = (cam: UniversalCamera, view: string): void => { const v = STREET_VIEWS[view]; cam.position.set(...v.eye); cam.setTarget(new Vector3(...v.look)); cam.fov = v.fov ?? 0.9; };
type W = { shot: unknown; fly: unknown };
(window as unknown as W).shot = async (o: { on: boolean; tier: string; views: string[]; w: number; h: number }) => {
  engine.stopRenderLoop(); canvas.style.width = o.w + 'px'; canvas.style.height = o.h + 'px'; engine.setSize(o.w, o.h);
  const { scene, show, cam, buildMs, update } = await build(o.on, o.tier); await scene.whenReadyAsync(); const out: Record<string, unknown> = { buildMs: Math.round(buildMs) };
  for (const view of o.views) {
    aim(cam, view); update(cam.position); for (let i = 0; i < 3; i++) scene.render();
    const counter = (engine as unknown as { _drawCalls: { current: number } })._drawCalls, before = counter.current; scene.render(); const draws = counter.current - before;
    out[view] = { url: canvas.toDataURL('image/jpeg', 0.9), draws, stats: show ? show.street.stats() : null };
  }
  return out;
};
(window as unknown as W).fly = async (o: { on: boolean; tier: string }) => {
  const { scene, cam } = await build(o.on, o.tier); aim(cam, 'walk'); cam.attachControl(canvas, true); cam.speed = 0.4; cam.keysUp = [87]; cam.keysDown = [83]; cam.keysLeft = [65]; cam.keysRight = [68];
  engine.runRenderLoop(() => scene.render());
};
const q = new URLSearchParams(location.search); if (q.has('fly')) void (window as unknown as { fly: (o: unknown) => void }).fly({ on: q.get('fly') !== '0', tier: q.get('tier') ?? 'desktop' });
