// quality pass 30 (wave 8), a loose end of item #59: the sets logged for a coach, read into the muscle map from the athlete's own
// Today (GET /api/coach/me/today, an existing read). Read only. NO SCREEN WAS SEEN.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AREAS, MIRROR_MUSCLES, MUSCLE_IDS, cleanSession, muscleStrain, strainSummary } from './strainMap';
import { COACH_HARD_MIN, COACH_SOLID_MIN, COACH_TODAY_API, PATTERN_MUSCLES, coachSessions, effortFromRpe, exerciseWork } from './strainCoachRows';

const ROOT = join(__dirname, '../..');
const code = (f: string) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
const TODAY = '2026-12-22';
const ex = (id: string, pattern: string | null, jumpLand = false) => ({ id, name: `Exercise ${id}`, coaching: { pattern: pattern ? { id: pattern, label: pattern } : null, jumpLand } });
const set = (reps: number | null, effort: number | null, at: string, workSeconds: number | null = null) => ({ id: `${at}${reps}`, setIndex: 0, reps, weightKg: 60, rir: null, effort, workSeconds, note: null, createdAt: at });
/** THE FIXED PAYLOAD: a squat and a push-up logged today, a plank timed today, a jump done two days ago, a breath drill. */
const PAYLOAD = {
  program: { id: 'p', name: 'Plan', coachName: 'Coach' },
  today: {
    session: { id: 's', kind: 'training', exercises: [ex('e-squat', 'squat'), ex('e-push', 'push'), ex('e-jump', 'locomotion', true), ex('e-breath', 'breath'), ex('e-carry', 'carry'), ex('e-run', 'locomotion')] },
    lastTime: {
      'e-jump': { at: '2026-12-20T18:00:00.000Z', rpe: 6, sets: 3, reps: 5, load: null, repsText: '5', loadText: null },
      'e-squat': { at: '2026-12-22T17:00:00.000Z', rpe: 9, sets: 3, reps: 8, load: 60, repsText: '8', loadText: '60 kg' },     // the same day as the open rows
      'e-breath': { at: '2026-12-21T18:00:00.000Z', rpe: 2, sets: 1, reps: null, load: null, repsText: null, loadText: null },
      'e-gone': { at: '2026-12-21T18:00:00.000Z', rpe: 9, sets: 3, reps: 8, load: null, repsText: null, loadText: null },      // not in the session
    },
  },
  open: {
    id: 'cs', cooldownDone: false,
    logs: [
      { id: 'l1', sessionExerciseId: 'e-squat', completedAt: null, setLogs: [set(8, 6, '2026-12-22T17:00:00.000Z'), set(8, 7, '2026-12-22T17:04:00.000Z'), set(0, 9, '2026-12-22T17:08:00.000Z')] },
      { id: 'l2', sessionExerciseId: 'e-push', completedAt: null, setLogs: [set(12, null, '2026-12-22T17:10:00.000Z')] },
      { id: 'l3', sessionExerciseId: 'e-carry', completedAt: null, setLogs: [set(null, 4, '2026-12-22T17:20:00.000Z', 90), set(null, 4, '2026-12-22T17:23:00.000Z', 90)] },
      { id: 'l4', sessionExerciseId: 'e-breath', completedAt: null, setLogs: [set(null, 1, '2026-12-22T17:30:00.000Z', 240)] },
      { id: 'l5', sessionExerciseId: 'e-run', completedAt: null, setLogs: [set(6, 5, 'not a date')] },
    ],
  },
};

