/**
 * lib/tournaments/model.ts — quality pass 21 (audit Phase 14, "Live tournaments and spectator arenas"): THE TOURNAMENT MODEL.
 * Pure and deterministic: entrants and results in, a bracket, a table or a ladder out. No clock, no storage, no switch, no
 * network, no import. The same calls in the same order always give the same tournament.
 *
 * THE FORMATS ARE DATA (TOURNAMENT_FORMATS):
 *   single4 / single8 / single16   single elimination. Seed 1 meets the last seed and seeds 1 and 2 can only meet in the final.
 *                                  With fewer entrants than places the TOP seeds sit out the first round (a bye), never anyone
 *                                  else, and nobody sits out twice.
 *   roundRobin                     3 to 6 entrants, everyone meets everyone once. With an odd number each entrant sits out one
 *                                  round, exactly once.
 *   ladderDay                      3 to 8 entrants on rungs. Each round neighbours on the ladder meet (the lower rung is the
 *                                  challenger); a challenger who wins takes the higher rung. After one round per entrant the top
 *                                  rung is the champion. The pairs alternate (rungs 1v2, 3v4 … then 2v3, 4v5 …), so the bottom
 *                                  rung can climb all the way by winning every game.
 *
 * WHAT NEVER HAPPENS (model.test.ts holds each): an undecided game with nobody to play it once the tournament is done; a game
 * decided for someone who was not in it; a winner who does not move on; a result entered twice; a withdrawal that strands a game.
 * An entrant who WITHDRAWS forfeits the games they have not played (the other side goes through); results already played stand.
 *
 * NOTHING HERE PAYS, RATES OR RANKS A PERSON OUTSIDE THE TOURNAMENT. There is no entry fee, no prize and no stake in the model.
 * assumption: every number and rule below (sizes, the tie-break order, the ladder's round count, the simulated odds). None has
 * been played.
 */

export type TournamentKind = 'single' | 'roundRobin' | 'ladder';
export type TournamentFormatId = 'single4' | 'single8' | 'single16' | 'roundRobin' | 'ladderDay';

export interface TournamentFormat {
  id: TournamentFormatId;
  kind: TournamentKind;
  /** The fewest and the most entrants. */
  min: number;
  max: number;
  /** Single elimination: the bracket's places. */
  size?: 4 | 8 | 16;
}

/** The formats. A single-elimination bracket takes more than half its places (so no first-round game is empty on both sides). */
export const TOURNAMENT_FORMATS: readonly TournamentFormat[] = [
  { id: 'single4', kind: 'single', size: 4, min: 3, max: 4 },
  { id: 'single8', kind: 'single', size: 8, min: 5, max: 8 },
  { id: 'single16', kind: 'single', size: 16, min: 9, max: 16 },
  { id: 'roundRobin', kind: 'roundRobin', min: 3, max: 6 },
  { id: 'ladderDay', kind: 'ladder', min: 3, max: 8 },
];
export const formatById = (id: string | null | undefined): TournamentFormat | undefined => (id ? TOURNAMENT_FORMATS.find((f) => f.id === id) : undefined);
/** The single-elimination format that holds `n` entrants, or undefined (fewer than 3, more than 16). */
export const singleFormatFor = (n: number): TournamentFormat | undefined => TOURNAMENT_FORMATS.find((f) => f.kind === 'single' && n >= f.min && n <= f.max);

/** An empty side of a game: nobody is there (an empty bracket place, or both feeders were forfeited). Never an entrant id. */
export const NOBODY = '-';

export interface Entrant {
  id: string;
  name: string;
  /** 1 = the top seed. */
  seed: number;
}

/** How a game was decided. */
export type DecidedHow = 'played' | 'sim' | 'bye' | 'walkover' | 'void';

