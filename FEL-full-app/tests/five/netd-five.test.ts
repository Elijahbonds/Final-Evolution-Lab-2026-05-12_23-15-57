// five-on-five slice 1: netd's ten-seat groundwork. With the owner's switch OFF (the default, and every build deployed today) netd
// answers exactly as before: rooms and parties of six, 5-on-5 a `bad_mode`. With it ON a 5v5 room and a 5v5 party hold ten, and the
// teen / adult rules hold for the new mode: strangers are matched for verified adults only; teens play invited friends, AI in the rest.
import { describe, it, expect, afterEach } from 'vitest';
import { createRoom, join as joinRoom, maxPlayersFor, MAX_PLAYERS, BIG_ROOM_CAPS } from '../../server/netd/src/room';
import {
  PARTY_MAX, PARTY_MAX_FIVE, FIVE_MODE_ID, FIVE_HUMANS, FIVE_FEATURE, FIVE_ONLINE_MODE, ONLINE_MODES, PARTY_FEATURES, ROOM_FEATURES,
  onlineMode, onlineModeGated, partyMaxFor, START_COUNTDOWN_MS, humansFor,
} from '../../server/netd/src/partyRules';
import { createParty, connect, handle, stateFor, inviteOnly, partyMax, type Party, type Claims, type Effects } from '../../server/netd/src/party';
import { QuickQueue, QUICK_MODES, QUICK_FIVE, quickModes } from '../../server/netd/src/quick';
import { acceptQuick, type QuickSocket } from '../../server/netd/src/quickServer';
import { signTicket } from '../../server/netd/src/ticket';

const T0 = 2_000_000;
let n = 0;
const rand = () => `r${(++n).toString(36)}`;
const adult = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: true });
const teen = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: false });
const join = (p: Party, c: Claims | null) => { const r = connect(p, { claims: c }, T0, rand); if (!r.ok) throw new Error(r.reason); return r.member; };
const got = (fx: Effects, peer: string, t: string) => fx.out.filter((o) => o.to.includes(peer) && o.msg.t === t).map((o) => o.msg);

describe('with the switch OFF nothing changes (the build deployed today)', () => {
  it('every room holds six, whatever mode it names', () => {
    expect(MAX_PLAYERS).toBe(6);
    for (const mode of ['onevone', 'threevthree', 'adventure_br', 'carnival', FIVE_MODE_ID, 'unknown']) {
      expect(maxPlayersFor(mode), mode).toBe(6);
      const r = createRoom('r', mode, T0);
      for (let i = 0; i < 6; i++) expect(joinRoom(r, `p${i}`, T0).ok).toBe(true);
      expect(joinRoom(r, 'seventh', T0)).toEqual({ ok: false, reason: 'full' });
    }
  });
  it('a room made by older code (no cap on it) still holds six', () => {
    const r = createRoom('r', 'threevthree', T0); delete r.cap;
    for (let i = 0; i < 6; i++) joinRoom(r, `p${i}`, T0);
    expect(joinRoom(r, 'seventh', T0)).toEqual({ ok: false, reason: 'full' });
  });
  it('the mode lists, the features and the party cap are what they were', () => {
    expect(ONLINE_MODES.map((m) => [m.id, m.humans])).toEqual([['onevone', 2], ['threevthree', 6], ['karate', 2], ['adventure_br', 6]]);
    expect(Object.keys(QUICK_MODES)).toEqual(['onevone', 'threevthree', 'adventure_br']); expect(quickModes()).toEqual(['onevone', 'threevthree', 'adventure_br']);
    expect(PARTY_FEATURES).not.toContain(FIVE_FEATURE); expect(ROOM_FEATURES).not.toContain(FIVE_FEATURE);
    expect(PARTY_MAX).toBe(6); expect(partyMaxFor(10, false)).toBe(6); expect(partyMaxFor(undefined, true)).toBe(6); expect(partyMaxFor(8, true)).toBe(6);
    expect(onlineMode(FIVE_MODE_ID)).toBeNull(); expect(onlineModeGated(FIVE_MODE_ID, false)).toBeNull();
    for (const m of ONLINE_MODES) { expect(onlineModeGated(m.id, false)).toBe(m); expect(onlineModeGated(m.id, true)).toBe(m); }
    expect(humansFor(ONLINE_MODES[0], ['party2'])).toBe(2); expect(humansFor(ONLINE_MODES[1], ['party2'])).toBe(6);
  });
  it('a party is six, serialises as before, and cannot start 5-on-5', () => {
    const p = createParty('ABC234', T0);
    expect('max' in p).toBe(false); expect(partyMax(p)).toBe(6);
    const host = join(p, adult('H'));
    for (let i = 0; i < 5; i++) join(p, adult(`A${i}`));
    expect(connect(p, { claims: adult('X') }, T0, rand)).toEqual({ ok: false, reason: 'full' });
    expect((stateFor(p, host.peer) as { max: number }).max).toBe(6);
    expect(got(handle(p, host.peer, { t: 'p_start', mode: FIVE_MODE_ID }, T0, rand), host.peer, 'p_error')[0]).toMatchObject({ code: 'bad_mode' });
    expect(p.start).toBeNull();
  });
  it('the pickup queue does not know 5-on-5', () => {
    const q = new QuickQueue();
    expect(q.join({ id: 'a', pub: 'a', mode: FIVE_MODE_ID, at: T0 })).toBe('bad_mode');
    expect(q.rule(FIVE_MODE_ID)).toBeUndefined(); expect(q.modes()).toEqual(['onevone', 'threevthree', 'adventure_br']);
    expect(q.rule('threevthree')).toEqual({ humans: 6, fillMs: 30_000 }); expect(q.rule('onevone')).toEqual({ humans: 2, fillMs: 20_000 });
  });
});

