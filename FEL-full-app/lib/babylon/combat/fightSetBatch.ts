// lane/fight-perf (perf.fightPhoneSet, fightPhone.ts): the fight set's twin pieces batched on a phone. Kept apart from fightPhone.ts so the
// particle budget (which reads the knobs there) does not pull in the scene code.
import type { Mesh, Scene, TransformNode } from '@babylonjs/core';
import { mountThinGroup } from '../scene/thinLodBatch';
import { markShadowMover } from '../scene/ShadowCache';
import { fightPhoneSet } from './fightPhone';
// ── the set's twin pieces (perf.fightPhoneSet). The fight venues stand the Nexus venue's lamps (`lpost`, `lhead`: plain meshes, each lamp
// its own material of the same values) and its banners more than once in a sideways view; 3-Point batches the same lamps the same way
// (ThreePointMode trySetBatch, thinLodBatch.mountThinGroup: the same matrices, shader and pixels, one active mesh; a copy that is not
// alike is left to draw itself). The props land after the venue, so the batcher looks on its frames until they are there (~40 s at most).

export const FIGHT_SET_TWINS = ['lpost', 'lhead', 'banner'] as const;

/** On a phone with `perf.fightPhoneSet` on, batches the set's twin pieces once each, looking every 60 frames; returns its drop. Off: nothing. */
export function mountFightSetBatcher(scene: Scene): () => void {
  if (!fightPhoneSet(scene)) return () => {};
  const done = new Set<string>();
  let frame = 0, tries = 0;
  const obs = scene.onBeforeRenderObservable.add(() => {
    if (tries > 40 || done.size >= FIGHT_SET_TWINS.length || ++frame % 60 !== 0) return;
    tries++;
    const order = new Map(scene.meshes.map((m, i) => [m, i] as const));
    for (const name of FIGHT_SET_TWINS) {
      if (done.has(name)) continue;
      const ms = scene.meshes.filter((m) => m.name === name && m.getClassName() === 'Mesh' && !m.isDisposed()).sort((a, b) => order.get(a)! - order.get(b)!) as Mesh[];
      if (ms.length < 2) continue;
      mountThinGroup(scene, ms, `fight_set_${name}`, { alikeMaterials: true });
      done.add(name);   // batched, or found unlike (the copies keep drawing): either way, once
    }
  });
  return () => { scene.onBeforeRenderObservable.remove(obs); };
}

/**
 * The fighters' rigid bits (accessories, a weapon, an assist hidden until it is called) are drawn into the phone's cached shadow map as
 * MOVERS from the start (ShadowCache.markShadowMover, the 3v3 pass ring's and 3-Point's balls' precedent), never baked as statics: hidden
 * or still at the bake, their first showing or first move re-baked every static caster in one frame, the fights' worst frames (measured on
 * the combat-hud rig: Showdown 37 and Duel 81 shadow draws in one frame against 5-10 on every other). They would be demoted on their first
 * move anyway; this only skips the re-bake. On a phone with `perf.fightPhoneSet` on; off, nothing is marked.
 */
export function markFightersMovers(scene: Scene, roots: ReadonlyArray<TransformNode | null | undefined>): number {
  if (!fightPhoneSet(scene)) return 0;
  let n = 0;
  for (const r of roots) {
    if (!r) continue;
    if ('getBoundingInfo' in r) { markShadowMover(r); n++; }   // a mesh itself (a weapon, its trail), not only what hangs off it
    for (const m of r.getChildMeshes(false)) { markShadowMover(m); n++; }
  }
  return n;
}
