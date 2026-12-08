// lib/party/social/cup.ts — LAST FORM STANDING with friends (lane/hoops-online, 2026-12-08). Pure: no socket, no DOM.
//
// A friends-only private bracket (the city rule: made-game and party play is friends only): the party host's page keeps the bracket
// (lib/hoops/lastForm.ts) and sends it to the party (`p_cup`, netd `bracket1`). One member per team, bots fill the rest. Each game
// with a member in it is a "Start together" that seats only that game's people (`p_start` `humans`, bracket1): two friends against
// each other, or one friend alone against the AI at the bot's level. The game's end comes back as netd's `p_result` (party2), which
// names the winners as members — that decides the bracket game. Bot games are simulated on the host's page.
import { isHumanMatch, makeCup, nextHumanMatch, record, seeded, simulateBots, teamById, type Cup, type CupMode, type CupSize } from '@/lib/hoops/lastForm';
import type { Tier } from '@/lib/babylon/core/Difficulty';

export interface CupGame {
  /** The bracket game being played. */
  index: number;
  /** The members seated, in seat order (the first runs the room). */
  order: string[];
  /** How many netd seats (`p_start` `humans`). */
  humans: number;
  /** The bot's level when one plays (the guest page's `tier`). */
  tier: Tier | null;
}

/** A bracket for the members here (up to the bracket's size; the host first). */
export function partyCup(o: { mode: CupMode; size: CupSize; members: readonly { peer: string; name: string }[]; tier: Tier; seed: number; id: string }): Cup {
  const c = makeCup({ id: o.id, mode: o.mode, size: o.size, humans: o.members.slice(0, o.size).map((m) => ({ name: m.name, peer: m.peer })), tier: o.tier, seed: o.seed, online: true });
  return simulateBots(c, seeded(o.seed ^ 0x5bd1e995));
}

/** The next game to start together, or null (none with a member in it is ready). Members who left the party are played by bots. */
export function nextCupGame(c: Cup, present: ReadonlySet<string>): CupGame | null {
  const index = nextHumanMatch(c);
  if (index === null) return null;
  const m = c.matches[index];
  const teams = [teamById(c, m.a), teamById(c, m.b)];
  const order = teams.filter((t) => t?.human && t.peer && present.has(t.peer)).map((t) => t!.peer!);
  if (!order.length) return null;
  const bot = teams.find((t) => t && !t.human) ?? null;
  return { index, order, humans: order.length, tier: bot ? bot.tier : null };
}

/** A member who is not here forfeits their game: the other side goes through (a bot, or the friend who stayed). */
export function forfeitAbsent(c: Cup, present: ReadonlySet<string>): Cup {
  let cur = c;
  for (let guard = 0; guard < 8; guard++) {
    const i = nextHumanMatch(cur);
    if (i === null) break;
    const m = cur.matches[i];
    const A = teamById(cur, m.a), B = teamById(cur, m.b);
    const gone = (t: typeof A) => !!t?.human && !!t.peer && !present.has(t.peer);
    if (!gone(A) && !gone(B)) break;
    const winner = gone(A) ? m.b! : m.a!;
    cur = record(cur, i, winner, winner === m.a ? [1, 0] : [0, 1], true);
  }
  return cur;
}

/**
 * netd's p_result for the game in play: the winners are members. A member on a team in the winners → that team; nobody (the one
 * friend lost to the AI) → the bot's team. The score arrives winner first.
 */
export function cupAfterResult(c: Cup, g: CupGame, r: { winners: readonly string[]; score: readonly [number, number] | null }): Cup {
  const m = c.matches[g.index];
  if (!m || m.winner || !m.a || !m.b || !isHumanMatch(c, m)) return c;
  const A = teamById(c, m.a)!, B = teamById(c, m.b)!;
  const aWon = A.human && !!A.peer && r.winners.includes(A.peer);
  const bWon = B.human && !!B.peer && r.winners.includes(B.peer);
  let winner: string;
  if (aWon && !bWon) winner = A.id;
  else if (bWon && !aWon) winner = B.id;
  else if (!aWon && !bWon) winner = !A.human ? A.id : !B.human ? B.id : '';
  else winner = '';
  if (!winner) return c;
  const [w, l] = r.score ?? [1, 0];
  const next = record(c, g.index, winner, winner === A.id ? [w, l] : [l, w]);
  return simulateBots(next, seeded(Date.now() & 0x7fffffff));
}
