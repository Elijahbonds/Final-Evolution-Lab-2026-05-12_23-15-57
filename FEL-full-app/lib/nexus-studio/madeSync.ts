// lane/made-mp (WORLD-LOCATIONS-SPEC §4e, the `sync` field and Stage B): WHAT CROSSES THE WIRE, and nothing else.
//
// The host packs its match (modeMatch.ts) into a frame that carries ONLY the def's sync list (modeDef.ts SYNC_KEYS):
//   c  timer    the clock, the time left, each seat's shots left
//   p  players  each seat's reticle, phase and meter (and whether it is in the game)
//   o  objects  the targets (where, how big, up, down) and the balls in the air
//   s  score    each seat's points, hits, misses and combo; the teams' totals; the result lines; the winners at the end
// plus the frame's envelope (MADE_ENVELOPE: who sits where, and whether the round is over). A key the def did not list is never
// written (madeSync.test.ts packs every combination and reads the keys back). Numbers are rounded to centimetres / hundredths.
//
// A client reads a frame through `readMadeFrame`: every field type-checked and clamped, unknown keys dropped, so a forged or garbled
// frame draws nothing wrong and runs nothing. What it does not get, it does not draw: the test pad's loopback shows the maker what
// the others will see.
//
// Pure (fenced like the interpreter): the format, the interpreter's target helpers and the match types only.

import { SYNC_KEYS, type StudioModeDef, type SyncKey } from './modeDef';
import type { MatchSnapshot } from './modeMatch';
import { targetPos, targetUp, type EndReason } from './modeInterpreter';

/** The frame's own keys (not game state): the protocol's envelope plus the seat map, the end and the watchers turned away. */
export const MADE_ENVELOPE = ['t', 'from', 'sent', 'tick', 'def', 'ver', 'seats', 'end', 'away', 'serverTime', 'ack'] as const;
/** sync key → its one-letter wire key */
export const SYNC_WIRE: Readonly<Record<SyncKey, string>> = { timer: 'c', players: 'p', objects: 'o', score: 's' };

const PHASES = ['aim', 'power', 'flight', 'out'] as const;
type WirePhase = (typeof PHASES)[number];
const END_REASONS: readonly EndReason[] = ['shots', 'time', 'cleared', 'rule', 'empty', 'stalled'];

