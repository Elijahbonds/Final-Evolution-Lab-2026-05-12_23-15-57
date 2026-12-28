// netd-redeploy (2026-12-26): where seat tickets come from, and the bigger party. Everything that hands a page a seat in a match room
// hands it the ticket for that seat too — the party's Start together (and the bench for a member with no seat), Watch, a made-game
// room, a pickup match — and the app carries it to the match room's door on the page's address. With no secret configured, and for
// a page built before this, every frame is byte for byte what it was. End to end: a ticket a party hands out opens the room; nothing
// else does once seats are required.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createParty, connect, handle, stateFor, seatExtras, watcherPeer, type Party, type Claims, type Effects, type PartyEnv } from '../../server/netd/src/party';
import { PARTY_MAX, PARTY_MAX_FIVE, partyMaxFor, START_COUNTDOWN_MS } from '../../server/netd/src/partyRules';
import { signSeat, readSeat, signTicket, SEAT_TTL_MS } from '../../server/netd/src/ticket';
import { limitsFromEnv } from '../../server/netd/src/relay';
import { RoomServer, type RoomSocket } from '../../server/netd/src/roomServer';
import { acceptQuick, type QuickSocket } from '../../server/netd/src/quickServer';
import { applyFrame, EMPTY_PARTY, partyCap } from '../../lib/party/social/state';
import { readWatch } from '../../lib/party/social/together';
import { quickHref } from '../../lib/net/quickMatch';
import { watchHref, madeHrefs } from '../../lib/adventure/city/cityPresence';
import { NetdTransport, seatTicketFrom, FINAL_REFUSALS } from '../../lib/net/NetdTransport';

const SECRET = 'test-secret-not-a-real-one';
const T0 = 1_766_000_000_000;
let n = 0;
const rand = () => `r${(++n).toString(36)}`;
const adult = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: true });
const teen = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: false });
const join = (p: Party, c: Claims | null) => { const r = connect(p, { claims: c }, T0, rand); if (!r.ok) throw new Error(r.reason); return r.member; };
const got = (fx: Effects, peer: string, t: string) => fx.out.filter((o) => o.to.includes(peer) && o.msg.t === t).map((o) => o.msg);
const signing: PartyEnv = { seal: null, seat: (room, peer) => signSeat(room, peer, T0 + SEAT_TTL_MS, SECRET) };
const plain: PartyEnv = { seal: null };

