// lane/hoops-online: LAST FORM STANDING with friends — the host page's bracket, driven by netd's p_result.
import { describe, it, expect } from 'vitest';
import { cupAfterResult, forfeitAbsent, nextCupGame, partyCup } from './cup';
import { teamById } from '@/lib/hoops/lastForm';

const members = [{ peer: 'pA', name: 'Ana' }, { peer: 'pB', name: 'Bo' }, { peer: 'pC', name: 'Cy' }];
const here = new Set(['pA', 'pB', 'pC']);
const cup = (size: 4 | 8 = 4, ms = members) => partyCup({ id: 'pc1', mode: 'onevone', size, members: ms, tier: 'pro', seed: 11 });

describe('Last Form Standing with friends', () => {
  it('one team per member (the host first), bots fill, an online bracket', () => {
    const c = cup();
    expect(c.online).toBe(true);
    expect(c.teams.filter((t) => t.human).map((t) => t.peer)).toEqual(['pA', 'pB', 'pC']);
    expect(c.teams.filter((t) => !t.human)).toHaveLength(1);
  });
  it('a friend against a bot seats that friend alone (humans 1) at the bot\'s level; two friends seat both (humans 2)', () => {
    const c = cup();
    const g = nextCupGame(c, here)!;
    const m = c.matches[g.index];
    const people = [teamById(c, m.a), teamById(c, m.b)].filter((t) => t?.human).length;
    expect(g.humans).toBe(people);
    expect(g.order).toHaveLength(people);
    if (people === 1) expect(g.tier).not.toBeNull(); else expect(g.tier).toBeNull();
  });
  it('the result decides the game: a friend in the winners takes it; nobody (the friend lost to the AI) is the bot\'s', () => {
    const c = cup();
    const g = nextCupGame(c, here)!;
    const m = c.matches[g.index];
    const human = [teamById(c, m.a), teamById(c, m.b)].find((t) => t?.human)!;
    const won = cupAfterResult(c, g, { winners: [human.peer!], score: [11, 4] });
    expect(won.matches[g.index].winner).toBe(human.id);
    if (g.humans === 1) {
      const lost = cupAfterResult(c, g, { winners: [], score: [11, 9] });
      expect(teamById(lost, lost.matches[g.index].winner)?.human).toBe(false);
      expect(lost.matches[g.index].score).toEqual(m.a === human.id ? [9, 11] : [11, 9]);
    }
  });
  it('MUTATION: a result naming nobody in a friend-vs-friend game changes nothing', () => {
    const c = partyCup({ id: 'pc2', mode: 'onevone', size: 4, members: [...members, { peer: 'pD', name: 'Dee' }], tier: 'pro', seed: 3 });
    const g = nextCupGame(c, new Set(['pA', 'pB', 'pC', 'pD']))!;
    expect(g.humans).toBe(2);
    expect(cupAfterResult(c, g, { winners: [], score: null })).toBe(c);
  });
  it('a member who left the party forfeits: the other side goes through', () => {
    const c = cup();
    const g = nextCupGame(c, here)!;
    const gone = g.order[0];
    const f = forfeitAbsent(c, new Set([...here].filter((p) => p !== gone)));
    expect(f.matches[g.index].winner).not.toBeNull();
    expect(teamById(f, f.matches[g.index].winner)?.peer).not.toBe(gone);
  });
});
