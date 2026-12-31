#!/usr/bin/env -S npx tsx
// The player's own look on a second body (lane/models-q, 2026-12-23): CharacterLibrary's `playerLook`, Chapter 2's shadow rival.
//
// THE PIN. On a NullEngine, the real kit file and a Closet identity (its own skin, hair, kit colours): spawn the player, run frames,
// record everything the player's body is drawn from (each part's material, its colours, its maps, its own geometry buffers, its morph
// weights, what it shows, where its hair sits, its merge groups), then spawn the mirror beside it, drain it to grey, run frames, and read
// the player again: nothing moved. The mirror wears the same parts and the same colours on materials of its own, every one of them
// drained, and none of the player's is. Then the mirror goes and the player is read a third time.
// THE CONTROL: a plain second spawn (the player's materials SHARED, what instantiateModelsToScene gives) with those shared materials drained
// must be seen to change the player. (The plain spawn alone no longer does: art.sharedSkinGuard keeps the skin shading from landing twice.)
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { GetClass, NullEngine, Scene, ArcRotateCamera, Vector3, SceneLoader, Logger, MultiMaterial, DirectionalLight, ShadowGenerator, type AbstractMesh, type BaseTexture, type Color3, type Material, type Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

const ROOT = resolve(__dirname, '..');
const orig = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader);
(SceneLoader as unknown as { LoadAssetContainerAsync: unknown }).LoadAssetContainerAsync = (rootUrl: string, file: unknown, scene: Scene, ...rest: unknown[]) => {
  if (typeof file === 'string' && `${rootUrl}${file}`.startsWith('/')) {
    const p = resolve(ROOT, 'public', `.${rootUrl}${file}`);
    if (!existsSync(p)) return Promise.reject(new Error(`no file ${p}`));
    return orig('', `data:model/gltf-binary;base64,${readFileSync(p).toString('base64')}`, scene, undefined, '.glb');
  }
  return (orig as (...a: unknown[]) => unknown)(rootUrl, file, scene, ...rest);
};

let pass = 0; const fail: string[] = [];
const ok = (c: boolean, label: string): void => { if (c) { pass++; console.log(`  ✓ ${label}`); } else { fail.push(label); console.log(`  ✗ ${label}`); } };

const partName = (m: AbstractMesh): string => m.name.replace(/_c\d+$/, '');
type Mat = Material & { albedoColor?: Color3; diffuseColor?: Color3; roughness?: number; albedoTexture?: BaseTexture | null; bumpTexture?: BaseTexture | null };
const hash = (a: ArrayLike<number> | null): string => (a ? createHash('sha1').update(Buffer.from(Float32Array.from(a).buffer)).digest('hex').slice(0, 10) : '-');
/** Everything a body is drawn from, one line a part. */
function read(root: { getChildMeshes(d: boolean): AbstractMesh[] }): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of root.getChildMeshes(false)) {
    if (m.name.startsWith('__felBody')) continue;   // the merged mesh is read on its own (groups below)
    const mat = m.material as Mat | null; const c = mat?.albedoColor ?? mat?.diffuseColor;
    const mtm = (m as Mesh).morphTargetManager; const w: number[] = []; if (mtm) for (let i = 0; i < mtm.numTargets; i++) w.push(+mtm.getTarget(i).influence.toFixed(4));
    out.set(m.name, [mat?.uniqueId ?? '-', mat?.name ?? '-', c ? c.asArray().map((v) => v.toFixed(5)).join(',') : '-', mat?.roughness ?? '-', mat?.albedoTexture?.uniqueId ?? '-', mat?.bumpTexture?.uniqueId ?? '-',
      (mat as { pluginManager?: { _plugins: Array<{ name: string; isEnabled?: boolean }> } } | null)?.pluginManager?._plugins.map((p) => `${p.name}:${p.isEnabled}`).join('+') ?? '-',
      m.isVisible && m.isEnabled(), hash(m.getVerticesData('position')), hash(m.getVerticesData('color')), hash(m.getIndices()), w.join(',')].join('|'));
  }
  return out;
}
const diff = (a: Map<string, string>, b: Map<string, string>): string[] => {
  const out: string[] = [];
  for (const [k, v] of a) if (b.get(k) !== v) out.push(`${k}: ${v} -> ${b.get(k) ?? 'gone'}`);
  for (const k of b.keys()) if (!a.has(k)) out.push(`${k}: new`);
  return out;
};
const colourOf = (m: Mat | null): string => { const c = m?.albedoColor ?? m?.diffuseColor; return c ? c.asArray().map((v) => v.toFixed(4)).join(',') : '-'; };

