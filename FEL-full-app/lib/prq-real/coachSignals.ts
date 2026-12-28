// What a coach reads about an athlete's tests and planned sessions (prq.coachSignals). Pure: results in, plain lines out.
//
// It takes the place of "ready to progress" and "off baseline", which were worked out from the old PRQ. Every line here is a test somebody took or a
// session somebody finished: what was measured, when, and what it was the time before. A change is said only past the test's own error. No rating, no
// comparison with other people, and nothing about health, pain or readiness: those keep their own rows and their own rules on the board.
// Whose results may come in is the reader's job (lib/coach/testSignalsServer.ts).
import { missedThisWeek, type MissedFacts } from '../coach/alerts';
import { dayWords, resultWords } from './screen';
import { HOW_WORDS, REAL_CHANGE_Z, RETEST_DAYS, readings, type BodyResult, type Reading } from './score';
import { TESTS } from './tests';

export type SignalKind = 'lower' | 'better' | 'done' | 'due';
export interface CoachSignal { clientId: string; name: string; kind: SignalKind; line: string; action: string }
/** One athlete's row: never more than two lines, the one to read first on top. */
export interface SignalRow { clientId: string; name: string; signals: CoachSignal[] }

const DAY = 86_400_000;
/** assumption: a change is news for two weeks, the board's own "current" window (lib/coach/triage.ts STALE_SCAN_DAYS). */
export const NEWS_DAYS = 14;
/** The board's cap (triage.ts TOP_N), and two lines an athlete. */
export const SIGNAL_ROWS = 6;
export const LINES_EACH = 2;
const ORDER: readonly SignalKind[] = ['lower', 'better', 'done', 'due'];

export interface SignalAthlete {
  clientId: string;
  name: string;
  /** Only what this coach may read. Empty: no test line is written. */
  results: readonly BodyResult[];
  /** This coach's plan against the last seven days; null when the athlete may not be read. */
  plan: MissedFacts | null;
}

/** One reading a day, the best of it, oldest first. */
function byDay(rs: readonly Reading[]): Reading[] {
  const out = new Map<string, Reading>();
  for (const r of rs) {
    const day = new Date(r.at).toISOString().slice(0, 10), had = out.get(day), up = TESTS[r.test].better === 'higher';
    if (!had || (up ? r.v > had.v : r.v < had.v)) out.set(day, r);
  }
  return [...out.values()].sort((a, b) => a.at - b.at);
}

const when = (at: number, now: Date) => { const d = dayWords(at, now); return d === 'Today' ? 'today' : `on ${d}`; };

/** Every line one athlete earns, the first one first. Usually none. */
export function signalsFor(a: SignalAthlete, now: Date): CoachSignal[] {
  const base = { clientId: a.clientId, name: a.name }, out: (CoachSignal & { at: number })[] = [];
  // a stopwatch is only set against a stopwatch, a camera against a camera
  const groups = new Map<string, Reading[]>();
  for (const r of readings(a.results, now)) { const k = `${r.test}|${r.raw.how}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
  const lastOfTest = new Map<string, Reading>();
  for (const rs of groups.values()) {
    const days = byDay(rs), last = days[days.length - 1], prev = days[days.length - 2], t = TESTS[last.test];
    const had = lastOfTest.get(last.test);
    if (!had || last.at > had.at) lastOfTest.set(last.test, last);
    if (!prev || now.getTime() - last.at > NEWS_DAYS * DAY) continue;
    const by = last.v - prev.v;
    if (Math.abs(by) <= REAL_CHANGE_Z * Math.hypot(last.te, prev.te)) continue;
    const better = by > 0 === (t.better === 'higher');
    out.push({
      ...base, kind: better ? 'better' : 'lower', at: last.at,
      line: `${t.label}: ${resultWords(last.test, last.v)} ${when(last.at, now)}, was ${resultWords(prev.test, prev.v)} ${when(prev.at, now)}. ${better ? 'Better' : t.unit === 's' ? 'Slower' : 'Lower'} by more than the test’s normal error (${HOW_WORDS[last.raw.how]}).`,
      action: better ? 'The next step of the plan may fit now.' : 'One try can be an off day: test again before you change the plan.',
    });
  }
  const p = a.plan;
  // the missed ones have their own line on the board already (lib/coach/alerts.ts); this is the other half
  if (p && p.expectedPerWeek !== null && Math.round(p.expectedPerWeek) >= 1 && p.programAgeDays !== null && p.programAgeDays >= 7 && missedThisWeek(p) === 0) {
    const n = Math.round(p.expectedPerWeek);
    out.push({ ...base, kind: 'done', at: now.getTime(), line: p.doneLast7 > n ? `${p.doneLast7} sessions done in the last 7 days, ${n} planned.` : n === 1 ? 'The planned session of the last 7 days is done.' : `All ${n} planned sessions of the last 7 days are done.`, action: 'Tell them you saw it.' });
  }
  // one retest line an athlete: the test that has waited longest past its date
  const late = [...lastOfTest.values()].map((r) => ({ r, by: now.getTime() - r.at - RETEST_DAYS[TESTS[r.test].rating] * DAY })).filter((x) => x.by >= 0).sort((x, y) => y.by - x.by)[0];
  if (late) out.push({ ...base, kind: 'due', at: late.r.at, line: `${TESTS[late.r.test].label}: last taken ${when(late.r.at, now)}, ${resultWords(late.r.test, late.r.v)}.`, action: 'Time to take it again.' });
  return out.sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind) || y.at - x.at).map(({ at: _at, ...s }) => s);
}

/** The board's list: one row an athlete, a fall first, then what went up, then the week's work, then what is due. */
export function signalRows(athletes: readonly SignalAthlete[], now: Date): { rows: SignalRow[]; more: number } {
  const all = athletes.flatMap((a) => { const signals = signalsFor(a, now); return signals.length ? [{ clientId: a.clientId, name: a.name, signals: signals.slice(0, LINES_EACH) }] : []; })
    .sort((a, b) => ORDER.indexOf(a.signals[0].kind) - ORDER.indexOf(b.signals[0].kind) || a.name.localeCompare(b.name));
  return { rows: all.slice(0, SIGNAL_ROWS), more: Math.max(0, all.length - SIGNAL_ROWS) };
}
