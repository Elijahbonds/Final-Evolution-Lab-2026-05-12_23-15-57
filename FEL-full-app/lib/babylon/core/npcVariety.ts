// NPC VARIETY — so a team on the court is five people, not one body five times (lane/variety-presentation, 2026-12-08; owner
// 2026-12-08: close the gap to a console basketball game, "variety + presentation").
//
// WHAT WAS ALREADY THERE. A non-player body is dealt a FIT (fits.ts: a jersey, a short, shoes and an accent chosen together) and an
// accessory look (accessories.ts), both from one deterministic key, and the 3v3's AI come off the forge roster, one person per
// spot. But the fit is keyed by the spawn's TINT, so every teammate in one team colour got the same fit — the same shoes — and every
// body kept the build it was modelled with. This adds three things, each behind its own knob (0 = the body exactly as before):
//
//   BODY TYPE (`look.npcBodyVariety`). A seeded build — lean, wiry, athletic, strong, power, heavy — drawn through the Creator's own
//     shape renderer (creator/shape/renderShape.syncShape): per-segment BULK (girth: a procedural inflate on the skin and every
//     worn garment, so the clothes follow) and the hands and feet as a mesh scale. NO BONE MOVES for any of that, so no hitbox, no
//     reach and no ball moves (REACH-FREEZE, playFrame.ts). HEIGHT comes from the frame keys (legs, torso, shoulders), and the
//     Creator's own rule applies to them: inside the play clamp in casual places, exactly 1.0 in a ranked session and in every
//     STANDARD_FRAME_MODES mode (the 1v1, the 3v3, the Dunk, 3-Point) — so on those courts the bodies differ in build, never in
//     height. That is the owner's REACH-FREEZE rule, not a choice made here (a taller body there releases the ball higher).
//     Desktop and TV at 1; phones only at 2 (a shaped part carries one morph target, which the phone's far-LOD swap and body merge
//     key on: a shaped phone body keeps its full-detail parts — so the phone keeps today's bodies by default).
//   EXTRA PIECES (`look.npcAccessoryVariety`). At most one more piece on top of what the body already wears — an arm band, a knee
//     sleeve or the wide terry headband — never one it already has, in white, black or the fit's accent. Desktop and TV only: each
//     piece is a draw, and the 3v3 phone row has 4 to spare.
//   SHOES (`look.npcShoeVariety`). Each body picks its own pair from the fit's shoe and three neutrals, so a team in one jersey
//     still stands in different shoes. A tint on a material it already has: no draw, every tier.
//
// THE PLAYER IS NEVER TOUCHED: CharacterLibrary calls this only for a body that is not dressing itself (playerWearsOwnAccessories),
// and the player's created character keeps exactly what they made. Deterministic: the same key always deals the same body.
// Only the hoops modes (VARIETY_MODES) take it — assumption: the brief is the basketball players; other modes keep their bodies.

