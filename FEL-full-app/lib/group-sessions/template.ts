// lib/group-sessions/template.ts — GROUP-SESSIONS (2026-12-26): what a session IS, as data.
//
// THE OWNER'S SESSION (2026-12-26): "25 min strength and conditioning  25 min skill/ movement/ plyos". So a session is
// one or more BLOCKS (in code: `parts`, because "block" is already the board's word for one counted visit), each with
// its own stations, its own timings and its own yes or no to scoring. Each block is run as stations: the group is spread
// over them, everyone works for the same seconds, rests, works again, then the whole group moves one station along.
// A session may end with a TEST (the same timed set for everyone, kept in each athlete's history) and a FINISHER.
//
// WHAT COUNTS (owner, 2026-12-26: "Graded reps only"; plyo and skill stations: "Jump measures where possible,
// coach-entered otherwise"). Every station says how it is scored:
//   camera   one of the four movements the phone's camera grades (lib/library/demo.ts reviewMovementOf: squat, lunge,
//            hip hinge, push-up). Only reps the camera read with no fault count. These add up to the session standings.
//   jump     the phone measures the jump (lib/jump, centimetres); the best jump of the visit is the score. The coach
//            may enter it instead when the phone could not measure.
//   coach    the coach enters a number for each athlete. Nothing is entered = no score.
//   none     not scored: timed and shown, nobody gets a number.
// A jump height and a coach's number are not reps, so they win their own station and set personal bests but are NOT
// added into the standings (assumption; the plan's section 7 has the alternatives). Nothing is ever made up.
//
// EVERY COACH LINE IS A SLOT. The owner's voice is the owner's: a template names WHEN a line is said and leaves the words
// as PLACEHOLDER. A slot with placeholder text is never drawn or played (voiceLine returns null for it).
//
// Pure data and checks. Client-safe.

/** The four movements the camera grades (lib/coach/formReview/movements.ts ReviewMovement, the same four). */
export type GradedMovement = 'squat' | 'lunge' | 'hinge' | 'pushup';
export const GRADED_MOVEMENTS: readonly GradedMovement[] = ['squat', 'lunge', 'hinge', 'pushup'];

export type Grading = 'camera' | 'jump' | 'coach' | 'none';
/** The most a measured station may score (a jump in centimetres, or a coach's number). */
export const MEASURE_MAX = 300;

export interface Station {
  /** Its own id in the whole template. */
  id: string;
  /** The approved library entry this station is (data/library, review.status 'approved'). */
  libraryId: string;
  name: string;
  grading: Grading;
  /** The movement the camera grades it as; null for a station that is not scored. */
  movement: GradedMovement | null;
  /** What the athlete needs to hand. Empty = nothing. */
  equipment: readonly string[];
}

export const PLACEHOLDER = '[PLACEHOLDER]';

/** When a coach line is said. `part` lines open a block; `station` lines are said on arriving at a station. */
export type VoiceMoment = 'welcome' | 'part' | 'station' | 'work' | 'tenLeft' | 'rest' | 'rotate' | 'roundBreak' | 'partBreak' | 'test' | 'finisher' | 'wrap';

export interface VoiceSlot {
  id: string;
  when: VoiceMoment;
  /** For `part` slots: which block. For `station` slots: which station. */
  partId?: string;
  stationId?: string;
  /** The owner's words. PLACEHOLDER until he writes them. */
  text: string;
  /** His recording of it (an offline render, like the MC lines). null until one exists. */
  audioUrl: string | null;
}

/** One of the session's blocks (the owner's "25 min strength and conditioning"). */
export interface SessionPart {
  id: string;
  name: string;
  stations: readonly Station[];
  /** Times round this block's stations. */
  rounds: number;
  /** Sets of work at each station before the group moves on. */
  setsPerStation: number;
  workSec: number;
  restSec: number;
  rotateSec: number;
  /** The break after each full round (not after the last). */
  roundBreakSec: number;
  /** false = nothing in this block counts for the board, whatever its stations are. */
  scored: boolean;
}

export interface TimedBlock {
  /** The station everyone does: one of the template's scored stations (camera, jump or coach). */
  stationId: string;
  seconds: number;
}

