// quality pass 21 (audit Phase 14): the tournament model. Headless: nothing here was played. These pin the rules: every size of
// every format completes, byes go to the top seeds only, no game is ever stranded, a withdrawal forfeits what was not played,
// the table never leaves a tie, and the same inputs always give the same tournament.
import { describe, expect, it } from 'vitest';
import {
  NOBODY, SIM_MAX, SIM_MIN, TOURNAMENT_FORMATS, formatById, makeTournament, nextMatchFor, playable, problems, report, schedule, seedOrder,
  seededRoll, simChance, simulateWhere, singleFormatFor, standings, withdraw, type Tournament, type TournamentFormatId,
} from './model';

const field = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `e${i + 1}`, name: `Entrant ${i + 1}` }));
const make = (format: TournamentFormatId, n: number, id = 't'): Tournament => makeTournament({ id, format, entrants: field(n) })!;
const sound = (t: Tournament): void => expect(problems(t), `${t.format} ${t.entrants.length}`).toEqual([]);
/** Play every game, the better seed (or `pick`) winning, checking the tournament is sound after each one. */
function playOut(t: Tournament, pick: (a: string, b: string) => string = (a) => a): Tournament {
  let cur = t;
  for (let guard = 0; guard < 300 && !cur.done; guard++) {
    const m = playable(cur)[0];
    expect(m, 'a game to play while not done').toBeTruthy();
    const next = report(cur, m.id, pick(m.a!, m.b!), pick(m.a!, m.b!) === m.a ? [11, 7] : [7, 11]);
    expect(next).not.toBe(cur);
    cur = next; sound(cur);
  }
  return cur;
}
const EVERY: Array<[TournamentFormatId, number]> = TOURNAMENT_FORMATS.flatMap((f) => Array.from({ length: f.max - f.min + 1 }, (_, i) => [f.id, f.min + i] as [TournamentFormatId, number]));

describe('the formats are data', () => {
  it('five formats: three brackets, a table for 3 to 6 and a ladder day', () => {
    expect(TOURNAMENT_FORMATS.map((f) => [f.id, f.kind, f.min, f.max, f.size ?? null])).toEqual([
      ['single4', 'single', 3, 4, 4], ['single8', 'single', 5, 8, 8], ['single16', 'single', 9, 16, 16], ['roundRobin', 'roundRobin', 3, 6, null], ['ladderDay', 'ladder', 3, 8, null],
    ]);
    for (let n = 3; n <= 16; n++) expect(singleFormatFor(n)!.size).toBe(n <= 4 ? 4 : n <= 8 ? 8 : 16);
    expect(singleFormatFor(2)).toBeUndefined(); expect(singleFormatFor(17)).toBeUndefined(); expect(formatById('nope')).toBeUndefined();
  });
  it('refuses entrants that do not fit: too few, too many, a repeat, an empty id, the empty-side marker', () => {
    for (const f of TOURNAMENT_FORMATS) {
      expect(makeTournament({ id: 't', format: f.id, entrants: field(f.min - 1) })).toBeNull();
      expect(makeTournament({ id: 't', format: f.id, entrants: field(f.max + 1) })).toBeNull();
    }
    expect(makeTournament({ id: 't', format: 'single4', entrants: [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }, { id: 'c', name: 'C' }] })).toBeNull();
    expect(makeTournament({ id: 't', format: 'single4', entrants: [{ id: '', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }] })).toBeNull();
    expect(makeTournament({ id: 't', format: 'single4', entrants: [{ id: NOBODY, name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }] })).toBeNull();
    expect(makeTournament({ id: '', format: 'single4', entrants: field(4) })).toBeNull();
  });
});

