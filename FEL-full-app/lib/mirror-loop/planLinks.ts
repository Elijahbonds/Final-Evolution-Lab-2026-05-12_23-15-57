/**
 * lib/mirror-loop/planLinks.ts — quality pass 6, item #47: THE TRAINING PLAN TIED TO YOUR BUILD, pure.
 *
 *   1. LINKS. Each change the rescreen read (lib/mirror-loop/rescreenReveal.ts) is linked to the plan blocks that targeted it.
 *      A link exists only when a SAVED plan row says so: the row carries the finding's id, or its coach note is the Mirror's own
 *      "From the screen: ..." line (lib/coach/mirrorToProgram.ts SCREEN_NOTE_PREFIX) naming that measure. No link is guessed from an
 *      exercise's name.
 *   2. SUGGESTIONS FOR THE COACH. From the links: add work for a focus nothing in the plan targets, move on from work whose
 *      measure got better, film again before changing anything on a Low-trust read. Every suggestion starts 'pending' and only a
 *      COACH can approve one. THE CLIENT SEES ONLY APPROVED CHANGES: clientPlanView drops everything else, so there is no call
 *      that hands an athlete a pending or dismissed suggestion. (The athlete's "Your coach updated your plan" card already works
 *      this way: app/api/coach/me/plan-updates returns approved decisions only, lib/coach/weeklyDraft/approve.ts.)
 *   3. THE NEXT FOCUS, connected to the plan: the focus cue with the block that works on it, or a line saying the coach decides.
 *   4. WHAT REAL TRAINING PAYS: rep and cosmetic streaks, never stats. trainingRewardFor returns one of two kinds and has no
 *      field an in-game attribute could ride in; planLinks.test.ts also reads the training reward modules for attribute writes.
 *
 * No storage here: a decision needs a place to live. Until the owner approves one (the weekly-draft tables can hold it, or a new
 * table), nothing on a screen offers an approve button from this file; the pure rule and its tests are ready for it.
 *
 * Pure: no DOM, no network, no storage.
 */
import { SCREEN_NOTE_PREFIX } from '@/lib/coach/mirrorToProgram';
import type { TrustLevel } from '@/lib/screen/trust-rows';

/** A change as the reveal reads it (RevealRow fits). */
export interface MeasureChange { id: string; label: string; verdict: 'win' | 'same' | 'focus' | 'unsure'; trust: TrustLevel }

/** One exercise row of the athlete's saved plan. */
export interface PlanRow {
  blockId: string;
  blockLabel: string;
  exerciseName: string;
  coachNote?: string | null;
  /** The screen finding the row was written for, when the row carries it. */
  findingId?: string | null;
}

export interface LinkedBlock { blockId: string; blockLabel: string; exercises: string[] }
export interface ChangeLink { change: MeasureChange; blocks: LinkedBlock[] }

const norm = (s: string): string => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

/** Whether a saved plan row targeted a measure: by the finding id it carries, or by the Mirror's own note naming the measure. */
export function rowTargets(row: PlanRow, change: Pick<MeasureChange, 'id' | 'label'>): boolean {
  if (row.findingId && row.findingId === change.id) return true;
  const note = (row.coachNote ?? '').trim();
  if (!note.startsWith(SCREEN_NOTE_PREFIX)) return false;
  const label = norm(change.label);
  return label.length > 0 && norm(note.slice(SCREEN_NOTE_PREFIX.length)).includes(label);
}

/** Every change with the blocks that targeted it (possibly none). Blocks in plan order, each exercise once. */
export function linkChanges(changes: readonly MeasureChange[], plan: readonly PlanRow[]): ChangeLink[] {
  return changes.map((change) => {
    const blocks: LinkedBlock[] = [];
    for (const row of plan) {
      if (!rowTargets(row, change)) continue;
      let b = blocks.find((x) => x.blockId === row.blockId);
      if (!b) { b = { blockId: row.blockId, blockLabel: row.blockLabel, exercises: [] }; blocks.push(b); }
      if (!b.exercises.includes(row.exerciseName)) b.exercises.push(row.exerciseName);
    }
    return { change, blocks };
  });
}

// ── suggestions a coach approves ──

export type SuggestionKind = 'add_work' | 'move_on' | 'film_again';
export type SuggestionStatus = 'pending' | 'approved' | 'dismissed';
export interface PlanSuggestion {
  id: string;
  kind: SuggestionKind;
  measureId: string;
  /** For the coach. */
  title: string;
  reason: string;
  /** What the athlete reads once a coach approves it. */
  clientLine: string;
  status: SuggestionStatus;
  decidedBy: string | null;
}

/** assumption: (new) at most this many suggestions per rescreen, focus first: three a coach reads beats nine they skip. */
export const MAX_SUGGESTIONS = 3;