describe('Start together hands each member the ticket for THEIR seat', () => {
  const start = (env: PartyEnv, people = 3) => {
    const p = createParty('ABC234', T0);
    const members = [join(p, adult('H')), ...Array.from({ length: people - 1 }, (_, i) => join(p, adult(`A${i}`)))];
    const fx = handle(p, members[0].peer, { t: 'p_start', mode: 'onevone' }, T0, rand, env);
    return { p, members, fx };
  };
  it('with no secret on the server the frame is what it always was (no `st`, no `watch`)', () => {
    const { p, members, fx } = start(plain);
    for (const m of members) {
      const f = got(fx, m.peer, 'p_start')[0];
      expect(Object.keys(f).sort()).toEqual(['id', 'inMs', 'mode', 'path', 'room', 'seat', 't', 'title']);
    }
    expect(seatExtras(p.start!.room, 'foe', 'wx', plain)).toEqual({}); expect(seatExtras(p.start!.room, null, 'wx', undefined)).toEqual({});
  });
  it('with the secret: a seated member gets `st` for their own seat in this room; the member with no seat gets a signed bench', () => {
    const { p, members, fx } = start(signing);
    const room = p.start!.room;
    const [h, g, out] = members.map((m) => got(fx, m.peer, 'p_start')[0]);
    expect(readSeat(h.st, SECRET)).toEqual({ v: 1, room, peer: h.seat, exp: T0 + SEAT_TTL_MS }); expect(String(h.seat)).toMatch(/^h/);
    expect(readSeat(g.st, SECRET)).toMatchObject({ room, peer: 'foe' });
    expect(h.watch).toBeUndefined(); expect(g.watch).toBeUndefined();
    expect(out.seat).toBeNull(); expect(out.st).toBeUndefined();
    const w = out.watch as { peer: string; st: string };
    expect(w.peer).toBe(watcherPeer(p.start!.id, members[2].peer)); expect(w.peer).toMatch(/^w[A-Za-z0-9_-]{1,23}$/);
    expect(readSeat(w.st, SECRET)).toMatchObject({ room, peer: w.peer });
  });
  it('a seat passed on by someone sitting out comes with its ticket', () => {
    const { p, members } = start(signing);
    const fx = handle(p, members[1].peer, { t: 'p_decline', id: p.start!.id }, T0 + 100, rand, signing);
    const f = got(fx, members[2].peer, 'p_start')[0];
    expect(f.seat).toBe('foe'); expect(readSeat(f.st, SECRET)).toMatchObject({ room: p.start!.room, peer: 'foe' });
  });
  it('Watch and a made-game room carry tickets too; a teen is handed a seat like anyone (the ticket says nothing about a person)', () => {
    const p = createParty('ABC234', T0);
    const h = join(p, adult('H')), a = join(p, adult('A')), b = join(p, adult('B'));
    handle(p, h.peer, { t: 'p_start', mode: 'onevone' }, T0, rand, signing);
    const w = got(handle(p, b.peer, { t: 'p_watch' }, T0 + START_COUNTDOWN_MS + 10, rand, signing), b.peer, 'p_watch')[0];
    expect(readSeat(w.st, SECRET)).toMatchObject({ room: p.start!.room, peer: w.peer }); expect(String(w.peer)).toMatch(/^w/);
    expect(got(handle(p, b.peer, { t: 'p_watch' }, T0 + START_COUNTDOWN_MS + 20, rand, plain), b.peer, 'p_watch')[0].st).toBeUndefined();
    const fx1 = handle(p, h.peer, { t: 'p_made', def: 'mode_x', ver: 1 }, T0, rand, signing);
    const mine = got(fx1, h.peer, 'p_made')[0] as { made: { room: string; players: { seat: string }[] }; st: string; watch: { peer: string; st: string } };
    expect(readSeat(mine.st, SECRET)).toMatchObject({ room: mine.made.room, peer: mine.made.players[0].seat });
    const theirs = got(fx1, a.peer, 'p_made')[0] as { st?: string; watch: { peer: string; st: string } };
    expect(theirs.st).toBeUndefined(); expect(readSeat(theirs.watch.st, SECRET)).toMatchObject({ room: mine.made.room, peer: theirs.watch.peer });
    expect(theirs.watch.peer).not.toBe(mine.watch.peer);
    const fx2 = handle(p, a.peer, { t: 'p_made', def: 'mode_x', ver: 1 }, T0, rand, signing);
    expect(readSeat(got(fx2, a.peer, 'p_made')[0].st, SECRET)).toMatchObject({ room: mine.made.room, peer: 'net1' });
    // without a signer the made room is one frame for everybody, as before
    const one = handle(p, b.peer, { t: 'p_made', def: 'mode_x', ver: 1 }, T0, rand, plain).out.filter((o) => o.msg.t === 'p_made');
    expect(one).toHaveLength(1); expect(Object.keys(one[0].msg)).toEqual(['t', 'made']);
    const q = createParty('TEEN23', T0); const th = join(q, teen('T')); join(q, null);
    const tf = got(handle(q, th.peer, { t: 'p_start', mode: 'onevone' }, T0, rand, signing), th.peer, 'p_start')[0];
    expect(Buffer.from(String(tf.st).split('.')[0], 'base64url').toString()).not.toMatch(/uid|pub|name|adult/);
  });
});