describe('every size of every format', () => {
  it('starts sound, completes with a champion, and never strands a game on the way', () => {
    expect(EVERY.length).toBe(2 + 4 + 8 + 4 + 6);
    for (const [format, n] of EVERY) {
      const t = make(format, n);
      sound(t); expect(t.done).toBe(false);
      for (const pick of [(a: string) => a, (_a: string, b: string) => b, (a: string, b: string) => (seededRoll(7, a + b) < 0.5 ? a : b)]) {
        const end = playOut(t, pick);
        expect(end.done, `${format} ${n}`).toBe(true);
        expect(end.entrants.some((e) => e.id === end.champion), `${format} ${n}`).toBe(true);
        expect(end.matches.every((m) => m.winner !== null)).toBe(true);
        expect(playable(end)).toEqual([]);
        const table = standings(end);
        expect(table[0].id).toBe(end.champion);
        expect(table.map((r) => r.rank)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      }
    }
  });
  it('is deterministic: the same calls give the same tournament, and the starting one is not changed by playing it', () => {
    for (const [format, n] of EVERY) {
      const t = make(format, n);
      const before = JSON.stringify(t);
      const a = playOut(t, (x, y) => (seededRoll(3, x + y) < 0.5 ? x : y)), b = playOut(make(format, n), (x, y) => (seededRoll(3, x + y) < 0.5 ? x : y));
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      expect(JSON.stringify(t)).toBe(before);
    }
  });
});

describe('single elimination: seeding and byes', () => {
  it('the bracket order keeps seeds 1 and 2 apart until the final, and seed 1 meets the last seed', () => {
    expect(seedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(seedOrder(16)).toEqual([1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11]);
    for (const size of [4, 8, 16]) {
      const o = seedOrder(size);
      expect([...o].sort((a, b) => a - b)).toEqual(Array.from({ length: size }, (_, i) => i + 1));
      expect(o.indexOf(1) < size / 2).toBe(true); expect(o.indexOf(2) >= size / 2).toBe(true);
      for (let i = 0; i < size; i += 2) expect(o[i] + o[i + 1]).toBe(size + 1);
    }
  });
  it('byes are fair: exactly the top seeds sit out round one, one bye each, and no first-round game is empty', () => {
    for (const f of TOURNAMENT_FORMATS.filter((x) => x.kind === 'single')) {
      for (let n = f.min; n <= f.max; n++) {
        const t = make(f.id, n);
        const byes = t.matches.filter((m) => m.how === 'bye');
        expect(byes.every((m) => m.round === 0)).toBe(true);
        expect(byes.map((m) => m.winner).sort()).toEqual(Array.from({ length: f.size! - n }, (_, i) => `e${i + 1}`).sort());
        expect(t.matches.some((m) => m.how === 'void')).toBe(false);
        // a bye is not a game: it is not in the table
        for (const r of standings(t)) expect(r.played).toBe(0);
        // whoever had a bye is already in round two
        for (const m of byes) expect(t.matches.some((x) => x.round === 1 && (x.a === m.winner || x.b === m.winner))).toBe(true);
      }
    }
  });
  it('the top seed wins when the better seed always wins, and the table follows how far each got', () => {
    const end = playOut(make('single8', 8));
    expect(end.champion).toBe('e1');
    expect(standings(end).map((r) => r.id)).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8']);
    expect(standings(end).map((r) => [r.wins, r.losses]).slice(0, 3)).toEqual([[3, 0], [2, 1], [1, 1]]);
  });
});

describe('round robin', () => {
  it('everyone meets everyone once; nobody plays twice in a round; with an odd number each sits out exactly one round', () => {
    for (let n = 3; n <= 6; n++) {
      const t = make('roundRobin', n);
      expect(t.matches.length).toBe((n * (n - 1)) / 2);
      const pairs = new Set(t.matches.map((m) => [m.a, m.b].sort().join('|')));
      expect(pairs.size).toBe(t.matches.length);
      expect(t.rounds).toBe(n % 2 ? n : n - 1);
      for (let r = 0; r < t.rounds; r++) {
        const inRound = t.matches.filter((m) => m.round === r).flatMap((m) => [m.a, m.b]);
        expect(new Set(inRound).size).toBe(inRound.length);
        expect(inRound.length).toBe(n % 2 ? n - 1 : n);
      }
      if (n % 2) for (const e of t.entrants) expect(Array.from({ length: t.rounds }, (_, r) => r).filter((r) => !t.matches.some((m) => m.round === r && (m.a === e.id || m.b === e.id))).length).toBe(1);
    }
  });
  it('tie-breaks: wins, then the games between those level, then the points gap, then points for, then the seed', () => {
    // three entrants, each wins one (a circle): level on wins and on the games between them, so the points gap decides
    let t = make('roundRobin', 3);
    const play = (a: string, b: string, sa: number, sb: number) => {
      const m = t.matches.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))!;
      t = report(t, m.id, sa >= sb ? a : b, m.a === a ? [sa, sb] : [sb, sa]);
    };
    play('e1', 'e2', 11, 9); play('e2', 'e3', 11, 2); play('e1', 'e3', 5, 11);
    expect(t.done).toBe(true);
    // gaps: e1 +2 −6 = −4, e2 −2 +9 = +7, e3 −9 +6 = −3
    expect(standings(t).map((r) => r.id)).toEqual(['e2', 'e3', 'e1']);
    expect(t.champion).toBe('e2');

    // two level on wins: the one who won the game between them is above, whatever the points say
    t = make('roundRobin', 4);
    play('e1', 'e4', 11, 0); play('e2', 'e3', 11, 0); play('e1', 'e3', 11, 0); play('e2', 'e4', 11, 10); play('e1', 'e2', 1, 2); play('e3', 'e4', 11, 0);
    expect(t.done).toBe(true);
    expect(standings(t).slice(0, 2).map((r) => [r.id, r.wins])).toEqual([['e2', 3], ['e1', 2]]);
    const lvl = standings(t).slice(2).map((r) => [r.id, r.wins]);
    expect(lvl).toEqual([['e3', 1], ['e4', 0]]);

    // nothing to separate them at all (no scores given): the better seed
    t = make('roundRobin', 3);
    for (const [w, l] of [['e1', 'e2'], ['e2', 'e3'], ['e3', 'e1']]) { const m = t.matches.find((x) => [x.a, x.b].includes(w) && [x.a, x.b].includes(l))!; t = report(t, m.id, w); }
    expect(standings(t).map((r) => r.id)).toEqual(['e1', 'e2', 'e3']);
    expect(standings(t).map((r) => r.rank)).toEqual([1, 2, 3]);
  });
});

