// faceMorphs — the Closet's face presets → forge morph-target weights.
//
// Phase 3 (ship pass 2026-09-02). The forge bakes seven head morphs onto the
// skin primitive (scripts/avatar/forge.mts, extras.targetNames): faceLong,
// faceRound, faceSquare, faceHeart, faceDiamond, jawOpen, browRaise. The
// Closet keeps its named presets (FACE_SHAPES etc.) AND gains sliders; both
// resolve through this one table so the preview and a mode can never
// disagree. Pure, so it is unit-tested without a GPU.

import type { AbstractMesh } from '@babylonjs/core';
import { isFaceMorphName, orderMorphNames } from '../../creator/look/faceMorphList';

export const FACE_MORPH_NAMES = ['faceLong', 'faceRound', 'faceSquare', 'faceHeart', 'faceDiamond', 'jawOpen', 'browRaise'] as const;
export type FaceMorphName = typeof FACE_MORPH_NAMES[number];
/** Weights by morph name. CREATOR-PLAN phase 4c (2026-10-06): any name (faceMorphList.isFaceMorphName), so a preset or a
 *  slider can drive a morph phase 5 bakes without a type change. */
export type FaceWeights = Partial<Record<FaceMorphName, number>> & Partial<Record<string, number>>;

/** Named face-shape presets (lib/closet/wearable-catalog.ts FACE_SHAPES). */
export const FACE_SHAPE_WEIGHTS: Record<string, FaceWeights> = {
  Oval:    {},
  Round:   { faceRound: 0.85 },
  Square:  { faceSquare: 0.9 },
  Heart:   { faceHeart: 0.8 },
  Diamond: { faceDiamond: 0.8 },
  Long:    { faceLong: 0.75 },
};

/** Brow presets nudge browRaise; the rest of BROWS is geometry-thickness
 *  (a later forge pass), so they map to 0 today. */
export const BROW_WEIGHTS: Record<string, FaceWeights> = {
  Arched: { browRaise: 0.35 },
};

// ── HONEST FACE MENU (IMPROVE (2026-10-06), research item 3) ─────────────────────────────────────────────────────────
// The kit bodies carry exactly the seven morphs above and no iris material (fel-kit-*.glb: the eyes are one textured
// `eyes` material, so the iris tint below matches nothing). So eye shape, mouth, nose, eye colour and every brow but
// Arched changed only the Closet's CSS sketch, never the body a mode spawns. The editors ask this table and label those
// options "coming soon" instead of pretending. When phase 5's baked morphs land, give an option weights in
// FEATURE_WEIGHTS (or BROW_WEIGHTS) and it turns honest by itself. Eye colour is honest since phase 4a (procedural eyes).

/** Per-feature preset → morph weights. Empty until the face-sculpt morphs are baked (CREATOR-PLAN phase 5). */
export const FEATURE_WEIGHTS: Record<'eyeShape' | 'mouth' | 'nose', Record<string, FaceWeights>> = { eyeShape: {}, mouth: {}, nose: {} };
/** The option each field starts on: it is the untouched face, so it is honest whether or not anything else renders. */
const BASELINE: Record<string, string> = { faceShape: 'Oval', brows: 'Natural' };
/** Fields with no 3D path at all yet (not morph-driven). CREATOR-PLAN phase 4a (2026-10-06): none — eye colour renders
 *  through the procedural eye texture (lib/babylon/creator/eyes), which needs no iris material. */
const NO_3D_FIELDS = new Set<string>();
/** Fields where EVERY option renders (not morph-driven): eye colour is drawn into the eyeballs' texture. */
const ALWAYS_3D_FIELDS = new Set<string>(['eyeColor']);

export type FaceField = 'faceShape' | 'brows' | 'eyeShape' | 'mouth' | 'nose' | 'eyeColor';

/** True when picking `option` for `field` changes the 3D body (or is the field's untouched baseline). */
export function faceOptionRenders(field: FaceField, option: string, finished = false): boolean {
  if (finished) return true;   // the finished bodies show every option of every field (heroOneDress FINISHED_FEATURES, finishedBrows.ts)
  if (NO_3D_FIELDS.has(field)) return false;
  if (ALWAYS_3D_FIELDS.has(field)) return true;
  if (BASELINE[field] === option) return true;
  const own = (o: object) => Object.prototype.hasOwnProperty.call(o, option);
  if (field === 'faceShape') return own(FACE_SHAPE_WEIGHTS);
  if (field === 'brows') return own(BROW_WEIGHTS);
  return own(FEATURE_WEIGHTS[field as keyof typeof FEATURE_WEIGHTS] ?? {});
}

/** True when ANY non-baseline option of the field changes the 3D body; false → the whole field is "coming soon". */
export function faceFieldRenders(field: FaceField, options: readonly string[], finished = false): boolean {
  return options.some((o) => BASELINE[field] !== o && faceOptionRenders(field, o, finished));
}