/** What a page draws: whatever of the match it was sent (absent = not sent). The host draws its own match through the same shape. */
export interface MadeView {
  timer?: { clock: number; timeLeft: number; shotsLeft: number[] };
  players?: Array<{ aim: [number, number]; phase: WirePhase; meter: number }>;
  objects?: {
    targets: Array<{ id: string; x: number; y: number; size: number; up: boolean; down: boolean }>;
    balls: Array<{ seat: number; x: number; y: number; k: number }>;
  };
  score?: { seats: Array<{ score: number; hits: number; misses: number; combo: number }>; teams: number[]; lines: string[]; winners: number[] | null; winnerTeam: number | null };
  /** the round is over (and why); null while it runs */
  end: EndReason | null;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

/** The game part of a frame (the envelope is the caller's): only the listed sync keys. */
export function packSync(snap: MatchSnapshot, sync: readonly SyncKey[], winners: { winners: number[]; winnerTeam: number | null } | null = null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const want = new Set(sync);
  if (want.has('timer')) out.c = [r2(snap.clock), r2(snap.timeLeft), snap.seats.map((s) => s.shotsLeft)];
  if (want.has('players')) out.p = snap.seats.map((s) => [r2(s.aim[0]), r2(s.aim[1]), PHASES.indexOf(s.phase), r2(s.meter)]);
  if (want.has('objects')) {
    out.o = {
      g: snap.targets.map((t) => {
        const up = targetUp(t, snap.clock);
        const pos = targetPos(t, snap.clock);
        return [t.id, r2(pos[0]), r2(pos[1]), r2(t.size), up ? 1 : 0, t.down ? 1 : 0];
      }),
      b: snap.seats.filter((s) => s.flight).map((s) => {
        const f = s.flight!;
        const k = Math.min(1, Math.max(0, (snap.clock - f.launched) / Math.max(1e-6, f.arrives - f.launched)));
        return [s.seat, r2(f.from[0] + (f.point[0] - f.from[0]) * k), r2(f.from[1] + (f.point[1] - f.from[1]) * k), r2(k)];
      }),
    };
  }
  if (want.has('score')) out.s = { v: snap.seats.map((s) => [s.score, s.hits, s.misses, s.combo]), tm: snap.teamScores.slice(), ln: snap.lines.map((l) => l.text), ...(winners ? { w: winners.winners.slice(), wt: winners.winnerTeam } : {}) };
  return out;
}


// ── reading a frame (untrusted) ─────────────────────────────────────────────────────────────────────────────────────────────

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const fin = (x: unknown, lo: number, hi: number, d = 0): number => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
const arr = (x: unknown, cap: number): unknown[] => (Array.isArray(x) ? x.slice(0, cap) : []);
const ID = /^[A-Za-z0-9_:-]{1,64}$/;
/** caps a frame is read to (the format's own: 6 seats, 16 targets + 32 spawned, 32 result lines of 120 characters) */
const CAP = { seats: 6, targets: 64, lines: 32, line: 120 } as const;

/** A frame's game part, as a client may draw it: only the def's sync keys are read (a key the def does not list is ignored even if
 *  sent), every value checked against the def's board. */
export function readMadeFrame(frame: unknown, def: Pick<StudioModeDef, 'params'> & { sync?: SyncKey[] }): MadeView {
  const f = isObj(frame) ? frame : {};
  const sync = new Set(def.sync ?? SYNC_KEYS);
  const B = def.params.board;
  const X = (v: unknown) => r2(fin(v, -B.halfW - 2, B.halfW + 2));
  const Y = (v: unknown) => r2(fin(v, -1, B.height + 4));
  const view: MadeView = { end: typeof f.end === 'string' && (END_REASONS as readonly string[]).includes(f.end) ? (f.end as EndReason) : null };
  if (sync.has('timer') && Array.isArray(f.c)) {
    view.timer = { clock: fin(f.c[0], 0, 3600), timeLeft: fin(f.c[1], -1, 3600, -1), shotsLeft: arr(f.c[2], CAP.seats).map((v) => Math.round(fin(v, -1, 99, -1))) };
  }
  if (sync.has('players') && Array.isArray(f.p)) {
    view.players = arr(f.p, CAP.seats).map((p) => {
      const a = Array.isArray(p) ? p : [];
      return { aim: [X(a[0]), Y(a[1])] as [number, number], phase: PHASES[Math.round(fin(a[2], 0, 3, 3))], meter: fin(a[3], 0, 1) };
    });
  }
  if (sync.has('objects') && isObj(f.o)) {
    const o = f.o;
    view.objects = {
      targets: arr(o.g, CAP.targets).filter(Array.isArray).map((g) => {
        const a = g as unknown[];
        return { id: typeof a[0] === 'string' && ID.test(a[0]) ? a[0] : '?', x: X(a[1]), y: Y(a[2]), size: r2(fin(a[3], 0.05, 2, 0.5)), up: a[4] === 1, down: a[5] === 1 };
      }),
      balls: arr(o.b, CAP.seats).filter(Array.isArray).map((b) => {
        const a = b as unknown[];
        return { seat: Math.round(fin(a[0], 0, CAP.seats - 1)), x: X(a[1]), y: Y(a[2]), k: fin(a[3], 0, 1) };
      }),
    };
  }
  if (sync.has('score') && isObj(f.s)) {
    const s = f.s;
    const seats = (x: unknown) => arr(x, CAP.seats).map((v) => Math.round(fin(v, 0, CAP.seats - 1))).filter((v, i, l) => l.indexOf(v) === i);
    view.score = {
      seats: arr(s.v, CAP.seats).map((v) => { const a = Array.isArray(v) ? v : []; return { score: Math.round(fin(a[0], -1e6, 1e6)), hits: Math.round(fin(a[1], 0, 999)), misses: Math.round(fin(a[2], 0, 999)), combo: Math.round(fin(a[3], 0, 999)) }; }),
      teams: arr(s.tm, 3).map((v) => Math.round(fin(v, -1e6, 1e6))),
      lines: arr(s.ln, CAP.lines).filter((l): l is string => typeof l === 'string').map((l) => l.slice(0, CAP.line)),
      winners: Array.isArray(s.w) ? seats(s.w) : null,
      winnerTeam: typeof s.wt === 'number' && Number.isInteger(s.wt) && s.wt >= 0 && s.wt < 3 ? s.wt : null,
    };
  }
  return view;
}

/** The view of a match the host (or the test pad) holds: everything, through the same reader a client uses. */
export function viewOfMatch(snap: MatchSnapshot, def: Pick<StudioModeDef, 'params'>, end: EndReason | null, winners: { winners: number[]; winnerTeam: number | null } | null): MadeView {
  return readMadeFrame({ ...packSync(snap, SYNC_KEYS, winners), ...(end ? { end } : {}) }, { params: def.params });
}

/** Which of a frame's keys are game state (not the envelope): a test reads that only the def's sync letters are there. */
export function gameKeysOf(frame: Record<string, unknown>): string[] {
  return Object.keys(frame).filter((k) => !(MADE_ENVELOPE as readonly string[]).includes(k));
}
