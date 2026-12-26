// lane/br-online: every way joining can fail, and what the page says about it. The socket is a stand-in; the real one is
// scripts/probes/br-online/match.mts (a real netd).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { brLinkLine, brRoomFromUrl, connectBr, DUPLICATE_MS, UNREACHABLE_MS, type BrLink, type BrLinkState } from './attach';
import { brEnding, brView } from './lobby';
import { netBrOnline } from './knobs';
import { nextWatched, watchable } from './spectate';
import { ONLINE_MODES, PARTY_FEATURES, ROOM_FEATURES } from '../../../server/netd/src/partyRules';
import { QUICK_MODES } from '../../../server/netd/src/quick';
import { QuickMatchClient, quickHref } from '../quickMatch';
import { startableModes } from '../../party/social/startable';

class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0; sent: string[] = [];
  onopen: (() => void) | null = null; onclose: (() => void) | null = null; onerror: (() => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null;
  constructor(readonly url: string) { FakeSocket.all.push(this); }
  open(): void { this.readyState = 1; this.onopen?.(); }
  say(m: unknown): void { this.onmessage?.({ data: JSON.stringify(m) }); }
  send(s: string): void { this.sent.push(s); }
  close(): void { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.(); }
}
const links: BrLink[] = [];
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_000_000); FakeSocket.all = []; vi.stubGlobal('WebSocket', FakeSocket); });
afterEach(() => { links.splice(0).forEach((l) => l.dispose()); vi.useRealTimers(); vi.unstubAllGlobals(); });

const join = (peer = 'net1', o: { expected?: number; name?: string } = {}): BrLink => { const l = connectBr({ url: 'ws://x', room: 'r', peer, phone: false, ...o }); links.push(l); return l; };
const last = (): FakeSocket => FakeSocket.all[FakeSocket.all.length - 1];
const welcome = (peers: string[], features: string[] | null = ['br1']) => ({ t: 'welcome', isAuthority: false, peers, authority: null, ...(features ? { features } : {}) });
const hi = (from: string, o: Record<string, unknown> = {}) => ({ t: 'br', k: 'hi', from, sent: 1, v: '1', ph: 0, rd: 1, hd: 0, ep: 0, ...o });

describe('joining', () => {
  it('a server that speaks br1 lets it in; the room and the seat are in the address it opens', () => {
    const l = join();
    expect(last().url).toContain('room=r'); expect(last().url).toContain('peer=net1'); expect(last().url).toContain('mode=adventure_br');
    expect(l.state()).toBe('connecting');
    last().open(); last().say(welcome(['net1']));
    expect(l.state()).toBe('open'); expect(brLinkLine('open')).toBe('');
    expect(JSON.parse(last().sent[last().sent.length - 1])).toMatchObject({ t: 'br', k: 'hi', from: 'net1', ph: 0, rd: 0 });
  });
  it('the server that is deployed now: it says it needs a server update, sends no match and does not come back', () => {
    const l = join();
    last().open(); last().say(welcome(['net1'], null));
    expect(l.state()).toBe('server_old');
    expect(brLinkLine(l.state())).toMatch(/needs a server update/);
    const n = FakeSocket.all.length;
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all.length).toBe(n);
    expect(FakeSocket.all.flatMap((s) => s.sent).filter((s) => s.includes('"br"'))).toEqual([]);
    expect(brView(l)).toMatchObject({ dead: true, canStart: false });
  });
  it('a full room, a second tab, a link with no seat', () => {
    const full = join();
    last().open(); last().say({ t: 'error', reason: 'full' }); last().close();
    expect(full.state()).toBe('full');
    const dup = join('net2');
    for (let i = 0; i < 30 && dup.state() !== 'duplicate'; i++) { last().open(); last().say({ t: 'error', reason: 'duplicate' }); last().close(); vi.advanceTimersByTime(DUPLICATE_MS / 8); }
    expect(dup.state()).toBe('duplicate');
    expect(join('somebody').state()).toBe('bad_seat');
  });
  it('a server that never answers, and one that goes away while playing', () => {
    const l = join();
    vi.advanceTimersByTime(UNREACHABLE_MS + 100);
    expect(l.state()).toBe('unreachable');
    last().open(); last().say(welcome(['net1']));
    expect(l.state()).toBe('open');
    last().close();
    expect(l.state()).toBe('lost');
    vi.advanceTimersByTime(300); last().open(); last().say(welcome(['net1']));
    expect(l.state()).toBe('open');
  });
  it('a page from another version is told to reload', () => {
    const l = join();
    last().open(); last().say(welcome(['habc', 'net1'])); last().say(hi('habc', { v: '99' }));
    expect(l.state()).toBe('page_old');
  });
  it('every state has its own words, with no code in them', () => {
    const all: BrLinkState[] = ['connecting', 'lost', 'unreachable', 'server_old', 'full', 'duplicate', 'page_old', 'bad_seat'];
    const lines = all.map(brLinkLine);
    expect(new Set(lines).size).toBe(all.length);
    for (const s of lines) { expect(s.length).toBeGreaterThan(8); expect(s).not.toMatch(/netd|socket|peer|_/i); }
  });
});