describe('a pickup match hands out the seat\'s ticket', () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  it('q_match carries `st` for the seat when the server has the secret', () => {
    vi.stubEnv('PARTY_TICKET_SECRET', SECRET);
    const sock = () => { const got: Record<string, unknown>[] = []; const h: Record<string, ((raw?: unknown) => void)[]> = {}; const ws = { readyState: 1, send: (d: string) => { got.push(JSON.parse(d)); }, close: () => { ws.readyState = 3; }, on: (e: string, f: (raw?: unknown) => void) => { (h[e] ??= []).push(f); return ws; } }; return { ws: ws as unknown as QuickSocket, got, say: (m: unknown) => h.message.forEach((f) => f(JSON.stringify(m))) }; };
    const a = sock(), b = sock();
    acceptQuick(a.ws); acceptQuick(b.ws);
    const exp = Date.now() + 60_000;
    a.say({ t: 'q_hello', v: 1, mode: 'onevone', ticket: signTicket({ uid: 'u-a', pub: 'pub-qa', name: 'A', adult: true, exp }, SECRET) });
    b.say({ t: 'q_hello', v: 1, mode: 'onevone', ticket: signTicket({ uid: 'u-b', pub: 'pub-qb', name: 'B', adult: true, exp }, SECRET) });
    const ma = a.got.find((m) => m.t === 'q_match')!, mb = b.got.find((m) => m.t === 'q_match')!;
    expect(ma.room).toBe(mb.room); expect(String(ma.room)).toMatch(/^qm-/);
    expect(readSeat(ma.st, SECRET)).toMatchObject({ room: ma.room, peer: ma.seat }); expect(readSeat(mb.st, SECRET)).toMatchObject({ room: mb.room, peer: 'foe' });
    expect(quickHref({ mode: 'onevone', path: '/play/onevone', room: String(mb.room), seat: 'foe', bots: 0, st: String(mb.st) })).toContain(`&st=${mb.st}`);
    expect(quickHref({ mode: 'onevone', path: '/play/onevone', room: 'qm-1', seat: 'foe', bots: 0 })).toBe('/play/onevone?net=qm-1&peer=foe&qm=1');   // as before
  });
});

describe('the app carries the ticket to the door', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const st = signSeat('pt-ABC234-x', 'foe', T0 + SEAT_TTL_MS, SECRET);
  it('the party page keeps `st` and the bench from a start frame, and drops anything that is not a ticket', () => {
    const base = { t: 'p_start', id: 'i1', mode: 'onevone', title: '1v1', path: '/play/onevone', room: 'pt-ABC234-x', inMs: 5000 };
    const live = { ...EMPTY_PARTY, status: 'live' as const };
    expect(applyFrame(live, { ...base, seat: 'foe', st }, new Set(), T0).start).toMatchObject({ seat: 'foe', st });
    const sat = applyFrame(live, { ...base, seat: null, watch: { peer: 'wi1m9', st } }, new Set(), T0).start!;
    expect(sat.watch).toEqual({ peer: 'wi1m9', st }); expect(sat.st).toBeUndefined();
    const old = applyFrame(live, { ...base, seat: 'foe' }, new Set(), T0).start!;
    expect('st' in old).toBe(false); expect('watch' in old).toBe(false);
    for (const bad of ['<script>', 'a b.c', 'nodot', 'x'.repeat(2000) + '.y', 7, null]) {
      expect('st' in applyFrame(live, { ...base, seat: 'foe', st: bad }, new Set(), T0).start!).toBe(false);
      expect('watch' in applyFrame(live, { ...base, seat: null, watch: { peer: 'wok', st: bad } }, new Set(), T0).start!).toBe(false);
    }
    expect('watch' in applyFrame(live, { ...base, seat: null, watch: { peer: 'hHOST', st } }, new Set(), T0).start!).toBe(false);   // a bench is a w… peer only
  });
  it('Watch and the made room\'s links carry it', () => {
    const w = readWatch({ id: 'i', mode: 'onevone', title: 't', path: '/play/onevone', room: 'pt-A-1', playing: [], peer: 'wabc', st })!;
    expect(w.st).toBe(st); expect(watchHref(w, 'ven.court')).toContain(`&st=${st}`);
    expect('st' in readWatch({ id: 'i', mode: 'onevone', title: 't', path: '/play/onevone', room: 'pt-A-1', playing: [], peer: 'wabc' })!).toBe(false);
    const made = { id: 'k1', def: 'd', ver: 1, room: 'mg-A-1', players: [{ peer: 'm1', seat: 'h9' }], max: 6 };
    expect(madeHrefs('tok', made, 'm1', 'wmine', true)).toEqual({ join: '/play/shared/tok?net=mg-A-1&peer=h9&party=1&from=city&spot=com.portals', watch: '/play/shared/tok?net=mg-A-1&peer=wmine&party=1&from=city&spot=com.portals' });
    const signed = madeHrefs('tok', { ...made, st, watch: { peer: 'wsrv', st } }, 'm1', 'wmine', true)!;
    expect(signed.join).toBe(`/play/shared/tok?net=mg-A-1&peer=h9&party=1&from=city&spot=com.portals&st=${st}`);
    expect(signed.watch).toBe(`/play/shared/tok?net=mg-A-1&peer=wsrv&party=1&from=city&spot=com.portals&st=${st}`);
  });
  it('the match socket sends `&st=` from the page\'s address, and nothing when there is none; a refused seat is final', () => {
    expect(seatTicketFrom(`?net=r&peer=foe&st=${st}`)).toBe(st);
    for (const q of ['', '?net=r', '?st=', '?st=nodot', '?st=a%20b.c', `?st=${'x'.repeat(1100)}.y`]) expect(seatTicketFrom(q)).toBe('');
    const urls: string[] = [];
    class Ws { static OPEN = 1; readyState = 0; onopen = null; onmessage = null; onclose = null; onerror = null; constructor(u: string) { urls.push(u); } send() {} close() {} }
    vi.stubGlobal('WebSocket', Ws);
    new NetdTransport({ url: 'wss://netd.example', roomId: 'r', peerId: 'foe', mode: 'onevone', seatTicket: st }).close();
    new NetdTransport({ url: 'wss://netd.example', roomId: 'r', peerId: 'foe', mode: 'onevone', seatTicket: '' }).close();
    new NetdTransport({ url: 'wss://netd.example', roomId: 'r', peerId: 'foe', mode: 'onevone' }).close();   // no window here: none
    expect(urls[0]).toBe(`wss://netd.example/?room=r&peer=foe&mode=onevone&st=${st}`);
    expect(urls[1]).toBe('wss://netd.example/?room=r&peer=foe&mode=onevone'); expect(urls[2]).toBe(urls[1]);
    expect(FINAL_REFUSALS.has('bad_seat')).toBe(true); expect(FINAL_REFUSALS.has('busy')).toBe(false);   // "busy" is worth trying again
  });
});