describe('with the switch ON: a 5v5 room holds ten; 1v1 and 3v3 rooms are still six', () => {
  it('room caps by mode', () => {
    expect(BIG_ROOM_CAPS).toEqual({ fivevfive: 10 });
    expect(maxPlayersFor(FIVE_MODE_ID, true)).toBe(10);
    for (const mode of ['onevone', 'threevthree', 'adventure_br', 'unknown', 'toString', '__proto__']) expect(maxPlayersFor(mode, true), mode).toBe(6);
    const five = createRoom('r5', FIVE_MODE_ID, T0, true);
    for (let i = 0; i < 10; i++) expect(joinRoom(five, `p${i}`, T0).ok).toBe(true);
    expect(joinRoom(five, 'eleventh', T0)).toEqual({ ok: false, reason: 'full' });
    const three = createRoom('r3', 'threevthree', T0, true);
    for (let i = 0; i < 6; i++) expect(joinRoom(three, `p${i}`, T0).ok).toBe(true);
    expect(joinRoom(three, 'seventh', T0)).toEqual({ ok: false, reason: 'full' });
  });
  it('a party asked for at ten holds ten; one not asked for is six', () => {
    expect(partyMaxFor(PARTY_MAX_FIVE, true)).toBe(10);
    const p = createParty('TEN234', T0, partyMaxFor(10, true));
    const host = join(p, adult('H'));
    for (let i = 0; i < 9; i++) join(p, adult(`A${i}`));
    expect(connect(p, { claims: adult('X') }, T0, rand)).toEqual({ ok: false, reason: 'full' });
    expect((stateFor(p, host.peer) as { max: number; members: unknown[] }).max).toBe(10);
    expect((stateFor(p, host.peer) as { members: unknown[] }).members).toHaveLength(10);
  });
  it('"Start together" seats ten: the host runs it, the rest take net1…net9 in join order', () => {
    const p = createParty('TEN235', T0, 10);
    const host = join(p, adult('H'));
    const others = Array.from({ length: 9 }, (_, i) => join(p, adult(`A${i}`)));
    const fx = handle(p, host.peer, { t: 'p_start', mode: FIVE_MODE_ID }, T0, rand, { seal: null, fiveOn: true });
    const mine = got(fx, host.peer, 'p_start')[0];
    expect(mine).toMatchObject({ mode: FIVE_MODE_ID, title: '5-on-5', path: FIVE_ONLINE_MODE.path, inMs: START_COUNTDOWN_MS });
    expect(String(mine.seat)).toMatch(/^h/);
    expect(others.map((m) => got(fx, m.peer, 'p_start')[0].seat)).toEqual(['net1', 'net2', 'net3', 'net4', 'net5', 'net6', 'net7', 'net8', 'net9']);
    expect(new Set(fx.out.filter((o) => o.msg.t === 'p_start').map((o) => o.msg.room)).size).toBe(1);
  });
  it('a six party starting 5-on-5 seats its six: the other four seats are the AI\'s', () => {
    const p = createParty('SIX234', T0);
    const host = join(p, adult('H'));
    const others = Array.from({ length: 5 }, (_, i) => join(p, adult(`A${i}`)));
    const fx = handle(p, host.peer, { t: 'p_start', mode: FIVE_MODE_ID }, T0, rand, { seal: null, fiveOn: true });
    expect(others.map((m) => got(fx, m.peer, 'p_start')[0].seat)).toEqual(['net1', 'net2', 'net3', 'net4', 'net5']);
    expect(FIVE_HUMANS - p.start!.seats.size).toBe(4);
  });
  it('3v3 from a ten party still seats six; the other four sit it out', () => {
    const p = createParty('TEN236', T0, 10);
    const host = join(p, adult('H'));
    const others = Array.from({ length: 9 }, (_, i) => join(p, adult(`A${i}`)));
    const fx = handle(p, host.peer, { t: 'p_start', mode: 'threevthree' }, T0, rand, { seal: null, fiveOn: true });
    expect(others.map((m) => got(fx, m.peer, 'p_start')[0].seat)).toEqual(['net1', 'net2', 'net3', 'net4', 'net5', null, null, null, null]);
  });
});

