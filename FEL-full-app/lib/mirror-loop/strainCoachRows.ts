/**
 * lib/mirror-loop/strainCoachRows.ts — quality pass 30 (wave 8), a loose end of item #59: THE SETS LOGGED FOR A COACH, read into
 * the muscle map. Pure. Behind mirrorLoop.strainMap (off by default), like the map itself.
 *
 * The map was fed by the device's own workout log and the Mirror sets the phone keeps; "server set logs are not wired in". One
 * read that already exists returns the signed-in athlete's OWN set rows: GET /api/coach/me/today (the Today view's read, and the
 * one the plan panel on Train already makes). This turns that payload into sessions the map can count. READ ONLY: no route was
 * added or changed, nothing is written, and nothing the device keeps is sent.
 *
 * WHAT THAT READ HOLDS, AND SO WHAT THIS CAN SEE (it is not a full history):
 *   - the sets saved so far in the OPEN coached session (each set row carries when it was saved);
 *   - for each exercise of that session, the LAST TIME it was completed (`today.lastTime`, a date and an effort).
 *   A completed session whose exercises are not in the next session is not in the payload, so it is not on the map. A whole
 *   7 days of coached work needs a history read that does not exist yet (see docs/FEEL-PANEL.md, quality pass 30).
 *
 * THE RULES.
 *   An exercise counts through its catalogue PATTERN (the coach's own tagging), never through its name. Breath, mobility and
 *   "other" rows claim no muscle and are left out; so is everything on a recovery (off) day.
 *   Rows of one day and one kind are ONE session (the union of their muscles, the hardest effort among them), so five exercises
 *   are not five sessions, and a "last time" that is also an open row is not counted twice.
 *   Minutes are the timed work only (the set rows' own seconds). Rep sets carry no duration, and none is invented.
 *   Junk, a missing field, or a payload from someone with no coach reads as no sessions.
 */
import { AREAS, EFFORT_MAX, type MuscleId, type StrainKind, type StrainSession } from './strainMap';

/** assumption: (new) the muscles each catalogue pattern works. squat, hinge and lunge follow the Mirror's own table (MIRROR_MUSCLES). */
export const PATTERN_MUSCLES: Readonly<Record<string, readonly MuscleId[]>> = {
  squat: ['quads', 'glutes', 'lowerBack'],
  hinge: ['hamstrings', 'glutes', 'lowerBack'],
  lunge: ['quads', 'glutes', 'hamstrings'],
  push: ['chest', 'shoulders', 'triceps'],
  pull: ['lats', 'upperBack', 'biceps'],
  carry: ['upperBack', 'abs', 'lowerBack'],
  rotation: ['abs', 'lowerBack'],
  locomotion: ['quads', 'hamstrings', 'calves', 'hipFlexors'],
};
/** assumption: (new) an effort out of 10 at or over this reads Hard (3); at or over COACH_SOLID_MIN, Solid (2); under it, or not given, Easy (1). */
export const COACH_HARD_MIN = 8;
export const COACH_SOLID_MIN = 5;

/** The map's 1 to 3 effort from a 1 to 10 effort. Not given reads Easy: the map never calls unrated work hard. */
export function effortFromRpe(rpe: unknown): number {
  const n = typeof rpe === 'number' && Number.isFinite(rpe) ? rpe : 0;
  return Math.min(EFFORT_MAX, n >= COACH_HARD_MIN ? 3 : n >= COACH_SOLID_MIN ? 2 : 1);
}

/** What one exercise counts as: jump work is plyometrics (the jumps area's muscles); locomotion is court work; the rest are lifts. */
export function exerciseWork(coaching: unknown): { kind: StrainKind; muscles: readonly MuscleId[] } | null {
  const c = coaching as { pattern?: { id?: unknown } | null; jumpLand?: unknown } | null;
  if (!c || typeof c !== 'object') return null;
  if (c.jumpLand === true) return { kind: 'plyo', muscles: AREAS.jumps.muscles };
  const id = typeof c.pattern?.id === 'string' ? c.pattern.id : '';
  const muscles = Object.prototype.hasOwnProperty.call(PATTERN_MUSCLES, id) ? PATTERN_MUSCLES[id] : null;
  // assumption: (new) non-jump locomotion (runs, shuffles, marches) is counted with court work, not with lifts
  return muscles ? { kind: id === 'locomotion' ? 'court' : 'lift', muscles } : null;
}

const instant = (v: unknown): number | null => {
  const t = typeof v === 'string' || typeof v === 'number' ? new Date(v).getTime() : NaN;
  return Number.isFinite(t) ? t : null;
};
const positive = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

/** The coached sessions the payload of GET /api/coach/me/today holds, for the muscle map. `dayOf` is the map's own day rule. */
export function coachSessions(payload: unknown, dayOf: (at: number) => string): StrainSession[] {
  const p = payload as { today?: { session?: { kind?: unknown; exercises?: unknown }; lastTime?: unknown } | null; open?: { logs?: unknown } | null } | null;
  const session = p?.today?.session;
  if (!session || session.kind === 'recovery' || !Array.isArray(session.exercises)) return [];
  const work = new Map<string, { kind: StrainKind; muscles: readonly MuscleId[] }>();
  for (const e of session.exercises as { id?: unknown; coaching?: unknown }[]) {
    const w = e && typeof e.id === 'string' ? exerciseWork(e.coaching) : null;
    if (w) work.set(e.id as string, w);
  }
  const groups = new Map<string, { day: string; kind: StrainKind; muscles: Set<MuscleId>; effort: number; seconds: number }>();
  const add = (id: unknown, at: number | null, effort: number, seconds: number) => {
    const w = typeof id === 'string' ? work.get(id) : undefined;
    if (!w || at === null) return;
    const day = dayOf(at), key = `${day}|${w.kind}`;
    const g = groups.get(key) ?? { day, kind: w.kind, muscles: new Set<MuscleId>(), effort: 1, seconds: 0 };
    for (const m of w.muscles) g.muscles.add(m);
    g.effort = Math.max(g.effort, effort);
    g.seconds += seconds;
    groups.set(key, g);
  };
  // the sets saved so far in the open session: each row with work in it, on the day it was saved
  for (const l of Array.isArray(p?.open?.logs) ? (p!.open!.logs as { sessionExerciseId?: unknown; setLogs?: unknown }[]) : []) {
    for (const s of Array.isArray(l?.setLogs) ? (l.setLogs as { reps?: unknown; workSeconds?: unknown; effort?: unknown; createdAt?: unknown }[]) : []) {
      if (!s || !(positive(s.reps) || positive(s.workSeconds))) continue;
      add(l.sessionExerciseId, instant(s.createdAt), effortFromRpe(s.effort), positive(s.workSeconds));
    }
  }
  // the last completed time of each of the session's exercises
  const last = p?.today?.lastTime;
  if (last && typeof last === 'object') {
    for (const [id, point] of Object.entries(last as Record<string, { at?: unknown; rpe?: unknown } | null>)) {
      if (point) add(id, instant(point.at), effortFromRpe(point.rpe), 0);
    }
  }
  return [...groups.values()]
    .sort((a, b) => b.day.localeCompare(a.day) || a.kind.localeCompare(b.kind))
    .map((g) => ({ day: g.day, kind: g.kind, muscles: [...g.muscles], effort: g.effort, minutes: Math.round(g.seconds / 60), source: 'coach' as const }));
}

/** The read this feeds from. An existing route, the athlete's own; nothing here adds or changes one. */
export const COACH_TODAY_API = '/api/coach/me/today';