describe('end to end: the ticket a party hands out is the one the room takes', () => {
  class FakeWs implements RoomSocket {
    readyState = 1; got: Record<string, unknown>[] = [];
    send(d: string) { this.got.push(JSON.parse(d)); } close() { this.readyState = 3; } on() { return this; }
  }
  it('seats required: the two seated members get in under their own seats; their tickets swapped, or the room name alone, do not', () => {
    const env = { PARTY_TICKET_SECRET: SECRET, NETD_SEAT_REQUIRED: '1' };
    const rooms = new RoomServer({ now: () => T0 + 6000, tickMs: 33, fiveOn: () => false, secret: () => SECRET, limits: () => limitsFromEnv(env) });
    const p = createParty('ABC234', T0); const h = join(p, adult('H')), g = join(p, adult('G'));
    const fx = handle(p, h.peer, { t: 'p_start', mode: 'threevthree' }, T0, rand, signing);
    const fh = got(fx, h.peer, 'p_start')[0], fg = got(fx, g.peer, 'p_start')[0];
    const go = (peer: unknown, st: unknown) => { const ws = new FakeWs(); rooms.accept(ws, { room: String(fh.room), peer: String(peer), mode: 'threevthree', st: st as string }); return ws.got[0]; };
    expect(go(fg.seat, fh.st)).toEqual({ t: 'error', reason: 'bad_seat' }); expect(go(fh.seat, fg.st)).toEqual({ t: 'error', reason: 'bad_seat' });
    expect(go(fh.seat, null)).toEqual({ t: 'error', reason: 'bad_seat' });
    expect(go(fh.seat, fh.st)).toMatchObject({ t: 'welcome', isAuthority: true });
    expect(go(fg.seat, fg.st)).toMatchObject({ t: 'welcome', isAuthority: false, peers: [fh.seat, 'net1'] });
  });
});

