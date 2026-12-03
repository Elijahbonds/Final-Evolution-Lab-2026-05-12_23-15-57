// MQ-VEN P1 — the input ledger (VENICE-DUNK-10-PHASE.md §3 P1): MQ-VEN-2, MQ-VEN-3, MQ-VEN-4 (the pure parts), and the verdict rules.
// The rig halves (the 200-press sweep on the running mode, the fps sweep on the probes, the 30 fps phone take-off) are the lane
// report's: here the ledger is driven the way DunkMode's hooks drive it.
import { describe, expect, it } from 'vitest';
import type { FelInput } from '../InputBus';
import {
  InputLedger, LEDGER_CAP, LIFT_OFF_M, PRESS_TO_FEET_OFF_GATE_MS, VERDICTS, exposeDunkLedger, ledgerInputOf, snapChanges, stableWords,
  type LedgerSnap,
} from './inputLedger';
import { slamReadout } from '../DunkSystem';

const snap = (phase: string, extra: Partial<LedgerSnap> = {}): LedgerSnap =>
  ({ phase, clip: 0, turn: 'player', ai: false, latch: false, prop: 'none', armed: null, tricks: 0, ...extra }) as LedgerSnap;
const A: FelInput = { t: 'button', btn: 'A', pressed: true };
const btn = (b: 'A' | 'B' | 'X' | 'Y' | 'L1' | 'R1', pressed = true, src?: 'key' | 'space' | 'body'): FelInput => ({ t: 'button', btn: b, pressed, ...(src ? { src } : {}) });
const dpad = (dir: 'up' | 'down' | 'left' | 'right'): FelInput => ({ t: 'dpad', dir, pressed: true });

describe('MQ-VEN P1 ledger: what counts as a dunk-path press', () => {
  it('A and Y anywhere; B and X on the run and in the air; L1 / R1 and the d-pad in the air; releases never', () => {
    expect(ledgerInputOf(A, 'approach')).toBe('A');
    expect(ledgerInputOf(btn('Y'), 'judging')).toBe('Y');
    expect(ledgerInputOf(btn('B'), 'approach')).toBeNull();   // the style picker, not the dunk path
    expect(ledgerInputOf(btn('B'), 'charge')).toBe('B');
    expect(ledgerInputOf(btn('X'), 'cinematic')).toBe('X');
    expect(ledgerInputOf(btn('L1'), 'charge')).toBeNull();
    expect(ledgerInputOf(btn('R1'), 'cinematic')).toBe('R1');
    expect(ledgerInputOf(dpad('left'), 'cinematic')).toBe('dpad-left');
    expect(ledgerInputOf(dpad('left'), 'approach')).toBeNull();   // the prop picker
    expect(ledgerInputOf(btn('A', false), 'cinematic')).toBeNull();
    expect(ledgerInputOf({ t: 'trigger', side: 'R', value: 1 }, 'charge')).toBeNull();   // RUN goes through run()
  });
  it('snapshot changes skip the clock and the read-by-name keys; the phase is compared', () => {
    expect(snapChanges(snap('charge', { clip: 0.1 }), snap('charge', { clip: 0.5, latch: true, ai: true }))).toEqual([]);
    expect(snapChanges(snap('charge'), snap('cinematic'))).toEqual(['phase']);
    expect(snapChanges(snap('charge'), snap('charge', { prop: 'chair', tricks: 1 }))).toEqual(['prop', 'tricks']);
    expect(stableWords('TOO EARLY — 123 ms BEFORE THE WINDOW')).toBe('TOO EARLY — # ms BEFORE THE WINDOW');
  });
});