describe('ladder day', () => {
  it('one round per entrant; neighbours meet; a challenger who wins takes the higher rung', () => {
    let t = make('ladderDay', 4);
    expect(t.rungs).toEqual(['e1', 'e2', 'e3', 'e4']); expect(t.rounds).toBe(4);
    expect(playable(t).map((m) => [m.a, m.b])).toEqual([['e1', 'e2'], ['e3', 'e4']]);
    t = report(t, 'r0m0', 'e2'); expect(t.rungs).toEqual(['e1', 'e2', 'e3', 'e4']);   // the round is not over yet
    t = report(t, 'r0m1', 'e3');
    expect(t.rungs).toEqual(['e2', 'e1', 'e3', 'e4']); expect(t.round).toBe(1);
    expect(playable(t).map((m) => [m.a, m.b])).toEqual([['e1', 'e3']]);
    sound(t);
  });
  it('the bottom rung can climb to the top by winning every game (even and odd fields)', () => {
    for (let n = 3; n <= 8; n++) {
      const last = `e${n}`;
      const end = playOut(make('ladderDay', n), (a, b) => (a === last || b === last ? last : a));
      expect(end.champion, `${n}`).toBe(last);
      expect(end.rungs[0]).toBe(last);
    }
  });
  it('the holders keep their rungs when the higher rung always wins', () => {
    const end = playOut(make('ladderDay', 6));
    expect(end.rungs).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6']); expect(end.champion).toBe('e1');
  });
});

describe('entering results', () => {
  it('refuses (same object back): an unknown game, a decided one, one not ready, an outsider, a score that says the winner lost', () => {
    const t = make('single4', 4);
    expect(report(t, 'nope', 'e1')).toBe(t);
    expect(report(t, 'r1m0', 'e1')).toBe(t);                 // the final is not ready
    expect(report(t, 'r0m0', 'e2')).toBe(t);                 // e2 is in the other game
    expect(report(t, 'r0m0', 'e1', [3, 9])).toBe(t);         // the score says e4 won
    expect(report(t, 'r0m0', 'e1', [Number.NaN, 1])).toBe(t);
    const t1 = report(t, 'r0m0', 'e1', [9, 9]);              // a level score with a named winner is allowed
    expect(t1.matches[0]).toMatchObject({ winner: 'e1', score: [9, 9], how: 'played' });
    expect(report(t1, 'r0m0', 'e4')).toBe(t1);               // no second result
    const done = playOut(t1);
    expect(report(done, 'r1m0', 'e1')).toBe(done);
    expect(withdraw(done, 'e1')).toBe(done);
  });
  it('the schedule is by round then place, and the next game for an entrant is theirs', () => {
    const t = make('single8', 8);
    expect(schedule(t).map((m) => m.id)).toEqual(['r0m0', 'r0m1', 'r0m2', 'r0m3', 'r1m0', 'r1m1', 'r2m0']);
    expect(nextMatchFor(t, 'e8')!.id).toBe('r0m0');
    expect(nextMatchFor(report(t, 'r0m0', 'e1'), 'e8')).toBeNull();
  });
});

