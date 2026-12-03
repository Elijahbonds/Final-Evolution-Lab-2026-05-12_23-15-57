// MQ-VEN P1 — ONE INPUT LEDGER: every press on the dunk path is taken, buffered, refused (with its words) or spent
// (spec VENICE-DUNK-10-PHASE.md §3 P1; switch `fel.mq.venice.p1.inputLedger`, default OFF — core/mqVenice/flags.ts).
//
// The dunk already stamps its presses (SlamLatch on the flight clock, core/slamPress.ts), keeps a take-off echo guard
// (TakeoffEcho) and answers a press that cannot act (DunkMode's refuse). Nothing collected those into ONE record a probe or a test
// can read, so a press that "vanished" had to be found by hand. This is that record. It is the measuring stick for P2–P7.
//
// WHAT IS A PRESS (the dunk path): RUN going down and coming up, A (the jump on the run, the slam), Y (the self-lob, the J), L2
// (the gather call) and the trick inputs — B / X on the run and in the air, the d-pad, L1 / R1 in the air. Each one gets EXACTLY ONE
// verdict:
//   taken    — it did something: launched, slammed, armed or threw a trick, started the run, picked a call, changed the mode's state;
//   buffered — it was held for later (the slam pressed before the window); its later fate is the entry's `resolution`
//              (taken at the window with its zone, refused TOO EARLY, or lapsed when the flight ended first);
//   refused  — the mode answered it with a line (kept in `words`);
//   spent    — it was the attempt's press already made, or the take-off's own echo (the first press decides);
//   silent   — none of the above: the press went nowhere and said nothing. A silent press is a FINDING, never a design.
//
// HOW DunkMode FEEDS IT (every call behind mqVenP1On()): `see()` as each input arrives, with a small snapshot of the mode's
// state; `run()` / `gather()` on the RUN and L2 edges the mode itself reads; the claims (`take`, `buffered`, `slam`, `launch`,
// `refused`, `answered`, `spent`, `echo`) where the mode acts; `frame()` at the top of every update. A press is closed at the end of
// its event (the next input, or the next frame): the strongest claim wins; with no claim, a change in the snapshot means it was
// taken; then the known spent cases; then silent. A RUN held down with nothing to answer it stays open until something does or
// it is let go.
//
// Pure: no Babylon, no clock (the caller passes its times), no DOM except the dev hook at the bottom, which is handed its target.
import type { FelInput } from '../InputBus';

export type LedgerInput =
  | 'A' | 'B' | 'X' | 'Y' | 'L1' | 'R1'
  | 'dpad-up' | 'dpad-down' | 'dpad-left' | 'dpad-right'
  | 'run-down' | 'run-up' | 'gather-down' | 'gather-up';
export type Verdict = 'taken' | 'buffered' | 'refused' | 'spent' | 'silent';
export const VERDICTS: readonly Verdict[] = ['taken', 'buffered', 'refused', 'spent', 'silent'];

export type SnapValue = string | number | boolean | null;
/** What the mode looks like right now. `clip` (the flight clock, s), `turn`, `ai` (the rival's pad is feeding) and `latch` (the
 *  attempt's slam press is made) are read by name; `phase` and every other key are compared before / after a press. */
export interface LedgerSnap {
  phase: string;
  clip: number;
  turn: string;
  ai: boolean;
  latch: boolean;
  [key: string]: SnapValue;
}
/** Keys that move on their own (the clock) or are read by name, never compared. (The latch moves only on the slam's own claims.) */
const NOT_COMPARED: ReadonlySet<string> = new Set(['clip', 'turn', 'ai', 'latch']);

