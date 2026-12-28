/**
 * lib/tournaments/solo.ts — quality pass 21: THE SOLO TOURNAMENT. One player on one device against the city's own named
 * opponents. Pure: no clock, no storage, no switch; it imports only the model beside it.
 *
 * HOW IT WORKS. A tournament is fully described by WHICH one it is, the DAY it was entered and the player's own RESULTS in
 * order. Everything else is worked out again from those each time (`soloTournament`): the field, the seeds, and every game
 * between two city opponents (simulated from a seed made of the tournament's id, so the same tournament always replays the
 * same). So what is kept on the device is tiny and holds no bracket that could be edited into a win: a result is a win or a loss
 * and two numbers.
 *
 * THE PLAYER'S GAMES ARE THE REAL GAME. Each of the player's games is the venue's real mode on its real route, and its result
 * comes from that mode's end card (components/tournaments/run-feed.tsx). Nothing here changes a score, a difficulty or who the
 * mode puts on the court: the name in the bracket is the opponent's name IN THE BRACKET. The mode still picks the body it draws
 * the way it always has (a STAND-IN until a mode can be told who to field).
 *
 * THE FIELD is the mode's own cast (lib/babylon/core/athleteRoster.ts MODE_CAST; solo.test.ts holds every name to it), with the
 * venue's city rival (lib/reputation RIVAL_CAST) as the top seed. The player is the last seed: the new name in the draw.
 * assumption: every field, format and number below.
 */
import {
  NOBODY, entrantById, makeTournament, nextMatchFor, report, simulateWhere, standings, withdraw, hashText,
  type TMatch, type Tournament, type TournamentFormatId,
} from './model';

/** The player's entrant id. Never a roster key. */
export const YOU = 'you';

export interface SoloDef {
  /** `venue:<rival id>` for a venue's own bracket, or the hype calendar's event id for a big game. */
  key: string;
  kind: 'venue' | 'event';
  /** The city rival whose game and venue this is (a RIVAL_CAST id): the mode, the route and the place come from them. */
  host: string;
  format: TournamentFormatId;
  /** The city opponents, top seed first (roster keys, the host first). The player is added as the last seed. */
  field: readonly string[];
}

/** A venue's own bracket, open any day: four names, single elimination. One per city rival. */
export const VENUE_BRACKETS: readonly SoloDef[] = [
  { key: 'venue:ace', kind: 'venue', host: 'ace', format: 'single4', field: ['ace', 'lux', 'volt'] },
  { key: 'venue:mako', kind: 'venue', host: 'mako', format: 'single4', field: ['mako', 'ace', 'lux'] },
  { key: 'venue:lux', kind: 'venue', host: 'lux', format: 'single4', field: ['lux', 'ace', 'volt'] },
  { key: 'venue:quill', kind: 'venue', host: 'quill', format: 'single4', field: ['quill', 'jinx', 'dash'] },
  { key: 'venue:grit', kind: 'venue', host: 'grit', format: 'single4', field: ['grit', 'blaze', 'rook'] },
  { key: 'venue:nyx', kind: 'venue', host: 'nyx', format: 'single4', field: ['nyx', 'grit', 'blaze'] },
  { key: 'venue:halo', kind: 'venue', host: 'halo', format: 'single4', field: ['halo', 'quill', 'jinx'] },
  { key: 'venue:dash', kind: 'venue', host: 'dash', format: 'single4', field: ['dash', 'sol', 'volt'] },
];
/** The four big games of the hype calendar (lib/hype HYPE_EVENTS ids), each in a different shape so every format is played:
 *  an eight-name bracket, a table, a bracket with a bye (seven names in eight places) and a ladder day. */
export const EVENT_TOURNAMENTS: readonly SoloDef[] = [
  { key: 'commons-cup', kind: 'event', host: 'mako', format: 'single8', field: ['mako', 'ace', 'lux', 'volt', 'dash', 'grit', 'tusk'] },
  { key: 'blossom-showcase', kind: 'event', host: 'lux', format: 'roundRobin', field: ['lux', 'ace', 'volt', 'bolt'] },
  { key: 'ringhall-open', kind: 'event', host: 'grit', format: 'single8', field: ['grit', 'blaze', 'rook', 'nyx', 'zeal', 'orbit'] },
  { key: 'floodlight-opener', kind: 'event', host: 'dash', format: 'ladderDay', field: ['dash', 'sol', 'volt', 'halo', 'kite'] },
];
export const SOLO_DEFS: readonly SoloDef[] = [...EVENT_TOURNAMENTS, ...VENUE_BRACKETS];
export const soloDefByKey = (key: string | null | undefined): SoloDef | undefined => (key ? SOLO_DEFS.find((d) => d.key === key) : undefined);

/** A roster key as a name: the roster's own key, capitalised (as lib/reputation/rivals.ts names its cast). */
export const castName = (id: string): string => (id ? id[0].toUpperCase() + id.slice(1) : '');

