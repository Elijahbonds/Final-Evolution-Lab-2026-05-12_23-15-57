/**
 * lib/mirror-loop/brainPrs.ts — quality wave 15 (ledger pass 6, item #62: "Show PERSONAL RECORDS, movement screen findings,
 * workout notes and coaching cues as a connected map").
 *
 * The Athlete Brain (athleteBrain.ts) had one personal record: the best jump of the kept Quick Screen. The device holds more
 * than that. This reads the same two stores the brain already reads and names the bests in them:
 *
 *   a Mirror movement   the best kept set, by that movement's own headline and its own direction (lib/mirror/progressReading.ts
 *                       HEADLINE: clean reps, higher is better; for the press and row, things to fix per rep, lower is better)
 *   a workout area      the longest logged session
 *   the workout log     the most sessions logged in one calendar week (Monday to Sunday), when there were at least two
 *
 * THE BRAIN'S TWO RULES HOLD. Each personal record is one point with a fixed id, once. Its links are ONLY to the saved records
 * it was read from: the one set or session that IS the best (the earliest, on a tie), or the sessions of that week. Nothing is
 * linked because it shares a day, a word or a body part. A best needs something to be best OF: a movement or an area with a
 * single kept entry has no record yet.
 *
 * NO NEW DATA. Nothing is stored, sent or read that the brain did not already read on this device. `athleteBrain.records`
 * ships 0 (the brain as it was). (The knob is not named `mirrorLoop.*`: an existing guard pins that prefix to pass 6's eight.)
 * Pure: no DOM, no network, no storage.
 */
import { feel } from '@/lib/feel-panel/feel';
import { HEADLINE, PROGRESS_MOVEMENTS, type ProgressMovement } from '@/lib/mirror/progressReading';
import type { BrainRecord, DeviceSources } from './athleteBrain';
import { AREAS, type AreaId } from './strainMap';

/** athleteBrain.records: 1 = the Athlete Brain also shows the bests it can read from the kept sets and the workout log (new,
 *  unseen); 0 = the brain as it was. Only acts with mirrorLoop.athleteBrain on. */
export const MIRROR_LOOP_BRAIN_RECORDS = 1;
export const brainRecordsOn = (): boolean => feel('athleteBrain.records', MIRROR_LOOP_BRAIN_RECORDS) >= 0.5;

/** A best needs at least this many entries to be a best of something. */
export const PR_MIN_ENTRIES = 2;
/** The busiest week is named from this many sessions up. */
export const PR_MIN_WEEK_SESSIONS = 2;

const MIRROR_NAME: Readonly<Record<ProgressMovement, string>> = { squat: 'squat', lunge: 'lunge', hinge: 'hip hinge', pushup: 'push-up', pressRow: 'press and row' };

/** The Monday (YYYY-MM-DD) of the week a day is in, by the calendar alone (no time zone: the day is already the device's). */
export function weekOf(day: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** The personal records the device's own stores hold, each linked only to the saved records it was read from. */
export function personalRecords(src: DeviceSources): BrainRecord[] {
  const out: BrainRecord[] = [];

  // the best kept Mirror set per movement
  for (const movement of PROGRESS_MOVEMENTS) {
    const entries = (src.mirror?.[movement] ?? []).filter((e) => !!e && Number.isFinite(e.at) && Number.isFinite(e.value));
    if (entries.length < PR_MIN_ENTRIES) continue;
    const h = HEADLINE[movement], better = (a: number, b: number) => (h.direction === 'lowerIsBetter' ? a < b : a > b);
    let best = entries[0];
    for (const e of entries) if (better(e.value, best.value) || (e.value === best.value && e.at < best.at)) best = e;
    out.push({
      id: `pr:mirror:${movement}`, kind: 'pr', day: src.dayOf(best.at),
      title: `Best ${MIRROR_NAME[movement]} set: ${h.label.toLowerCase()} ${h.format(best.value)}`,
      detail: `Of ${entries.length} sets kept on this device.`,
      refs: [`mirror:${movement}:${best.at}`],
    });
  }

  // the longest logged session per area
  const workouts = src.workouts ?? [];
  const byArea = new Map<AreaId, typeof workouts[number][]>();
  for (const w of workouts) byArea.set(w.area, [...(byArea.get(w.area) ?? []), w]);
  for (const [area, list] of byArea) {
    if (list.length < PR_MIN_ENTRIES || !AREAS[area]) continue;
    let best = list[0];
    for (const w of list) if (w.minutes > best.minutes || (w.minutes === best.minutes && (w.day < best.day || (w.day === best.day && w.id < best.id)))) best = w;
    out.push({
      id: `pr:workout:${area}`, kind: 'pr', day: best.day,
      title: `Longest ${AREAS[area].label.replace(/ session$/, '')} session: ${best.minutes} min`,   // "Court session" already says it
      detail: `Of ${list.length} logged on this device.`,
      refs: [`workout:${best.id}`],
    });
  }

  // the busiest week of the log
  const byWeek = new Map<string, typeof workouts[number][]>();
  for (const w of workouts) { const k = weekOf(w.day); if (k) byWeek.set(k, [...(byWeek.get(k) ?? []), w]); }
  let top: [string, typeof workouts[number][]] | null = null;
  for (const e of byWeek) if (!top || e[1].length > top[1].length || (e[1].length === top[1].length && e[0] < top[0])) top = e;
  if (top && top[1].length >= PR_MIN_WEEK_SESSIONS && byWeek.size >= 1) {
    out.push({
      id: 'pr:week', kind: 'pr', day: top[0],
      title: `Most sessions in a week: ${top[1].length}`,
      detail: `The week of ${top[0]}.`,
      refs: top[1].map((w) => `workout:${w.id}`),
    });
  }
  return out;
}