describe('#59 the coach\'s set rows, read into the map', () => {
  it('effort: out of 10 to the map\'s 1 to 3; not given is Easy, never Hard', () => {
    expect([COACH_SOLID_MIN, COACH_HARD_MIN]).toEqual([5, 8]);
    expect([1, 4, 5, 7, 8, 10].map(effortFromRpe)).toEqual([1, 1, 2, 2, 3, 3]);
    expect([null, undefined, 'x', NaN, 99].map(effortFromRpe)).toEqual([1, 1, 1, 1, 3]);
  });
  it('an exercise counts through the coach\'s pattern tag, never its name; breath, mobility and "other" claim no muscle', () => {
    expect(exerciseWork({ pattern: { id: 'squat' } })).toEqual({ kind: 'lift', muscles: MIRROR_MUSCLES.squat });
    expect(exerciseWork({ pattern: { id: 'hinge' } })!.muscles).toEqual(MIRROR_MUSCLES.hinge);
    expect(exerciseWork({ pattern: { id: 'lunge' } })!.muscles).toEqual(MIRROR_MUSCLES.lunge);
    expect(exerciseWork({ pattern: { id: 'locomotion' } })!.kind).toBe('court');
    expect(exerciseWork({ pattern: { id: 'locomotion' }, jumpLand: true })).toEqual({ kind: 'plyo', muscles: AREAS.jumps.muscles });
    for (const id of ['breath', 'mobility', 'other', 'constructor', '__proto__', '']) expect(exerciseWork({ pattern: { id } }), id).toBeNull();
    for (const junk of [null, undefined, 'squat', 7, { pattern: null }, {}]) expect(exerciseWork(junk)).toBeNull();
    for (const list of Object.values(PATTERN_MUSCLES)) for (const m of list) expect(MUSCLE_IDS).toContain(m);
    expect(Object.keys(PATTERN_MUSCLES).sort()).toEqual(['carry', 'hinge', 'locomotion', 'lunge', 'pull', 'push', 'rotation', 'squat']);
  });

  const got = coachSessions(PAYLOAD, dayOf);
  it('THE FIXED PAYLOAD: rows of one day and one kind are ONE session; the hardest effort; timed work only as minutes', () => {
    expect(got).toEqual([
      // today: squat (efforts 6, 7, and "last time" 9 on the same day: counted once, the hardest stands), push-up (no effort), carry (2 x 90 s)
      { day: '2026-12-22', kind: 'lift', muscles: ['quads', 'glutes', 'lowerBack', 'chest', 'shoulders', 'triceps', 'upperBack', 'abs'], effort: 3, minutes: 3, source: 'coach' },
      // two days ago: the jump, from "last time"
      { day: '2026-12-20', kind: 'plyo', muscles: [...AREAS.jumps.muscles], effort: 2, minutes: 0, source: 'coach' },
    ]);
    for (const s of got) expect(cleanSession(s)).toEqual(s);                    // the map counts each one as it is, source kept
  });
  it('left out: a set with no work in it, the breath drill, a row with no readable time, an exercise that is not in the session', () => {
    expect(got.some((s) => s.kind === 'court')).toBe(false);                   // the run's only row had no readable time
    expect(got.flatMap((s) => s.muscles)).not.toContain('hipFlexors');
    expect(got.filter((s) => s.day === '2026-12-21')).toEqual([]);             // the breath drill's and the unknown exercise's "last time"
  });
  it('on the map: the muscles are shaded from these rows and the 7 days count two sessions and the 3 timed minutes exactly', () => {
    const strain = Object.fromEntries(muscleStrain(got, TODAY).map((m) => [m.id, [m.total, m.level]]));
    expect(strain.quads).toEqual([4, 'worked']);            // 3 today + 2 x 0.5 from the jump two days ago
    expect(strain.chest).toEqual([3, 'worked']);
    expect(strain.calves).toEqual([1, 'recovering']);       // the jump only
    expect(strain.lats).toEqual([0, 'rested']);
    const sum = strainSummary(got, TODAY);
    expect([sum.sessions, sum.minutes]).toEqual([2, 3]);
    expect(sum.kinds.map((k) => [k.kind, k.sessions, k.minutes])).toEqual([['lift', 1, 3], ['plyo', 1, 0], ['court', 0, 0]]);
  });
  it('a recovery day, no coach, a refused read and junk are all no sessions', () => {
    expect(coachSessions({ ...PAYLOAD, today: { ...PAYLOAD.today, session: { ...PAYLOAD.today.session, kind: 'recovery' } } }, dayOf)).toEqual([]);
    for (const junk of [null, undefined, 'x', 7, {}, { program: null, today: null, open: null }, { today: { session: { exercises: 'x' } } }, { error: 'unauthorized' }]) expect(coachSessions(junk, dayOf)).toEqual([]);
    expect(coachSessions({ today: { session: { kind: 'training', exercises: [ex('e', 'squat')] }, lastTime: { e: null } }, open: { logs: [{ sessionExerciseId: 'e', setLogs: 'x' }, null] } }, dayOf)).toEqual([]);
  });
  it('the same payload gives the same sessions, in any row order', () => {
    const shuffled = { ...PAYLOAD, open: { ...PAYLOAD.open, logs: [...PAYLOAD.open.logs].reverse() } };
    const norm = (xs: ReturnType<typeof coachSessions>) => xs.map((s) => ({ ...s, muscles: [...s.muscles].sort() }));
    expect(norm(coachSessions(shuffled, dayOf))).toEqual(norm(got));
  });
});

