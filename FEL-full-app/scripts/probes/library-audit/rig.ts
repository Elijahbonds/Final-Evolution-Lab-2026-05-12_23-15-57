// The clip-quality rig: the real exercise builders on the real kit bodies in a NullEngine, every frame of a loop at 30 a second.
// (The harness of lib/babylon/anim/authored/exerciseFixes.test.ts.) Used by scripts/library-clip-quality-tests.ts (the guard) and
// scripts/probes/library-audit/clip-quality.ts (the probe); the measures are lib/babylon/anim/authored/clipQuality.ts.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { FreeCamera, Logger, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../../../lib/babylon/anim/boneLookup';
import { EXERCISE_BUILDERS } from '../../../lib/babylon/anim/authored/exercise';
import { authoredBuilders } from '../../../lib/babylon/anim/authored/index';
import { QUALITY_JOINTS, type QFrame } from '../../../lib/babylon/anim/authored/clipQuality';

export const BODIES = { male: 'public/models/candidates/fel-kit-male.glb', female: 'public/models/candidates/fel-kit-female.glb' } as const;
export type Body = keyof typeof BODIES;
export const BODY_LIST = Object.keys(BODIES) as Body[];

export interface Rig {
  body: Body; scene: Scene; sk: Skeleton; stand: QFrame;
  /** build a clip; null when its builder returns nothing */
  build(clip: string): AnimationGroup | null;
  /** any authored clip (court, fight, locomotion as well as the library's), by the game's own table */
  buildAny(clip: string): AnimationGroup | null;
  allNames(): string[];
  /** every frame of a built loop (the last is the first again) */
  frames(g: AnimationGroup): QFrame[];
  /** a digest of everything the clip keys: the same digest is the same motion on this body */
  digest(g: AnimationGroup): string;
  dispose(): void;
}

export async function loadRig(body: Body): Promise<Rig> {
  Logger.LogLevels = Logger.ErrorLogLevel;   // (the NullEngine's banner and the skeleton-uniform notes are not this suite's news)
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + fs.readFileSync(BODIES[body]).toString('base64'), scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop();
  const sk: Skeleton = r.skeletons[0];
  const bind = new Map<TransformNode, { p: Vector3; q: Quaternion }>();
  for (const b of sk.bones) { const n = b.getTransformNode(); if (n) bind.set(n, { p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }); }
  const reset = () => { for (const x of [...scene.animationGroups]) x.stop(); for (const [n, t] of bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); } scene.render(); };
  const nodes = QUALITY_JOINTS.map((j) => [j, boneNode(sk, j)!] as const);
  const read = (): QFrame => Object.fromEntries(nodes.map(([j, n]) => { n.computeWorldMatrix(true); return [j, n.getAbsolutePosition().clone()]; }));
  reset();
  const stand = read();
  const builders = new Map(EXERCISE_BUILDERS);
  return {
    body, scene, sk, stand,
    build(clip) { reset(); const b = builders.get(clip); return b ? b(scene, sk) : null; },
    buildAny(clip) { reset(); const e = authoredBuilders(scene, sk).find(([n]) => n === clip); return e ? e[1]() : null; },
    allNames: () => authoredBuilders(scene, sk).map(([n]) => n),
    frames(g) {
      const out: QFrame[] = [];
      for (let f = g.from; f <= g.to; f++) { reset(); g.start(false, 1, g.from, g.to, false); g.goToFrame(f); scene.render(); out.push(read()); }
      g.stop();
      return out;
    },
    digest(g) {
      const h = createHash('sha256');
      h.update(`${g.from}:${g.to}`);
      for (const ta of g.targetedAnimations) {
        h.update(`|${(ta.target as { name?: string })?.name ?? ''}.${ta.animation.targetProperty}@${ta.animation.framePerSecond}/${ta.animation.loopMode}`);
        for (const k of ta.animation.getKeys()) {
          h.update(`,${k.frame}:`);
          const v = k.value as { asArray?: () => number[] } | number;
          h.update(typeof v === 'number' ? String(v) : (v.asArray?.() ?? []).map((x) => x.toFixed(6)).join(' '));
        }
      }
      return h.digest('hex').slice(0, 20);
    },
    dispose() { scene.dispose(); },
  };
}
export const CLIP_NAMES: readonly string[] = EXERCISE_BUILDERS.map(([n]) => n);
