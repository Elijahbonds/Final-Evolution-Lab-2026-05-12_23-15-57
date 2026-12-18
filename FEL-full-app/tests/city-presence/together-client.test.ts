// lane/city-c10 (phase 10, Together): the page's side — the party client's taps, the Together object against a NEW server, an OLD party
// server (no city1), a pre-party netd, and a server that answers unknown_message — and the city's pure rules.
import { describe, it, expect, beforeEach } from 'vitest';
import { PartyClient, type PartyIo } from '@/lib/party/social/client';
import { Together, REMOTE_STALE_MS, SEND_LOOK_MS, readWatch, readMade } from '@/lib/party/social/together';
import {
  BENCH_R, CITY_PRESENCE, PHONE_FRIENDS_MAX, actOf, benchFriends, benchStart, crowdCapWith, doorPlaying, friendsDrawn, lookToSend,
  madeHrefs, madeOnPortal, playingNow, watchHref, MADE_NET_SEAT,
} from '@/lib/adventure/city/cityPresence';
import { cityTogether } from '@/lib/adventure/city/cityTogether';
import { PHONE_MAX_PEOPLE, PHONE_PER_STAND } from '@/lib/adventure/city/cityLifePeople';
import { standsNear } from '@/lib/adventure/city/cityLifeView';
import { activityLine } from '@/lib/party/social/activity';

class FakeSocket {
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: Record<string, unknown>[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) { FakeSocket.all.push(this); }
  send(d: string) { this.sent.push(JSON.parse(d)); }
  close() { this.readyState = 3; this.onclose?.(); }
  open() { this.readyState = 1; this.onopen?.(); }
  frame(f: Record<string, unknown>) { this.onmessage?.({ data: JSON.stringify(f) }); }
}
const storage = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
let clock = 1_000_000;
const io = (): PartyIo => ({
  socket: (url) => new FakeSocket(url) as unknown as WebSocket,
  ticket: async () => ({ ticket: 't', adult: true, iceServers: [] }),
  now: () => clock, setTimeout: () => ({}), clearTimeout: () => {},
});
const flush = () => new Promise((r) => setTimeout(r, 0));
const last = () => FakeSocket.all[FakeSocket.all.length - 1];
beforeEach(() => { FakeSocket.all = []; clock = 1_000_000; (globalThis as { window?: unknown }).window = { sessionStorage: storage(), localStorage: storage() }; });

async function joined(features: string[] | null) {
  const c = new PartyClient(io(), 'ws://netd.test/party');
  c.join('ABC234', 'ANA');
  await flush();
  const ws = last();
  ws.open();
  ws.frame({ t: 'p_welcome', v: 1, code: 'ABC234', you: 'm1', resume: 'r', rights: { text: true, voice: true }, ...(features ? { features } : {}) });
  ws.frame({ t: 'p_state', code: 'ABC234', you: 'm1', host: 'm1', members: [{ peer: 'm1', name: 'ANA', pub: 'pa', host: true, connected: true }, { peer: 'm2', name: 'BO', pub: 'pb', connected: true }], me: { text: true, voice: true } });
  const t = new Together(c, () => clock);
  return { c, ws, t };
}
const NEW = ['party1', 'party2', 'bracket1', 'city1', 'made1'];
const sentT = (ws: FakeSocket, t: string) => ws.sent.filter((m) => m.t === t);

