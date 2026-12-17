// lane/city-c10 (phase 10, Together): the netd side of the city presence, Watch and the made-game room, on the state machine netd
// runs (server/netd/src/party.ts → together.ts) — every safety rule is server-side, so it is tested here, not on a client.
import { describe, it, expect } from 'vitest';
import { createParty, connect, disconnect, remove, handle, type Party, type Claims, type Effects } from '../../server/netd/src/party';
import { PARTY_FEATURES, RATE, START_COUNTDOWN_MS } from '../../server/netd/src/partyRules';
import { CITY_CLAMP, MADE_MAX, TOGETHER_FEATURES, WATCH_MAX_MS, cleanLook, cleanMadeRef, cleanPlace } from '../../server/netd/src/togetherRules';
import { CITY_RECT } from '@/lib/adventure/city/cityLayout';
import { v1Area } from '@/lib/adventure/venice/hubWorld';
import { applyFrame, EMPTY_PARTY } from '@/lib/party/social/state';

const T0 = 5_000_000;
let n = 0;
const rand = () => `r${(++n).toString(36)}`;
const adult = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: true });
const teen = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: false });
const got = (fx: Effects, peer: string, t: string) => fx.out.filter((o) => o.to.includes(peer) && o.msg.t === t).map((o) => o.msg);
const LOOK = { skin: '#AA7744', hair: '#111111', top: '#00e5ff', bottom: '#0b1220', shoes: '#a855f7' };

/** A party of adults (the host lets a teen in: a party with a teen is invite-only). */
function party(...who: Claims[]): { p: Party; peers: string[] } {
  const p = createParty('ABCDEF', T0);
  const peers: string[] = [];
  for (const c of who) {
    const r = connect(p, { claims: c }, T0, rand);
    if (!r.ok) throw new Error(r.reason);
    if (!r.member.admitted) handle(p, peers[0], { t: 'p_admit', peer: r.member.peer }, T0, rand);
    peers.push(r.member.peer);
  }
  return { p, peers };
}
const city = (p: Party, peer: string, x: number, z: number, extra: Record<string, unknown> = {}, now = T0) => handle(p, peer, { t: 'p_city', on: true, x, z, yaw: 0.5, act: 'walk', ...extra }, now, rand);

describe('pins', () => {
  it('the build names city1 and made1 after the party features (additive)', () => {
    expect(PARTY_FEATURES.slice(0, 3)).toEqual(['party1', 'party2', 'bracket1']);
    for (const f of TOGETHER_FEATURES) expect(PARTY_FEATURES).toContain(f);
  });
  it('the clamp box holds the whole city and Venice\'s park', () => {
    for (const r of [CITY_RECT, v1Area()]) {
      expect(r.minX).toBeGreaterThanOrEqual(CITY_CLAMP.minX); expect(r.maxX).toBeLessThanOrEqual(CITY_CLAMP.maxX);
      expect(r.minZ).toBeGreaterThanOrEqual(CITY_CLAMP.minZ); expect(r.maxZ).toBeLessThanOrEqual(CITY_CLAMP.maxZ);
    }
  });
  it('a city place sends at most ~12 a second, sustained (a page sends 10)', () => {
    expect(RATE.city.burst / (RATE.city.perMs / 1000)).toBe(12);
  });
});