export interface FaceMorphInput {
  faceShape?: string;
  brows?: string;
  /** Feature presets: no weights today (FEATURE_WEIGHTS is empty); read so baked morphs turn on by data alone. */
  eyeShape?: string; mouth?: string; nose?: string;
  /** Optional explicit sliders (0..1). Win over the preset for that morph. */
  sliders?: FaceWeights;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

/** Resolve a full weight vector in FACE_MORPH_NAMES order. */
export function resolveFaceWeights(i: FaceMorphInput): number[] {
  const w: FaceWeights = {
    ...(FACE_SHAPE_WEIGHTS[i.faceShape ?? ''] ?? {}), ...(BROW_WEIGHTS[i.brows ?? ''] ?? {}),
    ...(FEATURE_WEIGHTS.eyeShape[i.eyeShape ?? ''] ?? {}), ...(FEATURE_WEIGHTS.mouth[i.mouth ?? ''] ?? {}),
    ...(FEATURE_WEIGHTS.nose[i.nose ?? ''] ?? {}),
  };
  for (const k of FACE_MORPH_NAMES) if (i.sliders && i.sliders[k] != null) w[k] = i.sliders[k];
  return FACE_MORPH_NAMES.map((k) => clamp01(w[k] ?? 0));
}

/**
 * CREATOR-PLAN phase 4c (2026-10-06), the data-driven face: the weight for EVERY morph by name — the seven known ones
 * (0 when nothing sets them, as resolveFaceWeights gives) plus any other name a preset or a slider sets that passes
 * faceMorphList's rule. applyFaceMorphs pushes it onto each target by the target's own name, so a morph baked in phase 5
 * is driven the moment it is in the GLB.
 */
export function resolveFaceWeightMap(i: FaceMorphInput): Record<string, number> {
  const w: FaceWeights = {
    ...(FACE_SHAPE_WEIGHTS[i.faceShape ?? ''] ?? {}), ...(BROW_WEIGHTS[i.brows ?? ''] ?? {}),
    ...(FEATURE_WEIGHTS.eyeShape[i.eyeShape ?? ''] ?? {}), ...(FEATURE_WEIGHTS.mouth[i.mouth ?? ''] ?? {}),
    ...(FEATURE_WEIGHTS.nose[i.nose ?? ''] ?? {}),
  };
  if (i.sliders) for (const [k, v] of Object.entries(i.sliders)) if (v != null) w[k] = v;
  const out: Record<string, number> = {};
  for (const k of FACE_MORPH_NAMES) out[k] = 0;
  for (const k of orderMorphNames(Object.keys(w))) out[k] = clamp01(w[k] ?? 0);
  return out;
}

type MorphMgr = { numTargets: number; getTarget(i: number): { name: string; influence: number } };
const mgrOf = (m: AbstractMesh): MorphMgr | null | undefined => (m as AbstractMesh & { morphTargetManager?: MorphMgr | null }).morphTargetManager;

/**
 * Push weights onto every mesh that carries the forge's morph manager.
 * Returns how many meshes took them (0 on the procedural body or an old GLB).
 *
 * `weights` is either the legacy vector in FACE_MORPH_NAMES order (resolveFaceWeights: only those seven are touched) or,
 * since phase 4c, a map by name (resolveFaceWeightMap): every target whose name is a face morph (faceMorphList's rule) is
 * set, 0 when the map does not name it. Targets the rule refuses — the Creator's own `felShape` bulk — are never touched.
 */
export function applyFaceMorphs(meshes: AbstractMesh[], weights: number[] | Record<string, number>): number {
  let applied = 0;
  const byName = !Array.isArray(weights);
  for (const m of meshes) {
    const mgr = mgrOf(m);
    if (!mgr || mgr.numTargets === 0) continue;
    for (let t = 0; t < mgr.numTargets; t++) {
      const target = mgr.getTarget(t);
      if (byName) {
        if (isFaceMorphName(target.name)) target.influence = clamp01((weights as Record<string, number>)[target.name] ?? 0);
        continue;
      }
      const idx = (FACE_MORPH_NAMES as readonly string[]).indexOf(target.name);
      if (idx >= 0) target.influence = (weights as number[])[idx] ?? 0;
    }
    applied++;
  }
  return applied;
}

/** The face morph names the loaded body carries (every mesh's targets that pass faceMorphList's rule), the known seven
 *  first: what the Closet builds its sliders from (phase 4c). */
export function morphNamesOf(meshes: readonly AbstractMesh[]): string[] {
  const names: string[] = [];
  for (const m of meshes) {
    const mgr = mgrOf(m);
    if (!mgr) continue;
    for (let t = 0; t < mgr.numTargets; t++) names.push(mgr.getTarget(t).name);
  }
  return orderMorphNames(names);
}
