// NEX-07 / finish-p10: THE SCRIPTED BOT that plays a Studio-made mode to its end (docs/NEXUS-ROADMAP.md §2.7: "a scripted bot
// can play [the draft] to the end"). Headless and deterministic: it drives the same interpreter a player would
// (modeInterpreter.ts) through its one button and its reticle, on a fixed 1/60 s tick, and decides only from the run's own
// snapshot and the pure helpers (where a target will be when the ball arrives, when the meter will read the power it wants).
//
// Its policy, so a reader can predict it: aim at the standing target worth the most that will be up (and where) when the ball
// arrives; start the meter; release when the wave first reaches POWER on its way up (0.8: the "driven" zone, under the bar —
// PenaltyKick METER_ZONES); if nothing will be up for BORED_SEC, shoot at the board's centre so the round always moves on.
// It is not a good player on purpose: it is a check that a mode can be played to its end, not a judge of how fun it is.
//
// Fenced like the interpreter (modeInterpreter.wiring.test.ts): it imports the interpreter and the format, nothing else.

import { flightSec, createTargetAttackRun, targetPos, targetUp, timeToPower, type RunResult, type RunSnapshot } from './modeInterpreter';
import { modeSeats, type StudioModeDef } from './modeDef';
import { createMadeMatch, type MadeMatch, type MatchResult, type MatchSnapshot } from './modeMatch';

export const BOT = {
  /** the tick the bot plays on (the game's own 1/60 s clock) */
  dt: 1 / 60,
  /** the power it swings for: the penalty meter's "driven" zone, under OVER_BAR_FROM */
  power: 0.8,
  /** seconds with nothing to aim at before it shoots at the centre anyway */
  boredSec: 5,
  /** a hard stop for the loop (ticks): 700 s of play — past the interpreter's own 600 s stop */
  maxTicks: 42_000,
} as const;

export interface BotRun {
  result: RunResult;
  /** presses the bot made (two per shot) */
  presses: number;
  ticks: number;
}

/** Pick the aim: the most points among targets that will be up at `t`, where they will be then. Null: nothing will be up. */
export function botAim(s: RunSnapshot, t: number): [number, number] | null {
  let best: { at: [number, number]; points: number } | null = null;
  for (const tg of s.targets) {
    if (tg.down || !targetUp(tg, t)) continue;
    if (!best || tg.points > best.points) best = { at: targetPos(tg, t), points: tg.points };
  }
  return best ? best.at : null;
}

/** Play `def` to its end with the bot, on the run's seed. Deterministic: the same def and seed give the same BotRun. */
export function playWithBot(def: StudioModeDef, seed: number): BotRun {
  const run = createTargetAttackRun(def, { seed });
  const lead = timeToPower(BOT.power) + flightSec(BOT.power, def.params.distance);
  let presses = 0, ticks = 0, bored = 0;
  while (!run.done && ticks < BOT.maxTicks) {
    const s = run.snapshot();
    if (s.phase === 'aim') {
      const at = botAim(s, s.clock + lead);
      if (at) { run.aim(at[0], at[1]); run.press(); presses++; bored = 0; }
      else if ((bored += BOT.dt) >= BOT.boredSec) { run.aim(0, Math.min(1.2, def.params.board.height)); run.press(); presses++; bored = 0; }
    } else if (s.phase === 'power' && s.meter >= BOT.power) {
      run.press(); presses++;
    }
    run.tick(BOT.dt);
    ticks++;
  }
  // the loop's own stop is a bug in a mode (the interpreter's 600 s stop fires first); say so as a stalled round
  const result = run.result() ?? { practice: true, rewards: 'none', modeId: def.id, seed, score: 0, hits: 0, misses: 0, bestCombo: 0, shots: 0, elapsed: ticks * BOT.dt, won: false, reason: 'stalled', lines: [], digest: '', log: [] };
  return { result, presses, ticks };
}

/** A fixed script of inputs (the determinism proof's "seeded scripted run"): at each tick index, aim and press. */
export interface ScriptedInput { tick: number; aim?: [number, number]; press?: boolean }

