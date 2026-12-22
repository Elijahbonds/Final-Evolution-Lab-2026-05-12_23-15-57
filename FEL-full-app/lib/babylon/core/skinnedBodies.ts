// skinnedBodies — how many PEOPLE a frame skins: the `skinnedBodies` metric of lib/babylon/config/mobileBudget.json.
//
// Owner decision (card, 2026-12-03 03:00 UTC): the hub's "skinned bodies" counter read 8 for one player → "Fix the counter to
// count people." Every rig counted SKELETON OBJECTS (`scene.skeletons` used by a visible mesh). A dressed body carries several:
// the glTF loader makes one Skeleton per glTF skin (the eyes, the body and hair), and each kit-pack garment (core/kit.ts
// attachKitPack: the shoes, the shorts, the top) takes its own clone of the 22-bone rig, so the pack's vertices keep their own
// bind space. Every one of those copies is driven by the SAME transform nodes: the body's bones (glTF's joint nodes, or
// `linkTransformNode` onto the body's own). So that is what makes a body here:
//
//   ONE BODY = one rig: the visible skeletons that share a bone's transform node (directly or through a chain) are one body.
//
// A BAKED CROWD IS NOT A BODY. The stands' and the hub's watchers (visual/crowd: crowdStands, crowdCards) are thin instances drawn
// through a baked vertex-animation texture (`mesh.bakedVertexAnimationManager`); their skeleton is a carrier folded to a point after
// the bake and never posed again, one per crowd figure however many fans it draws. The old counter read each such carrier as a body
// (the hub's "8" was the player's 5 skeletons + 3 watcher figures); here a mesh drawn through a baked texture does not make its
// skeleton a body. The crowd's cost is in the draws, the meshes and the texture MB (and crowds have their own levers).
//
// A CREATURE IS NOT A PERSON (lane/models-k, models pass phase 9): a creature file loaded by creatures/creatureLoader.ts tags its
// skeleton `metadata.felCreature`, and a tagged skeleton is never a body here.
//
// So one dressed player = 1, two players = 2, an outfit on cloned skeletons = still 1, an empty scene = 0. A skeleton that drives
// no transform node (bones moved by matrix only) stays one body by itself, as before. "Visible" is the old rigs' rule unchanged:
// a skeleton counts when an enabled, visible mesh is skinned by it (and that mesh is not a baked crowd, above).
//
// WHERE IT IS USED: the measuring rigs only — scripts/probes/_perf-sweep.mts (the table's probe), the coast zone rig, the mode
// sweep, and the Studio's budget sample (lib/nexus-studio/viewport.ts). The phone perf guard and governor (perfGuard.ts,
// PerfGovernor.ts, PerfMonitor.ts) never counted skeletons or bodies (they act on frame time); nothing at run time reads this.
//
// IN A PAGE: the probes evaluate strings inside the browser, so `SKINNED_BODIES_JS` is this same function's source, wrapped. The
// function is written with no named inner functions (tsx's esbuild wraps those in `__name(...)`, which the page does not have),
// and the wrapper defines a pass-through `__name` all the same.

/** The few members the count reads (Babylon's Scene / Skeleton / Bone / AbstractMesh fit them). */
export interface BodyBone { getTransformNode(): object | null }
export interface BodySkeleton { bones: ArrayLike<BodyBone>; metadata?: { felCreature?: unknown } | null }
export interface BodyMesh { skeleton: BodySkeleton | null | undefined; isVisible: boolean; isEnabled(): boolean; bakedVertexAnimationManager?: unknown }
export interface BodyScene { skeletons: ArrayLike<BodySkeleton>; meshes: ArrayLike<BodyMesh> }

/**
 * The skinned bodies the scene draws: each group is the visible skeletons of one rig (one person). Self-contained on purpose
 * (no imports, no named inner functions): `SKINNED_BODIES_JS` ships this function's source into a page.
 */
export function skinnedBodyGroups<S extends BodySkeleton>(scene: { skeletons: ArrayLike<S>; meshes: ArrayLike<BodyMesh> }): S[][] {
  // the skeletons a visible, enabled mesh is skinned by (the old rigs' rule), less a baked crowd's carrier
  const drawn = new Set<BodySkeleton>();
  for (let i = 0; i < scene.meshes.length; i++) {
    const m = scene.meshes[i];
    // lane/models-k (models pass phase 9): a creature's skeleton (creatures/creatureLoader.ts tags it) is not a person
    if (m && m.skeleton && m.isVisible && m.isEnabled() && !m.bakedVertexAnimationManager && !(m.skeleton.metadata && m.skeleton.metadata.felCreature)) drawn.add(m.skeleton);
  }
  const live: S[] = [];
  for (let i = 0; i < scene.skeletons.length; i++) { const sk = scene.skeletons[i]; if (drawn.has(sk) && live.indexOf(sk) < 0) live.push(sk); }
  // union-find over the live skeletons: two that share a bone's transform node are one rig
  const parent: number[] = live.map((_, i) => i);
  const owner = new Map<object, number>();
  for (let i = 0; i < live.length; i++) {
    const bones = live[i].bones;
    for (let b = 0; b < bones.length; b++) {
      const node = bones[b] && typeof bones[b].getTransformNode === 'function' ? bones[b].getTransformNode() : null;
      if (!node) continue;
      const j = owner.get(node);
      if (j === undefined) { owner.set(node, i); continue; }
      let ri = i; while (parent[ri] !== ri) ri = parent[ri];
      let rj = j; while (parent[rj] !== rj) rj = parent[rj];
      if (ri !== rj) parent[Math.max(ri, rj)] = Math.min(ri, rj);
    }
  }
  const groups = new Map<number, S[]>();
  for (let i = 0; i < live.length; i++) {
    let r = i; while (parent[r] !== r) r = parent[r];
    const g = groups.get(r);
    if (g) g.push(live[i]); else groups.set(r, [live[i]]);
  }
  return [...groups.values()];
}

/** How many people the scene skins this frame (the `skinnedBodies` metric). */
export function countSkinnedBodies(scene: BodyScene): number {
  return skinnedBodyGroups(scene).length;
}

/** For a page: `(${SKINNED_BODY_GROUPS_JS})(scene)` evaluates to `skinnedBodyGroups(scene)`. */
export const SKINNED_BODY_GROUPS_JS = `((scene) => { var __name = (f) => f; return (${skinnedBodyGroups.toString()})(scene); })`;
/** For a page: `(${SKINNED_BODIES_JS})(scene)` evaluates to `countSkinnedBodies(scene)`. */
export const SKINNED_BODIES_JS = `((scene) => ${SKINNED_BODY_GROUPS_JS}(scene).length)`;
