// heightSilhouette — Quality Phase 2 item #9: standing height and athletic silhouette on a spawned body.
import type { AbstractMesh, TransformNode } from '@babylonjs/core';
import { isStandardFrame, playContextOf } from './playFrame';
import {
  BUILDER_STANDING_M, COACH_STANDING_M,
  heightSilhouetteOn, isBuilderBodyUrl, isCoachBodyUrl,
} from './heightSilhouetteSwitch';

export interface SilhouetteStamp {
  kind: 'coach' | 'builder';
  /** The body's own standing height, in metres, at root scale 1. */
  nativeM: number;
  /** The factor already folded into the root's scale. */
  folded: number;
}
type Md = { felSilhouette?: SilhouetteStamp; felModeId?: string; felRanked?: boolean };

/** Whether this scene keeps every body at the standard frame. */
export function silhouetteStandardFrame(root: TransformNode, modeId?: string | null): boolean {
  const md = root.getScene()?.metadata as Md | undefined;
  const ctx = playContextOf(md);
  if (isStandardFrame(ctx)) return true;
  if (modeId && isStandardFrame({ modeId })) return true;
  return false;
}

/** The standing height of the Body mesh in world metres, sole to crown, in the pose it is in now. */
export function measuredStandingHeight(root: TransformNode, meshes: readonly AbstractMesh[]): number {
  root.computeWorldMatrix(true);
  let lo = Number.POSITIVE_INFINITY, hi = Number.NEGATIVE_INFINITY;
  for (const m of meshes) {
    const name = m.name;
    const body = /^Body(_c\d+)?$/.test(name);
    const foot = /^(Kit_shoes|Shoe)/.test(name);
    if (!body && !foot) continue;
    if (!m.getTotalVertices?.()) continue;
    try {
      m.computeWorldMatrix(true);
      m.refreshBoundingInfo(true, true);
      const bb = m.getBoundingInfo().boundingBox;
      if (body) {
        lo = Math.min(lo, bb.minimumWorld.y);
        hi = Math.max(hi, bb.maximumWorld.y);
      } else if (foot) {
        lo = Math.min(lo, bb.minimumWorld.y);
      }
    } catch { /* skip */ }
  }
  return hi - lo;
}

/** The standing height this body should stand at, in metres, for a Height control value of 1. */
export function defaultStandingM(kind: 'coach' | 'builder'): number {
  return kind === 'coach' ? COACH_STANDING_M : BUILDER_STANDING_M;
}

/** Fold the standing-height correction into a freshly spawned body. Returns the factor folded. */
export function stampSilhouette(root: TransformNode, meshes: readonly AbstractMesh[], url: string, modeId?: string | null): number {
  const kind = isCoachBodyUrl(url) ? 'coach' : isBuilderBodyUrl(url) ? 'builder' : null;
  if (!kind) return 1;
  const md = (root.metadata ??= {}) as Md;
  root.computeWorldMatrix(true);
  const world = root.getWorldMatrix().m;
  const sy = Math.hypot(world[4], world[5], world[6]) || 1;
  const measured = measuredStandingHeight(root, meshes);
  const nativeM = measured / sy;
  md.felSilhouette = { kind, nativeM, folded: 1 };
  if (!heightSilhouetteOn() || silhouetteStandardFrame(root, modeId)) return 1;
  if (!(nativeM > 0.5 && nativeM < 3)) return 1;
  const factor = defaultStandingM(kind) / nativeM;
  root.scaling.set(root.scaling.x * factor, root.scaling.y * factor, root.scaling.z * factor);
  md.felSilhouette.folded = factor;
  return factor;
}

/** The coach body keeps its own shape. The athletic builder proportions live in the builder silhouette copies only. */
export function applySilhouetteMorphs(_root: TransformNode, _meshes: readonly AbstractMesh[], _modeId?: string | null): void {
  // Intentionally leaves the coach body and /models/elijah-meshy.glb morphs untouched.
}

/** The factor applyProportions should put on top of the uncorrected base. */
export function silhouetteFactorFor(root: TransformNode, modeId?: string | null): number {
  const md = (root.metadata ?? {}) as Md;
  const s = md.felSilhouette;
  if (!s) return 1;
  if (!heightSilhouetteOn() || silhouetteStandardFrame(root, modeId)) return 1;
  if (!(s.nativeM > 0.5 && s.nativeM < 3)) return 1;
  return defaultStandingM(s.kind) / s.nativeM;
}
