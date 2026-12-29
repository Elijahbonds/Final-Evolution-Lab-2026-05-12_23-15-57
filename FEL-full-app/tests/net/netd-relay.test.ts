// netd-redeploy (2026-12-26): the match room's relay, limits and door (server/netd/src/relay.ts, roomServer.ts), driven without a
// port. netd's own socket tests (server/netd/test, node:test over real sockets) cannot run in this checkout — the `ws` package is not
// installed — so the shell is exercised here through stand-in sockets, and every rule it applies through its pure function.
import { describe, it, expect } from 'vitest';
import {
  planRelay, meterTake, freshMeter, door, limitsFromEnv, busyFrame, RoomSockets, ROOM_RATE, ROOM_BYTES, STRIKES_TO_CLOSE,
  MAX_PAYLOAD_BYTES, SEND_BACKLOG_DROP_BYTES, DEFAULT_MAX_SOCKETS, DEFAULT_MAX_ROOMS, ROOM_FEATURES_2, ROOM_ID_MAX,
} from '../../server/netd/src/relay';
import { RoomServer, type RoomSocket } from '../../server/netd/src/roomServer';
import { signSeat, readSeat, signTicket, verifyTicket, SEAT_TTL_MS } from '../../server/netd/src/ticket';
import { PEER_TIMEOUT_MS } from '../../server/netd/src/room';
import { PARTY_FRAME_MAX_BYTES, ROOM_FEATURES } from '../../server/netd/src/partyRules';
import { TICK_HZ } from '../../lib/net/protocol';
import { PING_EVERY_MS } from '../../lib/net/NetdTransport';

const SECRET = 'test-secret-not-a-real-one';
const T0 = 1_766_000_000_000;

describe('the relay plan', () => {
  const ack = () => ({ h1: 5, net1: 7 });
  it('an input with no `to` (every page built before this) goes to everyone, with the ack map, as before', () => {
    const p = planRelay({ t: 'input', from: 'forged', tick: 9, intent: { moveX: 1 }, sent: 1 }, 'net1', T0, ack);
    expect(p.to).toBeNull();
    expect(JSON.parse(p.payload)).toEqual({ t: 'input', from: 'net1', tick: 9, intent: { moveX: 1 }, sent: 1, serverTime: T0, ack: { h1: 5, net1: 7 } });
  });
  it('an input with a `to` goes to that page only, without the ack map; the sender is still stamped', () => {
    let asked = 0;
    const p = planRelay({ t: 'input', from: 'forged', to: 'h1', tick: 9, intent: {}, sent: 1 }, 'net1', T0, () => { asked++; return {}; });
    expect(p.to).toBe('h1'); expect(asked).toBe(0);
    expect(JSON.parse(p.payload)).toEqual({ t: 'input', from: 'net1', to: 'h1', tick: 9, intent: {}, sent: 1, serverTime: T0 });
  });
  it('the battle royale is as it was: addressed or to all, never an ack map', () => {
    expect(planRelay({ t: 'br', k: 'i', d: 'x', to: 'h1' }, 'net2', T0, ack)).toEqual({ to: 'h1', payload: JSON.stringify({ t: 'br', k: 'i', d: 'x', to: 'h1', from: 'net2', serverTime: T0 }) });
    expect(planRelay({ t: 'br', k: 's', d: 'x' }, 'h1', T0, ack)).toEqual({ to: null, payload: JSON.stringify({ t: 'br', k: 's', d: 'x', from: 'h1', serverTime: T0 }) });
  });
  it('a `to` on anything else is not an address: `poss` and `mdef` still reach every page (each reads them)', () => {
    for (const t of ['poss', 'mdef', 'world', 'hud', 'end', 'made', 'hello', 'bye', 'snap']) {
      const p = planRelay({ t, to: 'foe' }, 'h1', T0, ack);
      expect(p.to, t).toBeNull(); expect(JSON.parse(p.payload).ack, t).toEqual({ h1: 5, net1: 7 });
    }
    expect(planRelay({ t: 'input', to: 7 }, 'a', T0, ack).to).toBeNull();   // not a string: not an address
  });
});