describe('the lobby', () => {
  it('six rows: who is ready, who is still loading, bots in the empty seats; the maker can start', () => {
    const l = join('habc', { expected: 3, name: 'ANA' });
    last().open(); last().say(welcome(['habc', 'net1', 'net2'])); l.online.setReady();
    last().say(hi('net1', { rd: 0, nm: 'BO' })); last().say(hi('net2', { nm: 'CY' })); l.online.tick();
    const v = brView(l);
    expect(v).toMatchObject({ lobby: true, dead: false, people: 3, bots: 9, canStart: true });
    expect(v.rows.map((r) => [r.name, r.status, r.you])).toEqual([['ANA', 'READY', true], ['BO', 'LOADING', false], ['CY', 'READY', false], ['', 'BOT', false], ['', 'BOT', false], ['', 'BOT', false]]);
    expect(v.line).toMatch(/Waiting for BO\. It starts without them in 45 s/);
  });
  it('names: the party rule cleans them, a listed word is not drawn, and strangers have none', () => {
    const l = join('habc', { name: 'ANA' });
    last().open(); last().say(welcome(['habc', 'net1', 'net2'])); last().say(hi('net1', { nm: '<b>bo</b> the very long name' })); last().say(hi('net2', { nm: 'SHIT' }));
    expect(l.online.nameOf('person.1')).toBe('BBOB THE VER');
    expect(l.online.nameOf('person.2')).toBe('PLAYER 3');
    const q = join('habd');
    last().open(); last().say(welcome(['habd', 'net1'])); last().say(hi('net1', { nm: 'BO' }));
    expect(q.online.nameOf('person.1')).toBe('PLAYER 2');
    expect(last().sent.some((s) => s.includes('"nm"'))).toBe(false);
  });
  it('the end names the winner and lists the people by place', () => {
    const l = join('habc', { name: 'ANA' }), m = l.online.match;
    last().open(); last().say(welcome(['habc', 'net1'])); last().say(hi('net1', { nm: 'BO' }));
    m.fighters.forEach((f, i) => { f.place = i === 7 ? 1 : i === 0 ? 5 : i === 1 ? 2 : 12; });
    expect(brEnding(l)).toEqual({ winner: 'BOT 8', rows: [{ place: 2, name: 'BO', you: false, kos: 0 }, { place: 5, name: 'ANA', you: true, kos: 0 }] });
  });
  it('somebody who played and left is still named at the end, winner or not (a bot finished for them)', () => {
    const l = join('habc', { expected: 2, name: 'ANA' }), m = l.online.match;
    last().open(); last().say(welcome(['habc', 'net1'])); l.online.setReady(); last().say(hi('net1', { nm: 'BO' }));
    l.online.begin(); l.online.tick(); vi.setSystemTime(Date.now() + 2000); last().say(hi('net1', { nm: 'BO' })); l.online.tick(); expect(l.online.phase).toBe('play');
    last().say(hi('net1', { nm: 'BO' })); last().say({ t: 'peer_leave', peer: 'net1', authority: 'habc' });
    m.fighters.forEach((f, i) => { f.place = i === 1 ? 1 : i === 0 ? 5 : 12; });
    expect(brEnding(l)).toEqual({ winner: 'BO (LEFT)', rows: [{ place: 1, name: 'BO (LEFT)', you: false, kos: 0 }, { place: 5, name: 'ANA', you: true, kos: 0 }] });
  });
});

describe('watching once you are out', () => {
  it('real people first, then bots; NEXT goes round; the one watched going out moves you on', () => {
    const l = join('habc');
    const m = l.online.match, list = watchable(m, 'person.0', (id) => id === 'person.4');
    expect(list[0]).toBe('person.4'); expect(list).toHaveLength(11); expect(list).not.toContain('person.0');
    expect(nextWatched(list, null)).toBe('person.4');
    expect(nextWatched(list, 'person.4', 1)).toBe(list[1]);
    expect(nextWatched(list, 'person.4', -1)).toBe(list[10]);
    m.fighter('person.4')!.status = 'out';
    expect(nextWatched(watchable(m, 'person.0', () => false), 'person.4')).toBe('person.1');
    expect(nextWatched([], 'x')).toBeNull();
  });
});

describe('the server, additive', () => {
  it('names br1 to parties and to match rooms, seats six, and queues a pickup game; 3v3 is as it was', () => {
    expect(ROOM_FEATURES).toEqual(['br1']); expect(PARTY_FEATURES).toContain('br1');
    expect(ONLINE_MODES.find((m) => m.id === 'adventure_br')).toMatchObject({ humans: 6, seatIds: ['net1', 'net2', 'net3', 'net4', 'net5'] });
    expect(ONLINE_MODES.find((m) => m.id === 'threevthree')).toEqual({ id: 'threevthree', title: '3v3', path: '/play/threevthree', humans: 6, humansParty1: 2, guestPeer: 'net1', seatIds: ['net1', 'net2', 'net3', 'net4', 'net5'] });
    expect(QUICK_MODES.adventure_br.humans).toBe(6);
    expect(quickHref({ mode: 'adventure_br', path: '/p', room: 'qm-1', seat: 'net1', bots: 3 })).toBe('/p?net=qm-1&peer=net1&qm=1&n=3');
    expect(quickHref({ mode: 'threevthree', path: '/p', room: 'qm-1', seat: 'net1', bots: 3 })).toBe('/p?net=qm-1&peer=net1&qm=1');
    expect(new QuickMatchClient(() => {}, undefined, null).status.kind).toBe('idle');
  });
  it('the switch decides: at 0 nothing is offered and a link with a room is an ordinary offline page', () => {
    expect(startableModes().some((m) => m.id === 'adventure_br')).toBe(netBrOnline());
    expect(brRoomFromUrl('?net=pt-1&peer=net1&party=1') !== null).toBe(netBrOnline());
    expect(brRoomFromUrl('?seed=7')).toBeNull();
  });
});