describe('#59 the read: an existing route, the athlete\'s own, read only, only with the map switched on, only for a verified adult', () => {
  it('the route exists today, is a GET for the signed-in user, and this pass did not add or touch a route', () => {
    expect(COACH_TODAY_API).toBe('/api/coach/me/today');
    const route = code('app/api/coach/me/today/route.ts');
    expect(route).toMatch(/export async function GET\(\)/);
    expect(route).toMatch(/const userId = await currentUserId\(\);\s*if \(!userId\) return bad\('unauthorized', 401\);/);
    expect(route).not.toMatch(/mirror-loop|strain/);
    expect(code('components/mirror-loop/plan-links.tsx')).toContain("'/api/coach/me/today'");       // the read Train already makes
  });
  it('the panel: one GET, after the switch check, nothing sent with it, and the pure mapper touches nothing', () => {
    const panel = code('components/mirror-loop/strain-map.tsx');
    const effect = /useEffect\(\(\) => \{\s*if \(!on \|\| !coachRows\) return;\s*const f = fetchImpl[\s\S]*?\}, \[on, coachRows, store, fetchImpl\]\);/.exec(panel)![0];
    expect(effect).toContain("f(COACH_TODAY_API, { cache: 'no-store' })");
    expect(effect).not.toMatch(/method|body:|POST|PUT|PATCH|DELETE/);
    // the read is off unless a page asks for it: an under-18's training stays on the device (owner 2026-10-07)
    expect(panel).toContain('coachRows = false');
    // test changed (owner 2026-12-28, "The muscle map's coach rows are for verified adults only"): this line held the page to a
    // bare `<StrainMapPanel />` (nobody got the read). The page now passes the prop, and ONLY from the app's existing
    // verified-adult check, read from the database, with every failure false. lib/mirror-loop/strainCoachRowsPage.test.tsx
    // renders the page for an adult, a minor, an unknown age and a failed read.
    const page = code('app/train/page.tsx');
    expect(page).not.toContain('<StrainMapPanel />');
    expect(page.match(/<StrainMapPanel\b[^>]*>/g)).toEqual(['<StrainMapPanel coachRows={await strainCoachRows} />']);
    expect(page).toContain("import { readDobYear, verifiedAdult } from '@/lib/privacy/scanSaveGate';");
    expect(page).toMatch(/const strainCoachRows = strainMapOn\(\)\s*\? readDobYear\(prisma, me, 'strain_coach_rows_page'\)\.then\(\(dobYear\) => verifiedAdult\(dobYear\) === true\)\.catch\(\(\) => false\)\s*: Promise\.resolve\(false\);/);
    expect((page.match(/strainCoachRows/g) ?? []).length).toBe(2);             // set once, handed to the map once, used nowhere else
    expect((page.match(/coachRows=/g) ?? []).length).toBe(1);
    expect(page).not.toMatch(/dobYear\s*[<>]=?|getFullYear|isAdultAtLeast18|session\?*\.user[^;]*dob/);   // no age rule of the page's own, and never the session's word
    expect((panel.match(/COACH_TODAY_API/g) ?? []).length).toBe(2);              // the import and the one call
    expect(panel).not.toMatch(/method:\s*'(POST|PUT|PATCH|DELETE)'/);
    expect(code('lib/mirror-loop/strainCoachRows.ts')).not.toMatch(/localStorage|sessionStorage|indexedDB|fetch\(|sendBeacon|XMLHttpRequest|WebSocket|window|document/);
    // the device's own log is still written to the device and nowhere else
    expect(code('lib/mirror-loop/strainMap.ts')).not.toMatch(/fetch\(|sendBeacon|XMLHttpRequest|WebSocket/);
  });
});