export interface TMatch {
  id: string;
  /** 0 = the first round. */
  round: number;
  /** Position in its round. */
  slot: number;
  /** The two sides: an entrant id, NOBODY, or null while the side is not known yet. */
  a: string | null;
  b: string | null;
  /** The winner's id (NOBODY for a game nobody could play), or null while undecided. */
  winner: string | null;
  /** [a's points, b's points] when a played game gave them. */
  score: [number, number] | null;
  how: DecidedHow | null;
}

export interface Tournament {
  v: 1;
  id: string;
  format: TournamentFormatId;
  kind: TournamentKind;
  entrants: Entrant[];
  matches: TMatch[];
  /** Entrants who left. */
  withdrawn: string[];
  /** Rounds in all. */
  rounds: number;
  /** Ladder: the rungs, top first, and the round being played. Empty and 0 for the other kinds. */
  rungs: string[];
  round: number;
  done: boolean;
  /** The winner, once done (null: everyone left). */
  champion: string | null;
}

// ── small helpers ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const cloneMatch = (m: TMatch): TMatch => ({ ...m, score: m.score ? [m.score[0], m.score[1]] : null });
const clone = (t: Tournament): Tournament => ({ ...t, entrants: t.entrants.map((e) => ({ ...e })), matches: t.matches.map(cloneMatch), withdrawn: [...t.withdrawn], rungs: [...t.rungs] });
const isEntrant = (t: Tournament, id: string | null): id is string => !!id && id !== NOBODY && t.entrants.some((e) => e.id === id);
const out = (t: Tournament, id: string | null): boolean => !!id && t.withdrawn.includes(id);
export const entrantById = (t: Tournament, id: string | null | undefined): Entrant | undefined => (id ? t.entrants.find((e) => e.id === id) : undefined);
const seedOf = (t: Tournament, id: string): number => entrantById(t, id)?.seed ?? 9999;
const pts = (v: number): number => Math.max(0, Math.min(9999, Math.round(v)));

/** The bracket order of seeds for a size (1-based): [1, 4, 2, 3] for 4, [1, 8, 4, 5, 2, 7, 3, 6] for 8. */
export function seedOrder(size: number): number[] {
  let order = [1];
  for (let n = 2; n <= size; n *= 2) order = order.flatMap((s) => [s, n + 1 - s]);
  return order;
}