describe('the per-socket rate limit', () => {
  it('the numbers come from the real tick rates, with headroom', () => {
    const most = TICK_HZ * 2 + 1000 / PING_EVERY_MS;                      // a running page: a world and a HUD frame a tick, and its ping
    expect(most).toBe(60.5);
    expect(ROOM_RATE.perSec).toBeGreaterThanOrEqual(most * 1.9);
    expect(ROOM_RATE.burst).toBeGreaterThanOrEqual(120 + most);           // a reconnect flushes up to 120 queued frames (NetdTransport.queue)
    expect(ROOM_BYTES.perSec).toBeGreaterThanOrEqual(92 * 1024 * 5);      // five times the ten-player game's running page
    expect(ROOM_BYTES.burst).toBeGreaterThanOrEqual(MAX_PAYLOAD_BYTES * 4);
  });
  it('a page at the real rate is never dropped: ten minutes of a running page', () => {
    const m = freshMeter(T0);
    let dropped = 0;
    for (let i = 0; i < 600 * 61; i++) if (meterTake(m, i % 2 ? 5600 : 300, T0 + i * (1000 / 61)) !== 'ok') dropped++;
    expect(dropped).toBe(0);
  });
  it('a reconnect\'s flush of 120 queued frames passes at once', () => {
    const m = freshMeter(T0);
    for (let i = 0; i < 120 + 60; i++) expect(meterTake(m, 200, T0)).toBe('ok');
  });
  it('a flood is dropped past the burst, let back in as it refills, and closed after five seconds of it', () => {
    const m = freshMeter(T0);
    let ok = 0, drop = 0;
    for (let i = 0; i < 1000; i++) (meterTake(m, 100, T0) === 'ok' ? ok++ : drop++);
    expect(ok).toBe(ROOM_RATE.burst); expect(drop).toBe(1000 - ROOM_RATE.burst);
    expect(meterTake(m, 100, T0 + 1000)).toBe('ok');                      // a second later there are tokens again, and the strikes are forgotten
    expect(m.strikes).toBe(0);
    const f = freshMeter(T0);
    let v = 'ok';
    for (let i = 0; i < ROOM_RATE.burst + STRIKES_TO_CLOSE && v !== 'close'; i++) v = meterTake(f, 100, T0);
    expect(v).toBe('close');
  });
  it('bytes are limited too: a megabyte at once, then half a megabyte a second', () => {
    const m = freshMeter(T0);
    for (let i = 0; i < 4; i++) expect(meterTake(m, MAX_PAYLOAD_BYTES, T0)).toBe('ok');
    expect(meterTake(m, MAX_PAYLOAD_BYTES, T0)).toBe('drop');
    expect(meterTake(m, MAX_PAYLOAD_BYTES, T0 + 500)).toBe('ok');
  });
});