describe('withdrawals', () => {
  it('a bracket: the other side goes through, a later game is not stranded, and a played result stands', () => {
    let t = make('single4', 4);
    t = withdraw(t, 'e4');
    expect(t.matches[0]).toMatchObject({ winner: 'e1', how: 'walkover', score: null });
    sound(t);
    t = report(t, 'r0m1', 'e2', [11, 5]);
    t = withdraw(t, 'e2');                                   // left after winning: the final is forfeited
    expect(t.done).toBe(true); expect(t.champion).toBe('e1');
    expect(t.matches[1]).toMatchObject({ winner: 'e2', score: [11, 5], how: 'played' });
    sound(t);
    expect(withdraw(make('single4', 4), 'nobody')).toMatchObject({ withdrawn: [] });
    const once = withdraw(make('single4', 4), 'e1');
    expect(withdraw(once, 'e1')).toBe(once);
  });
  it('a bracket: an entrant who leaves while waiting for an opponent forfeits when the opponent arrives', () => {
    let t = make('single8', 7);                              // e1 has a bye and waits in round two
    t = withdraw(t, 'e1');
    sound(t); expect(t.done).toBe(false);
    t = report(t, nextMatchFor(t, 'e4')!.id, 'e4');
    expect(t.matches.find((m) => m.round === 1 && m.slot === 0)).toMatchObject({ winner: 'e4', how: 'walkover' });
    sound(t);
    expect(playOut(t).champion).not.toBe('e1');
  });
  it('a bracket where both sides of a game left one after the other: the second forfeits the next round, and the last one standing takes the title', () => {
    let t = make('single4', 4);
    t = withdraw(withdraw(t, 'e1'), 'e4');
    expect(t.matches[0]).toMatchObject({ winner: 'e4', how: 'walkover' });   // e4 went through when e1 left, then left too
    sound(t);
    t = report(t, 'r0m1', 'e3');
    expect(t.done).toBe(true); expect(t.champion).toBe('e3'); sound(t);
    // everyone tries to leave: the last one standing has already won, so there is always a champion
    let all = make('single4', 3);
    for (const e of ['e1', 'e2', 'e3']) all = withdraw(all, e);
    expect(all.done).toBe(true); expect(all.champion).toBe('e3'); expect(all.withdrawn).toEqual(['e1', 'e2']); sound(all);
  });
  it('a table: unplayed games are forfeited, played ones stand, and whoever left is below everyone who stayed', () => {
    let t = make('roundRobin', 4);
    const m = t.matches.find((x) => x.a === 'e1' && x.b === 'e4')!;
    t = report(t, m.id, 'e1', [11, 3]);
    t = withdraw(t, 'e1');
    sound(t);
    expect(t.matches.find((x) => x.id === m.id)).toMatchObject({ winner: 'e1', how: 'played' });
    expect(t.matches.filter((x) => x.how === 'walkover').map((x) => x.winner).sort()).toEqual(['e2', 'e3']);
    const end = playOut(t);
    expect(end.champion).not.toBe('e1');
    expect(standings(end).at(-1)).toMatchObject({ id: 'e1', out: true });
    for (let n = 3; n <= 6; n++) for (let k = 1; k <= n; k++) {
      let x = make('roundRobin', n);
      for (let i = 1; i <= k; i++) { x = withdraw(x, `e${i}`); sound(x); }
      x = playOut(x);
      expect(x.done).toBe(true);
      expect(x.champion).toBe(`e${Math.min(k + 1, n)}`);   // the last one standing has won before they can leave
    }
  });
  it('a ladder: whoever left drops to the bottom, is drawn no more, and the day still ends', () => {
    let t = make('ladderDay', 5);
    t = withdraw(t, 'e1');
    expect(t.matches.find((m) => m.id === 'r0m0')).toMatchObject({ winner: 'e2', how: 'walkover' });
    t = report(t, 'r0m1', 'e3');
    expect(t.rungs).toEqual(['e2', 'e3', 'e4', 'e5', 'e1']);
    sound(t);
    const end = playOut(t);
    expect(end.matches.filter((m) => m.round > 0).some((m) => m.a === 'e1' || m.b === 'e1')).toBe(false);
    expect(end.champion).toBe('e2'); expect(end.rungs.at(-1)).toBe('e1');
    let two = make('ladderDay', 3);
    two = withdraw(withdraw(two, 'e1'), 'e2');
    expect(two.done).toBe(true); expect(two.champion).toBe('e3'); sound(two);
  });
  it('any mix of results and withdrawals, in every format and size, stays sound and ends', () => {
    for (const [format, n] of EVERY) for (let seed = 1; seed <= 6; seed++) {
      let t = make(format, n, `mix${seed}`);
      for (let step = 0; step < 300 && !t.done; step++) {
        const roll = seededRoll(seed, `${format}${n}:${step}`);
        const staying = t.entrants.filter((e) => !t.withdrawn.includes(e.id));
        if (roll < 0.15 && staying.length) t = withdraw(t, staying[Math.floor(roll / 0.15 * staying.length)].id);
        else { const m = playable(t)[0]; if (m) t = report(t, m.id, roll < 0.6 ? m.a! : m.b!); }
        sound(t);
      }
      expect(t.done, `${format} ${n} seed ${seed}`).toBe(true);
      expect(t.matches.every((m) => m.winner !== null)).toBe(true);
    }
  });
});