async function run(tier: 'mobile' | 'desktop', custom: boolean, control: boolean): Promise<void> {
  const { CharacterLibrary } = await import('../lib/babylon/core/CharacterLibrary');
  const identity = await import('../lib/babylon/core/playerIdentity');
  const catalog = await import('../lib/closet/wearable-catalog');
  const { drainLook, isDrained, DrainedLookPlugin } = await import('../lib/babylon/core/mirrorLook');
  const face = { ...catalog.defaultFace(), skinTone: '#8d5a3b', hairColor: '#7a1f1f' };
  identity.primeIdentity({ proportions: null, face, palette: { jersey: '#1db954', shorts: '#203a8f', shoes: '#e0a020', accent: '#ff2d78' }, jersey: null,
    wardrobe: { tops: null, shorts: null, shoes: null }, custom, body: 'kit-male', accessories: custom ? ['headband'] : [] } as never);
  const engine = new NullEngine(); const scene = new Scene(engine);
  scene.activeCamera = new ArcRotateCamera('c', -Math.PI / 2, 1.2, 4, new Vector3(0, 1, 0), scene);
  scene.metadata = { felTier: tier, felModeId: 'adventure' };
  const sun = new DirectionalLight('fel_sun', new Vector3(-0.3, -1, 0.2), scene); const shadows = new ShadowGenerator(256, sun);
  scene.onNewMeshAddedObservable.add((m) => scene.onBeforeRenderObservable.addOnce(() => { if (m.isDisposed()) return; if (/court/i.test(m.name)) m.receiveShadows = true; else shadows.addShadowCaster(m, false); }));   // the light rig's late judgement (LightRig RECEIVER_HINTS reads "court" in the court shorts' name too)
  // what the light rig puts on every body's materials (the character ramp, the rim, the hair's coverage): a second body CLONES materials that
  // carry them, which threw while they were not registered with Babylon, and the second body lost its look
  const { mountFelCharRamp } = await import('../lib/babylon/scene/felCharRamp'); const { mountFelCyanRim } = await import('../lib/babylon/scene/felCyanRim');
  const { mountRenderEdges } = await import('../lib/babylon/scene/renderEdges');
  // A harness matter only: under tsx there are TWO copies of Babylon (require's and import()'s; the glTF loader's materials come from the
  // second), and a class registered with one is unknown to the other. The app's bundle has one copy (proved in the browser by
  // scripts/probes/models-q/shadow.mts). What the app registered is registered with the other copy too; a class it forgot still throws.
  const other = await import('@babylonjs/core');
  if (other.GetClass !== GetClass) for (const n of ['EdgeCoveragePlugin', 'FelCharRampPlugin', 'FelCyanRimPlugin', 'DrainedLookPlugin', 'EyeLifePlugin', 'ClothSwayPlugin', 'FaceRigPlugin', 'FelStylizedShadingPlugin']) {
    const c = GetClass(`BABYLON.${n}`) as Parameters<typeof other.RegisterClass>[1] | null; if (c && !other.GetClass(`BABYLON.${n}`)) other.RegisterClass(`BABYLON.${n}`, c); }
  mountFelCharRamp(scene, sun); mountFelCyanRim(scene, sun, 'golden');
  const obs = { add: () => null, remove: () => true };
  mountRenderEdges(scene, { samples: 1, fxaaEnabled: false, sharpenEnabled: false, onBuildObservable: obs } as never, tier, { aa: 0, phoneSharpen: 0, hairCoverage: 1, groundAniso: 0, highBackingMpx: 0 } as never);
  const errors: string[] = []; const err = console.error; console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ').slice(0, 200)); };
  const frames = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) { scene.render(); if (i % 5 === 0) await new Promise((r) => setTimeout(r, 0)); } };
  const me = await CharacterLibrary.spawn(scene, '/models/elijah-meshy.glb', { startClip: 'idle_stand' } as never);
  await frames(60);
  const before = read(me.root); const hero = [...me.meshes];
  const label = `${tier}, ${custom ? 'a Closet look' : 'a guest'}`;
  if (control) {
    // the same file again the plain way: shared materials (what a spawn without its own copies does)
    const plain = await CharacterLibrary.spawn(scene, '/models/candidates/fel-kit-male.glb', { role: 'opponent', position: new Vector3(1.5, 0, 0) } as never);
    await frames(20);
    for (const m of plain.root.getChildMeshes(false)) if (m.material && !(m.material instanceof MultiMaterial)) new DrainedLookPlugin(m.material).isEnabled = true;
    ok(diff(before, read(me.root)).length > 0, `CONTROL (${label}): draining a second body's SHARED materials does change the player (${diff(before, read(me.root)).length} parts), so this test sees it`);
    plain.dispose(); scene.dispose(); engine.dispose(); console.error = err; return;
  }
  const shadow = await CharacterLibrary.spawn(scene, '/models/elijah-meshy.glb', { startClip: 'idle_stand', playerLook: true, position: new Vector3(1.5, 0, 0) } as never);
  const undrained = new Map(shadow.meshes.map((m) => [partName(m), colourOf(m.material as Mat | null)]));
  const h = drainLook(scene, shadow.root, { shadows: () => shadows });
  await frames(60);
  const d = diff(before, read(me.root));
  ok(d.length === 0, `${label}: with the mirror on screen the player's ${before.size} parts are as they were${d.length ? `: ${d.slice(0, 4).join(' ;; ')}` : ''}`);
  // the same body: the same parts shown, the same colours before the drain
  const shown = (ms: AbstractMesh[]): string => ms.filter((m) => m.isVisible && m.isEnabled() && m.getTotalVertices() > 0).map(partName).sort().join(',');
  ok(shown(shadow.meshes) === shown(hero), `${label}: the mirror shows the player's own parts (${shown(hero).split(',').length}: not a roster body)`);
  const off = hero.filter((m) => m.material && !m.name.startsWith('acc') && undrained.get(partName(m)) !== colourOf(m.material as Mat));
  ok(off.length === 0, `${label}: its colours are the player's${off.length ? `: ${off.map((m) => `${m.name} ${colourOf(m.material as Mat)} vs ${undrained.get(partName(m))}`).join(' ;; ')}` : ''}`);
  // its own materials, all drained; the player's none
  const matsOf = (r: typeof me.root): Set<Material> => { const s = new Set<Material>(); for (const m of r.getChildMeshes(false)) { const x = m.material; if (x instanceof MultiMaterial) x.subMaterials.forEach((q) => q && s.add(q)); else if (x) s.add(x); } return s; };
  const mine = matsOf(me.root), its = matsOf(shadow.root);
  ok([...its].every((m) => !mine.has(m)), `${label}: no material is worn by both (${mine.size} and ${its.size})`);
  ok([...its].every((m) => isDrained(m)), `${label}: every material of the mirror is drained (${h.stats.drained}, ${h.stats.copied} copied from the scene's shared ones)${[...its].filter((m) => !isDrained(m)).map((m) => ` ${m.name}`)}`);
  ok([...mine].every((m) => !isDrained(m)), `${label}: none of the player's is`);
  const list = shadows.getShadowMap()!.renderList ?? [];
  ok(!shadow.root.getChildMeshes(false).some((m) => list.includes(m)), `${label}: the mirror is out of the shadow map`);
  ok(!shadow.root.getChildMeshes(false).some((m) => m.receiveShadows), `${label}: no part of the mirror catches shadows, so its parts can share one mesh (its court shorts would, by their name)`);
  ok(me.root.getChildMeshes(false).some((m) => list.includes(m)), `${label}: the player is in it`);
  shadow.dispose(); await frames(10);
  const e = diff(before, read(me.root));
  ok(e.length === 0, `${label}: the mirror gone, the player is still as it was${e.length ? `: ${e.slice(0, 4).join(' ;; ')}` : ''}`);
  ok(errors.length === 0, `${label}: nothing was logged as an error${errors.length ? `: ${errors.slice(0, 3).join(' ;; ')}` : ''}`);
  console.error = err; scene.dispose(); engine.dispose();
}

async function main(): Promise<void> {
  Logger.LogLevels = Logger.ErrorLogLevel;
  const quiet = console.log; console.warn = () => undefined; console.info = () => undefined;
  console.log = (...a: unknown[]) => { if (!/^(BJS|\[FEL-)/.test(String(a[0]))) quiet(...a); };
  console.log('player mirror (playerLook): a second body in the player\'s look, and the player untouched');
  const only = process.argv[2];   // one case at a time while working on it: mobile | desktop | guest | control
  if (!only || only === 'mobile') await run('mobile', true, false);
  if (!only || only === 'desktop') await run('desktop', true, false);
  if (!only || only === 'guest') await run('mobile', false, false);
  if (!only || only === 'control') await run('desktop', false, true);
  console.log(`\n${pass} passed, ${fail.length} failed`);
  process.exit(fail.length ? 1 : 0);
}
main().catch((e) => { process.stderr.write(`THREW: ${(e as Error)?.stack ?? String(e)}\n`); process.exit(1); });   // console.error is being counted: write past it
