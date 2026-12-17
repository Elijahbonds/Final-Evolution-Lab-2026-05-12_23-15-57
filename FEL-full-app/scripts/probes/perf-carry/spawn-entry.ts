// lane/perf-carry (KIT-FIT-PLAN 9.5), the browser half: a spawn through the REAL path (CharacterLibrary.spawn: the kit, the body mask,
// the body merge, the light rig and the ink) on a page with no render loop of its own, so every frame is one the driver asks for.
// Bundled and driven by spawn.mts. window.__PC:
//   init({ tier, modeId, w, h, knobs })        the scene (knobs: feel-panel overrides, read when each piece reads its knob)
//   knob(id, v)                                 one override, now (between spawns)
//   measure({ url, role, frames })              spawn one body and draw `frames` frames: the spawn call's ms, each frame's ms, the
//                                               frame its mask landed (and whether it was the baked one), the frame it was merged,
//                                               the merge's builds and dissolves; then the body stays for the shot
//   shot(name)                                  pause every clip at a fixed frame, draw, and return the frame as a JPG data URL and its
//                                               RGBA bytes' digest; pixels(prev) diffs it against an earlier shot of this page
//   clear()                                     dispose the bodies
// Nothing here ships.
import { ArcRotateCamera, Color4, Engine, Scene, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterLibrary, type SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { mountLightRig } from '@/lib/babylon/scene/LightRig';
import { autoInk, inkStyleFor } from '@/lib/babylon/visual/AnimeInk';
import { isBodyMesh } from '@/lib/babylon/core/bodyMask';
import { bakedHideFor, bakedHideStill, bodyPrint, garmentPrint, hideItemOf, hideKey } from '@/lib/babylon/core/bodyHideBake';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { mountCrowd, type CrowdHandle } from '@/lib/babylon/visual/crowd/crowdStands';
import { phoneWatchersVenue } from '@/lib/adventure/venice/hubLife';

let engine: Engine; let scene: Scene; let cam: ArcRotateCamera;
let bodies: SpawnedCharacter[] = [];
const shots = new Map<string, Uint8Array>();
const errors: string[] = [];
window.addEventListener('error', (e) => errors.push(String(e.message).slice(0, 200)));
const now = () => performance.now();

interface InitOpts { tier: 'mobile' | 'desktop'; modeId: string; w: number; h: number; knobs?: Record<string, number> }
function init(o: InitOpts): void {
  setFeelUser(true); setFeelSession(null);
  for (const [k, v] of Object.entries(o.knobs ?? {})) setFeelOverride(k, v);
  const c = document.createElement('canvas'); c.width = o.w; c.height = o.h; c.style.width = `${o.w}px`; c.style.height = `${o.h}px`; document.body.appendChild(c);
  engine = new Engine(c, false, { preserveDrawingBuffer: true, stencil: true, alpha: false, adaptToDeviceRatio: false });
  engine.setHardwareScalingLevel(1);
  scene = new Scene(engine);
  scene.metadata = { felTier: o.tier, felModeId: o.modeId };
  cam = new ArcRotateCamera('pcCam', -Math.PI / 2, 1.33, 3.3, new Vector3(0, 0.95, 0), scene);
  cam.minZ = 0.1;
  mountLightRig(scene, 'goldenHour', o.tier);
  autoInk(scene, inkStyleFor(o.modeId));
  scene.activeCamera = cam;
  scene.clearColor = new Color4(0.06, 0.07, 0.09, 1);
  scene.useConstantAnimationDeltaTime = true;
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
}
function knob(id: string, v: number): void { setFeelOverride(id, v); }

type BM = { stats(): { builds: number; dissolves: number; swapped: number; groups: number; lastDissolve: string } };
const bm = (): BM | null => (scene as unknown as { __felBodyMerge?: BM }).__felBodyMerge ?? null;

async function measure(o: { url: string; role: 'player' | 'opponent'; frames: number; name?: string }): Promise<Record<string, unknown>> {
  const s0 = bm()?.stats();
  const t0 = now();
  const s = await CharacterLibrary.spawn(scene, o.url, { role: o.role, position: new Vector3(0, 0, 0), name: o.name ?? 'pc', identity: false });
  const spawnMs = now() - t0;
  s.secondary?.dispose();   // breathing is a clock: a before and an after must hold the same pose
  bodies.push(s);
  const body = s.root.getChildMeshes(false).find((m) => isBodyMesh(m.name) && !!(m as Mesh).skeleton) as Mesh | undefined;
  const md = () => (body?.metadata ?? {}) as { felBodyMask?: { baked?: boolean; trisAfter: number }; felBakedHide?: unknown };
  const fullAtSpawn = body?.getIndices()?.length ?? 0;
  const why = body ? bakeWhy(body, s.root.getChildMeshes(false)) : 'no body';
  const bakedAtSpawn = !!md().felBakedHide;
  const frameMs: number[] = []; let maskFrame = -1, mergedFrame = -1, lastUnmerged = -1;
  for (let f = 0; f < o.frames; f++) {
    const a = now(); scene.render(); frameMs.push(+(now() - a).toFixed(2));
    if (maskFrame < 0 && md().felBodyMask) maskFrame = f;
    const st = bm()?.stats();
    const merged = !!st && st.swapped > 0;
    if (merged && mergedFrame < 0) mergedFrame = f;
    if (!merged && mergedFrame >= 0) lastUnmerged = f;
  }
  const s1 = bm()?.stats();
  // the bits against the runtime mask on this very body: vertices hidden by one and not the other, per slot
  const all = s.root.getChildMeshes(false);
  const bits = body ? bakedHideFor(body, all) : null, run = md() as { felBodyMask?: { hidden: Uint8Array; hiddenBySlot: Record<string, number> } };
  let bitsOnly = 0, runOnly = 0;
  if (bits && run.felBodyMask) for (let v = 0; v < bits.hidden.length; v++) { if (bits.hidden[v] && !run.felBodyMask.hidden[v]) bitsOnly++; if (!bits.hidden[v] && run.felBodyMask.hidden[v]) runOnly++; }
  const scaledBones = (body?.skeleton?.bones ?? []).filter((b) => { const q = b.getTransformNode()?.scaling ?? b.scaling; return Math.abs(q.x - 1) > 1e-3 || Math.abs(q.y - 1) > 1e-3 || Math.abs(q.z - 1) > 1e-3; }).map((b) => b.name);
  const vs = { bitsBySlot: bits?.hiddenBySlot ?? null, maskBySlot: run.felBodyMask?.hiddenBySlot ?? null, bitsOnly, runOnly, still: body ? !!bakedHideStill(body, all) : null, scaledBones: scaledBones.slice(0, 6), nScaled: scaledBones.length, playing: scene.animationGroups.filter((g) => g.isPlaying).map((g) => g.name).slice(0, 6) };
  const sum = (a: number[]) => +a.reduce((x, y) => x + y, 0).toFixed(1);
  return {
    url: o.url, spawnMs: +spawnMs.toFixed(1), frames: o.frames, frameMs, first30Ms: sum(frameMs.slice(0, 30)), worstMs: Math.max(...frameMs),
    maskFrame, bakedAtSpawn, bakedMask: !!md().felBodyMask?.baked, indicesAtSpawn: fullAtSpawn, trisAfter: md().felBodyMask?.trisAfter ?? null,
    mergedFrame, lastUnmerged, builds: (s1?.builds ?? 0) - (s0?.builds ?? 0), dissolves: (s1?.dissolves ?? 0) - (s0?.dissolves ?? 0), lastDissolve: s1?.lastDissolve ?? '',
    why, vs, errors: errors.splice(0),
  };
}

/** Why the baked hide was (not) taken for this spawn, read from the outside (bodyHideBake.bakedHideFor's checks, in its order). */
function bakeWhy(body: Mesh, meshes: AbstractMesh[]): string {
  type D = { v: number; verts: number; body: string; items: Record<string, { g: string }> };
  const md = (body.metadata ?? {}) as { gltf?: { extras?: { felHide?: D } }; felClothHide?: unknown };
  const d = md.gltf?.extras?.felHide;
  if (!d) return `no felHide (metadata keys ${Object.keys(md).join(',')}; gltf extras ${Object.keys(md.gltf?.extras ?? {}).join(',')})`;
  if (md.felClothHide) return 'clothHide';
  if (body.getTotalVertices() !== d.verts) return `verts ${body.getTotalVertices()} vs ${d.verts}`;
  if (bodyPrint(body) !== d.body) return `body print ${bodyPrint(body)} vs ${d.body}`;
  const morphs = (m: AbstractMesh) => { const t = m.morphTargetManager; const n: string[] = []; for (let i = 0; i < (t?.numTargets ?? 0); i++) n.push(t!.getTarget(i).name); return n; };
  if (morphs(body).includes('felShape')) return 'body has felShape';
  const by: Record<string, Record<string, AbstractMesh[]>> = {};
  for (const m of meshes) { if (m.isDisposed() || !m.isVisible) continue; const it = hideItemOf(m.name); if (!it || (m as Mesh).getTotalVertices?.() === 0) continue; if (morphs(m).includes('felShape')) return `${m.name} has felShape`; ((by[it.slot] ??= {})[it.itemId] ??= []).push(m); }
  const shown = JSON.stringify(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Object.keys(v)])));
  if (Object.keys(by).length !== 3 || Object.values(by).some((x) => Object.keys(x).length !== 1)) return `shown ${shown}`;
  const top = Object.keys(by.tops)[0];
  for (const [slot, x] of Object.entries(by)) { const [id, parts] = Object.entries(x)[0]; const k = hideKey(slot as 'tops', id, top); if (!d.items[k]) return `no record ${k} (file has ${Object.keys(d.items).join(' ')})`; if (garmentPrint(parts) !== d.items[k].g) return `print ${k} ${garmentPrint(parts)} vs ${d.items[k].g}`; }
  return bakedHideFor(body, meshes) ? 'ok' : 'ok from outside, bakedHideFor declines (pose or children)';
}
/** Pause every clip at a fixed frame (the same moment for a before and an after), draw, and keep the frame's bytes. */
async function shot(name: string): Promise<{ jpg: string; px: number }> {
  for (const g of scene.animationGroups) if (g.isPlaying) { g.goToFrame(g.from + (g.to - g.from) * 0.37); g.pause(); }
  for (let i = 0; i < 3; i++) scene.render();
  const w = engine.getRenderWidth(), h = engine.getRenderHeight();
  const px = await engine.readPixels(0, 0, w, h, true, true) as Uint8Array;
  const bytes = new Uint8Array(px.buffer.slice(px.byteOffset, px.byteOffset + w * h * 4));
  shots.set(name, bytes);
  for (const g of scene.animationGroups) if (g.isPaused) g.play(true);
  return { jpg: (engine.getRenderingCanvas() as HTMLCanvasElement).toDataURL('image/jpeg', 0.9), px: bytes.length / 4 };
}
/** Pixels that differ between two kept shots, and the largest step (0 px = the same frame). */
function diff(a: string, b: string): { px: number; maxStep: number } | null {
  const x = shots.get(a), y = shots.get(b);
  if (!x || !y || x.length !== y.length) return null;
  let n = 0, max = 0;
  for (let i = 0; i < x.length; i += 4) { const d = Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])); if (d) { n++; if (d > max) max = d; } }
  return { px: n, maxStep: max };
}
/** A kept shot's bytes as base64 (to diff against another page's), and one put back under a name. */
function bytes(n: string): string | null { const x = shots.get(n); if (!x) return null; let s = ''; for (let i = 0; i < x.length; i += 8192) s += String.fromCharCode(...x.subarray(i, i + 8192)); return btoa(s); }
function put(n: string, b64: string): void { shots.set(n, Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); }
/** crowd.shareVat's look check: Venice's phone watchers (the real crowd and bake) mounted with or without the shared manager, the
 *  camera on them, `frames` frames drawn. Returns each block's per-fan VAT offsets (a fan's own place in its loop: no two alike = no
 *  lockstep), whether every block wears its body's manager, and the scene's texture count. */
