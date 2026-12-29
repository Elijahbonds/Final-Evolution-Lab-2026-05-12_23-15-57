/**
 * stats/trainDay.ts — A TRAINING DAY CHARGES THE STORY (lane/rewards-c, bundle L2: R5 of the rewards plan; owner 2026-12-17 rw1).
 * Switch: rewards.trainDayCharge (lib/rewards/switches.ts), plan name story.trainDayCharge.
 *
 * The first Open Run session on a training day (the "Trained today" tick, lib/training-day/core.ts) starts with TRAIN_DAY_SPECIAL
 * special charged and TRAIN_DAY_STORY_XP Adventure training XP, leaning toward the kind trained. Once a Pacific day: the day charged is
 * kept in the save's flags (TRAIN_CHARGE_FLAG). Story only: the stats system's grantTraining is called from the story's load and from
 * nowhere else (the battle royale and every competitive mode never see it).
 *
 * INSIDE THE MIRROR'S SESSION CAPS. The grant is booked on the same ledger as the Mirror (stats/mirror.ts MirrorLedger): a session's
 * specials from the Mirror and the training day together stay at most MIRROR_SPECIAL_SESSION_CAP (3), and their XP at most
 * MIRROR_XP_SESSION_CAP (300). It never writes PRQ: it trains the Adventure's own `training` in the save, as the Mirror does.
 *
 * Pure.
 */
import type { PrqAttr } from '@/lib/prq';
import type { TrainingKind } from '@/lib/training-day/core';

/** Full specials a training day's first session starts with. (new; plan 3.2) */
export const TRAIN_DAY_SPECIAL = 1;
/** Adventure training XP it starts with. (new; plan 3.2) */
export const TRAIN_DAY_STORY_XP = 60;
/** The save flag: the Pacific date (YYYY-MM-DD) last charged. */
export const TRAIN_CHARGE_FLAG = 'train.charge';

/** The attributes each kind of training trains in the story (the Mirror's own move rows, stats/mirror.ts MIRROR_ATTRS, by kind). */
export const KIND_ATTRS: Readonly<Record<TrainingKind, readonly PrqAttr[]>> = {
  jump: ['power', 'agility'],          // the Mirror's jump
  form: ['flexibility', 'mental'],     // the Mirror's pose
  strength: ['strength', 'endurance'], // the Mirror's squat
  conditioning: ['endurance', 'speed'],
  mobility: ['flexibility', 'agility'],
};

export interface TrainGrant { special: number; xp: number; attrs: readonly PrqAttr[] }

export interface ChargeInput {
  today: string;
  days: ReadonlyArray<{ day: string; kinds: readonly TrainingKind[] }>;
}

/** Today's charge, or null: today is not a training day, or today was already charged. */
export function trainDayCharge(input: ChargeInput, flags: Readonly<Record<string, unknown>>): TrainGrant | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.today) || flags[TRAIN_CHARGE_FLAG] === input.today) return null;
  const row = input.days.find((d) => d.day === input.today);
  if (!row) return null;
  const attrs = new Set<PrqAttr>();
  for (const k of row.kinds.length > 0 ? row.kinds : (['strength'] as const)) for (const a of KIND_ATTRS[k] ?? []) attrs.add(a);
  return { special: TRAIN_DAY_SPECIAL, xp: TRAIN_DAY_STORY_XP, attrs: [...attrs] };
}