describe('sizes and capacity', () => {
  it('the largest frame read is 256 KiB: far above any real one, far below the library\'s 100 MiB', () => {
    expect(MAX_PAYLOAD_BYTES).toBe(262_144);
    expect(MAX_PAYLOAD_BYTES).toBeGreaterThan(PARTY_FRAME_MAX_BYTES * 8); expect(MAX_PAYLOAD_BYTES).toBeGreaterThan(8_000 * 30);
    expect(SEND_BACKLOG_DROP_BYTES).toBe(262_144);
  });
  it('unset, the limits are the safe first values; a bad value is the default; the ceiling is Cloud Run\'s', () => {
    expect(limitsFromEnv({})).toEqual({ maxSockets: 900, maxRooms: 600, seatRequired: false, rateOn: true, partyMax: 6 });
    expect(DEFAULT_MAX_SOCKETS).toBe(900); expect(DEFAULT_MAX_ROOMS).toBe(600);
    expect(limitsFromEnv({ NETD_MAX_SOCKETS: 'lots', NETD_MAX_ROOMS: '', NETD_PARTY_MAX: 'ten' })).toEqual(limitsFromEnv({}));
    expect(limitsFromEnv({ NETD_MAX_SOCKETS: '5000' }).maxSockets).toBe(1000);
    expect(limitsFromEnv({ NETD_SEAT_REQUIRED: '1', NETD_RATE_OFF: '1', NETD_PARTY_MAX: '10', NETD_MAX_SOCKETS: '200', NETD_MAX_ROOMS: '50' }))
      .toEqual({ maxSockets: 200, maxRooms: 50, seatRequired: true, rateOn: false, partyMax: 10 });
    expect(limitsFromEnv({ NETD_PARTY_MAX: '4' }).partyMax).toBe(6); expect(limitsFromEnv({ NETD_PARTY_MAX: '99' }).partyMax).toBe(10);
    expect(limitsFromEnv({ NETD_SEAT_REQUIRED: 'true' }).seatRequired).toBe(false);   // only '1' switches it
  });
  it('a socket past the limit is told "busy" in the words its path already speaks', () => {
    const l = { maxSockets: 3 };
    expect(busyFrame('/', 3, l)).toBeNull(); expect(busyFrame('/party', 3, l)).toBeNull();
    expect(busyFrame('/', 4, l)).toEqual({ t: 'error', reason: 'busy' });
    expect(busyFrame('/party', 4, l)).toEqual({ t: 'p_refused', reason: 'busy' });
    expect(busyFrame('/match', 4, l)).toEqual({ t: 'q_refused', reason: 'busy' });
  });
  it('per-room socket lists: a room\'s sockets, and an old socket cannot remove the one that replaced it', () => {
    const s = new RoomSockets<string>();
    expect(s.add('r1', 'a', 'A')).toBeUndefined(); s.add('r1', 'b', 'B'); s.add('r2', 'a', 'A2');
    expect([...s.of('r1').values()]).toEqual(['A', 'B']); expect([...s.of('nowhere').values()]).toEqual([]); expect(s.size).toBe(3);
    expect(s.add('r1', 'a', 'A-new')).toBe('A'); expect(s.size).toBe(3);
    expect(s.remove('r1', 'a', 'A')).toBe(false); expect(s.get('r1', 'a')).toBe('A-new');
    expect(s.remove('r1', 'a', 'A-new')).toBe(true); expect(s.remove('r1', 'b', 'B')).toBe(true);
    expect([...s.of('r1').values()]).toEqual([]); expect(s.size).toBe(1);
  });
});

describe('seat tickets', () => {
  const exp = T0 + SEAT_TTL_MS;
  it('are signed with the party\'s secret, and say only the room, the peer and when they run out', () => {
    const st = signSeat('pt-ABC234-x1', 'net3', exp, SECRET);
    expect(readSeat(st, SECRET)).toEqual({ v: 1, room: 'pt-ABC234-x1', peer: 'net3', exp });
    expect(Buffer.from(st.split('.')[0], 'base64url').toString()).toBe(JSON.stringify({ v: 1, room: 'pt-ABC234-x1', peer: 'net3', exp }));
    expect(st).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);   // safe on a URL as it is
    expect(SEAT_TTL_MS).toBe(30 * 60_000);
  });
  it('a forged, altered or foreign ticket reads as nothing; so does any ticket on a server with no secret', () => {
    const st = signSeat('room', 'h1', exp, SECRET);
    const [body, sig] = st.split('.');
    const other = Buffer.from(JSON.stringify({ v: 1, room: 'room', peer: 'h2', exp })).toString('base64url');
    expect(readSeat(`${other}.${sig}`, SECRET)).toBeNull();
    expect(readSeat(`${body}.${sig.slice(0, -2)}xx`, SECRET)).toBeNull();
    expect(readSeat(st, 'another-secret')).toBeNull(); expect(readSeat(st, undefined)).toBeNull(); expect(readSeat(st, '')).toBeNull();
    for (const junk of [null, undefined, 7, '', 'abc', '.', 'a.b', 'x'.repeat(2000)]) expect(readSeat(junk, SECRET)).toBeNull();
  });
  it('a party ticket is not a seat ticket, and a seat ticket is not a party ticket (same secret, different label)', () => {
    const party = signTicket({ uid: 'u1', pub: 'p1', name: 'A', adult: true, exp }, SECRET);
    expect(readSeat(party, SECRET)).toBeNull();
    expect(verifyTicket(signSeat('room', 'h1', exp, SECRET), SECRET, T0)).toBeNull();
    // even a seat-shaped body signed as a party ticket would be: the label is in the signature
    const body = Buffer.from(JSON.stringify({ v: 1, room: 'room', peer: 'h1', exp })).toString('base64url');
    const partySig = signTicket({ uid: null, pub: 'p', name: 'n', adult: false, exp }, SECRET).split('.')[1];
    expect(readSeat(`${body}.${partySig}`, SECRET)).toBeNull();
  });
});

