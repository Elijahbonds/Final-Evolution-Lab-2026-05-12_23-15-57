// OUTFITS probe bundle (2026-12-26, the clothes-and-Closet pass). One body on the Closet's OWN stage (StudioStage), dressed through
// the SAME identity pipe the Closet preview and every mode use (playerIdentity.applyIdentity). Bundled by ./rig.mts with esbuild.
//   ?tier=desktop|mobile   the tier the stage and the body loader read
//   ?feel=<json>           feel-panel values for this page (closet.stageV2, art.clothSway …)
// window.__OF: load(body) · wear(look) · view(yawDeg, shot, zoom) · pose(clip, share) · frames(n) · stats() · mask(kind) · light()
import { ArcRotateCamera, Color3, Color4, Engine, Scene, SceneInstrumentation, StandardMaterial, Vector3, VertexBuffer, type AbstractMesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterLibrary, type SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { applyIdentity, type PlayerIdentity } from '@/lib/babylon/core/playerIdentity';
import { urlForHeroBody, type HeroBodyKind } from '@/lib/babylon/core/heroBody';
import { FRONT_ALPHA, StudioStage } from '@/lib/babylon/creator/studio/stageRig';
import { gpuTextureBytes } from '@/lib/babylon/core/textureBytes';
import { setFeelOverride } from '@/lib/feel-panel/feel';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { defaultFace } from '@/lib/closet/wearable-catalog';
import type { StudioShot } from '@/lib/creator/look/studio/framing';

setAgentRunHooksAllowed(true);
const q = new URLSearchParams(location.search);
const tier = q.get('tier') === 'mobile' ? 'mobile' : 'desktop';
try { const f = JSON.parse(q.get('feel') ?? '{}') as Record<string, number>; for (const [k, v] of Object.entries(f)) setFeelOverride(k, v); } catch { /* none */ }
const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, tier === 'desktop', { alpha: true, adaptToDeviceRatio: false, stencil: false, preserveDrawingBuffer: true });
const scene = new Scene(engine);
(scene.metadata ??= {}).felTier = tier;
const cam = new ArcRotateCamera('studioCam', FRONT_ALPHA, 1.33, 3.15, new Vector3(0, 0.95, 0), scene);
cam.minZ = 0.05;
const stage = new StudioStage(scene, cam, { tier });
stage.setAutoSpin(false);
const inst = new SceneInstrumentation(scene);
let spawned: SpawnedCharacter | null = null;
let kind: HeroBodyKind = 'kit-male';
const errors: string[] = [];
window.addEventListener('error', (e) => errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => errors.push(String((e as PromiseRejectionEvent).reason)));

