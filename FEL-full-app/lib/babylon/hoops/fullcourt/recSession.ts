// FIVE-ON-FIVE — a whole rec run, headless (rec-run slice, 2026-12-29): game after game on one court, winners stay.
//
// It puts the slice's pieces together the way a run would: the line (./recQueue) says who plays, each player keeps his habits from
// game to game (./recRun recPersona by his number), the headless game (./fiveSim) plays it with the 5-on-5 pass read and rec-run
// realism ON, and a box score (./boxScore) is kept for every game. Nothing a player can reach imports this: it is the probe's
// (scripts/probes/five/rec-sim.mts) and the tests' harness, and those two switches ship 0 everywhere else.
import type { Tier } from '../../core/Difficulty';
import type { Team } from './court';
import { simFiveOnFive, type FiveSimResult, type SimNumbers } from './fiveSim';
import { BoxScore } from './boxScore';
import { REC_PERSONAS, recPersona, type RecPersona } from './recRun';
import { REC_QUEUE, recRunStart, recRunNext, type RecRunState, type RecSeat } from './recQueue';
import type { FullCourtConfig } from './rules';

/** The switches a rec run plays with. In fiveSim's SIM both are 0. */
export const REC_RUN_SIM: Partial<SimNumbers> = Object.freeze({ FIVE_PASS_ON: 1, REC_RUN_ON: 1 });

export interface RecSessionOptions {
  seed: number;
  /** How many people came (their numbers are 0 … players − 1, in the order they arrived). Under ten: AI fill the floor. */
  players: number;
  games: number;
  tier?: Tier;
  /** Games in a row a five may win before it sits (0 = no limit). */
  maxStay?: number;
  config?: Partial<FullCourtConfig>;
  sim?: Partial<SimNumbers>;
}
export interface RecGame { court: [RecSeat[], RecSeat[]]; result: FiveSimResult; box: BoxScore }
export interface RecPlayerTotals { games: number; wins: number; pts: number; waited: number; longestWait: number }
export interface RecSession { games: RecGame[]; players: RecPlayerTotals[]; state: RecRunState }

/** An AI filling a seat plays the rules as written. */
export const personaOfSeat = (p: RecSeat): RecPersona => (p === null ? REC_PERSONAS.steady : recPersona(p));

export function simRecRun(o: RecSessionOptions): RecSession {
  let state = recRunStart(Array.from({ length: o.players }, (_, i) => i));
  const totals: RecPlayerTotals[] = Array.from({ length: o.players }, () => ({ games: 0, wins: 0, pts: 0, waited: 0, longestWait: 0 }));
  const waiting = new Array<number>(o.players).fill(0);
  const games: RecGame[] = [];
  for (let g = 0; g < o.games; g++) {
    const court: [RecSeat[], RecSeat[]] = [[...state.court[0]], [...state.court[1]]];
    const box = new BoxScore();
    const result = simFiveOnFive({
      seed: o.seed * 1009 + g, tier: o.tier, config: o.config, sim: { ...REC_RUN_SIM, ...o.sim }, onEvent: box.on,
      personas: [court[0].map(personaOfSeat), court[1].map(personaOfSeat)],
    });
    games.push({ court, result, box });
    for (const t of [0, 1] as Team[]) court[t].forEach((p, seat) => {
      if (p === null) return;
      totals[p].games++; totals[p].pts += box.lines[t][seat].pts; if (result.winner === t) totals[p].wins++;
      waiting[p] = 0;
    });
    for (const p of state.line) { totals[p].waited++; waiting[p]++; totals[p].longestWait = Math.max(totals[p].longestWait, waiting[p]); }
    if (result.winner === null) break;   // a game that did not finish ends the run (the caller sees it in `result.finished`)
    state = recRunNext(state, result.winner, o.maxStay ?? REC_QUEUE.MAX_STAY);
  }
  return { games, players: totals, state };
}
