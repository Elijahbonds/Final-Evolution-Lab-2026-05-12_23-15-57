/**
 * lib/progress/challenges.ts — quality pass 5, item #50: DAILY AND WEEKLY CHALLENGES tied to real play ("Make 5 clean jump shots in
 * 1v1"), with clear progress.
 *
 * HOW THEY DIFFER FROM WHAT EXISTS. The daily goals (lib/goals/daily-goals.ts) count runs, wins and modes on the server and pay
 * season XP. The weekly Signature Challenge (/signature) is a seeded score attack with a board. These are skill challenges: they
 * count THINGS YOU DID in a game (makes, on-time releases, assists, stops, dunks landed), read from the run's own end stats.
 *
 * THEY PAY NOTHING. Progress and a "Done" line, no XP, no credits, no coins, no shards, no look. No owner-approved reward path covers
 * a skill challenge, so none is used. A payout would be the owner's call and would have to be decided on the server.
 *
 * WHERE THE PROGRESS LIVES. On this device (localStorage, one key), like the Performance Grade's last grade: no table, no server
 * write, the same for every age. So it survives a reload and a restart; it does not follow the player to another device (that needs
 * an account-side store: see the pass report).
 *
 * WHY IDLING CANNOT FARM IT.
 *   1. a run counts only when the server ACCEPTED it (`accepted`: the session answer was ok, paid, not a NO PLAY, with a session id);
 *      the server already refuses idle runs (played-evidence, RUN_MISSING, SCORE_INVALID);
 *   2. progress moves only on counted events in the stats. Time played, runs finished and the team's score never count, so a run
 *      where nothing was done adds exactly 0;
 *   3. one run counts once (its session id is remembered), and one run can add at most `perRun` to a challenge;
 *   4. a challenge reads one mode family, so a run in another mode adds 0.
 *
 * THE DAY is the UTC calendar day (the daily goals' day, the server's caps' day); THE WEEK is Monday to Sunday, UTC. The day's and
 * the week's challenges are drawn by a seed of the day / week key: the same for everyone, never two of one mode on the same list.
 *
 * Pure but for the two storage helpers at the end. No DOM, no network.
 */

export type ChallengePeriod = 'day' | 'week';

export interface ChallengeDef {
  id: string;
  period: ChallengePeriod;
  /** The GameShell mode keys whose runs count. */
  modes: readonly string[];
  /** The stat keys summed (the run's end stats plus the mode's live `perf…` tally). */
  stats: readonly string[];
  target: number;
  /** The most one run can add (a guard against a junk stat). A weekly challenge's is under its target: no single run finishes a week. */
  perRun: number;
  /** What the player reads. Plain words, the action first. */
  text: string;
}

/** assumption: (new) every target and per-run cap below is this pass's first guess, sized so a normal evening clears a daily one
 *  and a normal week clears a weekly one. The owner's numbers to set. "Clean" = released on time (the meter's good or perfect). */
export const DAILY_POOL: readonly ChallengeDef[] = [
  { id: 'd-1v1-clean-5', period: 'day', modes: ['hoops1v1'], stats: ['perfGreens'], target: 5, perRun: 20, text: 'Make 5 clean jump shots in 1v1' },
  { id: 'd-1v1-stops-3', period: 'day', modes: ['hoops1v1'], stats: ['steals', 'blocks'], target: 3, perRun: 12, text: 'Get 3 stops in 1v1 (steals or blocks)' },
  { id: 'd-3v3-assists-3', period: 'day', modes: ['hoops3v3'], stats: ['assists'], target: 3, perRun: 12, text: 'Get 3 assists in 3v3' },
  { id: 'd-3v3-passes-8', period: 'day', modes: ['hoops3v3'], stats: ['perfPasses'], target: 8, perRun: 30, text: 'Make 8 passes in 3v3' },
  { id: 'd-3pt-points-15', period: 'day', modes: ['threePoint'], stats: ['points'], target: 15, perRun: 30, text: 'Score 15 points in the 3-point contest' },
  { id: 'd-dunk-makes-3', period: 'day', modes: ['dunkContest'], stats: ['makes'], target: 3, perRun: 10, text: 'Land 3 dunks in the dunk contest' },
];

