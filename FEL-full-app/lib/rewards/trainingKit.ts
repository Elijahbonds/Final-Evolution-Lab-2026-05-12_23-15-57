/**
 * lib/rewards/trainingKit.ts — the Training Kit (lane/rewards-b, bundle L5; rewards plan R12; owner 2026-12-17 rw1).
 *
 * A look at 1, 2, 4 and 8 TRAINING WEEKS (lib/rewards/earnedLooks.ts TRAINING_KIT). A training week is 3 or more training days in a
 * Monday-to-Sunday Pacific week (lib/training-day/core.ts trainingWeeks). The kit is "who you are, not how strong you are" (plan
 * Part 1, rule 2): looks only, never priced, never listed, never sold, and only training earns it.
 *
 * IDEMPOTENT PER WEEK KEY. A week counts once, by its Monday (weekStartOf): a second training day, a second source or a repeated call
 * in the same week never adds a week. A rung is granted as an OwnedWearable row (userId + itemId unique), so settling again — or
 * eight times at once — grants nothing more. The count can only find more weeks as more weeks are trained; a grant is never taken
 * back (a week that falls out of the read window does not un-earn a look).
 *
 * KIDS. The reader is the training-day reader: a youth's Mirror and FEL program rows are never read (lib/training-day/server.ts), so a
 * teen's weeks come from the drill and their coach's sessions (with guardian consent), as the plan says.
 *
 * Off with rewards.trainingKit at 0: nothing read, nothing written. No new table.
 */
import { TRAINING_KIT } from './earnedLooks';
import { trainingKitOn } from './switches';
import { trainingWeeks, weekStartOf, TRAINING_WEEK_DAYS } from '@/lib/training-day/core';

/** Weeks the kit's read looks back (52: the top rung is 8, and a year of training keeps its count). (new) */
export const KIT_LOOKBACK_WEEKS = 52;

/** Pure: the week keys (Mondays) that are training weeks, from Pacific training days (repeats ignored). */
export function trainingWeekKeys(days: readonly string[]): string[] {
  const per = new Map<string, Set<string>>();
  for (const d of days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const w = weekStartOf(d);
    (per.get(w) ?? per.set(w, new Set()).get(w)!).add(d);
  }
  return [...per.entries()].filter(([, s]) => s.size >= TRAINING_WEEK_DAYS).map(([w]) => w).sort();
}

/** Pure: the kit looks a number of training weeks has earned. */
export function kitLooks(weeks: number): string[] {
  return TRAINING_KIT.filter((r) => weeks >= r.weeks).map((r) => r.look.itemId);
}

/** Pure: the next rung (for a "N more training weeks" line), or null when the kit is complete. */
export function nextKitRung(weeks: number): { weeks: number; left: number; itemId: string } | null {
  const r = TRAINING_KIT.find((x) => weeks < x.weeks);
  return r ? { weeks: r.weeks, left: r.weeks - weeks, itemId: r.look.itemId } : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export interface KitResult { weeks: number; looks: string[]; granted: number }

/**
 * Grant every rung reached. `trainingDays` returns the player's Pacific training days (YYYY-MM-DD) over the lookback — the
 * training-day reader (lib/rewards/rewardsBDeps.ts wires it). `today` bounds the count (a future-dated row never counts).
 */
export async function settleTrainingKit(
  db: Db, userId: string, today: string,
  opts: { on?: () => boolean; trainingDays: (userId: string) => Promise<string[]> },
): Promise<KitResult> {
  if (!(opts.on ?? trainingKitOn)()) return { weeks: 0, looks: [], granted: 0 };
  const days = (await opts.trainingDays(userId)).filter((d) => d <= today);
  const weeks = trainingWeekKeys(days).length;
  // the same count the Train line shows (trainingWeeks' weeksDone), from the same days
  const check = trainingWeeks(days, today).weeksDone;
  const n = Math.min(weeks, check);
  const looks = kitLooks(n);
  if (!looks.length) return { weeks: n, looks, granted: 0 };
  const res = await db.ownedWearable.createMany({ data: looks.map((itemId) => ({ userId, itemId })), skipDuplicates: true });
  return { weeks: n, looks, granted: Number(res?.count ?? 0) };
}