import { Color3 } from '@babylonjs/core';
import type { AbstractMesh, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { urlLook, type QualityTier } from '../scene/QualityTier';
import { seedOf, attachAccessories, type AccessoryId, type AccessorySet, type Side } from './accessories';
import { SLOT_KEYS, tintGarmentSlot } from './playerIdentity';
import type { GirthKey, ProportionKey } from '../../creator/look/doc';

/** look.npcBodyVariety: 0 = every NPC keeps the build it was modelled with (as before); 1 = a seeded build on desktop and TV; 2 = phones too. */
export const NPC_BODY_VARIETY = 1;
/** look.npcAccessoryVariety: 0 = what the NPC wore before; 1 = at most one more piece (arm band, knee sleeve, wide headband), desktop and TV. */
export const NPC_ACCESSORY_VARIETY = 1;
/** look.npcShoeVariety: 0 = the fit's shoes for every body (a team in one colour wears one pair); 1 = each body its own pair, every tier. */
export const NPC_SHOE_VARIETY = 1;

const num = (v: number | null, d: number): number => (v === null || !Number.isFinite(v) ? d : v);
export const readNpcBodyVariety = (): number => num(urlLook('look.npcBodyVariety'), feel('look.npcBodyVariety', NPC_BODY_VARIETY));
export const readNpcAccessoryVariety = (): number => num(urlLook('look.npcAccessoryVariety'), feel('look.npcAccessoryVariety', NPC_ACCESSORY_VARIETY));
export const readNpcShoeVariety = (): number => num(urlLook('look.npcShoeVariety'), feel('look.npcShoeVariety', NPC_SHOE_VARIETY));

/** Pure: does a 0 / 1 (desktop and TV) / 2 (and phones) switch apply on this tier? */
export function tierAllows(level: number, tier: QualityTier | string): boolean {
  if (!(level >= 0.5)) return false;
  return tier !== 'mobile' || level >= 1.5;
}

/** The modes whose NPC bodies take the variety (the basketball courts). */
export const VARIETY_MODES: ReadonlySet<string> = new Set(['onevone', 'threevthree', 'dunk', 'dunkduel', 'threepoint', 'carnival']);

// ── BUILDS ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type BuildName = 'lean' | 'wiry' | 'athletic' | 'strong' | 'power' | 'heavy';

export interface Build {
  name: BuildName;
  /** how often it is dealt (relative) */
  weight: number;
  /** per-segment bulk, multipliers on the segment's own radius (missing = 1); inside creator/look/doc GIRTH_RANGE */
  girth: Partial<Record<GirthKey, number>>;
  /** the frame keys: honoured only off the standard frame (effectiveShape) — the height and the shoulders of a casual place */
  frame: { legs: number; torso: number; shoulders: number };
}

/**
 * The builds. assumption: every number is a look number, by eye on the kit male and the forge rivals; the owner's eye is the judge.
 * Limb bulk stays ≤ 1.08: a shooting sleeve, a wristband and the new bands are rings measured off the UNSHAPED skin with a 6 mm ease
 * (accessoryFit.TUBE_EASE), and 8 % of a 4.5 cm forearm is 3.6 mm — inside it, so no sleeve sinks into a bigger arm.
 */
export const BUILDS: readonly Build[] = [
  { name: 'lean', weight: 15, girth: { neck: 0.95, chest: 0.94, belly: 0.92, upperArms: 0.92, forearms: 0.94, thighs: 0.93, calves: 0.95 }, frame: { legs: 1.03, torso: 1.01, shoulders: 0.97 } },
  { name: 'wiry', weight: 15, girth: { chest: 0.97, belly: 0.95, upperArms: 0.96, forearms: 0.97, thighs: 0.96, calves: 0.97 }, frame: { legs: 1.02, torso: 1, shoulders: 0.99 } },
  { name: 'athletic', weight: 30, girth: {}, frame: { legs: 1, torso: 1, shoulders: 1 } },
  { name: 'strong', weight: 20, girth: { neck: 1.06, chest: 1.05, upperArms: 1.08, forearms: 1.05, thighs: 1.06, calves: 1.04 }, frame: { legs: 1, torso: 1, shoulders: 1.04 } },
  { name: 'power', weight: 12, girth: { neck: 1.08, chest: 1.07, belly: 1.06, upperArms: 1.07, forearms: 1.04, thighs: 1.08, calves: 1.05 }, frame: { legs: 0.99, torso: 1.01, shoulders: 1.06 } },
  { name: 'heavy', weight: 8, girth: { neck: 1.07, chest: 1.06, belly: 1.14, upperArms: 1.05, forearms: 1.03, thighs: 1.08, calves: 1.04 }, frame: { legs: 0.98, torso: 1, shoulders: 1.05 } },
];

/** Pure: the build `key` is dealt. */
export function buildFor(key: string | number): Build {
  const total = BUILDS.reduce((a, b) => a + b.weight, 0);
  let r = seedOf(`build:${key}`) * total;
  for (const b of BUILDS) { if (r < b.weight) return b; r -= b.weight; }
  return BUILDS[BUILDS.length - 1];
}

/** How far a body's own jitter moves each bulk (± this, seeded per segment), so two bodies of one build are not one body. */
export const BUILD_JITTER = 0.02;
/** The hands and feet: a mesh scale about the wrist / the sole, ± this (reach-safe: no bone is scaled). */
export const HANDS_FEET_JITTER = 0.03;
/** A body with a chain keeps its chest as modelled (the chain hangs at a fixed offset off the chest bone; a bigger chest buries it). */
const CHEST_PIECES: readonly AccessoryId[] = ['chain'];

export interface NpcShape { body: Partial<Record<ProportionKey, number>>; girth: Partial<Record<GirthKey, number>> }

const LIMB_KEYS: readonly GirthKey[] = ['upperArms', 'forearms', 'thighs', 'calves'];
const round3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Pure: the shape `key` is drawn with — its build, jittered, the limbs capped under the sleeves' ease, the chest kept for a chain. */
export function npcShapeFor(key: string | number, worn: readonly AccessoryId[] = []): NpcShape {
  const b = buildFor(key);
  const girth: Partial<Record<GirthKey, number>> = {};
  const keys: GirthKey[] = ['neck', 'chest', 'belly', 'upperArms', 'forearms', 'thighs', 'calves'];
  for (const k of keys) {
    const base = b.girth[k] ?? 1;
    let v = base + (seedOf(`girth:${k}:${key}`) * 2 - 1) * BUILD_JITTER;
    if (LIMB_KEYS.includes(k)) v = Math.min(v, LIMB_GIRTH_MAX);
    if (k === 'chest' && worn.some((i) => CHEST_PIECES.includes(i))) v = Math.min(v, 1);
    girth[k] = round3(v);
  }
  const hf = (s: string): number => round3(1 + (seedOf(`${s}:${key}`) * 2 - 1) * HANDS_FEET_JITTER);
  return {
    body: { legs: b.frame.legs, torso: b.frame.torso, shoulders: b.frame.shoulders, hands: hf('hands'), feet: hf('feet') },
    girth,
  };
}
/** The most any limb is bulked (see BUILDS). */
export const LIMB_GIRTH_MAX = 1.08;

// ── EXTRA PIECES AND SHOES ─────────────────────────────────────────────────────────────────────────────────────────────

/** The one extra piece a body may be dealt (null = none: most bodies get nothing more, a team is not a costume shop). */
const EXTRAS: readonly (AccessoryId | null)[] = [null, null, null, 'armband', 'kneesleeve', 'wideband', 'armband', 'kneesleeve'];
/** The dyes an extra piece comes in: white, black, or the fit's accent (null). */
const EXTRA_TONES: readonly (string | null)[] = ['#ECEBE6', '#141518', null];

/** Pure: the extra piece `key` wears on top of `worn` (never a second band on the head, never a piece already worn), or null. */
export function extraPieceFor(key: string | number, worn: readonly AccessoryId[]): AccessoryId | null {
  const pick = EXTRAS[Math.floor(seedOf(`extra:${key}`) * EXTRAS.length) % EXTRAS.length];
  if (!pick || worn.includes(pick)) return null;
  if (pick === 'wideband' && worn.includes('headband')) return null;
  if (pick === 'kneesleeve' && worn.includes('legsleeve')) return null;   // (the leg sleeve takes the other leg, but two sleeves read as a brace)
  return pick;
}

/** Pure: the extra piece's dye — white, black or the accent. */
export function extraToneFor(key: string | number, accent: string): string {
  return EXTRA_TONES[Math.floor(seedOf(`tone:${key}`) * EXTRA_TONES.length) % EXTRA_TONES.length] ?? accent;
}

/** The shoes a body can pick (the fit's own is the fourth choice). */
export const SHOE_NEUTRALS: readonly string[] = ['#F2EEE6', '#1A1B1E', '#9AA0A8'];
/** Pure: the shoes `key` wears, given its fit's. */
export function shoesFor(key: string | number, fitShoes: string): string {
  const all = [...SHOE_NEUTRALS, fitShoes];
  return all[Math.floor(seedOf(`shoes:${key}`) * all.length) % all.length];
}

// ── ON A BODY ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface NpcVarietyHandle {
  /** what was dealt, for the rig and the log */
  readonly build: BuildName | null;
  readonly extra: AccessoryId | null;
  readonly shoes: string | null;
  dispose(): void;
}