describe('Together against a NEW party server (city1, made1)', () => {
  it('sends its place at most 10 a second while moving, one a second at rest, the look every 5 s', async () => {
    const { ws, t } = await joined(NEW);
    expect(t.available()).toBe(true);
    const look = { top: '#112233' };
    expect(t.publish({ x: 1, z: 1, yaw: 0, act: 'walk' }, look)).toBe(true);
    expect(sentT(ws, 'p_city')[0]).toMatchObject({ on: true, x: 1, z: 1, act: 'walk', look });
    clock += 50; expect(t.publish({ x: 2, z: 1, yaw: 0, act: 'walk' }, look)).toBe(false);   // too soon
    clock += 60; expect(t.publish({ x: 2, z: 1, yaw: 0, act: 'walk' }, look)).toBe(true);
    expect('look' in sentT(ws, 'p_city')[1]).toBe(false);
    clock += 200; expect(t.publish({ x: 2, z: 1, yaw: 0, act: 'walk' }, look)).toBe(false);   // still: no frame
    clock += 1000; expect(t.publish({ x: 2, z: 1, yaw: 0, act: 'walk' }, look)).toBe(true);   // the heartbeat
    clock += SEND_LOOK_MS; t.publish({ x: 3, z: 1, yaw: 0, act: 'walk' }, look);
    expect(sentT(ws, 'p_city').at(-1)!.look).toEqual(look);
  });
  it('a friend\'s frame reaches the tap (never the party state); the friend is listed with their party name; stale ones drop', async () => {
    const { c, ws, t } = await joined(NEW);
    const before = c.getState();
    ws.frame({ t: 'p_city', from: 'm2', x: 5, z: 6, yaw: 1, act: 'run', look: { top: '#abcdef' } });
    expect(c.getState()).toBe(before);
    expect(t.list()).toEqual([expect.objectContaining({ peer: 'm2', name: 'BO', x: 5, z: 6, act: 'run', look: { top: '#abcdef' } })]);
    ws.frame({ t: 'p_city', from: 'm2', x: 6, z: 6, yaw: 1, act: 'run' });
    expect(t.list()[0].look).toEqual({ top: '#abcdef' });   // the last look heard is kept
    clock += REMOTE_STALE_MS + 1;
    expect(t.list()).toEqual([]);
    ws.frame({ t: 'p_city', from: 'm2', x: 6, z: 6, yaw: 1 }); ws.frame({ t: 'p_city_gone', from: 'm2' });
    expect(t.list()).toEqual([]);
  });
  it('a stranger\'s frame (not a member) and a blocked member are never drawn', async () => {
    const { c, ws, t } = await joined(NEW);
    ws.frame({ t: 'p_city', from: 'mZZ', x: 1, z: 1, yaw: 0 });
    expect(t.list()).toEqual([]);
    c.block({ pub: 'pb', name: 'BO' });
    ws.frame({ t: 'p_city', from: 'm2', x: 1, z: 1, yaw: 0 });
    expect(t.list()).toEqual([]);
  });
  it('Watch: asks, and reads the seat; leaving the city says so', async () => {
    const { ws, t } = await joined(NEW);
    const p = t.askWatch();
    expect(sentT(ws, 'p_watch')).toHaveLength(1);
    ws.frame({ t: 'p_watch', id: 's1', mode: 'onevone', title: '1v1 Streetball', path: '/play/onevone', room: 'pt-ABC234-x', playing: ['m2'], peer: 'wq1' });
    const o = await p;
    expect(o).toMatchObject({ room: 'pt-ABC234-x', peer: 'wq1' });
    expect(watchHref(o!, 'com.courts')).toBe('/play/onevone?net=pt-ABC234-x&peer=wq1&party=1&from=city&spot=com.courts');
    t.publish({ x: 0, z: 0, yaw: 0, act: 'idle' }, null);
    t.leaveCity();
    expect(sentT(ws, 'p_city').at(-1)).toEqual({ t: 'p_city', on: false });
    expect(readWatch({ t: 'p_watch', path: 'javascript:alert(1)', room: 'r', peer: 'w1' })).toBeNull();
    expect(readWatch({ t: 'p_watch', path: '/play/onevone', room: 'r', peer: 'h1' })).toBeNull();   // only ever a watcher's seat
  });
  it('the made room: joined by the StudioModeDef id and version', async () => {
    const { ws, t } = await joined(NEW);
    expect(t.joinMade('mode_x', 2)).toBe(true);
    expect(sentT(ws, 'p_made')[0]).toEqual({ t: 'p_made', def: 'mode_x', ver: 2 });
    ws.frame({ t: 'p_made', made: { id: 'k', def: 'mode_x', ver: 2, room: 'mg-ABC234-1', players: [{ peer: 'm2', seat: 'hz' }], max: 6 } });
    expect(t.made()).toMatchObject({ def: 'mode_x', room: 'mg-ABC234-1' });
    expect(readMade({ def: 1 })).toBeNull();
  });
});