describe('the door', () => {
  const open = { maxRooms: 600, seatRequired: false }, strict = { maxRooms: 600, seatRequired: true };
  const base = { roomId: 'pt-ABC234-x1', peerId: 'net1', mode: 'threevthree', room: null, rooms: 0, now: T0 };
  const seat = (room = base.roomId, peer = base.peerId, exp = T0 + 1000) => readSeat(signSeat(room, peer, exp, SECRET), SECRET);
  it('the first deploy (seats not required): an unsigned page is let in as before, and a signed one is marked signed', () => {
    expect(door({ ...base, seat: null, limits: open })).toEqual({ ok: true, signed: false });
    expect(door({ ...base, seat: seat(), limits: open })).toEqual({ ok: true, signed: true });
    expect(door({ ...base, seat: seat('another-room'), limits: open })).toEqual({ ok: true, signed: false });
  });
  it('seats required: no ticket, another room\'s, another peer\'s or an expired one is refused', () => {
    expect(door({ ...base, seat: null, limits: strict })).toEqual({ ok: false, reason: 'bad_seat' });
    expect(door({ ...base, seat: seat('another-room'), limits: strict })).toEqual({ ok: false, reason: 'bad_seat' });
    expect(door({ ...base, seat: seat(base.roomId, 'hHOST'), limits: strict })).toEqual({ ok: false, reason: 'bad_seat' });   // cannot take the host's id
    expect(door({ ...base, peerId: 'hHOST', seat: seat(), limits: strict })).toEqual({ ok: false, reason: 'bad_seat' });
    expect(door({ ...base, seat: seat(base.roomId, base.peerId, T0 - 1), limits: strict })).toEqual({ ok: false, reason: 'bad_seat' });
    expect(door({ ...base, seat: seat(), limits: strict })).toEqual({ ok: true, signed: true });
  });
  it('a page the room already let in comes back on its expired ticket (a reload mid-game); a stranger with an expired one does not', () => {
    const old = seat(base.roomId, base.peerId, T0 - 60_000);
    expect(door({ ...base, room: { seated: new Set(['net1']) }, rooms: 1, seat: old, limits: strict })).toEqual({ ok: true, signed: true });
    expect(door({ ...base, room: { seated: new Set(['net2']) }, rooms: 1, seat: old, limits: strict })).toEqual({ ok: false, reason: 'bad_seat' });
    expect(door({ ...base, room: {}, rooms: 1, seat: old, limits: strict })).toEqual({ ok: false, reason: 'bad_seat' });
  });
  it('a new room past the cap is "busy"; joining a room that exists is not; over-long names are refused', () => {
    expect(door({ ...base, rooms: 600, seat: null, limits: open })).toEqual({ ok: false, reason: 'busy' });
    expect(door({ ...base, room: {}, rooms: 600, seat: null, limits: open })).toEqual({ ok: true, signed: false });
    expect(door({ ...base, roomId: 'r'.repeat(ROOM_ID_MAX + 1), seat: null, limits: open })).toEqual({ ok: false, reason: 'bad_id' });
    expect(door({ ...base, peerId: 'p'.repeat(41), seat: null, limits: open })).toEqual({ ok: false, reason: 'bad_id' });
    expect(door({ ...base, mode: 'm'.repeat(41), seat: null, limits: open })).toEqual({ ok: false, reason: 'bad_id' });
    expect(door({ ...base, roomId: 'r'.repeat(ROOM_ID_MAX), seat: null, limits: open }).ok).toBe(true);
  });
});