export interface NpcVarietyInput {
  scene: Scene;
  root: TransformNode;
  skeleton: Skeleton;
  meshes: AbstractMesh[];
  tier: QualityTier;
  /** the body's deal key (its roster seed, name or tint) */
  key: string;
  /** the accessory set it already wears (null = none) */
  worn: AccessorySet | null;
  /** its fit's shoes and accent (null = no fit was dealt) */
  fit: { shoes: string; accent: string } | null;
  /** creator/shape/renderShape.syncShape, handed in so this module does not pull the Creator's renderer into every import */
  syncShape?: (spawn: { root: TransformNode; skeleton: Skeleton; meshes: AbstractMesh[] }, doc: { shape: { face: Record<string, number>; body: Record<string, number>; girth: Record<string, number> } }) => unknown;
}

/** Deal the variety to one NPC body. Null when its mode takes none or every switch is off. Never throws into a spawn. */
export function applyNpcVariety(v: NpcVarietyInput): NpcVarietyHandle | null {
  const modeId = (v.scene.metadata as { felModeId?: string } | undefined)?.felModeId ?? '';
  if (!VARIETY_MODES.has(modeId)) return null;
  let build: BuildName | null = null, extra: AccessoryId | null = null, shoes: string | null = null;
  let accDispose: (() => void) | null = null;
  const worn = v.worn?.items ?? [];
  try {
    if (v.fit && tierAllows(readNpcShoeVariety(), 'desktop')) {
      shoes = shoesFor(v.key, v.fit.shoes);
      if (shoes !== v.fit.shoes) tintGarmentSlot({ meshes: v.meshes }, SLOT_KEYS.shoes, shoes);
    }
  } catch (e) { console.warn('[FEL-VARIETY] shoes skipped:', String(e).slice(0, 120)); }
  try {
    if (v.worn && tierAllows(readNpcAccessoryVariety(), v.tier)) {
      extra = extraPieceFor(v.key, worn);
      if (extra) {
        const accent = v.fit?.accent ?? v.worn.accent.toHexString();
        const set: AccessorySet = { items: [extra], accent: Color3.FromHexString(extraToneFor(v.key, accent)), side: v.worn.side as Side };
        accDispose = attachAccessories(v.scene, v.skeleton, v.root, set, `accx_${v.key.replace(/[^a-z0-9]/gi, '')}`);
      }
    }
  } catch (e) { console.warn('[FEL-VARIETY] extra piece skipped:', String(e).slice(0, 120)); }
  try {
    if (v.syncShape && tierAllows(readNpcBodyVariety(), v.tier)) {
      const s = npcShapeFor(v.key, extra ? [...worn, extra] : worn);
      v.syncShape({ root: v.root, skeleton: v.skeleton, meshes: v.meshes }, { shape: { face: {}, body: s.body as Record<string, number>, girth: s.girth as Record<string, number> } });
      build = buildFor(v.key).name;
    }
  } catch (e) { console.warn('[FEL-VARIETY] build skipped:', String(e).slice(0, 120)); }
  if (build || extra || shoes) console.info(`[FEL-VARIETY] ${v.key}: build ${build ?? '-'}, extra ${extra ?? '-'}, shoes ${shoes ?? '-'} (${v.tier})`);
  return { build, extra, shoes, dispose() { accDispose?.(); accDispose = null; } };
}
