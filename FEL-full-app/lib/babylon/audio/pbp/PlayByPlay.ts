// THE BOOTH's director — which play-by-play line fits this moment, and never the same line twice inside N possessions
// (lane/hoops-sound, 2026-12-08). The lines are pbpLines.ts; CourtShow (lib/babylon/audio/court) delivers the calls.
//
// What it reads:
//   - the PLAY, from the moments the mode already sends THE MIC ('game.make', 'game.three', 'game.steal', 'game.point', …);
//   - the SCORE, fed each frame (ModeMic.score): a bucket is found from the score itself, so the call knows what it MEANT — the
//     first bucket, a lead change, a tie, a lead past five, a comeback to within two, the end of a drought, a run;
//   - the RUN's shape: 1v1 or 3v3, Side by Side (player one / player two), a Last Form Standing round (FIRST FORM, EVOLVED,
//     FINAL FORM), 3-Point;
//   - the POWERS: `power(ev)` is the typed hook lane/hoops-powers calls for an evolution ready, on, countered, knocked back or
//     spent, and for the game's rule card (PbpPowerEvent).
// What it answers: at most one call per beat, a PLAY call (what happened) or a CONTEXT call (what it means), with its line.
//
// LOW REPETITION. A possession is counted on every change of the ball's story (a bucket, a steal, a block, a miss; events inside
// POSSESSION_DEBOUNCE_SEC are one possession). A line said at possession p is not said again before p + N (hoops.pbpNoRepeatPoss):
// when every line of a pool is inside that window, the booth says nothing (silence beats a repeat). The last lines of earlier runs
// on this device seed the window (`recent`), so a new game does not open with the line that closed the last.
//
// Pure: no DOM, no audio, no clock (every call is handed `now`, seconds).

import { feel } from '../../../feel-panel/feel';
import { PBP_LINES, pbpEventSpec, type PbpSide } from './pbpLines';

// ── the knobs (group "Hoops · sound"; NEW) ───────────────────────────────────────────────────────────────────────────────────
/** 1 = the play-by-play booth calls the 1v1, the 3v3 and 3-Point (its context calls shown as captions until the lines are rendered,
 *  every line heard once it is); 0 = today (the MC alone). Knob `hoops.pbpOn`. SHIPPED ON (flagged). */
export const PBP_ON = 1;
/** No line is said twice inside this many possessions. Knob `hoops.pbpNoRepeatPoss`. */
export const PBP_NO_REPEAT_POSS = 12;
export const pbpOn = (): boolean => feel('hoops.pbpOn', PBP_ON) >= 0.5;
export const pbpNoRepeatPoss = (): number => Math.max(0, Math.round(feel('hoops.pbpNoRepeatPoss', PBP_NO_REPEAT_POSS)));

/** TUNED (new): events closer than this are one possession (a block and its loose ball, a steal and its whistle). */
export const POSSESSION_DEBOUNCE_SEC = 1.2;
/** TUNED (new): a lead crossing these is called once each way ("pulling away"). */
export const EXTEND_AT = [5, 8] as const;
/** TUNED (new): down this many, then back within CUT_WITHIN: "chipping away". */
export const CUT_FROM = 4, CUT_WITHIN = 2;
/** TUNED (new): unanswered buckets called at these counts. */
export const RUN_AT = [3, 5] as const;
/** TUNED (new): our empty trips before a bucket is "the drought is over". */
export const DROUGHT_TRIPS = 3;

export type PbpMode = 'ones' | 'threes' | 'three';
export type CupRound = 'first' | 'evolved' | 'final';
/** THE HOOK for lane/hoops-powers: an evolution's life and the game's rule card. `side` is the player's side ('us') or the other. */
export type PbpPowerEvent =
  | { kind: 'evo.ready' | 'evo.on' | 'evo.counter' | 'evo.knocked' | 'evo.end'; side: 'us' | 'them'; power?: string }
  | { kind: 'rule.card'; card?: string };