export const WEEKLY_POOL: readonly ChallengeDef[] = [
  { id: 'w-1v1-makes-25', period: 'week', modes: ['hoops1v1'], stats: ['fgm'], target: 25, perRun: 20, text: 'Make 25 shots in 1v1 this week' },
  { id: 'w-3v3-assists-12', period: 'week', modes: ['hoops3v3'], stats: ['assists'], target: 12, perRun: 8, text: 'Get 12 assists in 3v3 this week' },
  { id: 'w-hoops-stops-12', period: 'week', modes: ['hoops1v1', 'hoops3v3'], stats: ['steals', 'blocks'], target: 12, perRun: 8, text: 'Get 12 stops in 1v1 or 3v3 this week' },
  { id: 'w-3pt-points-60', period: 'week', modes: ['threePoint'], stats: ['points'], target: 60, perRun: 30, text: 'Score 60 points in the 3-point contest this week' },
  { id: 'w-dunk-makes-10', period: 'week', modes: ['dunkContest'], stats: ['makes'], target: 10, perRun: 6, text: 'Land 10 dunks in the dunk contest this week' },
];

/** Every mode a challenge reads: the end card shows the list only after a run in one of these. */
export const CHALLENGE_MODES: readonly string[] = Array.from(new Set([...DAILY_POOL, ...WEEKLY_POOL].flatMap((c) => c.modes)));

/** Challenges a day and a week hold. (new) */
export const DAILY_COUNT = 2;
export const WEEKLY_COUNT = 2;
/** Session ids remembered so a run never counts twice. */
export const SEEN_MAX = 60;
/** Modes whose best score the device keeps for the player card (higher is better in every one). */
export const BEST_MODES: readonly string[] = ['hoops1v1', 'hoops3v3', 'threePoint', 'dunkContest'];
/** A best score above this is not kept (a guard against a junk number; the server's own ceilings are lib/arena-score-integrity.ts). */
export const BEST_SCORE_MAX = 100_000;

export const CHALLENGE_COPY = {
  title: 'Challenges',
  daily: 'Today',
  weekly: 'This week',
  done: 'Done',
  noPay: 'For practice. They pay nothing.',
} as const;

const DAY_MS = 86_400_000;

export function utcDay(ms: number): string {
  return new Date(Number.isFinite(ms) ? ms : 0).toISOString().slice(0, 10);
}
/** The Monday (UTC) of the week `ms` falls in, YYYY-MM-DD. */
export function utcWeek(ms: number): string {
  const day = Date.parse(`${utcDay(ms)}T00:00:00.000Z`);
  return utcDay(day - ((new Date(day).getUTCDay() + 6) % 7) * DAY_MS);
}

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pure: `count` challenges from `pool` for a key, no two sharing their first mode, the same for everyone. */
export function draw(pool: readonly ChallengeDef[], key: string, count: number): ChallengeDef[] {
  const r = rng(hash(`fel-challenges:${key}`));
  const order = [...pool];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const out: ChallengeDef[] = [];
  for (const c of order) {
    if (out.length >= count) break;
    if (!out.some((o) => o.modes[0] === c.modes[0])) out.push(c);
  }
  return out;
}

export const dailyChallenges = (dayKey: string): ChallengeDef[] => draw(DAILY_POOL, `day:${dayKey}`, DAILY_COUNT);
export const weeklyChallenges = (weekKey: string): ChallengeDef[] => draw(WEEKLY_POOL, `week:${weekKey}`, WEEKLY_COUNT);

export interface ChallengeState {
  v: 1;
  /** The UTC day `daily` counts for. */
  day: string;
  /** The UTC Monday `weekly` counts for. */
  week: string;
  daily: Record<string, number>;
  weekly: Record<string, number>;
  /** Session ids already counted, oldest first. */
  seen: string[];
  /** The best accepted score per mode (BEST_MODES), for the player card. Kept across days. */
  bests: Record<string, number>;
}

export function emptyChallengeState(nowMs: number): ChallengeState {
  return { v: 1, day: utcDay(nowMs), week: utcWeek(nowMs), daily: {}, weekly: {}, seen: [], bests: {} };
}

/** Pure: the state on the day and week of `nowMs` (a new day clears the daily counts, a new week the weekly ones). */
export function rollover(s: ChallengeState, nowMs: number): ChallengeState {
  const day = utcDay(nowMs), week = utcWeek(nowMs);
  if (s.day === day && s.week === week) return s;
  return { ...s, day, week, daily: s.day === day ? s.daily : {}, weekly: s.week === week ? s.weekly : {} };
}

/** One finished run, as the end card holds it once the server has answered. */
export interface ChallengeRun {
  mode: string;
  /** The server accepted and paid the run (not a NO PLAY, not refused, not unpaid). Anything else counts nothing. */
  accepted: boolean;
  /** The server's id for the run. A run with none is never counted. */
  sessionId: string | null | undefined;
  score: number;
  stats: Readonly<Record<string, unknown>> | undefined;
}

export interface ChallengeMove { id: string; before: number; after: number; target: number; justDone: boolean }

const count = (stats: ChallengeRun['stats'], keys: readonly string[], cap: number): number => {
  let n = 0;
  for (const k of keys) { const v = stats?.[k]; if (typeof v === 'number' && Number.isFinite(v) && v > 0) n += Math.floor(v); }
  return Math.min(cap, n);
};