export function playScripted(def: StudioModeDef, seed: number, inputs: readonly ScriptedInput[], maxTicks: number = BOT.maxTicks): RunResult | null {
  const run = createTargetAttackRun(def, { seed });
  const at = new Map<number, ScriptedInput[]>();
  for (const i of inputs) { const l = at.get(i.tick) ?? []; l.push(i); at.set(i.tick, l); }
  for (let t = 0; t < maxTicks && !run.done; t++) {
    for (const i of at.get(t) ?? []) { if (i.aim) run.aim(i.aim[0], i.aim[1]); if (i.press) run.press(); }
    run.tick(BOT.dt);
  }
  return run.result();
}

/** Did a bot run play the mode to an end a player could reach (not empty, not stalled)? */
export function playedToEnd(r: RunResult): boolean {
  return r.reason === 'shots' || r.reason === 'time' || r.reason === 'cleared' || r.reason === 'rule';
}

// ── lane/made-mp (WORLD-LOCATIONS-SPEC §4e, "the test pad"): SEAT BOTS that fill the empty seats of a multiplayer made game. ─────
// The same policy as the solo bot above, per seat, on the shared board: seat k aims at the k-th best target that will be up when its
// ball arrives (k wraps), so bots spread over the board instead of all shooting the same one; the meter is released at POWER; with
// nothing to aim at for BORED_SEC it shoots at the centre. Seat 0 alone is exactly the solo bot (its first pick is botAim's), which is
// what lets modeMatch.test.ts prove a one-seat match is the solo run bit for bit. Still not a good player: a check that a made game
// plays to its end with every seat filled (the publish gate's match below), and company on the test pad.

/** The aim for `seat`: among the targets up at `t` (best points first, list order on a tie), the seat's pick, where it will be. */
export function botSeatAim(s: Pick<MatchSnapshot, 'targets'>, seat: number, t: number): [number, number] | null {
  const up = s.targets.filter((tg) => !tg.down && targetUp(tg, t));
  if (!up.length) return null;
  const ranked = up.map((tg, i) => ({ tg, i })).sort((a, b) => b.tg.points - a.tg.points || a.i - b.i);
  return targetPos(ranked[seat % ranked.length].tg, t);
}

/** A bot for one seat: call it once a tick, BEFORE match.tick(), with that tick's snapshot. Returns the presses it made. */
export function createSeatBot(def: StudioModeDef, seat: number): (s: MatchSnapshot, m: Pick<MadeMatch, 'aim' | 'press'>) => number {
  const lead = timeToPower(BOT.power) + flightSec(BOT.power, def.params.distance);
  let bored = 0;
  return (s, m) => {
    const me = s.seats[seat];
    if (!me || !me.in) return 0;
    if (me.phase === 'aim') {
      if (me.shotsLeft === 0) return 0;
      const at = botSeatAim(s, seat, s.clock + lead);
      if (at) { m.aim(seat, at[0], at[1]); m.press(seat); bored = 0; return 1; }
      if ((bored += BOT.dt) >= BOT.boredSec) { m.aim(seat, 0, Math.min(1.2, def.params.board.height)); m.press(seat); bored = 0; return 1; }
    } else if (me.phase === 'power' && me.meter >= BOT.power) {
      m.press(seat);
      return 1;
    }
    return 0;
  };
}

export interface BotMatch { result: MatchResult; presses: number[]; ticks: number }

/** Play `def` to its end with a bot in every seat (`seats`, default the def's players.max), on `seed`. Deterministic. */
export function playMatchWithBots(def: StudioModeDef, seed: number, seats: number = modeSeats(def).max): BotMatch {
  const m = createMadeMatch(def, { seed, seats });
  const n = m.snapshot().seats.length;
  const bots = Array.from({ length: n }, (_, i) => createSeatBot(def, i));
  const presses = Array.from({ length: n }, () => 0);
  let ticks = 0;
  while (!m.done && ticks < BOT.maxTicks) {
    const s = m.snapshot();
    for (let i = 0; i < n; i++) presses[i] += bots[i](s, m);
    m.tick(BOT.dt);
    ticks++;
  }
  const result = m.result() ?? {
    practice: true, rewards: 'none', modeId: def.id, seed, seats: n, standings: [], teamScores: [], winners: [], winnerTeam: null,
    elapsed: ticks * BOT.dt, reason: 'stalled', lines: [], digest: '', log: [],
  };
  return { result, presses, ticks };
}

/** Did a bot match end the way a player's could (not empty, not stalled)? */
export function matchPlayedToEnd(r: Pick<MatchResult, 'reason'>): boolean {
  return r.reason === 'shots' || r.reason === 'time' || r.reason === 'cleared' || r.reason === 'rule';
}