export interface PbpCall {
  /** The event the line answers ('lead', 'make.three', 'final.win.comeback'). */
  event: string;
  side: PbpSide;
  lineId: string;
  text: string;
  /** A context call (shown as a caption while unrendered); false: a play call (heard only once rendered). */
  context: boolean;
  /** 1 an ordinary call, 2 a big one, 3 the result. */
  priority: number;
}

export interface PlayByPlayOpts {
  mode: PbpMode;
  /** Side by Side: two people on one screen ('us' is player one, 'them' player two). */
  sbs?: boolean;
  /** A Last Form Standing game's round. */
  cup?: CupRound | null;
  noRepeatPoss?: number;
  rnd?: () => number;
  /** Line ids said in earlier runs on this device, oldest first. */
  recent?: readonly string[];
}

/** The play a mic moment names (the side it is about), or null. */
export function playOf(moment: string): { event: string; side: 'us' | 'them' } | null {
  switch (moment) {
    case 'game.make': return { event: 'make.jumper', side: 'us' };
    case 'game.three': return { event: 'make.three', side: 'us' };
    case 'game.layup': return { event: 'make.layup', side: 'us' };
    case 'game.dunk': return { event: 'make.dunk', side: 'us' };
    case 'game.poster': return { event: 'make.poster', side: 'us' };
    case 'game.andone': return { event: 'make.andone', side: 'us' };
    case 'game.assist': return { event: 'make.assist', side: 'us' };
    case 'game.alleyoop': return { event: 'make.alleyoop', side: 'us' };
    case 'game.rival.make': return { event: 'make', side: 'them' };
    case 'game.rival.dunk': return { event: 'make.dunk', side: 'them' };
    case 'game.steal': return { event: 'steal', side: 'us' };
    case 'game.stolen': return { event: 'steal', side: 'them' };
    case 'game.block': return { event: 'block', side: 'us' };
    case 'game.blocked': return { event: 'block', side: 'them' };
    case 'game.ankles': return { event: 'ankles', side: 'us' };
    case 'game.bite': return { event: 'bite', side: 'us' };
    case 'game.airball': return { event: 'airball', side: 'us' };
    case 'game.foul': return { event: 'foul', side: 'us' };
    default: return null;
  }
}
/** Moments that end one of OUR possessions without a bucket (the drought count) and moments that turn the ball over. */
const OUR_EMPTY = new Set(['game.miss', 'game.airball', 'game.blocked', 'game.stolen']);
const POSSESSION_MOMENTS = new Set(['game.miss', 'game.airball', 'game.blocked', 'game.block', 'game.stolen', 'game.steal']);

export class PlayByPlay {
  private readonly o: PlayByPlayOpts;
  private readonly rnd: () => number;
  private readonly n: number;
  private poss = 0;
  private lastPossAt = -Infinity;
  private readonly usedAt = new Map<string, number>();
  private readonly said: string[] = [];
  private us = 0; private them = 0; private fed = false;
  private minLead = 0; private maxLead = 0;
  private runSide: 'us' | 'them' | null = null; private runN = 0;
  private dry = 0;
  private extendCalled = { us: 0, them: 0 };
  private wasDown = { us: 0, them: 0 };
  private tipped = false;
  private finished = false;