/** A small seeded random number, 0..1, from a seed and a label (FNV-1a into mulberry32): the same pair always gives the same one. */
export function seededRoll(seed: number, label: string): number {
  let h = (0x811c9dc5 ^ (seed >>> 0)) >>> 0;
  for (let i = 0; i < label.length; i++) { h ^= label.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  let a = (h + 0x6d2b79f5) >>> 0;
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}
/** A whole number from text (for a tournament's own seed). */
export function hashText(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

// ── making one ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface MakeTournament {
  id: string;
  format: TournamentFormatId;
  /** In seed order: the first is seed 1. */
  entrants: ReadonlyArray<{ id: string; name: string }>;
}

/** Each round's pairs for a ladder, from its rungs as they stand. */
function ladderRound(t: Tournament): TMatch[] {
  const active = t.rungs.filter((id) => !out(t, id));
  const made: TMatch[] = [];
  for (let i = t.round % 2; i + 1 < active.length; i += 2) {
    made.push({ id: `r${t.round}m${made.length}`, round: t.round, slot: made.length, a: active[i], b: active[i + 1], winner: null, score: null, how: null });
  }
  return made;
}

/** A fresh tournament, or null when the entrants do not fit the format (too few, too many, a repeated or empty id). */
export function makeTournament(o: MakeTournament): Tournament | null {
  const f = formatById(o.format);
  const n = o.entrants.length;
  if (!f || !o.id || n < f.min || n > f.max) return null;
  const ids = new Set(o.entrants.map((e) => e.id));
  if (ids.size !== n || o.entrants.some((e) => typeof e.id !== 'string' || !e.id || e.id === NOBODY)) return null;
  const entrants: Entrant[] = o.entrants.map((e, i) => ({ id: e.id, name: e.name, seed: i + 1 }));
  const t: Tournament = { v: 1, id: o.id, format: f.id, kind: f.kind, entrants, matches: [], withdrawn: [], rounds: 0, rungs: [], round: 0, done: false, champion: null };

  if (f.kind === 'single') {
    const size = f.size!;
    const order = seedOrder(size);
    const at = (seed: number): string => (seed <= n ? entrants[seed - 1].id : NOBODY);
    t.rounds = Math.round(Math.log2(size));
    for (let i = 0; i < size / 2; i++) t.matches.push({ id: `r0m${i}`, round: 0, slot: i, a: at(order[i * 2]), b: at(order[i * 2 + 1]), winner: null, score: null, how: null });
    for (let r = 1; r < t.rounds; r++) for (let i = 0; i < size >> (r + 1); i++) t.matches.push({ id: `r${r}m${i}`, round: r, slot: i, a: null, b: null, winner: null, score: null, how: null });
  } else if (f.kind === 'roundRobin') {
    // the circle method: the first stays, the rest turn one place a round; with an odd number a spare place sits one out
    const ring: string[] = entrants.map((e) => e.id);
    if (ring.length % 2) ring.push(NOBODY);
    const m = ring.length;
    t.rounds = m - 1;
    for (let r = 0; r < t.rounds; r++) {
      let slot = 0;
      for (let i = 0; i < m / 2; i++) {
        const x = ring[i], y = ring[m - 1 - i];
        if (x === NOBODY || y === NOBODY) continue;
        // the higher seed is side a
        const [a, b] = seedOf(t, x) < seedOf(t, y) ? [x, y] : [y, x];
        t.matches.push({ id: `r${r}m${slot}`, round: r, slot, a, b, winner: null, score: null, how: null });
        slot++;
      }
      ring.splice(1, 0, ring.pop()!);
    }
  } else {
    t.rungs = entrants.map((e) => e.id);
    t.rounds = n;
    t.matches = ladderRound(t);
  }
  return settle(t);
}

// ── deciding games ────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Write one game's result into `t` (already a copy) and, in a bracket, move the winner on. */
function decide(t: Tournament, index: number, winner: string, score: [number, number] | null, how: DecidedHow): void {
  const m = t.matches[index];
  m.winner = winner; m.score = score; m.how = how;
  if (t.kind !== 'single' || m.round === t.rounds - 1) return;
  const next = t.matches.find((x) => x.round === m.round + 1 && x.slot === m.slot >> 1);
  if (next) { if (m.slot % 2 === 0) next.a = winner; else next.b = winner; }
}

/** A game that settles itself: a side is empty or has left. Returns [winner, how] or null (it has to be played, or is not ready). */
function selfSettled(t: Tournament, m: TMatch): [string, DecidedHow] | null {
  if (m.winner !== null || m.a === null || m.b === null) return null;
  const aGone = m.a === NOBODY || out(t, m.a), bGone = m.b === NOBODY || out(t, m.b);
  if (aGone && bGone) return [NOBODY, 'void'];
  if (aGone) return [m.b, m.a === NOBODY ? 'bye' : 'walkover'];
  if (bGone) return [m.a, m.b === NOBODY ? 'bye' : 'walkover'];
  return null;
}

/** Everything that follows from what is known, worked through: byes, forfeits, the next ladder round, the champion. */
function settle(input: Tournament): Tournament {
  const t = input;
  for (let guard = 0; guard < 400; guard++) {
    let moved = false;
    for (let i = 0; i < t.matches.length; i++) {
      const s = selfSettled(t, t.matches[i]);
      if (s) { decide(t, i, s[0], null, s[1]); moved = true; }
    }
    if (t.done) break;
    if (t.kind === 'single') {
      const final = t.matches.find((m) => m.round === t.rounds - 1);
      if (final && final.winner !== null) { t.done = true; t.champion = final.winner === NOBODY ? null : final.winner; }
    } else if (t.kind === 'roundRobin') {
      if (t.matches.every((m) => m.winner !== null)) { t.done = true; t.champion = standings(t).find((r) => !r.out)?.id ?? null; }
    } else if (t.matches.filter((m) => m.round === t.round).every((m) => m.winner !== null)) {
      // the ladder's round is over: challengers who won climb, entrants who left go to the bottom, then the next round is drawn
      for (const m of t.matches.filter((x) => x.round === t.round)) {
        if (m.winner && m.winner === m.b && m.a) {
          const i = t.rungs.indexOf(m.a), j = t.rungs.indexOf(m.b);
          if (i >= 0 && j >= 0) { t.rungs[i] = m.b; t.rungs[j] = m.a; }
        }
      }
      t.rungs = [...t.rungs.filter((id) => !out(t, id)), ...t.rungs.filter((id) => out(t, id))];
      const active = t.rungs.filter((id) => !out(t, id));
      t.round += 1;
      if (t.round >= t.rounds || active.length < 2) { t.done = true; t.champion = active[0] ?? null; }
      else { t.matches.push(...ladderRound(t)); }
      moved = true;
    }
    if (!moved) break;
  }
  return t;
}

/** The games that can be played now (both sides are entrants, undecided), the earliest round first. */
export function playable(t: Tournament): TMatch[] {
  if (t.done) return [];
  return t.matches
    .filter((m) => m.winner === null && isEntrant(t, m.a) && isEntrant(t, m.b) && (t.kind !== 'ladder' || m.round === t.round))
    .sort((x, y) => x.round - y.round || x.slot - y.slot);
}
/** The order every game known so far is played in: by round, then by place. */
export const schedule = (t: Tournament): TMatch[] => [...t.matches].sort((x, y) => x.round - y.round || x.slot - y.slot);
/** The next game an entrant has to play, or null. */
export const nextMatchFor = (t: Tournament, id: string): TMatch | null => playable(t).find((m) => m.a === id || m.b === id) ?? null;

/**
 * Enter a result. Returns the SAME object when it is refused: an unknown or decided game, a game that cannot be played yet, a
 * winner who is not in it, or a score that says the named winner lost. A level score is allowed (some games are decided another
 * way). `how` is 'played' unless the result was simulated.
 */
export function report(t: Tournament, matchId: string, winner: string, score?: readonly [number, number] | null, how: 'played' | 'sim' = 'played'): Tournament {
  const index = t.matches.findIndex((m) => m.id === matchId);
  const m = t.matches[index];
  if (!m || t.done || !playable(t).some((x) => x.id === matchId) || (winner !== m.a && winner !== m.b)) return t;
  let sc: [number, number] | null = null;
  if (score) {
    if (!Number.isFinite(score[0]) || !Number.isFinite(score[1])) return t;
    sc = [pts(score[0]), pts(score[1])];
    const mine = winner === m.a ? sc[0] : sc[1], theirs = winner === m.a ? sc[1] : sc[0];
    if (mine < theirs) return t;
  }
  const next = clone(t);
  decide(next, index, winner, sc, how);
  return settle(next);
}

/** An entrant leaves. The games they have not played go to the other side; played results stand. Unknown or repeated: unchanged. */
export function withdraw(t: Tournament, id: string): Tournament {
  if (t.done || !isEntrant(t, id) || out(t, id)) return t;
  const next = clone(t);
  next.withdrawn.push(id);
  return settle(next);
}

// ── simulated games ───────────────────────────────────────────────────────────────────────────────────────────────────────────
/** A simulated game: level seeds are even, and each seed of difference moves the odds this much, inside these limits. */
export const SIM_PER_SEED = 0.07;
export const SIM_MIN = 0.25;
export const SIM_MAX = 0.75;
/** The chance side a wins a simulated game (the better seed is favoured, never certain). */
export function simChance(t: Tournament, m: TMatch): number {
  if (!m.a || !m.b) return 0.5;
  return Math.min(SIM_MAX, Math.max(SIM_MIN, 0.5 + SIM_PER_SEED * (seedOf(t, m.b) - seedOf(t, m.a))));
}
/** Settle every playable game `pick` allows (and the ones they open up) by simulation. A simulated game has no score: none is
 *  made up. The roll depends only on the seed, the tournament and the game, so the order games are settled in changes nothing. */
export function simulateWhere(t: Tournament, pick: (m: TMatch) => boolean, seed: number): Tournament {
  let cur = t;
  for (let guard = 0; guard < 400; guard++) {
    const m = playable(cur).find(pick);
    if (!m) break;
    const aWins = seededRoll(seed, `${cur.id}:${m.id}`) < simChance(cur, m);
    const next = report(cur, m.id, aWins ? m.a! : m.b!, null, 'sim');
    if (next === cur) break;
    cur = next;
  }
  return cur;
}

// ── the table ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface StandingRow {
  id: string;
  /** 1 = first. Every entrant has a different rank. */
  rank: number;
  played: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  /** Left the tournament. */
  out: boolean;
  /** Still able to win it. */
  alive: boolean;
}

