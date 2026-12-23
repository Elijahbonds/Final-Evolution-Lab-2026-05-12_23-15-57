#!/usr/bin/env -S npx tsx
// Kit respawn guard (lane/models-p, 2026-12-22; docs/MODELS-PASS-AUDIT.md finding F11).
//
// THE BUG. The kit's hair floated ~7 cm above the head on a later spawn of the body in one scene. Measured on the gallery rig
// (scripts/probes/models-p/rig.mts JOB=f11): a spawned body SHARES its geometry with the scene's cached container; when a part's
// shader fails to compile, Babylon's fallback moves that part to CPU skinning, and Mesh.applySkeleton writes the skinned, POSED
// positions into that shared geometry. The next spawn took them as its rest shape, and the kit's quantized parts (their inverse bind
// matrices carry the dequantization) came out squashed and high: the buzz cut's box 1.81-1.83 m over a head at 1.54 m.
//
// THE PIN. On a NullEngine: spawn the guest kit body, move its hair to CPU skinning the way the fallback does
// (computeBonesUsingShaders = false), render, dispose, spawn again: the hair's box sits on the head. A CONTROL runs the same steps
// with the guard off (art.sharedSkinGuard 0) and must show the float, so this test is known to see the bug it guards.
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { NullEngine, Scene, ArcRotateCamera, Vector3, SceneLoader, Logger, type AbstractMesh, type Mesh, type Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

const ROOT = resolve(__dirname, '..');
const KIT = '/models/candidates/fel-kit-male.glb';

// the loader reads public/ (the app's own URL space) from disk
const orig = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader);
(SceneLoader as unknown as { LoadAssetContainerAsync: unknown }).LoadAssetContainerAsync = (rootUrl: string, file: unknown, scene: Scene, ...rest: unknown[]) => {
  if (typeof file === 'string' && `${rootUrl}${file}`.startsWith('/')) {
    const p = resolve(ROOT, 'public', `.${rootUrl}${file}`);
    if (!existsSync(p)) return Promise.reject(new Error(`no file ${p}`));
    return orig('', `data:model/gltf-binary;base64,${readFileSync(p).toString('base64')}`, scene, undefined, '.glb');
  }
  return (orig as (...a: unknown[]) => unknown)(rootUrl, file, scene, ...rest);
};

let pass = 0;
const fail: string[] = [];
const ok = (c: boolean, label: string): void => { if (c) { pass++; console.log(`  ✓ ${label}`); } else { fail.push(label); console.log(`  ✗ ${label}`); } };

interface Body { root: { dispose?: () => void }; meshes: AbstractMesh[]; skeleton: Skeleton; dispose(): void }
const hairOf = (scene: Scene): Mesh[] => scene.meshes.filter((m) => /^Hair_/.test(m.name) && m.isEnabled() && m.isVisible && m.getTotalVertices() > 0) as Mesh[];

function measure(scene: Scene, b: Body): { headY: number; minY: number; maxY: number; localMaxAbs: number } {
  for (let i = 0; i < 3; i++) scene.render();
  const head = b.skeleton.bones.find((x) => x.name === 'Head');
  const headY = head?.getTransformNode()?.getAbsolutePosition().y ?? NaN;
  let minY = Infinity, maxY = -Infinity, localMaxAbs = 0;
  for (const m of hairOf(scene)) {
    // a part on CPU skinning already holds its skinned positions in its own buffer: skinning them again would double the pose
    m.refreshBoundingInfo({ applySkeleton: m.computeBonesUsingShaders, applyMorph: true });
    const bb = m.getBoundingInfo().boundingBox;
    minY = Math.min(minY, bb.minimumWorld.y); maxY = Math.max(maxY, bb.maximumWorld.y);
    for (const v of m.getVerticesData('position') ?? []) localMaxAbs = Math.max(localMaxAbs, Math.abs(v));
  }
  return { headY, minY, maxY, localMaxAbs };
}

/** spawn, fall back to CPU skinning on the hair, render, dispose, spawn again: the second body's hair */
async function respawn(guard: number): Promise<{ first: ReturnType<typeof measure>; second: ReturnType<typeof measure>; cpuOwnGeometry: boolean; hairCount: number }> {
  const feel = await import('../lib/feel-panel/feel');
  feel.setFeelUser(true); feel.setFeelSession(null); feel.setFeelOverride('art.sharedSkinGuard', guard);
  const { CharacterLibrary } = await import('../lib/babylon/core/CharacterLibrary');
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.activeCamera = new ArcRotateCamera('c', -Math.PI / 2, 1.2, 3.2, new Vector3(0, 1, 0), scene);
  scene.metadata = { felTier: 'desktop', felModeId: 'kit-respawn-tests' };
  const a = await CharacterLibrary.spawn(scene, KIT, { role: 'player' } as never) as unknown as Body;
  const hair = hairOf(scene);
  for (const m of hair) m.computeBonesUsingShaders = false;   // what EffectFallbacks.reduce does when the part's shader fails
  const first = measure(scene, a);
  const cpuOwnGeometry = hair.every((m) => (m.geometry?.meshes.length ?? 0) === 1);
  a.dispose();
  const b = await CharacterLibrary.spawn(scene, KIT, { role: 'player' } as never) as unknown as Body;
  const second = measure(scene, b);
  b.dispose(); scene.dispose(); engine.dispose();
  feel.resetAllFeelOverrides();
  return { first, second, cpuOwnGeometry, hairCount: hair.length };
}

const sitsOnHead = (r: ReturnType<typeof measure>): boolean => r.minY > r.headY - 0.06 && r.minY < r.headY + 0.05 && r.maxY - r.minY > 0.12;
const fmt = (r: ReturnType<typeof measure>): string => `head ${r.headY.toFixed(3)}, hair ${r.minY.toFixed(3)}-${r.maxY.toFixed(3)}`;

async function main(): Promise<void> {
  Logger.LogLevels = Logger.ErrorLogLevel;
  const quiet = console.log; console.warn = () => undefined; console.info = () => undefined;
  console.log = (...a: unknown[]) => { if (!/^(BJS|\[FEL-)/.test(String(a[0]))) quiet(...a); };
  console.log('kit respawn (F11): the hair of a second spawn sits on the head');

  const on = await respawn(1);
  ok(on.hairCount >= 1, `the guest kit body shows its baked hair (${on.hairCount} part)`);
  ok(sitsOnHead(on.first), `first spawn, its hair on CPU skinning: on the head (${fmt(on.first)})`);
  ok(on.cpuOwnGeometry, 'the part moved to CPU skinning took its own geometry (the container keeps the loaded one)');
  ok(sitsOnHead(on.second), `spawn, dispose, spawn: the second body's hair sits on the head (${fmt(on.second)})`);
  ok(on.second.localMaxAbs <= 1.001, `the second body's hair keeps its quantized rest shape (max |position| ${on.second.localMaxAbs.toFixed(3)} <= 1)`);

  // the control: the guard off reproduces the float, so the pin above is known to see it
  const off = await respawn(0);
  ok(!sitsOnHead(off.second), `CONTROL (art.sharedSkinGuard 0): the second body's hair is off the head, the bug reproduced (${fmt(off.second)})`);

  console.log(`\n${pass} passed, ${fail.length} failed`);
  process.exit(fail.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
