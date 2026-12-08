// lane/hoops-online LAST FORM STANDING: the bracket.
import { describe, it, expect } from 'vitest';
import {
  BOT_CREWS, SEED_ORDER, alive, isHumanMatch, makeCup, matchHref, nextHumanMatch, parseCup, playable, record, roundName, rounds,
  scoreLine, seeded, simulate, simulateBots, teamById, targetFor,
} from './lastForm';

const cup8 = (humans = [{ name: 'Eli' }]) => makeCup({ id: 'lfT', mode: 'onevone', size: 8, humans, tier: 'pro', seed: 7 });

describe('Last Form Standing: the draw', () => {
  it('8 teams: 7 games in three rounds — FIRST FORM, EVOLVED, FINAL FORM', () => {
    const c = cup8();
    expect(c.teams).toHaveLength(8); expect(c.matches).toHaveLength(7); expect(rounds(8)).toBe(3);
    expect([0, 1, 2].map((r) => roundName(8, r))).toEqual(['FIRST FORM', 'EVOLVED', 'FINAL FORM']);
    expect([0, 1].map((r) => roundName(4, r))).toEqual(['EVOLVED', 'FINAL FORM']);
  });
  it('the person is seed 1 (meets the last seed first); bots fill the rest with original crew names', () => {
    const c = cup8();
    expect(c.teams[0]).toMatchObject({ human: true, name: 'ELI' });
    expect(c.matches[0]).toMatchObject({ a: 't1', b: 't8' });
    for (const t of c.teams.slice(1)) { expect(t.human).toBe(false); expect(BOT_CREWS).toContain(t.name); }
    expect(new Set(c.teams.map((t) => t.name)).size).toBe(8);
  });
  it('two people are spread apart: they can only meet in the final', () => {
    const c = cup8([{ name: 'A' }, { name: 'B' }]);
    const firstRound = c.matches.filter((m) => m.round === 0);
    const half = (id: string) => Math.floor(firstRound.findIndex((m) => m.a === id || m.b === id) / 2);
    expect(half('t1')).not.toBe(half('t2'));
    expect(SEED_ORDER[8]).toHaveLength(8);
  });
  it('the top half of the bot seeds play a level above the pick', () => {
    const c = cup8();
    expect(c.teams.slice(1, 4).every((t) => t.tier === 'elite')).toBe(true);
    expect(c.teams.slice(4).every((t) => t.tier === 'pro')).toBe(true);
  });
});

describe('Last Form Standing: playing it', () => {
  it('a win moves you on; the bots\' games settle themselves; your next game is the next one with you in it', () => {
    let c = simulateBots(cup8(), seeded(3));
    expect(c.matches.filter((m) => m.round === 0 && m.winner)).toHaveLength(3);   // the three bot games of the first round
    const i = nextHumanMatch(c)!;
    expect(i).toBe(0);
    c = record(c, i, 't1', [11, 6]);
    c = simulateBots(c, seeded(4));
    const j = nextHumanMatch(c)!;
    expect(c.matches[j].round).toBe(1);
    expect([c.matches[j].a, c.matches[j].b]).toContain('t1');
  });
  it('a loss knocks you out and the bracket plays to a champion without you', () => {
    let c = simulateBots(cup8(), seeded(3));
    c = record(c, 0, 't8', [9, 11]);
    expect(alive(c, 't1')).toBe(false);
    c = simulateBots(c, seeded(9));
    expect(c.champion).not.toBeNull(); expect(c.champion).not.toBe('t1');
    expect(nextHumanMatch(c)).toBeNull();
  });
  it('win three and you are the last form standing', () => {
    let c = simulateBots(cup8(), seeded(3));
    for (let k = 0; k < 3; k++) { const i = nextHumanMatch(c)!; c = simulateBots(record(c, i, 't1', [11, 5]), seeded(k)); }
    expect(c.champion).toBe('t1');
  });
  it('record ignores a game not ready, already decided, or a winner not in it', () => {
    const c = cup8();
    expect(record(c, 6, 't1', [11, 0])).toBe(c);          // the final has no teams yet
    expect(record(c, 0, 't5', [11, 0])).toBe(c);          // t5 is not in game 0
    const d = record(c, 0, 't1', [11, 3]);
    expect(record(d, 0, 't8', [11, 3])).toBe(d);          // decided
  });
  it('simulate: a stronger level wins more often, scores to the mode\'s target', () => {
    let eliteWins = 0;
    for (let s = 0; s < 400; s++) {
      const c = makeCup({ id: 'x', mode: 'threevthree', size: 4, humans: [], tier: 'rookie', seed: s });
      // 4 bots: seeds 1–2 elite? no — top half a step up from rookie: pro; seeds 3–4 rookie. Game 0 is seed 1 v seed 4.
      const d = simulate(c, 0, seeded(s * 31 + 1));
      if (d.matches[0].winner === 't1') eliteWins++;
      const sc = d.matches[0].score!;
      expect(Math.max(...sc)).toBe(targetFor('threevthree'));
      expect(Math.min(...sc)).toBeLessThan(targetFor('threevthree'));
    }
    expect(eliteWins / 400).toBeGreaterThan(0.6);
  });
});

describe('Last Form Standing: the links and the store format', () => {
  it('your game opens the mode against the bot\'s level, the bracket and the game named', () => {
    const c = cup8();
    const href = matchHref(c, 0);
    expect(href).toMatch(/^\/play\/onevone\?/);
    const q = new URLSearchParams(href.split('?')[1]);
    expect(q.get('cup')).toBe('lfT'); expect(q.get('m')).toBe('0'); expect(q.get('tier')).toBe(teamById(c, 't8')!.tier);
    expect(isHumanMatch(c, c.matches[0])).toBe(true);
    expect(playable(c)).toEqual([0, 1, 2, 3]);
  });
  it('the score line and the stored round trip; junk is null', () => {
    const c = record(cup8(), 0, 't1', [11, 7]);
    expect(scoreLine(c, c.matches[0])).toBe('ELI 11–7');
    expect(parseCup(JSON.stringify(c))).toEqual(c);
    for (const junk of ['', '{}', 'nope', JSON.stringify({ ...c, v: 2 }), JSON.stringify({ ...c, matches: [] })]) expect(parseCup(junk)).toBeNull();
  });
});