export function suggestUpdates(links: readonly ChangeLink[]): PlanSuggestion[] {
  const out: PlanSuggestion[] = [];
  const push = (kind: SuggestionKind, l: ChangeLink, title: string, reason: string, clientLine: string) =>
    out.push({ id: `${kind}:${l.change.id}`, kind, measureId: l.change.id, title, reason, clientLine, status: 'pending', decidedBy: null });
  for (const l of links) {
    const { change, blocks } = l;
    if (change.verdict === 'focus' && change.trust !== 'low' && blocks.length === 0) {
      push('add_work', l, `Add work for: ${change.label}`, 'The rescreen read this as the next focus and nothing in the plan targets it.', `Your coach added work for: ${change.label}.`);
    }
  }
  for (const l of links) {
    const { change, blocks } = l;
    if (change.verdict === 'win' && change.trust !== 'low' && blocks.length > 0) {
      push('move_on', l, `Move on from: ${blocks.flatMap((b) => b.exercises).join(', ')}`, `${change.label} read better than last time.`, `Your coach moved your plan on: ${change.label} got better.`);
    }
  }
  for (const l of links) {
    if (l.change.verdict === 'unsure') push('film_again', l, `Film again: ${l.change.label}`, 'The camera did not see this clearly enough to change the plan on it.', `Your coach asked for a new film of: ${l.change.label}.`);
  }
  return out.slice(0, MAX_SUGGESTIONS);
}

export interface Decider { id: string; role: 'coach' | 'client' | 'guardian' | 'admin' | string }
export type DecideOutcome = { ok: true; suggestion: PlanSuggestion } | { ok: false; error: 'coach_only' | 'already_decided' };

/** A coach approves or dismisses a pending suggestion. Nobody else can: not the client, a guardian or an admin. */
export function decideSuggestion(s: PlanSuggestion, by: Decider, decision: 'approved' | 'dismissed'): DecideOutcome {
  if (by.role !== 'coach' || !by.id) return { ok: false, error: 'coach_only' };
  if (s.status !== 'pending') return { ok: false, error: 'already_decided' };
  return { ok: true, suggestion: { ...s, status: decision, decidedBy: by.id } };
}

/** What the CLIENT may see of the suggestions: the plain line of each one a coach approved. Nothing pending, nothing dismissed. */
export function clientPlanView(suggestions: readonly PlanSuggestion[]): string[] {
  return suggestions.filter((s) => s.status === 'approved' && !!s.decidedBy).map((s) => s.clientLine);
}

// ── the next focus, connected to the plan ──

export const PLAN_COPY = {
  title: 'Your plan and your last check',
  targeted: (block: string) => `Your plan worked on this in ${block}.`,
  inPlan: (block: string) => `In your plan: ${block}.`,
  notInPlan: 'Not in your plan yet. Your coach decides what changes.',
  noCoach: 'Not in a plan yet. The Train page has drills for it.',
  approved: 'Approved by your coach',
  rewards: 'Training builds your rep streak and your look. It never changes your player\'s numbers in the game.',
} as const;

export interface FocusLink { measureId: string; label: string; line: string; block: LinkedBlock | null }
/** The focus measures, each with the block that works on it or the line that says who decides. */
export function focusLinks(links: readonly ChangeLink[], hasCoach: boolean): FocusLink[] {
  return links.filter((l) => l.change.verdict === 'focus').map((l) => {
    const block = l.blocks[0] ?? null;
    return { measureId: l.change.id, label: l.change.label, block, line: block ? PLAN_COPY.inPlan(block.blockLabel) : hasCoach ? PLAN_COPY.notInPlan : PLAN_COPY.noCoach };
  });
}

/** The athlete's plan rows from the Today payload (app/api/coach/me/today): today's block and its exercises. Junk reads as none. */
export function planRowsFromToday(payload: unknown): PlanRow[] {
  const today = (payload as { today?: { block?: { id?: unknown; label?: unknown }; session?: { exercises?: unknown } } } | null)?.today;
  const block = today?.block;
  const list = today?.session?.exercises;
  if (!block || typeof block.id !== 'string' || !Array.isArray(list)) return [];
  const rows: PlanRow[] = [];
  for (const e of list as { name?: unknown; coachNote?: unknown }[]) {
    if (!e || typeof e.name !== 'string') continue;
    rows.push({ blockId: block.id, blockLabel: typeof block.label === 'string' && block.label ? block.label : 'this block', exerciseName: e.name, coachNote: typeof e.coachNote === 'string' ? e.coachNote : null });
  }
  return rows;
}

// ── what real training pays ──

/** The only two things real training can pay from this loop. Neither is, or carries, an in-game attribute. */
export type TrainingRewardKind = 'repStreak' | 'cosmeticStreak';
export interface TrainingReward { kind: TrainingRewardKind; days: number }
export const TRAINING_REWARD_KINDS: readonly TrainingRewardKind[] = ['repStreak', 'cosmeticStreak'];

/**
 * What a run of training days pays: the rep streak counts every day; the cosmetic streak (a look, lib/rewards/trainingKit.ts) counts
 * whole training weeks. The result has exactly two keys, `kind` and `days`. Nothing here returns a stat, a rating or a boost.
 */
export function trainingRewardFor(trainingDays: number, trainingWeeks: number): TrainingReward[] {
  const n = (v: number) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const out: TrainingReward[] = [];
  if (n(trainingDays) > 0) out.push({ kind: 'repStreak', days: n(trainingDays) });
  if (n(trainingWeeks) > 0) out.push({ kind: 'cosmeticStreak', days: n(trainingWeeks) * 7 });
  return out;
}
