// lane/hoops-online (bracket1, ADDITIVE): a bracket game seats only its people (`p_start` `humans`), and the host's bracket is relayed
// to the party (`p_cup`). The state machine netd runs (server/netd/src/party.ts), no socket.
import { describe, it, expect } from 'vitest';
import { createParty, connect, handle, type Party, type Claims, type Effects } from '../../server/netd/src/party';
import { CUP_MAX_CHARS, PARTY_FEATURES } from '../../server/netd/src/partyRules';

const T0 = 3_000_000;
let n = 0;
const rand = () => `r${(++n).toString(36)}`;
const adult = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: true });
function join(p: Party, c: Claims) { const r = connect(p, { claims: c }, T0, rand); if (!r.ok) throw new Error(r.reason); return r.member; }
const got = (fx: Effects, peer: string, t: string) => fx.out.filter((o) => o.to.includes(peer) && o.msg.t === t).map((o) => o.msg as Record<string, unknown>);
const party = (k = 4) => { const p = createParty('CUP234', T0); const ms = ['ANA', 'BO', 'CY', 'DEE', 'ED', 'FAY'].slice(0, k).map((x) => join(p, adult(x))); return { p, ms }; };

describe('bracket1: what the server says it speaks', () => {
  it('party1, party2 and bracket1 (lane/city-c10: then city1, made1, additive)', () => { expect(PARTY_FEATURES).toEqual(['party1', 'party2', 'bracket1', 'city1', 'made1', 'br1']); });
});

describe('bracket1: p_start with `humans`', () => {
  it('a friend alone against the AI: humans 1 seats only them, in the room\'s first seat', () => {
    const { p, ms } = party();
    const fx = handle(p, ms[0].peer, { t: 'p_start', mode: 'threevthree', order: [ms[2].peer], humans: 1 }, T0, rand);
    expect(String(got(fx, ms[2].peer, 'p_start')[0].seat)).toMatch(/^h/);
    for (const i of [0, 1, 3]) expect(got(fx, ms[i].peer, 'p_start')[0].seat).toBeNull();
  });
  it('two friends in a 3v3 bracket game: humans 2 seats those two, on opposite teams (h… and net1)', () => {
    const { p, ms } = party();
    const fx = handle(p, ms[0].peer, { t: 'p_start', mode: 'threevthree', order: [ms[1].peer, ms[3].peer], humans: 2 }, T0, rand);
    expect(String(got(fx, ms[1].peer, 'p_start')[0].seat)).toMatch(/^h/);
    expect(got(fx, ms[3].peer, 'p_start')[0].seat).toBe('net1');
    expect(got(fx, ms[0].peer, 'p_start')[0].seat).toBeNull();
  });
  it('humans is clamped to the mode (never more than its seats, never below one); junk is ignored', () => {
    const { p, ms } = party();
    const fx = handle(p, ms[0].peer, { t: 'p_start', mode: 'onevone', humans: 9 }, T0, rand);
    expect(ms.map((m) => got(fx, m.peer, 'p_start')[0].seat).filter((x) => x !== null)).toHaveLength(2);
    const q = party();
    const fx2 = handle(q.p, q.ms[0].peer, { t: 'p_start', mode: 'onevone', humans: 0 }, T0, rand);
    expect(q.ms.map((m) => got(fx2, m.peer, 'p_start')[0].seat).filter((x) => x !== null)).toHaveLength(1);
    const r = party();
    const fx3 = handle(r.p, r.ms[0].peer, { t: 'p_start', mode: 'onevone', humans: 'two' }, T0, rand);
    expect(r.ms.map((m) => got(fx3, m.peer, 'p_start')[0].seat).filter((x) => x !== null)).toHaveLength(2);
  });
  it('MUTATION: without `humans` the seats are exactly party2\'s (3v3 seats everyone up to six)', () => {
    const { p, ms } = party();
    const fx = handle(p, ms[0].peer, { t: 'p_start', mode: 'threevthree' }, T0, rand);
    expect(ms.map((m) => got(fx, m.peer, 'p_start')[0].seat).filter((x) => x !== null)).toHaveLength(4);
  });
  it('the one seated friend\'s result still reaches the party (winners empty = the AI won)', () => {
    const { p, ms } = party();
    const fx = handle(p, ms[0].peer, { t: 'p_start', mode: 'onevone', order: [ms[1].peer], humans: 1 }, T0, rand);
    const room = got(fx, ms[1].peer, 'p_start')[0].room;
    const r = handle(p, ms[1].peer, { t: 'p_result', room, winners: [], score: [11, 8] }, T0 + 120_000, rand);
    expect(got(r, ms[0].peer, 'p_result')[0]).toMatchObject({ winners: [], losers: [ms[1].peer] });
  });
});

describe('bracket1: the host\'s bracket, relayed', () => {
  it('the host sends it; everyone else gets it (not the host); nothing is kept', () => {
    const { p, ms } = party(3);
    const cup = { v: 1, id: 'pc1' };
    const fx = handle(p, ms[0].peer, { t: 'p_cup', cup }, T0, rand);
    expect(got(fx, ms[1].peer, 'p_cup')[0].cup).toEqual(cup);
    expect(got(fx, ms[2].peer, 'p_cup')).toHaveLength(1);
    expect(got(fx, ms[0].peer, 'p_cup')).toHaveLength(0);
    expect(Object.keys(p)).not.toContain('cup');
  });
  it('only the host; never a bracket past the cap, a string or a number; null clears it', () => {
    const { p, ms } = party(3);
    expect(got(handle(p, ms[1].peer, { t: 'p_cup', cup: { v: 1 } }, T0, rand), ms[1].peer, 'p_error')[0].code).toBe('host_only');
    expect(got(handle(p, ms[0].peer, { t: 'p_cup', cup: { x: 'y'.repeat(CUP_MAX_CHARS) } }, T0, rand), ms[0].peer, 'p_error')[0].code).toBe('bad_cup');
    expect(got(handle(p, ms[0].peer, { t: 'p_cup', cup: 'nope' }, T0, rand), ms[0].peer, 'p_error')[0].code).toBe('bad_cup');
    expect(got(handle(p, ms[0].peer, { t: 'p_cup', cup: null }, T0, rand), ms[1].peer, 'p_cup')[0].cup).toBeNull();
  });
});