/**
 * The table, best first. Every entrant has a different rank (the seed is the last tie-break, so there is never a tie left).
 *   round robin  wins; then wins in the games between the entrants level on wins; then points for minus against; then points
 *                for; then the better seed. An entrant who left is below everyone who stayed.
 *   single       the champion; then whoever is still in (by seed); then by how far they got; then the better seed.
 *   ladder       the rungs, top first.
 * A bye is not a game played. A forfeit counts as a win for the side that went through, with no points.
 */
export function standings(t: Tournament): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  for (const e of t.entrants) rows.set(e.id, { id: e.id, rank: 0, played: 0, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0, out: out(t, e.id), alive: !out(t, e.id) });
  const exit = new Map<string, number>();
  for (const m of t.matches) {
    if (m.winner === null || !m.a || !m.b || m.how === 'bye' || m.how === 'void') continue;
    const loser = m.winner === m.a ? m.b : m.a;
    const w = rows.get(m.winner), l = rows.get(loser);
    if (w) { w.played++; w.wins++; }
    if (l) { l.played++; l.losses++; exit.set(loser, m.round); }
    if (m.score && w && l) {
      const ws = m.winner === m.a ? m.score[0] : m.score[1], ls = m.winner === m.a ? m.score[1] : m.score[0];
      w.pointsFor += ws; w.pointsAgainst += ls; l.pointsFor += ls; l.pointsAgainst += ws;
    }
  }
  const list = [...rows.values()];
  const seed = (r: StandingRow): number => seedOf(t, r.id);
  const diff = (r: StandingRow): number => r.pointsFor - r.pointsAgainst;

  if (t.kind === 'ladder') {
    list.sort((x, y) => t.rungs.indexOf(x.id) - t.rungs.indexOf(y.id));
    for (const r of list) r.alive = !t.done && !r.out;
  } else if (t.kind === 'single') {
    // how far an entrant got: the round they went out in (an entrant who left before losing: the last round they were drawn in)
    const reached = (r: StandingRow): number => {
      if (exit.has(r.id)) return exit.get(r.id)!;
      return t.matches.filter((m) => m.a === r.id || m.b === r.id).reduce((best, m) => Math.max(best, m.round), 0);
    };
    for (const r of list) r.alive = !r.out && !exit.has(r.id) && (!t.done || t.champion === r.id);
    list.sort((x, y) => Number(y.id === t.champion) - Number(x.id === t.champion) || Number(y.alive) - Number(x.alive) || reached(y) - reached(x) || seed(x) - seed(y));
  } else {
    const level = (r: StandingRow): StandingRow[] => list.filter((o) => o.out === r.out && o.wins === r.wins);
    const between = new Map<string, number>();
    for (const r of list) {
      const group = new Set(level(r).map((o) => o.id));
      between.set(r.id, group.size < 2 ? 0 : t.matches.filter((m) => m.winner === r.id && m.a && m.b && group.has(m.a) && group.has(m.b)).length);
    }
    list.sort((x, y) => Number(x.out) - Number(y.out) || y.wins - x.wins || between.get(y.id)! - between.get(x.id)! || diff(y) - diff(x) || y.pointsFor - x.pointsFor || seed(x) - seed(y));
    for (const r of list) r.alive = !t.done && !r.out;
  }
  list.forEach((r, i) => { r.rank = i + 1; });
  return list;
}