describe('MQ-VEN P1 ledger: one verdict per press', () => {
  it('taken: a launch on A, a run on RUN, a state change; the launch carries its press → launch time', () => {
    const l = new InputLedger();
    l.frame(snap('approach'), 1 / 60, 0);
    l.see({ t: 'trigger', side: 'R', value: 1 }, snap('approach'), 10);
    l.run(1, snap('approach'), 10); l.take('run');
    l.frame(snap('charge'), 1 / 60, 16);
    l.see(A, snap('charge'), 500); l.launch('press', 502);
    l.frame(snap('cinematic'), 1 / 60, 516);
    l.see(btn('B'), snap('cinematic', { clip: 0.4 }), 900);
    l.frame(snap('cinematic', { clip: 0.42, armed: 'windmill' }), 1 / 60, 916);
    const e = l.entries();
    expect(e.map((x) => [x.input, x.verdict, x.reason])).toEqual([
      ['run-down', 'taken', 'run'], ['A', 'taken', 'launch'], ['B', 'taken', 'state:armed'],
    ]);
    expect(e[1].launchMs).toBe(2);
    expect(e[1].flight).toBe(1);
    expect(e[2].clip).toBe(0.4);
  });
  it('buffered: the early slam waits, then takes its zone at the window; a second A is spent (the first press decides)', () => {
    const l = new InputLedger();
    l.frame(snap('cinematic'), 1 / 60, 0);
    l.see(A, snap('cinematic', { clip: 0.9 }), 100); l.buffered(0.9);
    l.frame(snap('cinematic', { clip: 0.92, latch: true }), 1 / 60, 116);
    l.see(A, snap('cinematic', { clip: 0.95, latch: true }), 150);
    l.frame(snap('cinematic', { clip: 0.97, latch: true }), 1 / 60, 166);
    l.slam(0.9, 'cue');   // the window opened (update): the held press fires
    const e = l.entries();
    expect(e[0]).toMatchObject({ verdict: 'buffered', reason: 'slam-held', resolution: { verdict: 'taken', zone: 'cue', clip: 0.9 } });
    expect(e[1]).toMatchObject({ verdict: 'spent', reason: 'first-press-decides' });
  });
  it('a buffered press too early even for the buffer is refused at the window with its words; one the flight outlives lapses', () => {
    const l = new InputLedger();
    l.frame(snap('cinematic'), 1 / 60, 0);
    l.see(A, snap('cinematic', { clip: 0.3 }), 10); l.buffered(0.3);
    l.frame(snap('cinematic', { clip: 0.32, latch: true }), 1 / 60, 16);
    l.refused('TOO EARLY — 420 ms BEFORE THE WINDOW');
    expect(l.entries()[0].resolution).toMatchObject({ verdict: 'refused', words: 'TOO EARLY — 420 ms BEFORE THE WINDOW' });
    l.see(A, snap('cinematic', { clip: 0.5 }), 400); l.buffered(0.5);
    l.frame(snap('cinematic', { clip: 0.52, latch: true }), 1 / 60, 416);
    l.launch('auto', 2000);   // the next flight: nothing ever opened that window
    expect(l.entries()[1].resolution).toMatchObject({ verdict: 'lapsed' });
  });
  it('refused keeps the words and beats a banner; a banner alone is taken', () => {
    const l = new InputLedger();
    l.see(btn('Y'), snap('judging'), 0); l.refused('THE JUDGES ARE SCORING'); l.answered('THE JUDGES ARE SCORING');
    l.see(btn('B'), snap('cinematic'), 10); l.answered('BACKBOARD SWING');
    l.flush(snap('cinematic'));
    expect(l.entries().map((x) => [x.verdict, x.reason, x.words])).toEqual([
      ['refused', 'refused', 'THE JUDGES ARE SCORING'], ['taken', 'answered', 'BACKBOARD SWING'],
    ]);
  });
  it('spent: the take-off echo, one cue armed, the let-go after the line took off, the card still settling', () => {
    const l = new InputLedger(), air = snap('cinematic', { armed: 'spin360' });
    l.see(btn('A', true, 'space'), air, 0); l.echo('space');
    l.see(btn('B'), air, 10); l.spent('one-cue-armed');
    l.frame(air, 1 / 60, 15);
    l.see({ t: 'trigger', side: 'R', value: 1 }, snap('charge'), 20); l.run(1, snap('charge'), 20);
    l.frame(snap('charge'), 1 / 60, 30);   // nothing answered the RUN: it stays open
    l.see({ t: 'trigger', side: 'R', value: 0 }, snap('cinematic'), 40); l.run(0, snap('cinematic'), 40);
    l.frame(snap('cinematic'), 1 / 60, 45);
    l.see(A, snap('contestOver'), 50);
    l.flush(snap('contestOver'));
    expect(l.entries().map((x) => `${x.input}:${x.verdict}:${x.reason}`)).toEqual([
      'A:spent:echo:space', 'B:spent:one-cue-armed', 'run-down:silent:silent:run-held', 'run-up:spent:letgo-after-launch', 'A:spent:card-settle',
    ]);
  });
  it('silent is named, never dropped: a bare trick button before the rise, a Y the J cannot take', () => {
    const l = new InputLedger();
    l.see(btn('X'), snap('cinematic', { clip: 0.05 }), 0);
    l.frame(snap('cinematic', { clip: 0.07 }), 1 / 60, 5);
    l.see(btn('Y'), snap('charge'), 10);
    l.flush(snap('charge'));
    const s = l.summary();
    expect(s.byVerdict.silent).toBe(2);
    expect(s.silent).toEqual(['X@cinematic', 'Y@charge']);
  });
  it('a press that moves the phase is taken (the snapshot is read at the end of its own event)', () => {
    const l = new InputLedger();
    l.see(A, snap('judging'), 0);
    l.frame(snap('approach'), 1 / 60, 16);   // RUN IT BACK: the runway is back
    expect(l.entries()[0]).toMatchObject({ verdict: 'taken', reason: 'state:phase' });
  });
  it('a RUN held through the wait stays open until the runway answers it (from the update), and only then is written', () => {
    const l = new InputLedger();
    l.frame(snap('judging'), 1 / 60, 0);
    l.see({ t: 'trigger', side: 'R', value: 0.3 }, snap('judging'), 5); l.run(0.3, snap('judging'), 5);
    l.frame(snap('judging'), 1 / 60, 16);
    expect(l.entries()).toHaveLength(0);
    expect(l.summary().open).toBe(1);
    l.frame(snap('approach'), 1 / 60, 3000); l.take('run');   // update: the held RUN starts the run
    l.frame(snap('charge'), 1 / 60, 3016);
    expect(l.entries().map((x) => [x.input, x.phase, x.verdict, x.reason])).toEqual([['run-down', 'judging', 'taken', 'run']]);
    expect(l.summary().open).toBe(0);
  });
  it('the rival\'s pad is ledgered as the rival\'s', () => {
    const l = new InputLedger();
    l.see(A, snap('charge', { ai: true, turn: 'rival' }), 0); l.launch('press', 1);
    l.flush(snap('cinematic', { ai: true, turn: 'rival' }));
    expect(l.entries()[0].who).toBe('rival');
  });
  it('a claim with no press to hold it is an orphan event, never a press', () => {
    const l = new InputLedger();
    l.frame(snap('resolve'), 1 / 60, 0);
    l.take('run'); l.refused('WAIT'); l.slam(1.1, 'ontime');
    expect(l.entries()).toHaveLength(0);
    expect(l.summary().orphans).toBe(3);
    expect(l.events().every((e) => e.kind === 'orphan')).toBe(true);
  });
  it('the ring keeps the newest LEDGER_CAP presses and counts the rest', () => {
    const l = new InputLedger();
    for (let i = 0; i < LEDGER_CAP + 5; i++) l.see(btn('Y'), snap('approach'), i);
    l.flush(snap('approach'));
    expect(l.entries()).toHaveLength(LEDGER_CAP);
    expect(l.summary().dropped).toBe(5);
    expect(l.summary().presses).toBe(LEDGER_CAP + 5);
  });
  it('the development read: window.__FEL_DUNK_LEDGER__ in development only', () => {
    const w: Record<string, unknown> = {}, p: Record<string, unknown> = {};
    const l = exposeDunkLedger(new InputLedger(), w, 'development');
    expect(w.__FEL_DUNK_LEDGER__).toBe(l);
    exposeDunkLedger(new InputLedger(), p, 'production');
    expect('__FEL_DUNK_LEDGER__' in p).toBe(false);
    expect(() => exposeDunkLedger(new InputLedger(), null, 'development')).not.toThrow();
  });
});