describe('p_city: presence, party only', () => {
  it('a place reaches only the party members who are in the city too, stamped with the sender', () => {
    const { p, peers: [a, b, c] } = party(adult('ANA'), adult('BO'), adult('CY'));
    // nobody else is in the city yet: the frame goes nowhere
    expect(city(p, a, 10, 20).out.flatMap((o) => o.to)).toEqual([]);
    city(p, b, 0, 0);
    const fx = city(p, a, 11, 21);
    expect(got(fx, b, 'p_city')).toEqual([{ t: 'p_city', from: a, x: 11, z: 21, yaw: 0.5, act: 'walk' }]);
    expect(got(fx, c, 'p_city')).toEqual([]);   // C is not in the city (in a game, in the menus)
    expect(got(fx, a, 'p_city')).toEqual([]);   // never echoed to the sender
  });
  it('clamps and rounds the place; anything else in the frame is dropped; a spoofed `from` is replaced', () => {
    const { p, peers: [a, b] } = party(adult('ANA'), adult('BO'));
    city(p, b, 0, 0);
    const fx = city(p, a, 1e9, -1e9, { yaw: 7, act: 'fly', from: 'mEVIL', name: 'HACKER', text: 'hi', z2: 4, x: 3.1234567 });
    const m = got(fx, b, 'p_city')[0];
    expect(m).toEqual({ t: 'p_city', from: a, x: 3.1, z: CITY_CLAMP.minZ, yaw: Number(((7 - 2 * Math.PI)).toFixed(2)), act: 'idle' });
    expect(cleanPlace({ x: 'a', z: 1 }, true)).toBeNull();
    expect(cleanPlace({ x: NaN, z: 1 }, true)).toBeNull();
    expect(got(city(p, a, Number.POSITIVE_INFINITY, 0), a, 'p_error')[0]).toMatchObject({ code: 'bad_place' });
  });
  it('an adult\'s look rides along (hex only, five keys); a TEEN\'s never does, whatever the page sends', () => {
    const { p, peers: [a, t, b] } = party(adult('ANA'), teen('TEE'), adult('BO'));
    city(p, b, 0, 0);
    const fromAdult = got(city(p, a, 1, 1, { look: { ...LOOK, extra: '#ffffff', top: 'red' } }), b, 'p_city')[0];
    expect(fromAdult.look).toEqual({ skin: '#aa7744', hair: '#111111', bottom: '#0b1220', shoes: '#a855f7' });
    const fromTeen = got(city(p, t, 2, 2, { look: LOOK }), b, 'p_city')[0];
    expect(fromTeen).toBeDefined();
    expect('look' in fromTeen).toBe(false);
    expect(cleanLook({ top: '#zzzzzz' })).toBeNull();
  });
  it('a teen gets presence (position only): no text and no voice travel with it, and their chat rules are unchanged', () => {
    const { p, peers: [a, t] } = party(adult('ANA'), teen('TEE'));
    city(p, a, 0, 0);
    const m = got(city(p, t, 5, 5, { text: 'free words', name: 'X' }), a, 'p_city')[0];
    expect(Object.keys(m).sort()).toEqual(['act', 'from', 't', 'x', 'yaw', 'z']);
    expect(got(handle(p, t, { t: 'p_chat', text: 'hi' }, T0, rand), t, 'p_error')[0]).toMatchObject({ code: 'text_adults_only' });
    expect(got(handle(p, t, { t: 'p_voice', on: true }, T0, rand), t, 'p_error')[0]).toMatchObject({ code: 'voice_adults_only' });
  });
  it('blocks hold both ways: a blocked member\'s place never reaches the blocker, nor the blocker\'s them', () => {
    const { p, peers: [a, b, c] } = party(adult('ANA'), adult('BO'), adult('CY'));
    city(p, a, 0, 0); city(p, b, 0, 0); city(p, c, 0, 0);
    handle(p, a, { t: 'p_block', pub: 'pub-BO' }, T0, rand);
    expect(got(city(p, b, 1, 1), a, 'p_city')).toEqual([]);
    expect(got(city(p, a, 1, 1), b, 'p_city')).toEqual([]);
    expect(got(city(p, b, 2, 2), c, 'p_city')).toHaveLength(1);
  });
  it('rate-limited: past the bucket a frame is dropped quietly (no error flood), and refills', () => {
    const { p, peers: [a, b] } = party(adult('ANA'), adult('BO'));
    city(p, b, 0, 0);
    let relayed = 0, errors = 0;
    for (let i = 0; i < 60; i++) { const fx = city(p, a, i, 0, {}, T0 + i); relayed += got(fx, b, 'p_city').length; errors += got(fx, a, 'p_error').length; }
    expect(relayed).toBe(RATE.city.burst);
    expect(errors).toBe(0);
    expect(got(city(p, a, 1, 1, {}, T0 + RATE.city.perMs + 100), b, 'p_city')).toHaveLength(1);
  });
  it('leaving: p_city on:false tells the others; a dropped socket clears the flag; a knocking member sends nothing', () => {
    const { p, peers: [a, b] } = party(adult('ANA'), adult('BO'));
    city(p, a, 0, 0); city(p, b, 0, 0);
    expect(got(handle(p, a, { t: 'p_city', on: false }, T0, rand), b, 'p_city_gone')).toEqual([{ t: 'p_city_gone', from: a }]);
    expect(got(city(p, b, 1, 1), a, 'p_city')).toEqual([]);
    disconnect(p, b, T0);
    expect(p.members.get(b)!.city).toBe(false);
    // a teen in the party makes it invite-only: a newcomer knocks and can send nothing until let in
    const { p: q, peers: [h] } = party(adult('HOST'), teen('TEE'));
    const k = connect(q, { claims: adult('NEW') }, T0, rand);
    if (!k.ok) throw new Error('refused');
    expect(k.member.admitted).toBe(false);
    city(q, h, 0, 0);
    expect(got(city(q, k.member.peer, 1, 1), k.member.peer, 'p_error')[0]).toMatchObject({ code: 'waiting' });
  });
  it('nothing is kept: after a relay the party holds no position, path or look', () => {
    const { p, peers: [a, b] } = party(adult('ANA'), adult('BO'));
    city(p, b, 0, 0); city(p, a, 12.5, 7.5, { look: LOOK });
    const json = JSON.stringify([...p.members.values()].map((m) => ({ ...m, blocks: [...m.blocks] })));
    expect(json).not.toMatch(/12\.5|#aa7744|look/i);
  });
});

describe('p_watch: the receive-only seat', () => {
  it('none before a game is in play; the room, path and a w… seat once it is; none after its result or past WATCH_MAX_MS', () => {
    const { p, peers: [a, b, c] } = party(adult('ANA'), adult('BO'), adult('CY'));
    expect(got(handle(p, c, { t: 'p_watch' }, T0, rand), c, 'p_watch')[0]).toEqual({ t: 'p_watch', none: true });
    handle(p, a, { t: 'p_start', mode: 'onevone' }, T0, rand);
    // during the countdown: none yet
    expect(got(handle(p, c, { t: 'p_watch' }, T0 + 1000, rand), c, 'p_watch')[0]).toEqual({ t: 'p_watch', none: true });
    const at = T0 + START_COUNTDOWN_MS + 10;
    const w = got(handle(p, c, { t: 'p_watch' }, at, rand), c, 'p_watch')[0];
    expect(w).toMatchObject({ mode: 'onevone', path: '/play/onevone', room: p.start!.room, playing: [a, b] });
    expect(String(w.peer)).toMatch(/^w/);
    expect(got(handle(p, c, { t: 'p_watch' }, T0 + START_COUNTDOWN_MS + WATCH_MAX_MS + 1, rand), c, 'p_watch')[0]).toEqual({ t: 'p_watch', none: true });
    const seat = p.start!.seats.get(a)!;
    handle(p, a, { t: 'p_result', room: p.start!.room, winners: [seat], score: [21, 15] }, at + 10, rand);
    expect(got(handle(p, c, { t: 'p_watch' }, at + 20, rand), c, 'p_watch')[0]).toEqual({ t: 'p_watch', none: true });
  });
});

describe('p_made: the made-game room (§4e Stage B)', () => {
  it('names the StudioModeDef id and version, a netd room, and seats in join order; one game at a time', () => {
    const { p, peers: [a, b, c] } = party(adult('ANA'), adult('BO'), teen('TEE'));
    const fx = handle(p, a, { t: 'p_made', def: 'mode_abc123', ver: 1 }, T0, rand);
    const m = got(fx, c, 'p_made')[0].made as Record<string, unknown>;
    expect(m).toMatchObject({ def: 'mode_abc123', ver: 1, max: MADE_MAX });
    expect(String(m.room)).toMatch(/^mg-ABCDEF-/);
    handle(p, b, { t: 'p_made', def: 'mode_abc123', ver: 1 }, T0, rand);
    const third = got(handle(p, c, { t: 'p_made', def: 'mode_abc123', ver: 1 }, T0, rand), a, 'p_made')[0].made as { players: Array<{ peer: string; seat: string }> };
    expect(third.players.map((x) => x.peer)).toEqual([a, b, c]);
    expect(third.players[0].seat).toMatch(/^h/);
    expect(third.players.slice(1).map((x) => x.seat)).toEqual(['net1', 'net2']);
    // another game (or another version) while people are in this one: refused
    expect(got(handle(p, b, { t: 'p_made', def: 'mode_abc123', ver: 2 }, T0, rand), b, 'p_error')[0]).toMatchObject({ code: 'made_busy' });
    // leaving frees the seat; the last one out closes the room
    handle(p, b, { t: 'p_made', leave: true }, T0, rand);
    const d = got(handle(p, b, { t: 'p_made', def: 'mode_abc123', ver: 1 }, T0, rand), b, 'p_made')[0].made as { players: Array<{ seat: string }> };
    expect(d.players.map((x) => x.seat).slice(1).sort()).toEqual(['net1', 'net2']);
    handle(p, a, { t: 'p_made', leave: true }, T0, rand); handle(p, b, { t: 'p_made', leave: true }, T0, rand);
    expect(got(handle(p, c, { t: 'p_made', leave: true }, T0, rand), a, 'p_made')[0]).toEqual({ t: 'p_made', made: null });
  });
  it('a member who leaves the party leaves the room; malformed refs are refused', () => {
    const { p, peers: [a, b] } = party(adult('ANA'), adult('BO'));
    handle(p, a, { t: 'p_made', def: 'g1', ver: 3 }, T0, rand);
    handle(p, b, { t: 'p_made', def: 'g1', ver: 3 }, T0, rand);
    const fx = remove(p, a, T0);
    expect((got(fx, b, 'p_made')[0].made as { players: Array<{ peer: string }> }).players.map((x) => x.peer)).toEqual([b]);
    for (const bad of [{ def: '', ver: 1 }, { def: 'a b', ver: 1 }, { def: 'ok', ver: 0 }, { def: 'ok', ver: 1.5 }, { def: 'x'.repeat(65), ver: 1 }]) expect(cleanMadeRef(bad)).toBeNull();
  });
});

describe('compatibility', () => {
  it('OLD CLIENT, NEW SERVER: a client that never says p_city gets no p_city; the frames it may see change nothing in its state', () => {
    const { p, peers: [a, old] } = party(adult('ANA'), adult('OLD'));
    city(p, a, 1, 1);
    // the old page never sent p_city: it is not in the city room
    expect(got(city(p, a, 2, 2), old, 'p_city')).toEqual([]);
    // p_made goes to every live member: the old client's reader ignores it, as it ignores any frame it does not know
    const s = { ...EMPTY_PARTY, status: 'live' as const };
    for (const f of [{ t: 'p_made', made: null }, { t: 'p_city', from: a, x: 1, z: 1 }, { t: 'p_city_gone', from: a }, { t: 'p_watch', none: true }]) {
      expect(applyFrame(s, f, new Set(), T0)).toBe(s);
    }
  });
  it('the party\'s own messages are unchanged (unknown messages still answer unknown_message)', () => {
    const { p, peers: [a] } = party(adult('ANA'), adult('BO'));
    expect(got(handle(p, a, { t: 'p_whatever' }, T0, rand), a, 'p_error')[0]).toEqual({ t: 'p_error', code: 'unknown_message', got: 'p_whatever' });
  });
});
