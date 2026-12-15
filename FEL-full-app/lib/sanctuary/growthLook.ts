/**
 * GROWTH THAT SHOWS, every field (lane/finish-p6, 2026-12-15; phase 6: "each care change the save records is visible on the partner",
 * docs/SANCTUARY-PLAN.md §3.3). Before this the body showed two of the save's care fields: the stage (its size) and the line its
 * training leans to (horns, longer legs, a crest: sanctuary.growthLookOn). Everything else care writes was a number on the card only.
 * With `sanctuary.growthShowOn` (1; 0 = the body exactly as before) each one shows on the body, and moves the moment care moves it:
 *
 *   what care writes (the save)                 where it shows
 *   training XP toward the next stage           the size: part of the way toward the next stage's size (GROW_SHARE of the gap)
 *   stats (attrs; the line's lean)              the line's marks, as before, and from the first point the leaning proportions
 *                                               (mass for strength/power, leg length for speed/agility, a larger head otherwise)
 *   fullness (sanctuary.c.<id>)                 the belly: rounder when full, slimmer when hungry
 *   mood                                        the bearing: head up and a springier step when happy, lower when calm
 *   affinity (hearts)                           the tail and wings: a bigger wag and flap with each heart
 *   bond (the fusion tier)                      a warmth on the body (its glow), stronger as the bond grows
 *
 * The save is only read: nothing here writes it, and the body's look is never stored. Pure: no Babylon, no clock. Every number is
 * this lane's first cut ([TUNE]).
 */

import type { PartnerDef } from '@/lib/babylon/adventure/contracts';
import { PRQ_ATTRS, type PrqAttr } from '@/lib/prq';
import type { CareState } from './care';
import { gains } from './growth';
import { STAGE_SCALE } from './body';

/** sanctuary.growthShowOn: 1 = every care field shows on the partner's body (below); 0 = only the stage's size and the line's marks. */
export const SANCTUARY_GROWTH_SHOW_ON = 1;
/** How much of the way to the next stage's size the XP toward it shows (0..1 of the gap; the rest comes with the stage itself). */
export const GROW_SHARE = 0.5;
/** The Garden's stage thresholds: a stage every 25 XP (EvolutionGarden trainFromEvent). */
export const XP_PER_STAGE = 25;

export interface GrowthLook {
  /** The body's size against its stage's (1 = the stage's own size). */
  size: number;
  /** Belly scale (1 = as built). */
  belly: number;
  /** Bearing: the head's lift (rad, + = up) and the step's spring (× the bob). */
  headLift: number;
  spring: number;
  /** Tail wag and wing flap (× as built). */
  wag: number;
  /** The body's warmth: its material's emissive (as built: 0.08). */
  warmth: number;
  /** The line's lean, 0..1 each (mass, legs, head). */
  mass: number;
  legs: number;
  crest: number;
}

export const NEUTRAL_LOOK: Readonly<GrowthLook> = { size: 1, belly: 1, headLift: 0, spring: 1, wag: 1, warmth: 0.08, mass: 0, legs: 0, crest: 0 };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** The XP toward the next stage, 0..1 (0 at the last stage: there is no next one). */
export function stageProgress(def: PartnerDef): number {
  const c = def.kind === 'creature' ? def.creature : undefined;
  if (!c) return 0;
  const stage = Math.max(0, Math.round(c.stage));
  if (stage >= STAGE_SCALE.length - 1) return 0;
  const xp = Math.max(0, c.xp ?? 0);
  return clamp01((xp - stage * XP_PER_STAGE) / XP_PER_STAGE);
}

/** The partner's look from what the save holds (its def and its care state). A character partner gets the care cues only. */
export function growthLook(def: PartnerDef | null, care: CareState | null): GrowthLook {
  const out: GrowthLook = { ...NEUTRAL_LOOK };
  if (care) {
    out.belly = 0.9 + 0.22 * clamp01(care.full / 100);                       // 0.90 hungry … 1.12 full
    const m = clamp01((care.mood - 30) / 60);                                  // calm 30 … happy 90
    out.headLift = -0.12 + 0.26 * m;
    out.spring = 0.75 + 0.6 * m;
    out.wag = 0.7 + 0.6 * clamp01(care.aff / 100);                            // every point of affinity, not only a whole heart
  }
  if (def) {
    out.warmth = 0.08 + 0.16 * clamp01(def.bond / 100);
    const c = def.kind === 'creature' ? def.creature : undefined;
    if (c) {
      const stage = Math.max(0, Math.min(STAGE_SCALE.length - 1, Math.round(c.stage)));
      const next = STAGE_SCALE[Math.min(STAGE_SCALE.length - 1, stage + 1)];
      out.size = 1 + ((next / STAGE_SCALE[stage]) - 1) * GROW_SHARE * stageProgress(def);
      const g = gains(def);
      const total = PRQ_ATTRS.reduce((s, k) => s + g[k], 0);
      if (total > 1e-6) {
        const share = (ks: PrqAttr[]) => ks.reduce((s, k) => s + g[k], 0) / total;
        const lean = clamp01(total / 20);                                      // a lean shows from the first point, fully at 20
        out.mass = share(['strength', 'power']) * lean;
        out.legs = share(['speed', 'agility']) * lean;
        out.crest = share(['endurance', 'flexibility', 'recovery', 'mental']) * lean;
      }
    }
  }
  return out;
}

/** Ease one look toward another (the body changes over about a third of a second when care moves it, never in a snap). */
export function easeLook(cur: GrowthLook, want: GrowthLook, dt: number, rate = 6): GrowthLook {
  const k = 1 - Math.exp(-rate * Math.max(0, dt));
  for (const key of Object.keys(cur) as (keyof GrowthLook)[]) cur[key] += (want[key] - cur[key]) * k;
  return cur;
}