/** One of the player's results: won or lost, the player's points and the opponent's (null when the mode gave none). */
export interface SoloResult { won: boolean; score: number; opp: number | null }
/** The most results one tournament can hold (the longest is a ladder day or a table: well under this). */
export const SOLO_RESULTS_MAX = 12;

export const soloId = (def: SoloDef, day: number): string => `${def.key}@${Math.floor(day)}`;
const notYou = (m: TMatch): boolean => m.a !== YOU && m.b !== YOU;

/** The tournament as it stands: made from the def and the day, then the player's results replayed in order. `left` = the player
 *  left it (their open games are forfeited and the rest is played out). Results that no longer fit are ignored. */
export function soloTournament(def: SoloDef, day: number, results: readonly SoloResult[] = [], left = false, youName = 'You'): Tournament | null {
  const id = soloId(def, day);
  const seed = hashText(id);
  let t = makeTournament({ id, format: def.format, entrants: [...def.field.map((f) => ({ id: f, name: castName(f) })), { id: YOU, name: youName }] });
  if (!t) return null;
  t = simulateWhere(t, notYou, seed);
  for (const r of results.slice(0, SOLO_RESULTS_MAX)) {
    const m = nextMatchFor(t, YOU);
    if (!m) break;
    const them = m.a === YOU ? m.b! : m.a!;
    const winner = r.won ? YOU : them;
    const pair: [number, number] | null = r.opp === null ? null : (m.a === YOU ? [r.score, r.opp] : [r.opp, r.score]);
    let next = report(t, m.id, winner, pair);
    // a score that does not fit the result (a mode that counts another way): the result stands without it
    if (next === t) next = report(t, m.id, winner, null);
    if (next === t) break;
    t = simulateWhere(next, notYou, seed);
  }
  if (left) t = simulateWhere(withdraw(t, YOU), notYou, seed);
  return t;
}

/** The player's next game, or null (out, done, or waiting on nothing: a solo tournament never waits on anyone else). */
export function soloNext(t: Tournament): { match: TMatch; opponent: string; opponentName: string } | null {
  const m = nextMatchFor(t, YOU);
  if (!m) return null;
  const opponent = m.a === YOU ? m.b! : m.a!;
  return { match: m, opponent, opponentName: entrantById(t, opponent)?.name ?? '' };
}
/** The player's place in the table (1 = won it), and the field's size. */
export function soloRank(t: Tournament): { rank: number; of: number } {
  return { rank: standings(t).find((r) => r.id === YOU)?.rank ?? t.entrants.length, of: t.entrants.length };
}
/** How many games the player has played in it. */
export const soloPlayed = (t: Tournament): number => t.matches.filter((m) => (m.a === YOU || m.b === YOU) && (m.how === 'played')).length;

// ── what a screen draws ───────────────────────────────────────────────────────────────────────────────────────────────────────
export type SideState = 'won' | 'lost' | 'open';
export interface SideView { id: string; name: string; you: boolean; state: SideState; points: number | null; empty: boolean; left: boolean }
export interface MatchView {
  id: string;
  a: SideView;
  b: SideView;
  /** done: decided · yours: the player's next game · open: two city opponents still to play · waiting: a side is not known yet. */
  state: 'done' | 'yours' | 'open' | 'waiting';
  /** A side went through without playing (an empty place or a forfeit). */
  how: TMatch['how'];
}
export interface RoundView { index: number; matches: MatchView[] }
export interface TableRow { id: string; name: string; you: boolean; rank: number; wins: number; losses: number; left: boolean }

function side(t: Tournament, m: TMatch, id: string | null, points: number | null): SideView {
  const e = entrantById(t, id);
  return {
    id: id ?? '', name: e?.name ?? '', you: id === YOU, points,
    state: m.winner === null ? 'open' : m.winner === id ? 'won' : 'lost',
    empty: id === null || id === NOBODY, left: !!id && t.withdrawn.includes(id),
  };
}
/** The rounds, earliest first, each game with its two sides. A game nobody could play (both sides empty) is left out. */
export function roundViews(t: Tournament): RoundView[] {
  const next = nextMatchFor(t, YOU)?.id ?? null;
  const rounds: RoundView[] = [];
  for (const m of [...t.matches].sort((x, y) => x.round - y.round || x.slot - y.slot)) {
    if (m.how === 'void') continue;
    const view: MatchView = {
      id: m.id, a: side(t, m, m.a, m.score ? m.score[0] : null), b: side(t, m, m.b, m.score ? m.score[1] : null), how: m.how,
      state: m.winner !== null ? 'done' : m.id === next ? 'yours' : m.a === null || m.b === null ? 'waiting' : 'open',
    };
    let r = rounds.find((x) => x.index === m.round);
    if (!r) { r = { index: m.round, matches: [] }; rounds.push(r); }
    r.matches.push(view);
  }
  return rounds;
}
/** The table, best first. */
export function tableRows(t: Tournament): TableRow[] {
  return standings(t).map((r) => ({ id: r.id, name: entrantById(t, r.id)?.name ?? '', you: r.id === YOU, rank: r.rank, wins: r.wins, losses: r.losses, left: r.out }));
}