  constructor(o: PlayByPlayOpts) {
    this.o = o;
    this.n = o.noRepeatPoss ?? pbpNoRepeatPoss();
    let a = 20261208 >>> 0;
    this.rnd = o.rnd ?? (() => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
    // earlier runs: the newest line sits at possession 0, older ones further back (about four lines a possession)
    const recent = o.recent ?? [];
    recent.forEach((id, i) => this.usedAt.set(id, -Math.floor((recent.length - 1 - i) / 4)));
  }

  /** Possessions counted so far. */
  get possessions(): number { return this.poss; }
  /** The lines said in this run, oldest first (for the device memory and the repetition table). */
  get history(): readonly string[] { return this.said; }

  /** The open: the run's own call (a bracket round's when it is one). Once. */
  tip(): PbpCall | null {
    if (this.tipped) return null;
    this.tipped = true;
    if (this.o.mode === 'three') return null;
    if (this.o.cup) return this.call(`cup.${this.o.cup}`, 'any', 2);
    if (this.o.sbs) return this.call('tip.sbs', 'any', 2);
    return this.call(this.o.mode === 'ones' ? 'tip.ones' : 'tip.threes', 'any', 2);
  }

  /** A moment the mode sent THE MIC. Returns the play call (or a context call for the moments that ARE context). */
  hear(moment: string, tags: readonly string[] | undefined, now: number): PbpCall | null {
    if (this.finished && !moment.startsWith('three.')) return null;
    if (POSSESSION_MOMENTS.has(moment)) this.possession(now);
    if (OUR_EMPTY.has(moment)) this.dry++;
    switch (moment) {
      case 'game.point': {
        const side = tags?.includes('side:them') ? 'them' : 'us';
        return this.call('point', this.sideFor(side), 2);
      }
      case 'game.clock': return Math.abs(this.us - this.them) <= 3 ? this.call('clutch', 'any', 2) : this.call('clock', 'any', 1);
      case 'momentum.warming': return this.o.sbs ? null : this.call('streak.warming', 'us', 1);
      case 'momentum.hot': return this.o.sbs ? null : this.call('streak.hot', 'us', 1);
      case 'momentum.fire': return this.o.sbs ? null : this.call('streak.fire', 'us', 2);
      case 'momentum.cold': return this.o.sbs ? null : this.call('streak.cold', 'us', 1);
      case 'three.go': return this.call('three.go', 'any', 1);
      case 'three.streak': case 'three.fire': return this.call('three.streak', 'any', 1);
      case 'three.make.money': return this.call('three.money', 'any', 1);
      case 'three.lastrack': return this.call('three.lastrack', 'any', 1);
      case 'three.final': return this.call('three.final', 'any', 2);
      case 'three.clinch': return this.call('three.clinch', 'any', 2);
      case 'three.champion': return this.call('three.champion', 'any', 3);
      case 'three.out': return this.call('three.out', 'any', 3);
    }
    const p = playOf(moment);
    if (!p || this.o.sbs) return null;   // Side by Side: the plays are the MC's (its lines are side-neutral); the booth calls the context
    const side: PbpSide = p.event === 'foul' ? 'any' : p.side;
    return this.call(p.event, side, p.event === 'make.poster' || p.event === 'ankles' ? 2 : 1, false);
  }

  /** The score, every frame. A change is a bucket: the call says what it meant (or nothing, when it meant nothing new). */
  score(us: number, them: number, now: number, target = 0): PbpCall | null {
    if (!this.fed) { this.fed = true; this.us = us; this.them = them; return null; }
    if (us === this.us && them === this.them) return null;
    if (us < this.us || them < this.them) { this.us = us; this.them = them; return null; }   // a reset (a new game on the same mic)
    const pu = this.us, pt = this.them;
    const side: 'us' | 'them' = us - pu >= them - pt ? 'us' : 'them';
    this.us = us; this.them = them;
    this.possession(now);
    const lead = us - them, prevLead = pu - pt;
    this.minLead = Math.min(this.minLead, lead); this.maxLead = Math.max(this.maxLead, lead);
    if (this.runSide === side) this.runN++; else { this.runSide = side; this.runN = 1; }
    const dryBefore = side === 'us' ? this.dry : 0;
    if (side === 'us') this.dry = 0;
    const mine = side === 'us' ? lead : -lead, minePrev = side === 'us' ? prevLead : -prevLead;
    this.wasDown[side] = Math.max(this.wasDown[side], -minePrev);
    if (this.finished || (target > 0 && Math.max(us, them) >= target)) return null;   // the winning bucket: the result says it
    const s = this.sideFor(side);
    // what the bucket meant, the most important first
    if (pu + pt === 0) return this.call('first', s, 1);
    if (minePrev <= 0 && mine > 0) return this.call('lead', s, 2);
    if (mine === 0) return this.call('tie', this.o.sbs ? 'any' : s, 2);
    if (this.wasDown[side] >= CUT_FROM && mine < 0 && -mine <= CUT_WITHIN) { this.wasDown[side] = 0; return this.o.sbs ? null : this.call('cut', s, 1); }
    if (side === 'us' && dryBefore >= DROUGHT_TRIPS && !this.o.sbs) return this.call('drought', 'us', 1);
    if ((RUN_AT as readonly number[]).includes(this.runN)) return this.call('run', s, 2);
    const ext = EXTEND_AT.filter((x) => mine >= x && minePrev < x).length;
    if (ext && this.extendCalled[side] < EXTEND_AT.length && !this.o.sbs) { this.extendCalled[side]++; return this.call('extend', s, 1); }
    return null;
  }

  /** The result (before the end card). `result` from the player's side; in Side by Side 'win' is player one's. */
  final(result: 'win' | 'loss' | 'draw'): PbpCall | null {
    if (this.finished) return null;
    this.finished = true;
    const lead = this.us - this.them;
    if (this.o.cup) {
      // a bracket game's result is the bracket's: the title, the next round, or out
      if (result === 'win') return this.call(this.o.cup === 'final' ? 'cup.champion' : 'cup.advance', 'any', 3);
      if (result === 'loss') return this.call('cup.out', 'any', 3);
    }
    if (this.o.sbs) return result === 'draw' ? this.call('final.draw', 'any', 3) : this.call('final', result === 'win' ? 'p1' : 'p2', 3);
    if (result === 'draw') return this.call('final.draw', 'any', 3);
    if (result === 'loss') return this.first([['final.loss.close', Math.abs(lead) <= 2], ['final.loss', true]]);
    return this.first([
      ['final.win.comeback', this.minLead <= -5],
      ['final.win.blowout', lead >= 8],
      ['final.win.wire', this.minLead >= 0 && this.maxLead > 0],
      ['final.win.close', Math.abs(lead) <= 2],
      ['final.win', true],
    ]);
  }

  /** THE HOOK for lane/hoops-powers: an evolution's moment, or the rule card. */
  power(ev: PbpPowerEvent, now: number): PbpCall | null {
    void now;
    if (this.finished) return null;
    if (ev.kind === 'rule.card') return this.call('rule.card', 'any', 1);
    if (this.o.sbs) return null;   // the lines say "you" and "they"
    return this.call(ev.kind, ev.side, ev.kind === 'evo.on' || ev.kind === 'evo.knocked' ? 2 : 1);
  }

  // ── internals ─────────────────────────────────────────────────────────────────────────────────────────────────────
  private sideFor(side: 'us' | 'them'): PbpSide { return this.o.sbs ? (side === 'us' ? 'p1' : 'p2') : side; }
  private possession(now: number): void {
    if (now - this.lastPossAt >= POSSESSION_DEBOUNCE_SEC) this.poss++;
    this.lastPossAt = now;
  }
  private first(list: [string, boolean][]): PbpCall | null {
    for (const [ev, ok] of list) if (ok) { const c = this.call(ev, 'any', 3); if (c) return c; }
    return null;
  }
  /** A line for `event` from the side's pool (then `any`), none said inside the window; null when every one was. */
  private call(event: string, side: PbpSide, priority: number, context = true): PbpCall | null {
    const spec = pbpEventSpec(event);
    const keys = side === 'any' ? [`${event}.any`] : [`${event}.${side}`, `${event}.any`];
    const pool: { id: string; text: string }[] = [];
    for (const k of keys) (PBP_LINES[k] ?? []).forEach((text, i) => pool.push({ id: `${k}.${String(i + 1).padStart(2, '0')}`, text }));
    if (!pool.length) return null;
    const fresh = pool.filter((l) => { const at = this.usedAt.get(l.id); return at === undefined || this.poss - at >= this.n; });
    if (!fresh.length) return null;
    const never = fresh.filter((l) => !this.usedAt.has(l.id));
    const from = never.length ? never : fresh;
    const pick = from[Math.min(from.length - 1, Math.floor(this.rnd() * from.length))];
    this.usedAt.set(pick.id, this.poss);
    this.said.push(pick.id);
    return { event, side, lineId: pick.id, text: pick.text, context: spec?.context ?? context, priority };
  }
}