describe('OLD SERVERS: quietly solo', () => {
  it('a party server without city1 (party2/bracket1): nothing of it is sent, nothing drawn', async () => {
    const { ws, t } = await joined(['party1', 'party2', 'bracket1']);
    expect(t.available()).toBe(false);
    expect(t.publish({ x: 1, z: 1, yaw: 0, act: 'walk' }, null)).toBe(false);
    expect(await t.askWatch()).toBeNull();
    expect(t.joinMade('a', 1)).toBe(false);
    expect(ws.sent.filter((m) => ['p_city', 'p_watch', 'p_made'].includes(m.t as string))).toEqual([]);
  });
  it('a party1 build (no features at all): the same', async () => {
    const { ws, t } = await joined(null);
    expect(t.publish({ x: 1, z: 1, yaw: 0, act: 'walk' }, null)).toBe(false);
    expect(ws.sent.filter((m) => m.t === 'p_city')).toEqual([]);
  });
  it('a server that answers p_city unknown_message: the feature is off, and the party bar shows no notice', async () => {
    const { c, ws, t } = await joined(NEW);
    t.publish({ x: 1, z: 1, yaw: 0, act: 'walk' }, null);
    ws.frame({ t: 'p_error', code: 'unknown_message', got: 'p_city' });
    expect(c.getState().notice).toBeNull();
    expect(t.available()).toBe(false);
    clock += 2000;
    expect(t.publish({ x: 2, z: 1, yaw: 0, act: 'walk' }, null)).toBe(false);
    expect(sentT(ws, 'p_city')).toHaveLength(1);
  });
  it('a PRE-PARTY netd (production today): the party is outdated, Together sends nothing', async () => {
    const c = new PartyClient(io(), 'ws://netd.test/party');
    c.join('ABC234', 'ANA'); await flush();
    const ws = last(); ws.open();
    ws.frame({ t: 'error', reason: 'room and peer required' });
    expect(c.getState().status).toBe('outdated');
    const t = new Together(c, () => clock);
    expect(t.publish({ x: 1, z: 1, yaw: 0, act: 'walk' }, null)).toBe(false);
    expect(await t.askWatch()).toBeNull();
    expect(ws.sent.filter((m) => m.t === 'p_city')).toEqual([]);
  });
});