describe('simulated games', () => {
  it('the better seed is favoured and never certain; a simulated game carries no made-up score', () => {
    const t = make('single16', 16);
    for (const m of t.matches.filter((x) => x.round === 0)) { const p = simChance(t, m); expect(p).toBeGreaterThanOrEqual(SIM_MIN); expect(p).toBeLessThanOrEqual(SIM_MAX); expect(p).toBeGreaterThan(0.5); }
    const end = simulateWhere(t, () => true, 99);
    expect(end.done).toBe(true); sound(end);
    expect(end.matches.every((m) => m.how === 'sim' && m.score === null)).toBe(true);
  });
  it('the same seed gives the same tournament whatever order the games are settled in, and another seed can differ', () => {
    const t = make('single8', 8);
    const straight = simulateWhere(t, () => true, 5);
    const lateFirst = simulateWhere(simulateWhere(t, (m) => m.slot >= 2, 5), () => true, 5);
    expect(lateFirst.matches.map((m) => m.winner)).toEqual(straight.matches.map((m) => m.winner));
    const champs = new Set(Array.from({ length: 40 }, (_, s) => simulateWhere(t, () => true, s).champion));
    expect(champs.size).toBeGreaterThan(1);
    // over many seeds the top seed wins more often than the bottom one
    const wins = (id: string) => Array.from({ length: 300 }, (_, s) => simulateWhere(t, () => true, s + 1000).champion).filter((c) => c === id).length;
    expect(wins('e1')).toBeGreaterThan(wins('e8'));
  });
  it('only the games picked are settled', () => {
    const t = simulateWhere(make('single8', 8), (m) => m.a !== 'e1' && m.b !== 'e1', 5);
    expect(t.done).toBe(false);
    expect(playable(t).every((m) => m.a === 'e1' || m.b === 'e1')).toBe(true);
    sound(t);
  });
});

describe('the integrity check sees a broken tournament (control)', () => {
  it('names a stranded game, a winner from outside and a winner who did not move on', () => {
    const t = playOut(make('single4', 4));
    expect(problems({ ...t, matches: t.matches.map((m, i) => (i === 2 ? { ...m, winner: null, score: null, how: null } : m)) }).join(' ')).toMatch(/orphan/);
    expect(problems({ ...t, matches: t.matches.map((m, i) => (i === 0 ? { ...m, winner: 'e2' } : m)) }).join(' ')).toMatch(/not in it/);
    expect(problems({ ...t, matches: t.matches.map((m, i) => (i === 2 ? { ...m, a: 'e4' } : m)) }).join(' ')).toMatch(/did not move on|did not come from/);
  });
});
