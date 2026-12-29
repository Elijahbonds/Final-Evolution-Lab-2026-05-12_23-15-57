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
import { SIGNED_FACE_MORPHS, clampSigned, faceMorphsOn } from './faceMorphSwitch';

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

/** Quality Phase 2 face morphs: the nose, mouth, brow and eye-shape presets on the coach body's face morphs. Used only while
 *  ui.closetFaceMorphs is on. The first option of each field is the untouched face. */
export const COACH_FEATURE_WEIGHTS: Record<'brows' | 'eyeShape' | 'mouth' | 'nose', Record<string, FaceWeights>> = {
  brows: {
    Arched:   { browRaise: 0.35, browArch: 1 },
    Straight: { browArch: -1 },
    Thick:    { browDown: 1, browArch: -0.6 },
    Thin:     { browRaise: 0.8 },
    Bold:     { browRaise: 0.55, browArch: 1, browInnerUp: 0.35 },
  },
  eyeShape: {
    Round:      { eyeOpen: 1, eyeTilt: -0.4 },
    Monolid:    { eyeHood: 1, eyeOpen: -0.5 },
    Hooded:     { eyeHood: 1, eyeOpen: 0.3 },
    Upturned:   { eyeTilt: 1 },
    Downturned: { eyeTilt: -1 },
    Wide:       { eyeOpen: 1, eyeTilt: 0.5 },
  },
  mouth: {
    Full:    { lipFullness: 1 },
    Wide:    { mouthWidth: 1 },
    Soft:    { lipFullness: 0.75, mouthWidth: -0.35 },
    Defined: { mouthWidth: -1, mouthClosed: 1 },
  },
  nose: {
    Rounded:  { noseLength: -0.5, noseWidth: 0.5 },
    Wide:     { noseWidth: 1 },
    Narrow:   { noseWidth: -1 },
    Button:   { noseLength: -1 },
    Aquiline: { noseBridge: 1, noseLength: 0.5 },
  },
};
const COACH_BASELINE: Record<string, string> = { brows: 'Natural', eyeShape: 'Almond', mouth: 'Neutral', nose: 'Straight' };

/** A face morph weight held to its own range: −1..1 for a signed morph while ui.closetFaceMorphs is on, else 0..1. */
export function clampFaceWeight(name: string, v: number): number {
  if (SIGNED_FACE_MORPHS.has(name) && faceMorphsOn()) return clampSigned(v);
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

/** True when picking `option` for `field` changes the 3D body (or is the field's untouched baseline). */
export function faceOptionRenders(field: FaceField, option: string, finished = false): boolean {
  if (finished) return true;   // the finished bodies show every option of every field (heroOneDress FINISHED_FEATURES, finishedBrows.ts)
  if (field !== 'faceShape' && field !== 'eyeColor' && faceMorphsOn()) {
    if (COACH_BASELINE[field] === option) return true;
    const table = COACH_FEATURE_WEIGHTS[field as keyof typeof COACH_FEATURE_WEIGHTS];
    if (table && Object.prototype.hasOwnProperty.call(table, option)) return true;
  }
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
export function resolveFaceWeightMap(i: FaceMorphInput, on: boolean = faceMorphsOn()): Record<string, number> {
  const presets = on ? COACH_FEATURE_WEIGHTS : { brows: BROW_WEIGHTS, ...FEATURE_WEIGHTS };
  const w: FaceWeights = {
    ...(FACE_SHAPE_WEIGHTS[i.faceShape ?? ''] ?? {}), ...(presets.brows[i.brows ?? ''] ?? {}),
    ...(presets.eyeShape[i.eyeShape ?? ''] ?? {}), ...(presets.mouth[i.mouth ?? ''] ?? {}),
    ...(presets.nose[i.nose ?? ''] ?? {}),
  };
  if (i.sliders) for (const [k, v] of Object.entries(i.sliders)) if (v != null) w[k] = v;
  const out: Record<string, number> = {};
  for (const k of FACE_MORPH_NAMES) out[k] = 0;
  for (const k of orderMorphNames(Object.keys(w))) out[k] = on ? clampFaceWeight(k, w[k] ?? 0) : clamp01(w[k] ?? 0);
  return out;
}

/** lane/art-on: whether a look uses anything only the face-morph copy of a body has: the coach hairstyle, or a face morph beyond the seven every body
 *  carries (or one of the seven turned below zero). A phone in a match loads that copy only then (CharacterLibrary.loadHero). */
export function lookNeedsFaceCopy(look: { face: Omit<FaceMorphInput, 'sliders'> & { sliders?: object | null }; creator?: { shape: { face: object }; hair?: { coachCoily?: boolean } | null } | null } | null): boolean {
  if (!look || !faceMorphsOn()) return false;
  if (look.creator?.hair?.coachCoily === true) return true;
  const w = resolveFaceWeightMap({ ...look.face, sliders: { ...(look.face.sliders ?? {}), ...(look.creator?.shape.face ?? {}) } as FaceWeights });
  return Object.entries(w).some(([k, v]) => Math.abs(v) > 1e-3 && (v < 0 || !(FACE_MORPH_NAMES as readonly string[]).includes(k)));
}

/** lane/art-on (2026-12-28): how far a slider at its end carries its shape, in lengths of the shape as it was sculpted. The sculpted shapes are small (measured on
 *  fel-kit-male.face.glb by scripts/probes/art-on/morphs.mts: nose width 2.3 mm a side, mouth width 2.1, lips 3.1 forward, eye tilt 1.5), and a player who
 *  drags a slider from end to end saw next to nothing. Only the nose, mouth, eye and brow shapes of the face copies; the seven face shapes, the blink and the
 *  talking shapes stay as sculpted, and a finished body has its own amounts (heroOneDress.ts). assumption: the amounts, by eye from pictures at 1 to 4 times: eyes tear past 3, noses and mouths hold at 3. */
export const FACE_TRAVEL: Readonly<Record<string, number>> = {
  noseWidth: 2.4, noseLength: 2, noseBridge: 1.8, mouthWidth: 2.6, lipFullness: 2.2, eyeOpen: 1.7, eyeTilt: 2.2, eyeHood: 1.6, browArch: 1.8,
};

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
export function applyFaceMorphs(meshes: AbstractMesh[], weights: number[] | Record<string, number>, travel: Readonly<Record<string, number>> = {}, on: boolean = faceMorphsOn()): number {
  let applied = 0;
  const byName = !Array.isArray(weights);
  for (const m of meshes) {
    const mgr = mgrOf(m);
    if (!mgr || mgr.numTargets === 0) continue;
    if (on) (mgr as MorphMgr & { useTextureToStoreTargets?: boolean }).useTextureToStoreTargets = true;
    for (let t = 0; t < mgr.numTargets; t++) {
      const target = mgr.getTarget(t);
      if (byName) {
        if (isFaceMorphName(target.name)) {
          const v = (weights as Record<string, number>)[target.name] ?? 0;
          target.influence = on ? clampFaceWeight(target.name, v) * (travel[target.name] ?? 1) : clamp01(v);
        }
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