// ── a seeded driver (mulberry32) ─────────────────────────────────────────────────────────────────────────────────────────────
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const PHASES = ['approach', 'charge', 'cinematic', 'resolve', 'judging', 'rivalTurn', 'fieldCut', 'contestOver'] as const;

describe('MQ-VEN-2: a scripted 200-press sweep across every phase of an attempt — each press exactly one verdict, 0 unrecorded', () => {
  it('200 dunk-path presses (buttons, the d-pad, RUN down / up, L2) with every kind of answer, and none', () => {
    const r = rng(20261202), l = new InputLedger();
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
    let pressed = 0, now = 0, runDown = false, latch = false, tricks = 0;
    l.frame(snap('approach'), 1 / 60, now);
    while (pressed < 200) {
      const phase = pick(PHASES);
      const s = snap(phase, { clip: phase === 'cinematic' ? r() * 1.4 : 0, latch, tricks });
      now += 16 + Math.floor(r() * 40);
      const kind = r();
      if (kind < 0.18) {   // RUN, the mode's own edge
        runDown = !runDown;
        l.see({ t: 'trigger', side: 'R', value: runDown ? 1 : 0 }, s, now);
        const opens = runDown || phase === 'charge' || phase === 'cinematic';
        l.run(runDown ? 1 : 0, s, now);
        if (opens) pressed++;
      } else if (kind < 0.26) {   // L2
        const down = r() < 0.6;
        l.see({ t: 'trigger', side: 'L', value: down ? 1 : 0 }, s, now);
        l.gather(down, s, now);
        if (down || phase === 'approach' || phase === 'charge') pressed++;
      } else {
        const e: FelInput = r() < 0.2 ? dpad(pick(['up', 'down', 'left', 'right'] as const)) : btn(pick(['A', 'B', 'X', 'Y', 'L1', 'R1'] as const));
        if (!ledgerInputOf(e, phase)) { l.see(e, s, now); continue; }   // not a dunk-path press here: no line
        l.see(e, s, now); pressed++;
      }
      // the mode's answer: one of every kind, or nothing at all
      const a = r();
      if (a < 0.15) l.take('trick');
      else if (a < 0.25 && phase === 'cinematic') { l.buffered(s.clip); latch = true; }
      else if (a < 0.35) l.refused('NOT NOW');
      else if (a < 0.45) l.answered('A LINE');
      else if (a < 0.5) l.spent('one-cue-armed');
      else if (a < 0.55) l.launch(r() < 0.5 ? 'press' : 'auto', now);
      else if (a < 0.6) l.slam(s.clip, pick(['cue', 'early', 'ontime', 'late']));
      else if (a < 0.7) tricks++;   // the snapshot moves
      if (r() < 0.6) l.frame(snap(phase, { latch, tricks }), 1 / 60, now + 1);
      if (r() < 0.05) latch = false;
    }
    if (runDown) { l.see({ t: 'trigger', side: 'R', value: 0 }, snap('approach'), now + 1); l.run(0, snap('approach'), now + 1); }
    l.flush(snap('approach'));
    const e = l.entries(), s = l.summary();
    expect(pressed).toBe(200);
    expect(e).toHaveLength(200);                                   // every press written …
    expect(new Set(e.map((x) => x.seq)).size).toBe(200);           // … once
    expect(s.open).toBe(0);                                        // 0 unrecorded
    for (const x of e) expect(VERDICTS, `${x.seq} ${x.input}`).toContain(x.verdict);
    expect(Object.values(s.byVerdict).reduce((a, b) => a + b, 0)).toBe(200);
    for (const v of VERDICTS) expect(s.byVerdict[v], v).toBeGreaterThan(0);   // the sweep met every verdict
    for (const x of e) if (x.verdict === 'refused') expect(x.words).toBeTruthy();   // a refusal always has its words
  });
});