describe('the bigger party (owner 2026-12-25: friends only, more than six after the redeploy)', () => {
  it('unset, a party is six exactly as before; NETD_PARTY_MAX=10 makes every new party ten; 5-on-5\'s own rule is untouched', () => {
    expect(partyMaxFor(undefined, false)).toBe(6); expect(partyMaxFor(10, false)).toBe(6); expect(partyMaxFor(10, true)).toBe(10); expect(partyMaxFor(8, true)).toBe(6);
    expect(partyMaxFor(undefined, false, limitsFromEnv({}).partyMax)).toBe(PARTY_MAX);
    const ten = limitsFromEnv({ NETD_PARTY_MAX: '10' }).partyMax;
    expect(partyMaxFor(undefined, false, ten)).toBe(PARTY_MAX_FIVE); expect(partyMaxFor(6, false, ten)).toBe(10);
    expect(partyMaxFor(undefined, false, 8)).toBe(8);
    for (const junk of [5, 11, 7.5, NaN, Infinity, -1]) expect(partyMaxFor(undefined, false, junk)).toBe(6);
  });
  it('a party of ten: ten friends get in, the eleventh is "full", a teen in it keeps it invite-only, and 3v3 still seats six of them', () => {
    const p = createParty('TEN234', T0, partyMaxFor(undefined, false, 10));
    const host = join(p, adult('H')); const rest = Array.from({ length: 9 }, (_, i) => join(p, adult(`A${i}`)));
    expect(connect(p, { claims: adult('X') }, T0, rand)).toEqual({ ok: false, reason: 'full' });
    expect((stateFor(p, host.peer) as { max: number; members: unknown[] }).max).toBe(10);
    const fx = handle(p, host.peer, { t: 'p_start', mode: 'threevthree' }, T0, rand);
    const seats = [host, ...rest].map((m) => got(fx, m.peer, 'p_start')[0].seat);
    expect(seats.filter(Boolean)).toHaveLength(6); expect(seats.slice(6)).toEqual([null, null, null, null]);
    const q = createParty('TEN235', T0, 10); join(q, adult('H')); join(q, adult('A'));
    const t = connect(q, { claims: teen('T') }, T0, rand);
    expect(t.ok && t.member.admitted).toBe(false);   // a teen knocks; the host lets them in
  });
  it('the app reads a party\'s size from the server: ten members listed, "full (10)", and a six-party\'s state has no new key', () => {
    const members = Array.from({ length: 10 }, (_, i) => ({ peer: `m${i}`, name: `P${i}`, pub: `u${i}`, host: i === 0, connected: true, voice: false, muted: false, deafened: false, activity: null }));
    const frame = { t: 'p_state', code: 'TEN234', you: 'm0', host: 'm0', inviteOnly: false, me: { name: 'P0', pub: 'u0', text: true, voice: true }, members, knocking: [] };
    const ten = applyFrame(EMPTY_PARTY, { ...frame, max: 10 }, new Set(), T0);
    expect(ten.members).toHaveLength(10); expect(ten.max).toBe(10); expect(partyCap(ten)).toBe(10);
    expect(applyFrame(ten, { t: 'p_error', code: 'full' }, new Set(), T0).notice).toBe('The party is full (10).');
    const six = applyFrame(EMPTY_PARTY, { ...frame, max: 6 }, new Set(), T0);
    expect(six.members).toHaveLength(6); expect('max' in six).toBe(false); expect(partyCap(six)).toBe(6);
    expect(applyFrame(six, { t: 'p_error', code: 'full' }, new Set(), T0).notice).toBe('The party is full (6).');
    expect('max' in applyFrame(ten, { ...frame, max: 6 }, new Set(), T0)).toBe(false);          // a later, smaller party forgets the ten
    expect(applyFrame(EMPTY_PARTY, { ...frame, max: 99 }, new Set(), T0).max).toBe(10);          // never past the biggest party there is
    expect(applyFrame(EMPTY_PARTY, frame, new Set(), T0).members).toHaveLength(6);               // an older server says no `max`: six
  });
});