// ── the shell, on stand-in sockets ───────────────────────────────────────────────────────────────────────────────────────────────
class FakeWs implements RoomSocket {
  readyState = 1; bufferedAmount = 0;
  got: Record<string, unknown>[] = []; closed: { code?: number; reason?: string } | null = null;
  private h: Record<string, ((raw?: unknown) => void)[]> = {};
  send(data: string) { this.got.push(JSON.parse(data)); }
  close(code?: number, reason?: string) { if (this.closed) return; this.closed = { code, reason }; this.readyState = 3; this.emit('close'); }
  on(event: string, fn: (raw?: unknown) => void) { (this.h[event] ??= []).push(fn); return this; }
  emit(event: string, raw?: unknown) { for (const f of this.h[event] ?? []) f(raw); }
  say(msg: unknown) { this.emit('message', typeof msg === 'string' ? msg : JSON.stringify(msg)); }
  of(t: string) { return this.got.filter((m) => m.t === t); }
}
function server(env: Record<string, string | undefined> = {}) {
  const clock = { t: T0 };
  const s = new RoomServer({ now: () => clock.t, tickMs: 1000 / 30, fiveOn: () => env.NETD_FIVE_ON === '1', secret: () => env.PARTY_TICKET_SECRET, limits: () => limitsFromEnv(env) });
  const joinAs = (room: string, peer: string, mode = 'threevthree', st?: string) => { const ws = new FakeWs(); s.accept(ws, { room, peer, mode, st: st ?? null }); return ws; };
  return { s, clock, joinAs, env };
}

describe('the match room shell: a page built before this is answered as before', () => {
  it('the welcome, peer_join, the stamped relay to everyone else with the ack map, ping and pong, peer_leave with the handover', () => {
    const { s, clock, joinAs } = server();
    const h = joinAs('r1', 'h1'), a = joinAs('r1', 'net1'), b = joinAs('r1', 'net2'), other = joinAs('r2', 'h9');
    expect(h.got[0]).toEqual({ t: 'welcome', peerId: 'h1', roomId: 'r1', mode: 'threevthree', authority: 'h1', isAuthority: true, tick: 0, serverTime: T0, peers: ['h1'], features: [...ROOM_FEATURES, ...ROOM_FEATURES_2] });
    expect(a.got[0]).toMatchObject({ t: 'welcome', isAuthority: false, authority: 'h1', peers: ['h1', 'net1'] });
    expect(h.of('peer_join')).toEqual([{ t: 'peer_join', peer: 'net1', authority: 'h1' }, { t: 'peer_join', peer: 'net2', authority: 'h1' }]);
    clock.t += 40;
    a.say({ t: 'input', from: 'someone-else', tick: 12, intent: { moveX: 1 }, sent: 5 });
    const want = { t: 'input', from: 'net1', tick: 12, intent: { moveX: 1 }, sent: 5, serverTime: T0 + 40, ack: { h1: -1, net1: 12, net2: -1 } };
    expect(h.of('input')).toEqual([want]); expect(b.of('input')).toEqual([want]); expect(a.of('input')).toEqual([]);
    expect(other.got.filter((m) => m.t !== 'welcome')).toEqual([]);   // another room hears nothing
    a.say({ t: 'ping', sent: 77 });
    expect(a.of('pong')).toEqual([{ t: 'pong', sent: 77, serverTime: T0 + 40 }]); expect(h.of('pong')).toEqual([]);
    a.say('not json'); a.say('null'); a.say('7');                      // dropped, never fatal
    expect(a.closed).toBeNull();
    h.close();
    expect(a.of('peer_leave')).toEqual([{ t: 'peer_leave', peer: 'h1', authority: 'net1', authorityChanged: true }]);
    expect(s.health()).toMatchObject({ rooms: 2, peers: 3 });
  });
  it('a missing room or peer, a duplicate and a full room are refused in the old words', () => {
    const { joinAs } = server();
    const none = new FakeWs(); server().s.accept(none, { room: null, peer: 'p', mode: null });
    expect(none.got).toEqual([{ t: 'error', reason: 'room and peer required' }]); expect(none.closed).not.toBeNull();
    for (let i = 0; i < 6; i++) joinAs('r', `p${i}`);
    expect(joinAs('r', 'p0').got).toEqual([{ t: 'error', reason: 'duplicate' }]);
    expect(joinAs('r', 'seventh').got).toEqual([{ t: 'error', reason: 'full' }]);
  });
  it('the reaper tells the room, the silent page included (it joins again when it hears it), and the old socket closing after it has come back does not take its new place', () => {
    const { s, clock, joinAs } = server();
    const h = joinAs('r', 'h1'), a = joinAs('r', 'net1');
    clock.t += PEER_TIMEOUT_MS + 500; h.say({ t: 'ping', sent: 1 });
    s.sweep(clock.t + 1);
    const gone = { t: 'peer_leave', peer: 'net1', authority: 'h1', authorityChanged: false, reason: 'timeout' };
    expect(h.of('peer_leave')).toEqual([gone]); expect(a.of('peer_leave')).toEqual([gone]);
    const a2 = joinAs('r', 'net1');                                     // the page comes back on a new socket…
    expect(a2.got[0]).toMatchObject({ t: 'welcome', peers: ['h1', 'net1'] });
    a.close();                                                          // …and only then does the old one finish closing
    expect(h.of('peer_leave')).toEqual([gone]);                         // nobody is told net1 left
    h.say({ t: 'world', tick: 1 });
    expect(a2.of('world')).toHaveLength(1);                             // and it still gets the game
    expect(s.health().peers).toBe(2);
  });
});