// ── MQ-VEN-3: the same scripted input at 30, 60 and 120 fps ─────────────────────────────────────────────────────────────────
// A small model of the attempt with the hooks where DunkMode has them: RUN down on the runway starts the run; A on the run takes
// off; in the air a bare B before the rise is silent, the d-pad feeds the recognizer, B under it arms, an A before the window is
// held and fires at the window (scored by slamReadout from where the finger was), a second A is spent; A on the judges is refused.
// The window: centre EXTEND, half-width HALF; the reach of the buffer: REACH.
const EXTEND = 1.2, HALF = 0.14, REACH = 0.5, RISE = 0.2, AIR_SEC = 1.6;
type Ev = { t: number; e: FelInput };
function playScript(fps: number, script: Ev[]): { list: string[]; zones: string[] } {
  const l = new InputLedger(), dt = 1 / fps, zones: string[] = [];
  let phase = 'approach', clip = 0, latch = false, held: number | null = null, armed: string | null = null, tricks = 0, dir = false, open = false;
  let k = 0, rt = 0;
  const s = () => snap(phase, { clip, latch, armed, tricks });
  const frames = Math.round(script[script.length - 1].t * fps) + fps * 3;
  for (let f = 0; f <= frames; f++) {
    const now = f * dt * 1000;
    // inputs are handled before the frame's update, at the clock the last update left
    while (k < script.length && script[k].t <= f * dt + 1e-9) {
      const { e } = script[k++];
      l.see(e, s(), now);
      if (e.t === 'trigger' && e.side === 'R') {
        rt = e.value; l.run(rt, s(), now);
        if (phase === 'approach' && rt > 0.02) { l.take('run'); phase = 'charge'; }
      } else if (e.t === 'dpad' && phase === 'cinematic') { dir = true; l.take('trick-direction'); }
      else if (e.t === 'button' && e.btn === 'A') {
        if (phase === 'charge') { phase = 'cinematic'; clip = 0; latch = false; held = null; armed = null; tricks = 0; dir = false; open = false; l.launch('press', now); }
        else if (phase === 'cinematic' && !open) { if (latch) { /* the first press decides */ } else { latch = true; held = clip; l.buffered(clip); } }
        else if (phase === 'cinematic' && open) { if (!latch) { latch = true; const z = slamReadout(clip, EXTEND, 1, HALF).zone; zones.push(z); l.slam(clip, z); phase = 'resolve'; } }
        else if (phase === 'judging' || phase === 'resolve') l.refused('THE JUDGES ARE SCORING');
      } else if (e.t === 'button' && e.btn === 'B' && phase === 'cinematic') {
        if (clip < RISE && !dir) { /* nothing, and it says nothing */ }
        else if (dir && !armed) { armed = 'windmill'; dir = false; }
      }
    }
    l.frame(s(), dt, now, phase === 'cinematic' ? Math.max(0, Math.sin((clip / AIR_SEC) * Math.PI) * 1.2 - 0.02) : 0);
    // the update
    if (phase === 'cinematic') {
      clip += dt;
      if (!open && clip >= EXTEND - HALF - 1e-9) {
        open = true;
        if (held !== null) {
          const openAt = EXTEND - HALF;
          if (openAt - held <= REACH + 1e-6) { const z = slamReadout(held, EXTEND, 1, HALF).zone; zones.push(z); l.slam(held, z); phase = 'resolve'; }
          else l.refused(`TOO EARLY — ${Math.round((openAt - held) * 1000)} ms BEFORE THE WINDOW`);
          held = null;
        }
      }
      if (clip >= AIR_SEC && phase === 'cinematic') phase = 'resolve';
    } else if (phase === 'resolve') phase = 'judging';
  }
  l.flush(s());
  return { list: l.verdictList(), zones };
}
// times on the 1/30 s grid: every press lands on a frame at 30, 60 and 120 fps alike
const g = (n: number): number => n / 30;
const SCRIPT: Ev[] = [
  // attempt 1: run, jump on A, a bare B before the rise (silent), the d-pad + B (armed), an early A (held → fires at the window), a second A (spent)
  { t: g(3), e: { t: 'trigger', side: 'R', value: 1 } }, { t: g(40), e: A }, { t: g(42), e: btn('B') }, { t: g(50), e: dpad('left') },
  { t: g(51), e: btn('B') }, { t: g(60), e: A }, { t: g(62), e: A },
  // the judges: A refused; RUN let go
  { t: g(100), e: A }, { t: g(104), e: { t: 'trigger', side: 'R', value: 0 } },
];
describe('MQ-VEN-3: fps parity — identical verdict lists and identical slam zones at 30, 60 and 120 fps', () => {
  it('the scripted attempt reads the same at every frame rate', () => {
    const r30 = playScript(30, SCRIPT), r60 = playScript(60, SCRIPT), r120 = playScript(120, SCRIPT);
    expect(r30.list.length).toBeGreaterThanOrEqual(8);
    expect(r60.list).toEqual(r30.list);
    expect(r120.list).toEqual(r30.list);
    expect(r60.zones).toEqual(r30.zones);
    expect(r120.zones).toEqual(r30.zones);
    expect(r30.list.some((x) => x.includes('=silent('))).toBe(true);
    expect(r30.list.some((x) => x.includes('=buffered(slam-held)') && x.includes('→taken/'))).toBe(true);
    expect(r30.list.some((x) => x.includes('=spent(first-press-decides)'))).toBe(true);
    expect(r30.list.some((x) => x.includes('=refused(THE JUDGES ARE SCORING)'))).toBe(true);
  });
  it('a press too early for the buffer reads the same TOO EARLY at every frame rate (its milliseconds are not in the list)', () => {
    const early: Ev[] = [{ t: g(3), e: { t: 'trigger', side: 'R', value: 1 } }, { t: g(40), e: A }, { t: g(46), e: A }, { t: g(110), e: { t: 'trigger', side: 'R', value: 0 } }];
    const lists = [30, 60, 120].map((f) => playScript(f, early).list);
    expect(lists[1]).toEqual(lists[0]);
    expect(lists[2]).toEqual(lists[0]);
    expect(lists[0].some((x) => x.includes('→refused'))).toBe(true);
  });
});

