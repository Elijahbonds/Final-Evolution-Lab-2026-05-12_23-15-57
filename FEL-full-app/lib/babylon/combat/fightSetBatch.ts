// lane/fight-perf (perf.fightPhoneSet, fightPhone.ts): the fight set's twin pieces batched on a phone. Kept apart from fightPhone.ts so the
// particle budget (which reads the knobs there) does not pull in the scene code.
import type { Mesh, Scene, TransformNode } from '@babylonjs/core';
import { mountThinGroup } from '../scene/thinLodBatch';
import { markShadowMover } from '../scene/ShadowCache';
import { FIGHT_FAR_M, FIGHT_PHONE_TRIM, fightPhoneFar, fightPhoneFold, fightPhoneSet, hordePhoneSetOn } from './fightPhone';
import { flatScenery, foldVenueSet } from './fightSetFold';   // lane/fight-b
// ── the set's twin pieces (perf.fightPhoneSet). The fight venues stand the Nexus venue's lamps (`lpost`, `lhead`: plain meshes, each lamp
// its own material of the same values) and its banners more than once in a sideways view; 3-Point batches the same lamps the same way
// (ThreePointMode trySetBatch, thinLodBatch.mountThinGroup: the same matrices, shader and pixels, one active mesh; a copy that is not
// alike is left to draw itself). The props land after the venue, so the batcher looks on its frames until they are there (~40 s at most).

export const FIGHT_SET_TWINS = ['lpost', 'lhead', 'banner'] as const;

/** On a phone with `perf.fightPhoneSet` on, batches the set's twin pieces once each, looking every 60 frames; with `perf.fightPhoneFar` on,
 *  stands down the far scenery (farScenery below) on the same looks. Returns its drop. Both off: nothing. */
export function mountFightSetBatcher(scene: Scene, opts: { far?: boolean; horde?: boolean } = {}): () => void {
  // the Hundred takes the look cuts only with perf.hordePhoneSet as well; lane/fight-b: the fold (perf.fightPhoneFold) is no look cut and is its own, and it
  // joins the lamps too: their batch swaps the casters after the horde's first bake, which re-bakes them all (47 draws in one frame)
  const cuts = !opts.horde || hordePhoneSetOn(), fold = fightPhoneFold(scene);
  const batch = cuts && fightPhoneSet(scene), far = cuts && opts.far !== false && fightPhoneFar(scene);   // the Duel (inside, needs it not) passes far: false
  if (!batch && !far && !fold) return () => {};
  let folded: ReturnType<typeof foldVenueSet> | null = null, props: ReturnType<typeof foldVenueSet> | null = null, propsSeen = 0;
  const scenery = (): Mesh[] => [...flatScenery(scene), ...(batch ? [] : scene.meshes.filter((m): m is Mesh => /^(lpost|lhead)$/.test(m.name) && m.getClassName() === 'Mesh' && m.isEnabled() && m.layerMask !== 0))];
  const done = new Set<string>();
  let frame = 0, tries = 0;
  const obs = scene.onBeforeRenderObservable.add(() => {
    if (tries > 40 || ++frame % 60 !== 0) return;
    tries++;
    if (fold && !folded) { const f = foldVenueSet(scene); if (f.joins.length) folded = f; }   // (the structures are built with the venue; looked for until they stand)
    if (far) farScenery(scene, FIGHT_FAR_M, FIGHT_PHONE_TRIM);
    // the scenery lands after the venue, all at once, and is given its light a task later: joined once two looks in a row find the same pieces
    if (fold && !props) { const ms = scenery(); if (ms.length && ms.length === propsSeen) { const f = foldVenueSet(scene, ms); if (f.joins.length) props = f; } propsSeen = ms.length; }
    if (fold) ((scene.metadata ??= {}) as { felFightFold?: unknown }).felFightFold = { joins: () => [folded, props].map((f) => [f?.joins.length ?? 0, f?.hidden ?? 0]), show: (on: boolean) => { for (const f of [folded, props]) f?.show(on); } };   // the probes' seam
    if (!batch || done.size >= FIGHT_SET_TWINS.length) return;
    const order = new Map(scene.meshes.map((m, i) => [m, i] as const));
    for (const name of FIGHT_SET_TWINS) {
      if (done.has(name)) continue;
      const ms = scene.meshes.filter((m) => m.name === name && m.getClassName() === 'Mesh' && !m.isDisposed()).sort((a, b) => order.get(a)! - order.get(b)!) as Mesh[];
      if (ms.length < 2) continue;
      mountThinGroup(scene, ms, `fight_set_${name}`, { alikeMaterials: true });
      done.add(name);   // batched, or found unlike (the copies keep drawing): either way, once
    }
  });
  return () => { scene.onBeforeRenderObservable.remove(obs); folded?.drop(); folded = null; props?.drop(); props = null; };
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

/**
 * lane/fight-perf (perf.fightPhoneFar): the venue's thin-instanced scenery (VenueProps: one master per model part, every copy a matrix in
 * its buffer) whose EVERY copy stands farther than `farM` from the mat's centre is not drawn by the camera (never disposed: the venue's
 * own dispose still owns it). A master with one copy nearer stays whole. Names starting `__` (the app's own batches and merges) are left
 * alone. A master named one of `trim` (a model's name, or one of its parts `<model>_primitive<n>`) goes wherever it stands.
 * Returns how many it stood down. Idempotent.
 */
export function farScenery(scene: Scene, farM: number, trim: readonly string[] = []): number {
  let n = 0;
  for (const m of scene.meshes) {
    if (m.name.startsWith('__') || !m.isEnabled() || m.layerMask === 0) continue;
    const mesh = m as Mesh;
    if (!mesh.hasThinInstances || !mesh.thinInstanceCount) continue;
    const buf = (mesh as unknown as { _thinInstanceDataStorage?: { matrixData?: Float32Array | null } })._thinInstanceDataStorage?.matrixData;
    if (!buf) continue;
    const trimmed = trim.some((t) => mesh.name === t || (mesh.name.startsWith(`${t}_primitive`) && /^\d+$/.test(mesh.name.slice(t.length + 10))));
    let near = false;
    for (let i = 0; i < mesh.thinInstanceCount && !near && !trimmed; i++) { const x = buf[i * 16 + 12], z = buf[i * 16 + 14]; if (Math.hypot(x, z) <= farM) near = true; }
    if (near) continue;
    // out of the camera's pass (layerMask 0, bodyMerge's way), NOT disabled: the phone's cached shadow map reads a disabled static as a
    // blink and re-bakes every static caster in one frame (measured: Showdown 101-108 draws, 34 of them that bake)
    mesh.layerMask = 0; n++;
  }
  return n;
}