/**
 * How the session's standings are added up.
 *   gradedReps   (the default; owner 2026-12-26, "Graded reps only") the sum of clean reps at camera stations. A jump or
 *                a coach's number wins its own station and is not in the total.
 *   placePoints  every scored station counts the same: at each one the crew is ranked (clean reps there over the whole
 *                session; the best jump; the coach's best number) and first place takes as many points as there are
 *                athletes, second one fewer, and so on; a tie shares the higher points; no score, no points.
 * The owner chooses; nothing switches by itself.
 */
export type StandingsRule = 'gradedReps' | 'placePoints';

export interface SessionTemplate {
  id: string;
  name: string;
  /** Omitted = 'gradedReps'. */
  standings?: StandingsRule;
  parts: readonly SessionPart[];
  /** "Get ready" before the first work. */
  countInSec: number;
  /** The break between two blocks. */
  partBreakSec: number;
  test: TimedBlock | null;
  finisher: TimedBlock | null;
  voice: readonly VoiceSlot[];
}

/** The fewest and the most athletes in one session (owner, 2026-12-26: "Small group, 3-8"). */
export const MIN_ATHLETES = 3;
export const MAX_ATHLETES = 8;

export const LIMITS = {
  parts: { min: 1, max: 4 }, stations: { min: 2, max: 8 }, rounds: { min: 1, max: 8 }, sets: { min: 1, max: 4 },
  workSec: { min: 10, max: 180 }, restSec: { min: 0, max: 180 }, rotateSec: { min: 5, max: 180 },
  roundBreakSec: { min: 0, max: 300 }, partBreakSec: { min: 0, max: 600 }, countInSec: { min: 3, max: 60 }, blockSec: { min: 10, max: 300 },
} as const;

const whole = (v: unknown, r: { min: number; max: number }): v is number => typeof v === 'number' && Number.isInteger(v) && v >= r.min && v <= r.max;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Every station of the session, block after block. A station's place in this list is its index everywhere else. */
export const stationsOf = (t: Pick<SessionTemplate, 'parts'>): Station[] => t.parts.flatMap((p) => [...p.stations]);
/** Is a station counted for the board? (a camera-graded station in a scored block) */
export const stationCounts = (p: Pick<SessionPart, 'scored'>, s: Pick<Station, 'grading' | 'movement'>): boolean => p.scored && s.grading === 'camera' && s.movement !== null;