export interface LedgerResolution {
  verdict: 'taken' | 'refused' | 'lapsed';
  zone: string | null;
  words: string | null;
  /** Flight clock the buffered press was scored from (taken), or null. */
  clip: number | null;
}
export interface LedgerEntry {
  /** Press number on this ledger, from 1. */
  seq: number;
  /** The flight the press belongs to: launches so far, plus one on the runway (it is the next flight's). */
  flight: number;
  input: LedgerInput;
  who: 'player' | 'rival';
  /** The input's source tag ('pad' when it has none): 'key', 'space', 'body', 'touch', … */
  src: string;
  phase: string;
  /** Flight clock at the press (s, 3 places), in the air only. */
  clip: number | null;
  /** The caller's ms clock at the press. */
  atMs: number;
  /** The frame interval the press arrived in (ms), for the 30 / 60 / 120 fps reads. */
  frameMs: number;
  verdict: Verdict;
  /** Why, in one token: 'launch', 'slam', 'run', 'state:phase+prop', 'first-press-decides', 'echo:takeoff', 'silent', … */
  reason: string;
  /** The line the mode said (a refusal, or the banner a taken press raised). */
  words: string | null;
  /** The slam's zone (core/DunkSystem slamReadout): 'cue' | 'early' | 'ontime' | 'late'. */
  zone: string | null;
  /** A buffered press's fate. */
  resolution: LedgerResolution | null;
  /** The press that launched: press → launch call (ms). */
  launchMs: number | null;
  /** The press that launched: press → the body 8 cm up off its take-off height (ms), from the frame that saw it. */
  liftMs: number | null;
}
export interface LedgerEvent {
  seq: number;
  flight: number;
  /** launch: a take-off no press owned (the line, a beat, the watchdog). orphan: a claim with no press to hold it. */
  kind: 'launch' | 'orphan';
  detail: string;
  atMs: number;
}
export interface LedgerSummary {
  presses: number;
  byVerdict: Record<Verdict, number>;
  /** 'input@phase' for every silent press, oldest first. */
  silent: string[];
  orphans: number;
  /** Presses not yet closed (the current one, a RUN held with nothing answering it). */
  open: number;
  /** A buffered slam still waiting for its window. */
  waiting: boolean;
  /** Entries dropped off the front of the ring. */
  dropped: number;
  /** The last take-off: press → launch and press → lift (ms), and launch → lift (ms). Null parts were not seen. */
  lastTakeoff: { launchMs: number | null; liftMs: number | null; launchToLiftMs: number | null } | null;
}

/** The ledger keeps the newest presses (a full night is ~150; a probe sweep 200). */
export const LEDGER_CAP = 600;
/** The body counts as off the floor 8 cm over its take-off height: the flagship probe's feet-off line (scripts/probes/_dunk-flagship-probe.mts:539). */
export const LIFT_OFF_M = 0.08;
/** The take-off gate (docs/PLAN-DUNK-FLAGSHIP-10PHASE.md phase 2): press → feet off ≤ 150 ms. MQ-VEN-4 reads it at the 30 fps floor. */
export const PRESS_TO_FEET_OFF_GATE_MS = 150;

const RUNWAY = new Set(['approach', 'charge']);
const AIR = 'cinematic';

/** Which button / d-pad event is a dunk-path press in this phase, or null. Triggers go through run() / gather(). */
export function ledgerInputOf(e: FelInput, phase: string): LedgerInput | null {
  if (e.t === 'button') {
    if (!e.pressed) return null;
    if (e.btn === 'A' || e.btn === 'Y') return e.btn;
    if ((e.btn === 'B' || e.btn === 'X') && (phase === 'charge' || phase === AIR)) return e.btn;
    if ((e.btn === 'L1' || e.btn === 'R1') && phase === AIR) return e.btn;
    return null;
  }
  if (e.t === 'dpad') return e.pressed && phase === AIR ? (`dpad-${e.dir}` as LedgerInput) : null;
  return null;
}

/** The keys whose values differ between two snapshots (the compared keys only), sorted. */
export function snapChanges(before: LedgerSnap, after: LedgerSnap): string[] {
  const out: string[] = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const k of keys) {
    if (NOT_COMPARED.has(k)) continue;
    if (before[k] !== after[k]) out.push(k);
  }
  return out.sort();
}

/** A line made stable for a verdict list: its numbers read '#' (a TOO EARLY's milliseconds move with the frame rate). */
export const stableWords = (w: string): string => w.replace(/\d+(\.\d+)?/g, '#');

// claim strength: the strongest claim on a press is its verdict
const TAKE = 5, BUFFER = 4, REFUSE = 3, ANSWER = 2, SPEND = 1;

interface Open {
  entry: LedgerEntry;
  before: LedgerSnap;
  rank: number;
  verdict: Verdict;
  reason: string;
  words: string | null;
  zone: string | null;
  echo: string | null;
}

