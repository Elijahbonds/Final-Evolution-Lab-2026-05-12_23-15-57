/**
 * lib/rewards/badges.ts — lane/rewards-b, bundle L5: mastery badges (rewards plan R13) and the card frame (R28). Pure.
 *
 * R13 (rewards.masteryBadges, shipped 0): each mastery tier reached in a mode is a badge for that mode — Bronze, Silver, Gold,
 * Platinum, the top tier — shown on the profile. Display only: no currency, no grant, nothing stored (the tiers are the mastery
 * record's, lib/mastery/mastery-core.ts). Levels stay "a reading only" (owner 2026-10-06); this is mastery, which had no decision.
 *
 * R28 (rewards.cardFrame, shipped 0, waiting on the owner's answer to world spec #12 "cards that evolve: yes, never bought"): the
 * Creator Card's frame steps up with REAL progress — training weeks, a measured gain, a mastery tier — never with anything bought.
 */
import { TIERS } from '@/lib/mastery/mastery-core';

export interface MasteryBadgeRow { mode: string; tier: number; name: string }

/** Every tier a mode has reached, lowest first (tier 0 = unranked = none). */
export function masteryBadgeTiers(tier: number): number[] {
  const t = Math.max(0, Math.min(TIERS.length, Math.floor(Number.isFinite(tier) ? tier : 0)));
  return Array.from({ length: t }, (_, i) => i + 1);
}

/** The badges of a profile's mastery rows: one per tier reached, per mode. */
export function masteryBadges(rows: readonly { mode: string; tier: number }[]): MasteryBadgeRow[] {
  return rows.flatMap((r) => masteryBadgeTiers(r.tier).map((t) => ({ mode: r.mode, tier: t, name: TIERS[t - 1] })));
}

/** R28 steps. (new; assumption: the plan names the inputs, not the steps) */
export const FRAME_STEPS = [
  { frame: 1, trainingWeeks: 1 },
  { frame: 2, trainingWeeks: 4, orMasteryTier: 3 },
  { frame: 3, trainingWeeks: 8, measuredGain: true },
] as const;

/** R28: the card frame (0 = the plain frame). Training weeks, a measured gain (a scan above the first one) and the top mastery tier
 *  move it; nothing bought is an input. */
export function cardFrameTier(p: { trainingWeeks: number; measuredGain: boolean; topMasteryTier: number }): number {
  let f = 0;
  if (p.trainingWeeks >= FRAME_STEPS[0].trainingWeeks) f = 1;
  if (f >= 1 && (p.trainingWeeks >= FRAME_STEPS[1].trainingWeeks || p.topMasteryTier >= FRAME_STEPS[1].orMasteryTier)) f = 2;
  if (f >= 2 && p.trainingWeeks >= FRAME_STEPS[2].trainingWeeks && p.measuredGain) f = 3;
  return f;
}