/** What is wrong with a template, in plain words for the coach who built it. Empty = it can run. */
export function templateProblems(t: SessionTemplate): string[] {
  const out: string[] = [];
  if (!ID.test(t.id)) out.push('The template needs a short id.');
  if (!t.name.trim()) out.push('The template needs a name.');
  if (!whole(t.parts.length, LIMITS.parts)) out.push(`A session has ${LIMITS.parts.min} to ${LIMITS.parts.max} blocks.`);
  const ids = new Set<string>();
  const scoredIds = new Set<string>();
  const partIds = new Set<string>();
  for (const p of t.parts) {
    if (!ID.test(p.id) || partIds.has(p.id)) out.push(`Block "${p.name}" needs its own id.`);
    partIds.add(p.id);
    if (!p.name.trim()) out.push('Every block needs a name.');
    if (!whole(p.stations.length, LIMITS.stations)) out.push(`Block "${p.name}": ${LIMITS.stations.min} to ${LIMITS.stations.max} stations.`);
    for (const s of p.stations) {
      if (!ID.test(s.id) || ids.has(s.id)) out.push(`Station "${s.name}" needs its own id.`);
      ids.add(s.id);
      if (!s.libraryId) out.push(`Station "${s.name}" is not from the library.`);
      if (s.grading === 'camera') {
        if (!s.movement || !GRADED_MOVEMENTS.includes(s.movement)) out.push(`Station "${s.name}" is marked as camera-graded but is not a movement the camera grades.`);
        else scoredIds.add(s.id);
      } else {
        if (s.movement !== null) out.push(`Station "${s.name}" is not graded by the camera, so it cannot name a graded movement.`);
        if (s.grading !== 'none') scoredIds.add(s.id);
      }
    }
    if (!whole(p.rounds, LIMITS.rounds)) out.push(`Block "${p.name}", rounds: ${LIMITS.rounds.min} to ${LIMITS.rounds.max}.`);
    if (!whole(p.setsPerStation, LIMITS.sets)) out.push(`Block "${p.name}", sets at a station: ${LIMITS.sets.min} to ${LIMITS.sets.max}.`);
    if (!whole(p.workSec, LIMITS.workSec)) out.push(`Block "${p.name}", work: ${LIMITS.workSec.min} to ${LIMITS.workSec.max} seconds.`);
    if (!whole(p.restSec, LIMITS.restSec)) out.push(`Block "${p.name}", rest: ${LIMITS.restSec.min} to ${LIMITS.restSec.max} seconds.`);
    if (!whole(p.rotateSec, LIMITS.rotateSec)) out.push(`Block "${p.name}", moving on: ${LIMITS.rotateSec.min} to ${LIMITS.rotateSec.max} seconds.`);
    if (!whole(p.roundBreakSec, LIMITS.roundBreakSec)) out.push(`Block "${p.name}", round break: up to ${LIMITS.roundBreakSec.max} seconds.`);
  }
  if (!whole(t.countInSec, LIMITS.countInSec)) out.push(`Get ready: ${LIMITS.countInSec.min} to ${LIMITS.countInSec.max} seconds.`);
  if (!whole(t.partBreakSec, LIMITS.partBreakSec)) out.push(`The break between blocks: up to ${LIMITS.partBreakSec.max} seconds.`);
  for (const [label, b] of [['The test', t.test], ['The finisher', t.finisher]] as const) {
    if (!b) continue;
    if (!scoredIds.has(b.stationId)) out.push(`${label} must use a station that is scored.`);
    if (!whole(b.seconds, LIMITS.blockSec)) out.push(`${label}: ${LIMITS.blockSec.min} to ${LIMITS.blockSec.max} seconds.`);
  }
  const slots = new Set<string>();
  for (const v of t.voice) {
    if (slots.has(v.id)) out.push(`Two coach lines share the id "${v.id}".`);
    slots.add(v.id);
    if (v.when === 'station' && !(v.stationId && ids.has(v.stationId))) out.push(`Coach line "${v.id}" names a station that is not in the session.`);
    if (v.when === 'part' && !(v.partId && partIds.has(v.partId))) out.push(`Coach line "${v.id}" names a block that is not in the session.`);
  }
  return out;
}

const isOpen = (text: string): boolean => { const x = text.trim(); return !x || x.includes(PLACEHOLDER) || /\[(OWNER|PLACEHOLDER)/i.test(x); };

/** A coach line that may be shown or played: the slot's words, or null while it is still a placeholder or empty. */
export function voiceLine(t: Pick<SessionTemplate, 'voice'>, when: VoiceMoment, ref?: string): VoiceSlot | null {
  const slot = t.voice.find((v) => v.when === when && (when === 'station' ? v.stationId === ref : when === 'part' ? v.partId === ref : true));
  return slot && !isOpen(slot.text) ? slot : null;
}

/** The slots the owner still has to write, in the order they are listed. */
export function openVoiceSlots(t: Pick<SessionTemplate, 'voice'>): VoiceSlot[] {
  return t.voice.filter((v) => isOpen(v.text));
}

/** The same template with other timings in one block (the feel numbers, or a coach's own). Anything out of range keeps the template's value. */
export function withTimings(t: SessionTemplate, partId: string, n: Partial<Pick<SessionPart, 'rounds' | 'workSec' | 'restSec' | 'rotateSec'>>): SessionTemplate {
  const pick = (v: number | undefined, r: { min: number; max: number }, keep: number) => (v !== undefined && whole(Math.round(v), r) ? Math.round(v) : keep);
  return {
    ...t,
    parts: t.parts.map((p) => (p.id !== partId ? p : {
      ...p,
      rounds: pick(n.rounds, LIMITS.rounds, p.rounds),
      workSec: pick(n.workSec, LIMITS.workSec, p.workSec),
      restSec: pick(n.restSec, LIMITS.restSec, p.restSec),
      rotateSec: pick(n.rotateSec, LIMITS.rotateSec, p.rotateSec),
    })),
  };
}