const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) { stage.update(1 / 30); scene.render(); await new Promise((r) => setTimeout(r, 0)); }
};
async function load(body: string): Promise<Record<string, unknown>> {
  spawned?.dispose();
  const url = body.startsWith('/') ? body : urlForHeroBody(body as HeroBodyKind);
  kind = body.startsWith('/') ? 'kit-male' : (body as HeroBodyKind);
  spawned = await CharacterLibrary.spawn(scene, url, { identity: false, role: 'player' });
  stage.setBody(spawned);
  await frames(4);
  return { meshes: spawned.meshes.length, bones: spawned.skeleton?.bones.length ?? 0 };
}
type Look = Partial<Pick<PlayerIdentity, 'face' | 'palette' | 'wardrobe' | 'accessories' | 'creator' | 'wornParts' | 'jersey'>>;
async function wear(look: Look): Promise<void> {
  if (!spawned) return;
  applyIdentity(spawned, {
    proportions: null, face: look.face ?? defaultFace(), palette: look.palette ?? { jersey: '#00E5FF', shorts: '#0b1220', shoes: '#A855F7', accent: '#00E5FF' },
    jersey: look.jersey ?? null, wardrobe: look.wardrobe ?? {}, custom: true, body: kind, accessories: look.accessories ?? [], creator: look.creator ?? null, wornParts: look.wornParts ?? [],
  });
  await frames(30);   // the clothes, the paint and the body mask build over the next frames
}
async function view(yawDeg: number, shot: StudioShot = 'full', zoom = 1, tilt = 0): Promise<void> {
  if (spawned) spawned.root.rotation.y = (yawDeg * Math.PI) / 180;
  stage.frame({ shot, facing: null }); stage.zoom = zoom; stage.tilt = tilt;
  await frames(40);
}
async function pose(clip: string, share: number): Promise<boolean> {
  const a = spawned?.animator as unknown as { clipNames: Set<string>; play(n: string, o?: object): unknown; currentGroup: { from: number; to: number; goToFrame(f: number): void; pause(): void } } | undefined;
  if (!a || !a.clipNames.has(clip)) return false;
  a.play(clip, { loop: true, restart: true, fadeSec: 0 });
  await frames(2);
  const g = a.currentGroup; g.goToFrame(g.from + (g.to - g.from) * share); g.pause();
  await frames(6);
  return true;
}
/** Run a clip for real (the springs and the sway need time): n frames at 30 Hz, then hold. */
async function run(clip: string, n: number): Promise<boolean> {
  const a = spawned?.animator as unknown as { clipNames: Set<string>; play(n: string, o?: object): unknown } | undefined;
  if (!a || !a.clipNames.has(clip)) return false;
  a.play(clip, { loop: true, restart: true, fadeSec: 0 });
  for (let i = 0; i < n; i++) { scene.getEngine().getDeltaTime(); stage.update(1 / 30); scene.render(); await new Promise((r) => setTimeout(r, 33)); }
  return true;
}
function visible(): AbstractMesh[] { return scene.meshes.filter((m) => m.isEnabled() && m.isVisible && m.getTotalVertices() > 0 && !(m.metadata as { felStudioStage?: boolean } | null)?.felStudioStage); }
async function stats(): Promise<Record<string, unknown>> {
  await frames(2);
  const draws = await new Promise<number>((r) => { scene.onAfterRenderObservable.addOnce(() => r(inst.drawCallsCounter.current)); scene.render(); });
  let bytes = 0;
  for (const t of engine.getLoadedTexturesCache()) { if (new Set([5, 6, 12, 14]).has(t.source)) continue; bytes += gpuTextureBytes(t); }
  const per: Record<string, number> = {}; let tris = 0;
  for (const m of visible()) { const n = (m.getTotalIndices() / 3) | 0; tris += n; per[m.name] = n; }
  return { draws, tris, textureMB: +(bytes / 1048576).toFixed(2), meshes: per, errors: errors.slice(-5) };
}
/** Flat-colour passes for the clipping probe: 'skin' paints every skin mesh pure red and everything else black (unlit), 'off' restores.
 *  The rig reads red pixels with the garments drawn (what skin shows) and with them hidden (what skin there is). */
const kept = new Map<AbstractMesh, unknown>();
function mask(mode: 'skin' | 'off', hideClothes = false): void {
  if (mode === 'off') { for (const [m, mat] of kept) { m.material = mat as AbstractMesh['material']; } kept.clear(); for (const m of scene.meshes) if ((m.metadata as { ofHidden?: boolean } | null)?.ofHidden) { m.isVisible = true; (m.metadata as { ofHidden?: boolean }).ofHidden = false; } scene.clearColor = new Color4(0, 0, 0, 0); return; }
  const red = new StandardMaterial('ofRed', scene); red.disableLighting = true; red.emissiveColor = new Color3(1, 0, 0); red.backFaceCulling = false;
  const black = new StandardMaterial('ofBlack', scene); black.disableLighting = true; black.emissiveColor = new Color3(0, 0, 0); black.backFaceCulling = false;
  scene.clearColor = new Color4(0, 0, 1, 1);
  for (const m of visible()) {
    const isSkin = /^body/i.test(m.name) || /skin/i.test(m.material?.name ?? '');
    kept.set(m, m.material); m.material = isSkin ? red : black;
    if (!isSkin && hideClothes) { m.isVisible = false; (m.metadata ??= {}).ofHidden = true; }
  }
}
/** Mean luminance of what is drawn, by class (the readability probe's pattern): read off the canvas by the rig. */
function names(): string[] { return visible().map((m) => `${m.name}|${m.material?.name ?? ''}|${m.getVerticesData(VertexBuffer.PositionKind) ? 'geo' : ''}`); }
(window as unknown as { __OF: unknown }).__OF = { ready: true, tier, load, wear, view, pose, run, frames, stats, mask, names, scene, stage, get spawned() { return spawned; } };