export class InputLedger {
  private ring: LedgerEntry[] = [];
  private evs: LedgerEvent[] = [];
  private seq = 0;
  private evSeq = 0;
  private launches = 0;
  private dropped = 0;
  private counts: Record<Verdict, number> = { taken: 0, buffered: 0, refused: 0, spent: 0, silent: 0 };
  private silentList: string[] = [];
  private orphanCount = 0;
  /** The press of the event being handled. */
  private cur: Open | null = null;
  /** A RUN held down that nothing has answered yet. */
  private runOpen: Open | null = null;
  /** The buffered slam press waiting for its window. */
  private waiting: LedgerEntry | null = null;
  private runWas = false;
  private frameMs = 0;
  private lastPhase = '';
  private why: string | null = null;
  private launchFrom: LedgerEntry | null = null;
  private launchAt: number | null = null;
  private liftSeen = false;
  private takeoff: LedgerSummary['lastTakeoff'] = null;
  private lastNow = 0;

  // ── inputs ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  /** An input arrived (call first in onInput). Closes the last event's press; opens one when this is a dunk-path press. */
  see(e: FelInput, snap: LedgerSnap, nowMs: number): void {
    this.close(snap);
    this.lastPhase = snap.phase; this.lastNow = nowMs;
    const input = ledgerInputOf(e, snap.phase);
    if (input) this.cur = this.open(input, 'src' in e && e.src ? e.src : 'pad', snap, nowMs);
  }
  /** The RUN value the mode reads (its own max of hand and body). Opens 'run-down' on the way up from 0 and 'run-up' on the way
   *  back to 0 (on the runway and in the air: the take-off, and a let-go after the line already took off). */
  run(rt: number, snap: LedgerSnap, nowMs: number, src = 'pad'): void {
    const down = rt > 0;
    if (down === this.runWas) return;
    this.runWas = down;
    if (down) { this.cur = this.open('run-down', src, snap, nowMs); return; }
    if (this.runOpen) { const r = this.runOpen; this.runOpen = null; this.finish(r, null, true); }
    if (snap.phase === 'charge' || snap.phase === AIR) this.cur = this.open('run-up', src, snap, nowMs);
  }
  /** L2 changed (the mode's own edge): down anywhere, up on the runway (letting go changes the foot call). */
  gather(down: boolean, snap: LedgerSnap, nowMs: number, src = 'pad'): void {
    if (down) this.cur = this.open('gather-down', src, snap, nowMs);
    else if (RUNWAY.has(snap.phase)) this.cur = this.open('gather-up', src, snap, nowMs);
  }
  /** The top of every update: the last event's press closes against this snapshot; the lift is read. `liftM`: the body's height
   *  over its take-off height (0 on the floor). */
  frame(snap: LedgerSnap, dtSec: number, nowMs: number, liftM = 0): void {
    this.close(snap);
    this.lastPhase = snap.phase; this.lastNow = nowMs;
    this.frameMs = Math.round(dtSec * 1000 * 100) / 100;
    this.why = null;
    if (this.runOpen && this.runOpen.rank > 0) { const r = this.runOpen; this.runOpen = null; this.finish(r, null, true); }
    if (this.launchAt !== null && !this.liftSeen && snap.phase === AIR && liftM >= LIFT_OFF_M) {
      this.liftSeen = true;
      const from = this.launchFrom;
      if (from) from.liftMs = Math.round(nowMs - from.atMs);
      this.takeoff = { launchMs: from?.launchMs ?? null, liftMs: from?.liftMs ?? null, launchToLiftMs: Math.round(nowMs - this.launchAt) };
    }
  }