let crowdH: CrowdHandle | null = null;
async function crowd(share: boolean, frames: number): Promise<Record<string, unknown>> {
  crowdH?.dispose();
  const texBefore = scene.textures.length;
  const v = phoneWatchersVenue();
  crowdH = mountCrowd(scene, v, { tier: 'desktop', seed: 23, shareVat: share, deferFrames: 0 });
  // draw while it loads (this page has no render loop: anything waiting on a frame would wait forever), at most 60 s
  const tick = setInterval(() => scene.render(), 16);
  const ok = await Promise.race([crowdH.ready, new Promise<string>((r) => setTimeout(() => r('timeout 60 s'), 60_000))]);
  clearInterval(tick);
  const f = v.stands[0].front;
  cam.setTarget(new Vector3(f[0], 1.0, f[2])); cam.alpha = Math.PI; cam.beta = 1.35; cam.radius = 6.5;
  for (let i = 0; i < frames; i++) scene.render();
  const blocks = crowdH.meshes().filter((m) => (m as Mesh).bakedVertexAnimationManager);
  const offsets = blocks.map((m) => { const b = (m as unknown as { _userThinInstanceBuffersStorage?: { data: Record<string, Float32Array> } })._userThinInstanceBuffersStorage?.data?.bakedVertexAnimationSettingsInstanced; return b ? Array.from(b).filter((_, i) => i % 4 === 2).map((x) => +x.toFixed(2)) : []; });
  const managers = new Set(blocks.map((m) => (m as Mesh).bakedVertexAnimationManager));
  return { ok, fans: crowdH.fans, blocks: blocks.length, offsets, managers: managers.size, texturesAdded: scene.textures.length - texBefore };
}
function clear(): void { for (const b of bodies) b.dispose(); bodies = []; for (let i = 0; i < 2; i++) scene.render(); }

(window as unknown as { __PC: unknown }).__PC = { init, knob, measure, shot, diff, bytes, put, clear, crowd, meshes: () => scene.meshes.filter((m: AbstractMesh) => m.isEnabled()).length, ready: true };