describe('MQ-VEN-4 (pure part): the ledger reads press → lift-off for the take-off gate', () => {
  it('stamps press → launch and press → lift on the press that took off, at the frame the body is LIFT_OFF_M up', () => {
    expect(PRESS_TO_FEET_OFF_GATE_MS).toBe(150);
    expect(LIFT_OFF_M).toBe(0.08);
    const l = new InputLedger(), dt = 1 / 30;
    l.frame(snap('charge'), dt, 0);
    l.see(A, snap('charge'), 10); l.launch('press', 12);
    // the 30 fps floor: the body rises 3 cm a frame from the launch
    for (let f = 1; f <= 6; f++) l.frame(snap('cinematic'), dt, 10 + f * 33.3, f * 0.03);
    const e = l.entries()[0];
    expect(e.launchMs).toBe(2);
    expect(e.liftMs).toBe(100);   // the third frame (0.09 m) is the first at 8 cm: 3 × 33.3 ms
    expect(l.summary().lastTakeoff).toEqual({ launchMs: 2, liftMs: 100, launchToLiftMs: 98 });
  });
  it('an automatic take-off has no press: the launch is an event, and the lift is timed from the launch', () => {
    const l = new InputLedger();
    l.autoWhy('gather-line'); l.launch('auto', 1000);
    l.frame(snap('cinematic'), 1 / 60, 1050, 0.1);
    expect(l.events()).toMatchObject([{ kind: 'launch', detail: 'auto:gather-line', flight: 1 }]);
    expect(l.summary().lastTakeoff).toEqual({ launchMs: null, liftMs: null, launchToLiftMs: 50 });
  });
});
