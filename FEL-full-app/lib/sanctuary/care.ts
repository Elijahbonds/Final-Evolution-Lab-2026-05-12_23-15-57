/**
 * CARE, slice 2 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.2): what feeding, petting and play do to a creature, and how it settles
 * while you are away. Cozy by rule: nothing punishes neglect (mood drifts back to "content", affinity never drops), nothing is random,
 * nothing is bought, and a daily soft cap on affinity makes a visit a day worth as much as an hour of tapping.
 *
 *   mood      0..100   care lifts it; it drifts toward MOOD_REST while you are away (from above and from below)
 *   full      0..100   a fruit fills FRUIT_FILL; it empties over FULL_EMPTY_HOURS of real time; below HUNGRY_BELOW it is hungry
 *   aff       0..100   affinity: only grows; a heart per 20; at most AFF_DAY_CAP a (UTC) day
 *
 * The garden's state only: no XP, no currency, no stat, no bond. (Slice 3 turns care into the partner's training, behind its own
 * switch, ON since the owner's pick of 2026-12-01: docs/SANCTUARY-PLAN.md §4.)
 *
 * Pure: the clock is handed in (epoch ms). Every number is [TUNE]; every word [PLACEHOLDER].
 */

import type { FruitKind } from './layout';

export interface CareState {
  mood: number;
  full: number;
  aff: number;
  /** Affinity gained on `day` (the daily cap's count). */
  affDay: number;
  /** The UTC day index of `affDay`. */
  day: number;
  /** When the state was last settled (epoch minutes). */
  atMin: number;
}

/** lane/finish-p6: `train` (a drill by you) only with sanctuary.trainOn (0: the owner's call, it trains the partner). */
export type CareAction = 'feed' | 'pet' | 'play' | 'train';
export type CareOutcome = 'ok' | 'cooldown' | 'full' | 'asleep';

/** sanctuary.fruitFill-like constants (not knobs: the care rules as a set; the plan's bar tests them). */
export const MOOD_REST = 55;
/** Mood points per hour away, toward rest. */
export const MOOD_DRIFT_PER_H = 12;
export const FRUIT_FILL = 30;
export const FULL_EMPTY_HOURS = 3;
export const HUNGRY_BELOW = 30;
/** A creature this full turns a fruit down (and the fruit stays in your basket). */
export const FULL_REFUSE_AT = 90;
export const AFF_DAY_CAP = 12;
export const HEART_EVERY = 20;
export const HEARTS_MAX = 5;

export const CARE_GAIN: Readonly<Record<CareAction, { mood: number; aff: number; full: number; cooldownSec: number }>> = {
  feed: { mood: 8, aff: 1.5, full: FRUIT_FILL, cooldownSec: 2.5 },
  pet: { mood: 6, aff: 1, full: 0, cooldownSec: 2 },
  play: { mood: 10, aff: 2, full: -3, cooldownSec: 5 },
  train: { mood: 5, aff: 1, full: -4, cooldownSec: 4 },   // lane/finish-p6 (sanctuary.trainOn, 0): this lane's first cut
};

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const r1 = (v: number): number => Math.round(v * 10) / 10;

export const dayOf = (nowMs: number): number => Math.floor(nowMs / 86_400_000);
export const minOf = (nowMs: number): number => Math.floor(nowMs / 60_000);

/** A creature you have not met in the garden yet. Your partner already knows you: it starts with a heart. */
export function freshCare(nowMs: number, partner: boolean): CareState {
  return { mood: 60, full: 60, aff: partner ? HEART_EVERY : 0, affDay: 0, day: dayOf(nowMs), atMin: minOf(nowMs) };
}

/** The state at `nowMs`: time away empties the belly, drifts the mood toward rest, starts a new day's cap. A clock that went back
 *  changes nothing. */
export function settle(s: CareState, nowMs: number): CareState {
  const now = minOf(nowMs);
  const mins = Math.max(0, now - s.atMin);
  const hours = mins / 60;
  const full = clamp(s.full - (100 / FULL_EMPTY_HOURS) * hours, 0, 100);
  const drift = MOOD_DRIFT_PER_H * hours;
  const mood = s.mood > MOOD_REST ? Math.max(MOOD_REST, s.mood - drift) : Math.min(MOOD_REST, s.mood + drift);
  const day = dayOf(nowMs);
  return { mood: r1(mood), full: r1(full), aff: s.aff, affDay: day > s.day ? 0 : s.affDay, day: Math.max(day, s.day), atMin: Math.max(now, s.atMin) };
}

export interface CareResult { state: CareState; outcome: CareOutcome; moodGain: number; affGain: number; usedFruit: boolean }

/**
 * One care action at `nowMs`. `lastSec` is when this action last succeeded on this creature (session seconds) and `tSec` now, for
 * the cooldown; `asleep` refuses play (a sleeping creature is woken by a pet, which still counts).
 */
export function applyCare(s0: CareState, action: CareAction, o: { nowMs: number; tSec: number; lastSec: number | null; asleep?: boolean; fruit?: FruitKind }): CareResult {
  const s = settle(s0, o.nowMs);
  const g = CARE_GAIN[action];
  const none = (outcome: CareOutcome): CareResult => ({ state: s, outcome, moodGain: 0, affGain: 0, usedFruit: false });
  if (o.lastSec !== null && o.tSec - o.lastSec < g.cooldownSec) return none('cooldown');
  if (action === 'play' && o.asleep) return none('asleep');
  if (action === 'feed' && s.full >= FULL_REFUSE_AT) return none('full');
  const affGain = r1(Math.max(0, Math.min(g.aff, AFF_DAY_CAP - s.affDay, 100 - s.aff)));
  const mood = clamp(s.mood + g.mood, 0, 100);
  const next: CareState = {
    ...s, mood: r1(mood), full: r1(clamp(s.full + g.full, 0, 100)), aff: r1(s.aff + affGain), affDay: r1(s.affDay + affGain),
  };
  return { state: next, outcome: 'ok', moodGain: r1(next.mood - s.mood), affGain, usedFruit: action === 'feed' };
}

export function hearts(aff: number): number { return Math.max(0, Math.min(HEARTS_MAX, Math.floor(aff / HEART_EVERY))); }

export type MoodWord = 'sleepy' | 'hungry' | 'happy' | 'content' | 'calm';
/** [PLACEHOLDER] words the card shows. */
export const MOOD_LABEL: Readonly<Record<MoodWord, string>> = { sleepy: 'Sleepy', hungry: 'Hungry', happy: 'Happy', content: 'Content', calm: 'Calm' };

export function moodWord(s: CareState, asleep: boolean): MoodWord {
  if (asleep) return 'sleepy';
  if (s.full < HUNGRY_BELOW) return 'hungry';
  if (s.mood >= 75) return 'happy';
  if (s.mood >= 45) return 'content';
  return 'calm';
}

/** Does it like you enough to run over when it sees you? (Your partner always does.) */
export const GREET_AFF = 20;
export function greets(s: CareState, partner: boolean): boolean { return partner || s.aff >= GREET_AFF; }