describe('the city\'s rules', () => {
  it('ships 0: with the knob at its default the page makes no Together at all', () => {
    expect(CITY_PRESENCE).toBe(0);
    expect(cityTogether()).toBeNull();
  });
  it('phones: at most a stand of friends, the nearest within reach; each takes one of the six (the six never grows)', () => {
    const r = (peer: string, x: number) => ({ peer, x, z: 0 });
    const all = [r('a', 5), r('b', 50), r('c', 10), r('d', 20), r('e', 70)];
    expect(PHONE_FRIENDS_MAX).toBe(PHONE_PER_STAND);
    expect(friendsDrawn(all, 0, 0, true).map((x) => x.peer)).toEqual(['a', 'c', 'd']);
    expect(friendsDrawn(all, 0, 0, false).map((x) => x.peer)).toEqual(['a', 'c', 'd', 'b', 'e']);
    for (let f = 0; f <= 3; f++) expect(crowdCapWith(f)).toBe(PHONE_MAX_PEOPLE - f);
    // city-c8's stands at the Commons in the evening, with 0 and 3 friends drawn: the people never exceed six in all
    const at = { x: 60, z: 0 };
    for (let f = 0; f <= 3; f++) {
      const n = standsNear(at.x, at.z, 'evening', true, true, new Set(), undefined, PHONE_MAX_PEOPLE - f).reduce((a, w) => a + w.n, 0);
      expect(n + f).toBeLessThanOrEqual(PHONE_MAX_PEOPLE);
    }
  });
  it('the bench: the friends within BENCH_R; the host seats them (only them) through Start together', () => {
    const bench = benchFriends([0, 0], [{ peer: 'm2', x: 3, z: 0 }, { peer: 'm3', x: BENCH_R + 1, z: 0 }]);
    expect(bench.map((b) => b.peer)).toEqual(['m2']);
    expect(benchStart('threevthree', 'm1', ['m2'])).toEqual({ t: 'p_start', mode: 'threevthree', order: ['m1', 'm2'], humans: 2 });
    expect(benchStart('onevone', 'm1', ['m2', 'm3', 'm4'])).toEqual({ t: 'p_start', mode: 'onevone', order: ['m1', 'm2'], humans: 2 });
    expect(benchStart('threevthree', 'm1', [])).toBeNull();
  });
  it('playing now: a friend whose activity names a party game, on that game\'s court doors only', () => {
    const members = [{ peer: 'm1', name: 'ANA', connected: true, activity: null }, { peer: 'm2', name: 'BO', connected: true, activity: activityLine('threevthree', '') }, { peer: 'm3', name: 'CY', connected: true, activity: 'Picking a game' }];
    expect(playingNow(members, 'm1')).toEqual([{ peer: 'm2', name: 'BO', mode: 'threevthree' }]);
    expect(doorPlaying('com.courts', members, 'm1').map((p) => p.name)).toEqual(['BO']);
    expect(doorPlaying('court.ones', members, 'm1')).toEqual([]);
    expect(doorPlaying('mk.hall', members, 'm1')).toEqual([]);
  });
  it('the look: an adult\'s colours; none for a teen (lookLocal) or without adult rights', () => {
    const id = { lookLocal: false, face: { skinTone: '#AA7744', hairColor: 'brown' }, palette: { jersey: '#00E5FF', shorts: '#0b1220', shoes: '#A855F7' } };
    expect(lookToSend(id, true)).toEqual({ skin: '#aa7744', top: '#00e5ff', bottom: '#0b1220', shoes: '#a855f7' });
    expect(lookToSend({ ...id, lookLocal: true }, true)).toBeNull();
    expect(lookToSend(id, false)).toBeNull();
  });
  it('acts and the portals: who is in a curated game\'s room; Join and Watch wait for a made-game seat', () => {
    expect([actOf(0, 'none'), actOf(2, 'none'), actOf(8, 'none'), actOf(8, 'bike')]).toEqual(['idle', 'walk', 'run', 'bike']);
    const made = { id: 'k1', def: 'mode_x', ver: 1, room: 'mg-A-1', players: [{ peer: 'm2', seat: 'h1' }], max: 6 };
    const members = [{ peer: 'm2', name: 'BO', connected: true, activity: null }];
    expect(madeOnPortal({ def: 'mode_x' }, made, members)).toEqual(['BO']);
    expect(madeOnPortal({}, made, members)).toEqual([]);   // a portal without its def shows no room
    // lane/made-mp: MADE_NET_SEAT is on (the approved made game's page reads its seat), so the default answers; off, it is still null
    expect(MADE_NET_SEAT).toBe(true);
    expect(madeHrefs('tok12345', made, 'm1', 'w1')).toEqual({ join: null, watch: '/play/shared/tok12345?net=mg-A-1&peer=w1&party=1&from=city&spot=com.portals' });
    expect(madeHrefs('tok12345', made, 'm1', 'w1', false)).toBeNull();
    expect(madeHrefs('tok12345', made, 'm2', 'w1', true)).toEqual({ join: '/play/shared/tok12345?net=mg-A-1&peer=h1&party=1&from=city&spot=com.portals', watch: '/play/shared/tok12345?net=mg-A-1&peer=w1&party=1&from=city&spot=com.portals' });
  });
});