  // ── claims (where the mode acts) ─────────────────────────────────────────────────────────────────────────────────────────
  /** The press did what it asked (a run started, a call made, a trick fired …). From an update, it is the held RUN's. */
  take(reason: string): void {
    const t = this.cur ?? (this.runOpen && RUNWAY.has(this.lastPhase) ? this.runOpen : null);
    if (t) this.claim(t, TAKE, 'taken', reason); else this.orphan(`take:${reason}`);
  }
  /** The slam press was held for the window (SlamLatch 'held'). */
  buffered(clip: number): void {
    const t = this.cur;
    if (!t) { this.orphan('buffered'); return; }
    this.claim(t, BUFFER, 'buffered', 'slam-held');
    t.entry.clip = round3(clip);
    this.waiting = t.entry;
  }
  /** The slam went off (slamNow): the A of this event, or the buffered press at its window. */
  slam(at: number, zone: string): void {
    const t = this.cur;
    if (t && t.entry.input === 'A') { this.claim(t, TAKE, 'taken', 'slam', null, zone); return; }
    const w = this.waiting;
    if (w) { this.waiting = null; w.resolution = { verdict: 'taken', zone, words: null, clip: round3(at) }; return; }
    this.orphan(`slam:${zone}`);
  }
  /** The flight started (launchDunk, whatever launched it). A press launch takes this event's press; an automatic one is an event. */
  launch(cause: 'press' | 'auto', nowMs: number): void {
    this.launches++;
    this.lapse();
    this.launchAt = nowMs; this.liftSeen = false; this.launchFrom = null; this.takeoff = null;
    const t = this.cur;
    if (cause === 'press' && t) {
      this.claim(t, TAKE, 'taken', 'launch');
      t.entry.flight = this.launches;
      t.entry.launchMs = Math.round(nowMs - t.entry.atMs);
      this.launchFrom = t.entry;
      this.takeoff = { launchMs: t.entry.launchMs, liftMs: null, launchToLiftMs: null };
    } else {
      this.event('launch', `${cause}:${this.why ?? 'auto'}`, nowMs);
    }
    this.why = null;
  }
  /** What is about to launch on its own (the line, a beat ending at the line), for the launch event's detail. */
  autoWhy(why: string): void { this.why = why; }
  /** The mode refused with a line. From an update: the buffered slam's TOO EARLY, or the held RUN's answer on the runway. */
  refused(words: string): void {
    const t = this.cur;
    if (t) { this.claim(t, REFUSE, 'refused', 'refused', words); return; }
    const w = this.waiting;
    if (w && this.lastPhase === AIR) { this.waiting = null; w.resolution = { verdict: 'refused', zone: null, words, clip: null }; return; }
    if (this.runOpen && RUNWAY.has(this.lastPhase)) { this.claim(this.runOpen, REFUSE, 'refused', 'refused', words); return; }
    this.orphan('refused');
  }
  /** A banner went up while this event's press was being handled (weak: any stronger claim wins). */
  answered(words: string): void { if (this.cur) this.claim(this.cur, ANSWER, 'taken', 'answered', words); }
  /** The press is the attempt's press already made, or one cue already armed (it is not silent: the first press decides). */
  spent(reason: string): void { if (this.cur) this.claim(this.cur, SPEND, 'spent', reason); }
  /** The take-off's own A (core/slamPress TakeoffEcho: 'takeoff' | 'late' | 'space'). */
  echo(kind: string): void { if (this.cur) this.cur.echo = kind; }

  /** End of the night (or dispose): everything open is closed; a held RUN nothing answered is silent; a waiting slam lapses. */
  flush(snap?: LedgerSnap): void {
    this.close(snap ?? null);
    if (this.runOpen) { const r = this.runOpen; this.runOpen = null; this.finish(r, null, true); }
    this.lapse();
  }

  // ── reads (tests, probes, window.__FEL_DUNK_LEDGER__ in development) ──────────────────────────────────────────────────────
  entries(): LedgerEntry[] { return this.ring.map((e) => ({ ...e, resolution: e.resolution ? { ...e.resolution } : null })); }
  events(): LedgerEvent[] { return this.evs.map((e) => ({ ...e })); }
  /** One stable line per press, for parity (30 / 60 / 120 fps): who, input, phase, verdict, reason, zone and resolution — no
   *  clock, no milliseconds. */
  verdictList(): string[] {
    return this.ring.map((e) => {
      const why = e.verdict === 'refused' && e.words ? stableWords(e.words) : e.reason;
      const res = e.resolution ? `→${e.resolution.verdict}${e.resolution.zone ? '/' + e.resolution.zone : ''}` : '';
      return `${e.who}:${e.input}@${e.phase}=${e.verdict}(${why})${e.zone ? '/' + e.zone : ''}${res}`;
    });
  }
  summary(): LedgerSummary {
    return {
      presses: this.seq, byVerdict: { ...this.counts }, silent: [...this.silentList], orphans: this.orphanCount,
      open: (this.cur ? 1 : 0) + (this.runOpen ? 1 : 0), waiting: this.waiting !== null, dropped: this.dropped,
      lastTakeoff: this.takeoff ? { ...this.takeoff } : null,
    };
  }
  clear(): void {
    this.ring = []; this.evs = []; this.seq = 0; this.evSeq = 0; this.launches = 0; this.dropped = 0;
    this.counts = { taken: 0, buffered: 0, refused: 0, spent: 0, silent: 0 }; this.silentList = []; this.orphanCount = 0;
    this.cur = null; this.runOpen = null; this.waiting = null; this.launchFrom = null; this.launchAt = null; this.takeoff = null; this.why = null;
  }