describe('the match room shell: what is new', () => {
  it('an input addressed to the running page reaches that page alone; an old page\'s still reaches everyone', () => {
    const { joinAs } = server();
    const h = joinAs('r', 'h1'), a = joinAs('r', 'net1'), b = joinAs('r', 'net2');
    a.say({ t: 'input', to: 'h1', tick: 1, intent: {}, sent: 1 });
    expect(h.of('input')).toEqual([{ t: 'input', to: 'h1', tick: 1, intent: {}, sent: 1, from: 'net1', serverTime: T0 }]);
    expect(b.of('input')).toEqual([]);
    b.say({ t: 'input', tick: 2, intent: {}, sent: 1 });               // net2 is an older page
    expect(h.of('input')).toHaveLength(2); expect(a.of('input')).toHaveLength(1);
    a.say({ t: 'input', to: 'nobody', tick: 3, intent: {}, sent: 1 }); a.say({ t: 'input', to: 'net1', tick: 4, intent: {}, sent: 1 });
    expect(h.of('input')).toHaveLength(2); expect(a.of('input')).toHaveLength(1);   // to someone not here, or to itself: dropped
  });
  it('a frame is stringified once for the room: every recipient is handed the same text', () => {
    const { s, joinAs } = server();
    const sent: string[] = [];
    const tap = (ws: FakeWs) => { const orig = ws.send.bind(ws); ws.send = (d: string) => { sent.push(d); orig(d); }; };
    const h = joinAs('r', 'h1'); const peers = ['net1', 'net2', 'net3', 'net4', 'net5'].map((p) => joinAs('r', p));
    peers.forEach(tap); sent.length = 0;
    const orig = JSON.stringify; let calls = 0;
    JSON.stringify = ((...a: Parameters<typeof JSON.stringify>) => { calls++; return orig(...a); }) as typeof JSON.stringify;
    try { h.say('{"t":"world","tick":3,"bodies":[]}'); } finally { JSON.stringify = orig; }
    expect(sent).toHaveLength(5); expect(new Set(sent).size).toBe(1); expect(calls).toBe(1);
    expect(s.health().peers).toBe(6);
  });
  it('the rate limit drops a flood and closes the socket that keeps it up; a page at the real rate is untouched; NETD_RATE_OFF turns it off', () => {
    const { s, clock, joinAs } = server();
    const h = joinAs('r', 'h1'), a = joinAs('r', 'net1');
    for (let i = 0; i < 30 * 20; i++) { clock.t += 1000 / 30; a.say({ t: 'input', tick: i, intent: {}, sent: 1 }); }
    expect(h.of('input')).toHaveLength(600); expect(s.health().room.dropped.rate).toBe(0);
    for (let i = 0; i < ROOM_RATE.burst + 50; i++) a.say({ t: 'input', tick: i, intent: {}, sent: 1 });
    expect(h.of('input').length).toBeLessThanOrEqual(600 + ROOM_RATE.burst); expect(s.health().room.dropped.rate).toBeGreaterThanOrEqual(50);
    expect(a.closed).toBeNull();
    for (let i = 0; i < STRIKES_TO_CLOSE; i++) a.say({ t: 'input', tick: i, intent: {}, sent: 1 });
    expect(a.closed).toEqual({ code: 1008, reason: 'slow_down' }); expect(s.health().room.closedForFlooding).toBe(1);
    expect(h.of('peer_leave')).toHaveLength(1);
    const off = server({ NETD_RATE_OFF: '1' });
    const h2 = off.joinAs('r', 'h1'), a2 = off.joinAs('r', 'net1');
    for (let i = 0; i < 2000; i++) a2.say({ t: 'input', tick: i, intent: {}, sent: 1 });
    expect(h2.of('input')).toHaveLength(2000); expect(off.s.health().room.rate).toBe('off');
  });
  it('a page with a backlog is not sent more game frames, but is still told who joined and left', () => {
    const { s, joinAs } = server();
    const h = joinAs('r', 'h1'), slow = joinAs('r', 'net1'), fine = joinAs('r', 'net2');
    slow.bufferedAmount = SEND_BACKLOG_DROP_BYTES + 1;
    h.say({ t: 'world', tick: 1 });
    expect(slow.of('world')).toEqual([]); expect(fine.of('world')).toHaveLength(1); expect(s.health().room.dropped.backlog).toBe(1);
    joinAs('r', 'net3');
    expect(slow.of('peer_join').map((m) => m.peer)).toEqual(['net2', 'net3']);
    slow.bufferedAmount = 0; h.say({ t: 'world', tick: 2 });
    expect(slow.of('world')).toHaveLength(1);
  });
  it('the room cap refuses a new room with "busy" and still lets a page into a room that exists', () => {
    const { s, joinAs } = server({ NETD_MAX_ROOMS: '2' });
    joinAs('r1', 'a'); joinAs('r2', 'a');
    const no = joinAs('r3', 'a');
    expect(no.got).toEqual([{ t: 'error', reason: 'busy' }]); expect(no.closed).not.toBeNull();
    expect(joinAs('r1', 'b').got[0]).toMatchObject({ t: 'welcome' });
    expect(s.health()).toMatchObject({ rooms: 2, room: { refused: { busy: 1 }, maxRooms: 2 } });
  });
  it('5-on-5 on: a fivevfive room holds ten and says five1; off, six', () => {
    const on = server({ NETD_FIVE_ON: '1' });
    const first = on.joinAs('five', 'h1', 'fivevfive');
    expect(first.got[0].features).toEqual(['br1', 'five1', 'to1', 'seat1', 'lim1']);
    for (let i = 1; i < 10; i++) expect(on.joinAs('five', `net${i}`, 'fivevfive').got[0]).toMatchObject({ t: 'welcome' });
    expect(on.joinAs('five', 'eleventh', 'fivevfive').got).toEqual([{ t: 'error', reason: 'full' }]);
    const off = server();
    for (let i = 0; i < 6; i++) off.joinAs('five', `p${i}`, 'fivevfive');
    expect(off.joinAs('five', 'seventh', 'fivevfive').got).toEqual([{ t: 'error', reason: 'full' }]);
  });
});