/**
 * Pure: count one run. Returns the same state (no moves) when the run was not accepted, has no session id, or was counted before.
 * Never reads how long the run lasted.
 */
export function countRun(state: ChallengeState, run: ChallengeRun, nowMs: number): { state: ChallengeState; moves: ChallengeMove[] } {
  const s = rollover(state, nowMs);
  const id = typeof run.sessionId === 'string' ? run.sessionId.trim() : '';
  if (!run.accepted || !id || s.seen.includes(id)) return { state: s, moves: [] };
  const daily = { ...s.daily }, weekly = { ...s.weekly };
  const moves: ChallengeMove[] = [];
  const step = (c: ChallengeDef, into: Record<string, number>) => {
    if (!c.modes.includes(run.mode)) return;
    const before = Math.min(c.target, into[c.id] ?? 0);
    const after = Math.min(c.target, before + count(run.stats, c.stats, c.perRun));
    if (after === before) return;
    into[c.id] = after;
    moves.push({ id: c.id, before, after, target: c.target, justDone: after >= c.target && before < c.target });
  };
  for (const c of dailyChallenges(s.day)) step(c, daily);
  for (const c of weeklyChallenges(s.week)) step(c, weekly);
  const bests = { ...s.bests };
  const score = Math.floor(run.score);
  if (BEST_MODES.includes(run.mode) && Number.isFinite(score) && score > 0 && score <= BEST_SCORE_MAX && score > (bests[run.mode] ?? 0)) bests[run.mode] = score;
  return { state: { ...s, daily, weekly, bests, seen: [...s.seen, id].slice(-SEEN_MAX) }, moves };
}

export interface ChallengeView extends ChallengeDef { progress: number; done: boolean }

/** Pure: what the card lists now. */
export function challengeView(state: ChallengeState, nowMs: number): { daily: ChallengeView[]; weekly: ChallengeView[] } {
  const s = rollover(state, nowMs);
  const row = (c: ChallengeDef, from: Record<string, number>): ChallengeView => {
    const progress = Math.min(c.target, Math.max(0, from[c.id] ?? 0));
    return { ...c, progress, done: progress >= c.target };
  };
  return { daily: dailyChallenges(s.day).map((c) => row(c, s.daily)), weekly: weeklyChallenges(s.week).map((c) => row(c, s.weekly)) };
}

// ── the device store (try/catch everywhere: private windows, blocked storage) ──────────────────────────────────────────────────
export const CHALLENGE_STORE_KEY = 'fel.progress.challenges.v1';

export interface ChallengeStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }

function browserStore(): ChallengeStorage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

const nonNeg = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const counts = (v: unknown, ids: ReadonlySet<string>): Record<string, number> => {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object') for (const [k, n] of Object.entries(v as Record<string, unknown>)) if (ids.has(k) && nonNeg(n) > 0) out[k] = nonNeg(n);
  return out;
};
const DAILY_IDS = new Set(DAILY_POOL.map((c) => c.id));
const WEEKLY_IDS = new Set(WEEKLY_POOL.map((c) => c.id));

/** The stored state rebuilt field by field (unknown ids, junk and negative numbers dropped), on the day of `nowMs`. */
export function readChallengeState(nowMs: number, st: ChallengeStorage | null = browserStore()): ChallengeState {
  const fresh = emptyChallengeState(nowMs);
  if (!st) return fresh;
  try {
    const raw = st.getItem(CHALLENGE_STORE_KEY);
    const o = raw ? (JSON.parse(raw) as Partial<ChallengeState> | null) : null;
    if (!o || typeof o !== 'object' || o.v !== 1) return fresh;
    const day = typeof o.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.day) ? o.day : fresh.day;
    const week = typeof o.week === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.week) ? o.week : fresh.week;
    const bests: Record<string, number> = {};
    if (o.bests && typeof o.bests === 'object') for (const m of BEST_MODES) { const n = nonNeg((o.bests as Record<string, unknown>)[m]); if (n > 0 && n <= BEST_SCORE_MAX) bests[m] = n; }
    const seen = Array.isArray(o.seen) ? o.seen.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 128).slice(-SEEN_MAX) : [];
    return rollover({ v: 1, day, week, daily: counts(o.daily, DAILY_IDS), weekly: counts(o.weekly, WEEKLY_IDS), seen, bests }, nowMs);
  } catch { return fresh; }
}

/** Never throws. */
export function writeChallengeState(s: ChallengeState, st: ChallengeStorage | null = browserStore()): void {
  if (!st) return;
  try { st.setItem(CHALLENGE_STORE_KEY, JSON.stringify(s)); } catch { /* storage full or blocked: the card still shows this run */ }
}