  // ── inside ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  private open(input: LedgerInput, src: string, snap: LedgerSnap, nowMs: number): Open {
    if (this.cur) this.close(snap);
    const entry: LedgerEntry = {
      seq: ++this.seq, flight: this.launches + (RUNWAY.has(snap.phase) ? 1 : 0), input,
      who: snap.ai || snap.turn === 'rival' ? 'rival' : 'player', src, phase: snap.phase,
      clip: snap.phase === AIR ? round3(snap.clip) : null, atMs: nowMs, frameMs: this.frameMs,
      verdict: 'silent', reason: 'silent', words: null, zone: null, resolution: null, launchMs: null, liftMs: null,
    };
    return { entry, before: { ...snap }, rank: 0, verdict: 'silent', reason: 'silent', words: null, zone: null, echo: null };
  }
  private claim(t: Open, rank: number, verdict: Verdict, reason: string, words: string | null = null, zone: string | null = null): void {
    if (rank > t.rank) { t.rank = rank; t.verdict = verdict; t.reason = reason; if (zone !== null) t.zone = zone; }
    if (words !== null && t.words === null) t.words = words;
  }
  /** Close this event's press against `after` (null: nothing to compare). */
  private close(after: LedgerSnap | null): void {
    const t = this.cur;
    if (!t) return;
    this.cur = null;
    this.finish(t, after, false);
  }
  /** Decide and record. `final`: a held RUN closes now whatever (it was let go, or the night ended). */
  private finish(t: Open, after: LedgerSnap | null, final: boolean): void {
    const e = t.entry, ph = t.before.phase;
    let v: Verdict, why: string;
    if (t.rank >= REFUSE) { v = t.verdict; why = t.reason; }
    else {
      const diff = after ? snapChanges(t.before, after) : [];
      if (t.rank === ANSWER || diff.length > 0) { v = 'taken'; why = diff.length > 0 ? `state:${diff.join('+')}` : 'answered'; }
      else if (t.rank === SPEND) { v = 'spent'; why = t.reason; }
      else if (t.echo) { v = 'spent'; why = `echo:${t.echo}`; }
      else if (e.input === 'A' && t.before.latch && (ph === AIR || ph === 'resolve')) { v = 'spent'; why = 'first-press-decides'; }
      else if (e.input === 'run-up' && ph === AIR) { v = 'spent'; why = 'letgo-after-launch'; }
      else if (e.input === 'run-down' && ph === AIR) { v = 'spent'; why = 'run-before-the-rise'; }
      else if (ph === 'contestOver') { v = 'spent'; why = 'card-settle'; }
      else if (e.input === 'run-down' && !final) { this.runOpen = t; return; }   // held: it may still be answered
      else { v = 'silent'; why = e.input === 'run-down' ? `silent:run-held` : 'silent'; }
    }
    e.verdict = v; e.reason = why; e.words = t.words; e.zone = t.zone;
    this.record(e);
  }
  private record(e: LedgerEntry): void {
    this.ring.push(e);
    if (this.ring.length > LEDGER_CAP) { this.ring.shift(); this.dropped++; }
    this.counts[e.verdict]++;
    if (e.verdict === 'silent') this.silentList.push(`${e.input}@${e.phase}`);
  }
  /** A buffered press whose flight ended before its window. */
  private lapse(): void {
    const w = this.waiting;
    if (w) { this.waiting = null; w.resolution = { verdict: 'lapsed', zone: null, words: null, clip: null }; }
  }
  private event(kind: LedgerEvent['kind'], detail: string, atMs: number): void {
    this.evs.push({ seq: ++this.evSeq, flight: this.launches, kind, detail, atMs });
    if (this.evs.length > LEDGER_CAP) this.evs.shift();
  }
  private orphan(detail: string): void { this.orphanCount++; this.event('orphan', detail, this.lastNow); }
}

const round3 = (x: number): number => Math.round(x * 1000) / 1000;

/** The development read: `window.__FEL_DUNK_LEDGER__` is the live ledger in a development build, and never anywhere else.
 *  `target` / `env` are passed in (the page's window and process.env.NODE_ENV) so this module stays free of globals. */
export function exposeDunkLedger<T extends InputLedger>(ledger: T, target: unknown, env: string | undefined): T {
  if (env === 'development' && target && typeof target === 'object') (target as { __FEL_DUNK_LEDGER__?: InputLedger }).__FEL_DUNK_LEDGER__ = ledger;
  return ledger;
}