describe('teens and adults in the new mode (enforced by netd, never by a client)', () => {
  it('TEENS: invited friends only — a party with a teen is invite-only at any size, a newcomer knocks, and a teen has no text or voice', () => {
    const p = createParty('TEEN23', T0, 10);
    const host = join(p, teen('T'));
    expect(inviteOnly(p)).toBe(true);
    const friend = connect(p, { claims: adult('F') }, T0, rand);
    expect(friend.ok && friend.member.admitted).toBe(false);                               // waits at the door
    expect((stateFor(p, host.peer) as { knocking: unknown[] }).knocking).toHaveLength(1);
    handle(p, host.peer, { t: 'p_admit', peer: friend.ok ? friend.member.peer : '' }, T0, rand);
    expect(friend.ok && friend.member.admitted).toBe(true);
    expect(got(handle(p, host.peer, { t: 'p_chat', text: 'hello' }, T0, rand), host.peer, 'p_error')[0]).toMatchObject({ code: 'text_adults_only' });
    // the teen's game: the party's two humans are seated, the other eight seats are the AI's — nobody else can be in that room's seats
    const fx = handle(p, host.peer, { t: 'p_start', mode: FIVE_MODE_ID }, T0, rand, { seal: null, fiveOn: true });
    expect([...p.start!.seats.values()].filter(Boolean)).toHaveLength(2);
    expect(got(fx, host.peer, 'p_start')[0].room).toMatch(/^pt-TEEN23-/);
  });
  it('TEENS: a ten party is still closed to a stranger who has the code until the host lets them in; the door holds four', () => {
    const p = createParty('TEEN24', T0, 10);
    join(p, teen('T'));
    for (let i = 0; i < 4; i++) expect(connect(p, { claims: adult(`S${i}`) }, T0, rand).ok).toBe(true);
    expect(connect(p, { claims: adult('S5') }, T0, rand)).toEqual({ ok: false, reason: 'door_full' });
  });
  it('STRANGERS: the pickup queue matches ten at once, or fills with bots after its wait', () => {
    expect(QUICK_FIVE).toEqual({ humans: 10, fillMs: 45_000 });
    const q = new QuickQueue(() => true);
    expect(q.modes()).toEqual(['onevone', 'threevthree', 'adventure_br', FIVE_MODE_ID]);
    for (let i = 0; i < 11; i++) expect(q.join({ id: `p${i}`, pub: `pub${i}`, mode: FIVE_MODE_ID, at: T0 + i })).toBeNull();
    const ms = q.tick(T0 + 100, rand);
    expect(ms).toHaveLength(1); expect(ms[0].seats).toHaveLength(10); expect(ms[0].bots).toBe(0); expect(ms[0].path).toBe(FIVE_ONLINE_MODE.path);
    expect(ms[0].seats.map((s) => s.seat!.replace(/^h.*/, 'h'))).toEqual(['h', 'net1', 'net2', 'net3', 'net4', 'net5', 'net6', 'net7', 'net8', 'net9']);
    expect(q.size(FIVE_MODE_ID)).toBe(1);
    expect(q.tick(T0 + 10 + 44_000, rand)).toEqual([]);
    const [solo] = q.tick(T0 + 10 + 45_000, rand);
    expect(solo).toMatchObject({ room: '', bots: 9 });
    // 1v1 and 3v3 on the same queue are untouched
    q.join({ id: 'a', pub: 'a', mode: 'onevone', at: T0 }); q.join({ id: 'b', pub: 'b', mode: 'onevone', at: T0 });
    expect(q.tick(T0 + 1, rand)[0].seats).toHaveLength(2);
  });

  // the socket shell itself: who is refused before the queue is ever asked
  const SECRET = 'five-test-secret';
  const old = { five: process.env.NETD_FIVE_ON, secret: process.env.PARTY_TICKET_SECRET };
  afterEach(() => {
    if (old.five === undefined) delete process.env.NETD_FIVE_ON; else process.env.NETD_FIVE_ON = old.five;
    if (old.secret === undefined) delete process.env.PARTY_TICKET_SECRET; else process.env.PARTY_TICKET_SECRET = old.secret;
  });
  function fakeSocket() {
    const sent: Record<string, unknown>[] = []; const on: Record<string, (raw?: unknown) => void> = {};
    let closed = false;
    const ws: QuickSocket = {
      readyState: 1, send: (d) => { sent.push(JSON.parse(d)); }, close: () => { closed = true; ws.readyState = 3; on.close?.(); },
      on: ((ev: string, fn: (raw?: unknown) => void) => { on[ev] = fn; }) as QuickSocket['on'],
    };
    return { ws, sent, hello: (mode: string, ticket: unknown) => on.message(JSON.stringify({ t: 'q_hello', v: 1, mode, ticket })), isClosed: () => closed, drop: () => on.close?.() };
  }
  const ticket = (who: string, isAdult: boolean) => signTicket({ uid: `uid-${who}`, pub: `pub-${who}`, name: who, adult: isAdult, exp: Date.now() + 60_000 }, SECRET);

  it('STRANGERS: a teen, a guest and a forged ticket are refused 5-on-5 pickup games (`adults_only`); a verified adult waits in the queue', () => {
    process.env.NETD_FIVE_ON = '1'; process.env.PARTY_TICKET_SECRET = SECRET;
    const t = fakeSocket(); acceptQuick(t.ws); t.hello(FIVE_MODE_ID, ticket('teen', false));
    expect(t.sent).toEqual([{ t: 'q_refused', reason: 'adults_only' }]); expect(t.isClosed()).toBe(true);
    const g = fakeSocket(); acceptQuick(g.ws); g.hello(FIVE_MODE_ID, undefined);
    expect(g.sent).toEqual([{ t: 'q_refused', reason: 'adults_only' }]);
    const f = fakeSocket(); acceptQuick(f.ws); f.hello(FIVE_MODE_ID, signTicket({ uid: 'u', pub: 'p', name: 'X', adult: true, exp: Date.now() + 60_000 }, 'wrong-secret'));
    expect(f.sent).toEqual([{ t: 'q_refused', reason: 'adults_only' }]);
    const a = fakeSocket(); acceptQuick(a.ws); a.hello(FIVE_MODE_ID, ticket('grown', true));
    expect(a.sent[0]).toMatchObject({ t: 'q_wait', mode: FIVE_MODE_ID, waiting: 1 }); expect(a.isClosed()).toBe(false);
    a.drop();   // leaves the queue
  });
  it('with the switch off the same adult is told `bad_mode`, and 3v3 still queues', () => {
    delete process.env.NETD_FIVE_ON; process.env.PARTY_TICKET_SECRET = SECRET;
    const a = fakeSocket(); acceptQuick(a.ws); a.hello(FIVE_MODE_ID, ticket('grown2', true));
    expect(a.sent).toEqual([{ t: 'q_refused', reason: 'bad_mode' }]);
    const b = fakeSocket(); acceptQuick(b.ws); b.hello('threevthree', ticket('grown3', true));
    expect(b.sent[0]).toMatchObject({ t: 'q_wait', mode: 'threevthree', waiting: 1 });
    b.drop();
  });
});