describe('signed seats at the door', () => {
  const st = (room: string, peer: string, exp = T0 + SEAT_TTL_MS) => signSeat(room, peer, exp, SECRET);
  it('the first deploy: with the secret set and seats NOT required, a page with no ticket still plays (today\'s pages), and health says "open"', () => {
    const { s, joinAs } = server({ PARTY_TICKET_SECRET: SECRET });
    expect(joinAs('r', 'h1').got[0]).toMatchObject({ t: 'welcome' });
    expect(joinAs('r', 'net1', 'threevthree', st('r', 'net1')).got[0]).toMatchObject({ t: 'welcome' });
    expect(joinAs('r', 'net2', 'threevthree', 'garbage.ticket').got[0]).toMatchObject({ t: 'welcome' });
    expect(s.health().room.seats).toBe('open'); expect([...(s.rooms.get('r')!.seated ?? [])]).toEqual(['net1']);
  });
  it('seats required: a page that only knows the room name cannot join, cannot take a peer id, and makes no room', () => {
    const { s, joinAs } = server({ PARTY_TICKET_SECRET: SECRET, NETD_SEAT_REQUIRED: '1' });
    const stranger = joinAs('pt-ABC234-x1', 'hSTOLEN');
    expect(stranger.got).toEqual([{ t: 'error', reason: 'bad_seat' }]); expect(stranger.closed).not.toBeNull();
    expect(s.rooms.size).toBe(0);
    const host = joinAs('pt-ABC234-x1', 'hREAL', 'threevthree', st('pt-ABC234-x1', 'hREAL'));
    expect(host.got[0]).toMatchObject({ t: 'welcome', isAuthority: true });
    // a seated guest's own ticket does not open the host's seat, another room, or a second seat
    const guest = st('pt-ABC234-x1', 'net1');
    expect(joinAs('pt-ABC234-x1', 'net2', 'threevthree', guest).got).toEqual([{ t: 'error', reason: 'bad_seat' }]);
    expect(joinAs('pt-OTHER', 'net1', 'threevthree', guest).got).toEqual([{ t: 'error', reason: 'bad_seat' }]);
    expect(joinAs('pt-ABC234-x1', 'net1', 'threevthree', guest).got[0]).toMatchObject({ t: 'welcome', peers: ['hREAL', 'net1'] });
    expect(host.of('peer_join')).toEqual([{ t: 'peer_join', peer: 'net1', authority: 'hREAL' }]);   // the refused never showed up in the room
    expect(s.health().room).toMatchObject({ seats: 'required', refused: { bad_seat: 3 } });
  });
  it('seats required: a reload mid-game comes back on the same ticket after it has expired; a first join on an expired one does not', () => {
    const { clock, joinAs } = server({ PARTY_TICKET_SECRET: SECRET, NETD_SEAT_REQUIRED: '1' });
    const h = joinAs('r', 'h1', 'threevthree', st('r', 'h1')), mine = st('r', 'net1');
    const a = joinAs('r', 'net1', 'threevthree', mine);
    clock.t += SEAT_TTL_MS + 60_000; h.say({ t: 'ping', sent: 1 });
    a.close();
    expect(joinAs('r', 'net1', 'threevthree', mine).got[0]).toMatchObject({ t: 'welcome' });
    expect(joinAs('r', 'net2', 'threevthree', st('r', 'net2', T0 + 1)).got).toEqual([{ t: 'error', reason: 'bad_seat' }]);
  });
  it('seats required but no secret on the server: everyone is refused (it fails closed, and the checklist says to set the secret first)', () => {
    const { joinAs } = server({ NETD_SEAT_REQUIRED: '1' });
    expect(joinAs('r', 'h1', 'threevthree', st('r', 'h1')).got).toEqual([{ t: 'error', reason: 'bad_seat' }]);
  });
});
