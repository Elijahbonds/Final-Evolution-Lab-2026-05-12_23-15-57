// sharedSkinGuard — a skinned part that Babylon moves to CPU skinning takes its own geometry first (lane/models-p, 2026-12-22,
// docs/MODELS-PASS-AUDIT.md finding F11: the kit's hair floating ~7 cm above the head on a later spawn of the body in one scene).
//
// WHAT WENT WRONG (measured on the gallery rig, scripts/probes/models-p/rig.mts JOB=f11). CharacterLibrary.spawn clones the body from
// the scene's cached container; a clone SHARES the container's geometry (Babylon's Mesh clone). Two things switch a body's parts to
// CPU skinning (computeBonesUsingShaders = false): our own SkinningGuard (lib/babylon/anim/SkinningGuard.ts, "Forcing CPU skinning
// for this character", the trigger on the rig: it fired 45 drawn frames after the spawn, after the spawn was measured) and Babylon's
// shader-compile fallback (EffectFallbacks.reduce). Either way Mesh.applySkeleton then writes the skinned, POSED positions into the
// geometry's position buffer, every frame. That buffer is the container's: every later spawn of the body read those posed positions
// as its bind pose. The kit's parts are quantized
// (their inverse bind matrices carry the dequantization), so the posed positions came out squashed and high: the buzz cut's box went
// from 1.53-1.75 m to 1.81-1.83 m, a dark dot above a bald head, following the body.
//
// THE FIX. Before the first CPU skinning of a part whose geometry is shared, the part takes a copy of it (Mesh.makeGeometryUnique,
// the copy keeps the buffers' own types, so the quantized positions stay quantized). The container, and every sibling clone, keep
// the geometry as loaded. A part that stays on GPU skinning (every part, normally) is never touched and costs nothing.
//
// `art.sharedSkinGuard` (1 = the guard is installed on every spawned body; 0 = as before, the posed positions leak into the next
// spawn). SHIPS 1: a bug fix, measured on the rig (spawn, dispose, spawn, spawn: the hair sits on the head every time; before, the
// third spawn's hair floated). Nothing changes for a part that never falls back to CPU skinning.
import type { AbstractMesh, Mesh, Skeleton } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';

export const SHARED_SKIN_GUARD = 1;
export const readSharedSkinGuard = (): number => feel('art.sharedSkinGuard', SHARED_SKIN_GUARD);

const GUARDED = Symbol.for('fel.sharedSkinGuard');

/** Install the guard on every skinned part of a spawned body. Returns how many parts it guards. Idempotent per part. */
export function guardSharedSkinning(meshes: readonly AbstractMesh[], on = readSharedSkinGuard()): number {
  if (on < 0.5) return 0;
  let n = 0;
  for (const am of meshes) {
    const m = am as Mesh & { [GUARDED]?: true };
    if (!m.skeleton || typeof m.applySkeleton !== 'function' || typeof m.makeGeometryUnique !== 'function') continue;
    if (m[GUARDED]) { n++; continue; }
    const own = m.applySkeleton;
    m.applySkeleton = function guardedApplySkeleton(this: Mesh, skeleton: Skeleton): Mesh {
      // CPU skinning writes this part's geometry: never the container's, never a sibling clone's
      if ((this.geometry?.meshes.length ?? 1) > 1) this.makeGeometryUnique();
      return own.call(this, skeleton);
    };
    m[GUARDED] = true;
    n++;
  }
  return n;
}