// ── the integrity check ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** Everything wrong with a tournament, in words (empty = sound). The tests run this after every step. */
export function problems(t: Tournament): string[] {
  const bad: string[] = [];
  const ids = new Set(t.entrants.map((e) => e.id));
  const seen = new Set<string>();
  for (const m of t.matches) {
    if (seen.has(m.id)) bad.push(`${m.id}: listed twice`);
    seen.add(m.id);
    for (const side of [m.a, m.b]) if (side !== null && side !== NOBODY && !ids.has(side)) bad.push(`${m.id}: ${side} is not an entrant`);
    if (m.a !== null && m.a !== NOBODY && m.a === m.b) bad.push(`${m.id}: an entrant against themselves`);
    if (m.winner !== null) {
      if (m.a === null || m.b === null) bad.push(`${m.id}: decided before both sides were known`);
      if (m.winner !== m.a && m.winner !== m.b && m.winner !== NOBODY) bad.push(`${m.id}: won by someone who was not in it`);
      if (m.winner === NOBODY && m.how !== 'void') bad.push(`${m.id}: nobody won a game that was not void`);
      if (!m.how) bad.push(`${m.id}: decided with no reason`);
      if (m.score && (m.winner === m.a ? m.score[0] < m.score[1] : m.score[1] < m.score[0])) bad.push(`${m.id}: the score says the winner lost`);
    } else {
      if (m.score || m.how) bad.push(`${m.id}: undecided with a result`);
      if (t.done) bad.push(`${m.id}: undecided after the end (an orphan game)`);
      if (m.a !== null && m.b !== null && (m.a === NOBODY || m.b === NOBODY || out(t, m.a) || out(t, m.b))) bad.push(`${m.id}: waiting on a side that cannot play`);
    }
    if (t.kind === 'single' && m.winner !== null && m.round < t.rounds - 1) {
      const next = t.matches.find((x) => x.round === m.round + 1 && x.slot === m.slot >> 1);
      if (!next) bad.push(`${m.id}: nowhere for the winner to go`);
      else if ((m.slot % 2 === 0 ? next.a : next.b) !== m.winner) bad.push(`${m.id}: the winner did not move on`);
    }
  }
  if (t.kind === 'single') {
    for (const m of t.matches) {
      if (m.round === 0) continue;
      for (const [side, feeder] of [[m.a, m.slot * 2], [m.b, m.slot * 2 + 1]] as const) {
        const from = t.matches.find((x) => x.round === m.round - 1 && x.slot === feeder);
        if (!from) bad.push(`${m.id}: a side with no game feeding it`);
        else if (side !== from.winner) bad.push(`${m.id}: a side that did not come from ${from.id}`);
      }
    }
  }
  if (t.kind === 'ladder' && [...t.rungs].sort().join() !== [...ids].sort().join()) bad.push('the rungs do not hold every entrant once');
  if (t.done) {
    if (t.champion !== null && (!ids.has(t.champion) || out(t, t.champion))) bad.push('the champion is not an entrant who stayed');
    if (t.champion === null && t.entrants.some((e) => !out(t, e.id)) && t.kind !== 'single') bad.push('done with no champion while someone stayed');
  } else if (t.champion !== null) bad.push('a champion before the end');
  if (!t.done && playable(t).length === 0) bad.push('not done, and no game can be played');
  return bad;
}
