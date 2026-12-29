// FIVE-ON-FIVE — who has next (rec-run slice, 2026-12-29). Pure: plain numbers in, plain numbers out. No page, no server, no clock.
//
// A rec run is one court and a line. Ten play; the rest wait in the order they came. When a game ends the losers go to the back of
// the line and the next five come on against the winners. That is the whole rule, and it is what "substitution" means at a run:
// nobody is subbed during a game, you play the next one.
//
// assumption: "winners stay" with no limit is the default (REC_QUEUE.MAX_STAY 0). A limit ("win three and sit") is supported and is
// the owner's to choose. assumption: a five that is short is filled with AI seats (null) and never waits for people.
// Players are whole numbers (a seat in a party, an id). Nothing here names anybody.

/** assumption: FIRST VALUES. */
export const REC_QUEUE = Object.freeze({
  /** Players a side. */
  TEAM: 5,
  /** Games in a row a five may win before it sits (0 = no limit). */
  MAX_STAY: 0,
});

/** A seat on the floor: a player, or null for an AI filling in. */
export type RecSeat = number | null;
export interface RecRunState {
  /** The two fives on the floor, by seat. court[0] is the five that stayed (after the first game). */
  court: [RecSeat[], RecSeat[]];
  /** Everybody waiting, first in line first. */
  line: number[];
  /** Games court[0] has won in a row. */
  streak: number;
  /** Games finished. */
  games: number;
}

const take = (line: number[], n: number): RecSeat[] => {
  const five: RecSeat[] = line.splice(0, n);
  while (five.length < n) five.push(null);
  return five;
};
const people = (five: readonly RecSeat[]): number[] => five.filter((p): p is number => p !== null);

/** The run starts: the first ten in line play (five and five, in the order they came), the rest wait. */
export function recRunStart(players: readonly number[], team: number = REC_QUEUE.TEAM): RecRunState {
  const line = [...new Set(players)];
  const a = take(line, team), b = take(line, team);
  return { court: [a, b], line, streak: 0, games: 0 };
}

/** Who has next: the five that will come on (people only; a short five is filled with AI when it does). */
export function recGotNext(s: RecRunState, team: number = REC_QUEUE.TEAM): number[] { return s.line.slice(0, team); }

/** A game ended and `winner` (0 or 1, a side of `court`) won. The losers go to the back of the line; the winners stay, unless they
 *  have now won `maxStay` in a row, in which case they go to the back BEHIND the losers and two new fives come on. */
export function recRunNext(s: RecRunState, winner: 0 | 1, maxStay: number = REC_QUEUE.MAX_STAY, team: number = REC_QUEUE.TEAM): RecRunState {
  const winners = s.court[winner], losers = s.court[1 - winner];
  const streak = (winner === 0 ? s.streak : 0) + 1;
  const line = [...s.line, ...people(losers)];
  if (maxStay > 0 && streak >= maxStay) {
    line.push(...people(winners));
    const a = take(line, team), b = take(line, team);
    return { court: [a, b], line, streak: 0, games: s.games + 1 };
  }
  // an AI seat on the winning five is given to whoever is first in line, before the next five is counted off
  const stay = winners.map((p) => (p === null && line.length > 0 ? line.shift()! : p));
  return { court: [stay, take(line, team)], line, streak, games: s.games + 1 };
}

/** Somebody arrives: the back of the line (once). */
export function recRunJoin(s: RecRunState, player: number): RecRunState {
  if (s.line.includes(player) || s.court.some((five) => five.includes(player))) return s;
  return { ...s, line: [...s.line, player] };
}
/** Somebody leaves: out of the line, or his seat on the floor becomes an AI's. */
export function recRunLeave(s: RecRunState, player: number): RecRunState {
  return { ...s, line: s.line.filter((p) => p !== player), court: [s.court[0].map((p) => (p === player ? null : p)), s.court[1].map((p) => (p === player ? null : p))] };
}
