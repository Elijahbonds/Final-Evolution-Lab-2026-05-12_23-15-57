/**
 * lib/rewards/trainDayClient.ts — the games' one read of your training days (lane/rewards-c, bundle L2: R4, R5, R30).
 *
 *   trainingInput()          GET /api/training-days (your OWN days: yes per Pacific day and the kinds, never a number), plus R30: a
 *                            teen's phone-only FEL program sessions (lib/signature/deviceProgress.ts), read on this phone and NEVER
 *                            sent. Null when the route does not answer (TRAINING_DAYS_ENABLED off, signed out, offline): then nothing
 *                            happens, the phone's days included (the loop is on only where the owner turned the route on).
 *   chargeStoryTrainDay()    R5: the story's load asks once; the charge goes through the stats system's grantTraining and the day is
 *                            written into the save's flags (saved with the story's next save).
 *
 * Fire and forget: the games never wait on it, and a failure costs nothing.
 */
import { TRAINING_KINDS, trainingDays, type TrainingDay, type TrainingKind, type TrainingStamp } from '@/lib/training-day/core';
import { deviceStorage, readDeviceProgram, type StorageLike } from '@/lib/signature/deviceProgress';
import type { SignatureId } from '@/lib/signature/types';
import { TRAIN_CHARGE_FLAG, trainDayCharge, type TrainGrant } from '@/lib/babylon/adventure/stats/trainDay';
import type { TrainDayInput } from '@/lib/sanctuary/trainDay';
import { trainDayChargeOn } from './switches';

/** The FEL programs a phone can hold (lib/signature/types.ts SignatureId). */
const PROGRAMS: readonly SignatureId[] = ['vertical-jump', 'basketball-skills', 'athletic-foundation', 'pain-free'];

/** R30: the Pacific days this phone holds a FEL program session done on (an under-18's progress lives only here). */
export function deviceProgramDays(storage: StorageLike | null): TrainingDay[] {
  const stamps: TrainingStamp[] = [];
  for (const id of PROGRAMS) {
    const p = readDeviceProgram(storage, id);
    for (const at of Object.values(p?.done ?? {})) stamps.push({ at, source: 'program' });
  }
  return trainingDays(stamps);
}

/** Two lists of training days as one: one entry a day, the kinds together. */
export function mergeTrainingDays(a: readonly TrainingDay[], b: readonly TrainingDay[]): TrainingDay[] {
  const by = new Map<string, Set<TrainingKind>>();
  for (const d of [...a, ...b]) {
    const s = by.get(d.day) ?? new Set<TrainingKind>();
    for (const k of d.kinds) if (TRAINING_KINDS.includes(k)) s.add(k);
    by.set(d.day, s);
  }
  return [...by.entries()].sort(([x], [y]) => (x < y ? -1 : 1)).map(([day, s]) => ({ day, kinds: TRAINING_KINDS.filter((k) => s.has(k)) }));
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The route's answer as a TrainDayInput, or null when it is not one. Only `today` and `days` are kept. */
export function parseTrainingView(j: unknown): TrainDayInput | null {
  const o = j as { today?: unknown; days?: unknown } | null;
  if (!o || typeof o.today !== 'string' || !DATE.test(o.today) || !Array.isArray(o.days)) return null;
  const days: TrainingDay[] = [];
  for (const d of o.days as Array<{ day?: unknown; kinds?: unknown }>) {
    if (!d || typeof d.day !== 'string' || !DATE.test(d.day)) continue;
    const kinds = Array.isArray(d.kinds) ? (d.kinds as unknown[]).filter((k): k is TrainingKind => TRAINING_KINDS.includes(k as TrainingKind)) : [];
    days.push({ day: d.day, kinds });
  }
  return { today: o.today, days };
}

export interface InputDeps {
  fetch?: (url: string, init?: RequestInit) => Promise<{ ok: boolean; json(): Promise<unknown> }>;
  storage?: StorageLike | null;
}

/** Your training days for a game's visit (see the header). A GET with no body: nothing of the phone's goes out. */
export async function trainingInput(deps: InputDeps = {}): Promise<TrainDayInput | null> {
  const f = deps.fetch ?? (typeof fetch === 'function' ? (fetch as NonNullable<InputDeps['fetch']>) : null);
  if (!f) return null;
  try {
    const r = await f('/api/training-days', { credentials: 'same-origin', cache: 'no-store' });
    if (!r.ok) return null;
    const v = parseTrainingView(await r.json());
    if (!v) return null;
    const phone = deviceProgramDays(deps.storage !== undefined ? deps.storage : deviceStorage());
    return { today: v.today, days: mergeTrainingDays(v.days as TrainingDay[], phone) };
  } catch {
    return null;
  }
}

/**
 * R5: the story's load (AdventureMode loadStory). Today's charge, once a Pacific day: `grant` books it on the stats system (its Mirror
 * caps decide what fits) and the day is written into `flags`, which the story saves with its next save.
 */
export function chargeStoryTrainDay(
  flags: Record<string, boolean | number | string> | null | undefined,
  grant: (g: TrainGrant) => unknown,
  o: { on?: () => boolean; input?: () => Promise<TrainDayInput | null> } = {},
): Promise<TrainGrant | null> {
  if (!flags || !(o.on ?? trainDayChargeOn)()) return Promise.resolve(null);
  return (o.input ?? trainingInput)().then((inp) => {
    const g = inp ? trainDayCharge(inp, flags) : null;
    if (!g) return null;
    flags[TRAIN_CHARGE_FLAG] = inp!.today;
    grant(g);
    return g;
  }).catch(() => null);
}
