// lane/br-online: six pages, one battle royale, over a network that delays, jitters and loses. What each page ends up believing is
// compared with what every other page believes: the winner, the places, who went down when, and the zone while it ran.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BRMatch } from '../../babylon/adventure/br/match';
import { zoneTotalSec } from '../../babylon/adventure/br/zone';
import { isBrMsg, isNetMsg } from '../protocol';
import { AWAY_MS, BR_PEOPLE, LOAD_WAIT_MS, personId, RUNNER_SILENT_MS, seatOf, seedOfRoom, type BrOnline } from './online';
import { FakeNet, openPage, play, type FakePage } from './testkit';
import { NET_BR_ONLINE, netBrOnline } from './knobs';

afterEach(() => { vi.restoreAllMocks(); });

const IDS = ['habc', 'net1', 'net2', 'net3', 'net4', 'net5'];
/** A phone on mobile data and a computer on home broadband sit in the same room: 40 to 120 ms one way through the server, 2 frames in 100 lost. */
const ROUGH = { delayMs: 40, jitterMs: 80, loss: 0.02 };
const LIMIT = zoneTotalSec() + 40;

function room(o: { net?: Partial<typeof ROUGH>; ids?: string[]; phones?: string[]; mode?: 'solo' | 'duo'; late?: string[]; seed?: number; name?: string } = {}): { net: FakeNet; pages: FakePage[]; by: (id: string) => FakePage } {
  const net = new FakeNet({ ...ROUGH, ...o.net, seed: o.seed ?? 7 });
  const ids = o.ids ?? IDS;
  const pages = ids.map((id, i) => openPage(net, id, {
    room: o.name ?? 'room-a', expected: ids.length, mode: o.mode ?? 'solo', phone: !!o.phones?.includes(id), fps: o.phones?.includes(id) ? 30 : 60, thumbs: 100 + i,
  }));
  for (const p of pages) if (!o.late?.includes(p.id)) p.online.setReady();
  return { net, pages, by: (id) => pages.find((p) => p.id === id)! };
}
const runner = (pages: readonly FakePage[]): FakePage | undefined => pages.find((p) => p.online.running);
const over = (pages: readonly FakePage[]) => (): boolean => pages.every((p) => p.online.phase === 'over');
const cents = (v: number | null): number | null => (v === null ? null : Math.round(v * 100));   // (times go over the wire to a hundredth)
/** The result as a page holds it: place and the second each fighter went out, the winner. */
const result = (m: BRMatch) => ({
  winner: m.winnerTeam, over: cents(m.overAtSec),
  fighters: m.fighters.map((f) => [f.id, f.status, f.place, cents(f.outAtSec), f.kos]),
});

/** The zone each page had at each whole second of the match, and every down, read as they happen. */
function watch(pages: readonly FakePage[]): { step: () => boolean; zones: Map<string, Map<number, string>>; downs: Map<string, string[]> } {
  const zones = new Map(pages.map((p) => [p.id, new Map<number, string>()])), downs = new Map(pages.map((p) => [p.id, [] as string[]]));
  const was = new Map(pages.map((p) => [p.id, new Map<string, string>()]));
  return {
    zones, downs,
    step: () => {
      for (const p of pages) {
        const m = p.online.match;
        if (p.online.phase === 'gather') continue;
        const z = m.zone, sec = Math.floor(m.tSec), s = was.get(p.id)!;
        if (!zones.get(p.id)!.has(sec)) zones.get(p.id)!.set(sec, `${z.index}${z.stage}:${z.cur.x.toFixed(0)},${z.cur.z.toFixed(0)}`);
        for (const f of m.fighters) {
          if (s.get(f.id) === f.status) continue;
          s.set(f.id, f.status);
          if (f.status === 'downed' || f.status === 'out') downs.get(p.id)!.push(`${f.id} ${f.status}`);
        }
      }
      return false;
    },
  };
}

function agree(pages: readonly FakePage[]): void {
  const first = result(pages[0].online.match);
  expect(first.winner).not.toBeNull();
  expect(new Set(first.fighters.map((f) => f[2])).size).toBeGreaterThan(1);
  for (const p of pages.slice(1)) expect(result(p.online.match), p.id).toEqual(first);
}

describe('the switch', () => {
  it('reads its constant (knobs.test.ts pins that it ships at 0)', () => { expect(netBrOnline()).toBe(NET_BR_ONLINE >= 0.5); });
});

describe('the room', () => {
  it('seats the party ids it is given, and builds the same match from the same room', () => {
    expect(IDS.map(seatOf)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(['w12', 'pabc', 'net6', 'foe'].map(seatOf)).toEqual([-1, -1, -1, -1]);
    expect(seedOfRoom('a')).not.toBe(seedOfRoom('b'));
    const { pages } = room();
    const snaps = pages.map((p) => JSON.stringify(p.online.match.snapshot()));
    expect(new Set(snaps).size).toBe(1);
    expect(pages[0].online.match.fighters).toHaveLength(12);
    expect(pages[0].online.match.fighters.filter((f) => f.human)).toHaveLength(BR_PEOPLE);
  });
  it('its messages pass the shared filter and nothing else reads as one', () => {
    expect(isNetMsg({ t: 'br', k: 'hi' })).toBe(true);
    expect(isBrMsg({ t: 'br' })).toBe(false);
    expect(isBrMsg({ t: 'world', k: 's' })).toBe(false);
  });
});

describe('six pages, one match', () => {
  it('everyone sees the same winner, the same places, the same downs and the same zone', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { net, pages } = room({ phones: ['net2', 'net5'] });
    const w = watch(pages);
    let playSec = 0;
    const start = net.now;
    play(net, pages, LIMIT, () => { w.step(); if (over(pages)()) { playSec = (net.now - start) / 1000; return true; } return false; });
    expect(pages.map((p) => p.online.phase)).toEqual(IDS.map(() => 'over'));
    agree(pages);
    expect(runner(pages)!.id).toBe('habc');
    // the downs, one by one, in the same order on every page
    const downs = w.downs.get('habc')!;
    expect(downs.length).toBe(11);
    for (const p of pages) expect(w.downs.get(p.id), p.id).toEqual(downs);
    // the zone: the same stage and centre at the same second (a page may read a second's first frame a moment into the next stage)
    const base = w.zones.get('habc')!;
    for (const p of pages.slice(1)) {
      let off = 0, n = 0;
      for (const [sec, z] of w.zones.get(p.id)!) { if (!base.has(sec)) continue; n++; if (base.get(sec) !== z) off++; }
      expect(n, p.id).toBeGreaterThan(60);
      expect(off / n, `${p.id}: ${off} of ${n} seconds apart`).toBeLessThan(0.05);
    }
    expect(pages[0].online.match.errors).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    // what it costs, per page, over the whole match
    const kb = (m: Map<string, number>, id: string) => (m.get(id) ?? 0) / 1000 / playSec;
    const peers = IDS.slice(1);
    const down = peers.map((id) => kb(net.down, id)), up = peers.map((id) => kb(net.up, id));
    console.info(`[br-online] ${playSec.toFixed(0)} s, 6 pages: a playing page ${Math.max(...down).toFixed(1)} KB/s down, ${Math.max(...up).toFixed(1)} KB/s up; the running page ${kb(net.down, 'habc').toFixed(1)} down, ${kb(net.up, 'habc').toFixed(1)} up`);
    expect(Math.max(...down)).toBeLessThan(20);
    expect(Math.max(...up)).toBeLessThan(6);
  });

  it('duos: a teammate down is down on every page, and so is the revive', () => {
    const { net, pages } = room({ mode: 'duo', seed: 3, name: 'room-duo' });
    const w = watch(pages);
    play(net, pages, LIMIT, () => { w.step(); return over(pages)(); });
    agree(pages);
    const downs = w.downs.get('habc')!;
    expect(downs.some((d) => d.endsWith('downed'))).toBe(true);
    for (const p of pages) expect(w.downs.get(p.id), p.id).toEqual(downs);
  });
});

describe('the supers', () => {
  it('a super thrown by anybody is seen on every page, once, by the same fighter at the same fighter, and the meter is the same', () => {
    const { net, pages } = room({ name: 'room-supers', net: { loss: 0 } });   // (nothing lost, so the lists can be compared one to one)
    const seen = new Map(pages.map((p) => [p.id, [] as string[]]));
    let t = 0;
    play(net, pages, 45, () => {
      const m = runner(pages)?.online.match;
      if (m && m.tSec > 14) {
        const hub = m.world.actors.get(personId(0))!;
        for (const n of [0, 1, 2]) {   // three people face to face with full meters, and nobody goes out
          const f = m.world.actors.get(personId(n))!;
          f.stats.hp.cur = f.stats.hp.max;
          if (t % 120 === 0) f.stats.special = 1;
          if (n && Math.hypot(f.pos.x - hub.pos.x, f.pos.z - hub.pos.z) > 6) { f.pos.x = hub.pos.x + n; f.pos.z = hub.pos.z + 1.2; f.pos.y = hub.pos.y + 0.2; m.movement.reset(f.id); }
        }
      }
      t++;
      for (const p of pages) for (const e of p.online.drainSupers([])) seen.get(p.id)!.push(`${e.id} ${e.phase} ${e.actorId} ${e.targetId}`);
      return false;
    });
    const mine = seen.get('habc')!;
    expect(runner(pages)!.id).toBe('habc');
    expect(mine.filter((e) => e.includes(' start ')).length).toBeGreaterThan(3);
    expect(mine.some((e) => e.includes(' land '))).toBe(true);
    for (const p of pages.slice(1)) {
      const theirs = seen.get(p.id)!;
      expect(theirs.length, p.id).toBeGreaterThan(mine.length - 8);   // (the last quarter second may still be on its way)
      expect(theirs, p.id).toEqual(mine.slice(0, theirs.length));
      for (const n of [3, 4]) expect(Math.abs(p.online.match.world.actors.get(personId(n))!.stats.special - pages[0].online.match.world.actors.get(personId(n))!.stats.special), `${p.id} ${n}`).toBeLessThan(0.2);
    }
  });
});

describe('your own fighter', () => {
  it('moves at once, stays where the match has it, and is drawn without a jump', () => {
    const { net, pages, by } = room({ ids: ['habc', 'net1'] });
    const p = by('net1'), me = personId(1);
    play(net, pages, 60);
    const o = p.online;
    expect(o.phase).toBe('play');
    const mine = o.match.world.actors.get(me)!, theirs = by('habc').online.match.world.actors.get(me)!;
    // a sprint covers about 2 m in the time the running page is behind; past HARD_M would be another place
    expect(Math.hypot(mine.pos.x - theirs.pos.x, mine.pos.z - theirs.pos.z)).toBeLessThan(4);
    expect(o.stats.hard, 'put back by force').toBeLessThan(6);
    expect(o.stats.corrections / o.stats.txInput * 1000).toBeLessThan(5);
  });
});

describe('the running page leaves', () => {
  it('the next one carries the same match on, twice, to one winner', () => {
    const { net, pages, by } = room({ seed: 11, name: 'room-leave' });
    play(net, pages, 45);
    expect(runner(pages)!.id).toBe('habc');
    const before = by('net1').online.match;
    const at = { t: before.tSec, alive: before.alive, items: before.loot.items.length, zone: before.zone.index };
    by('habc').online.dispose(); net.leave('habc');
    let left = pages.filter((p) => p.id !== 'habc');
    const t0 = net.now;
    play(net, left, 5, () => !!runner(left));
    const took = net.now - t0;
    console.info(`[br-online] the next page took over ${took.toFixed(0)} ms after the running page left`);
    expect(took).toBeLessThan(1000);   // the server said so: nobody waits out a silence
    expect(runner(left)!.id).toBe('net1');
    play(net, left, 2);
    const m = by('net1').online.match;
    expect(m.tSec).toBeGreaterThan(at.t);
    expect(m.tSec).toBeLessThan(at.t + 6);
    expect(m.alive).toBeLessThanOrEqual(at.alive);
    expect(m.alive).toBeGreaterThanOrEqual(at.alive - 2);
    expect(m.zone.index).toBe(at.zone);
    expect(m.bots.has(personId(0)) || m.fighter(personId(0))!.status === 'out', 'a bot has the leaver’s fighter').toBe(true);
    for (const p of left) expect(p.online.runner, p.id).toBe('net1');
    // and again, this time without a goodbye: the silence is what tells
    net.cut('net1', true);
    left = left.filter((p) => p.id !== 'net1');
    const t1 = net.now;
    play(net, left, 10, () => !!runner(left));
    expect(net.now - t1).toBeGreaterThan(RUNNER_SILENT_MS - 200);
    expect(net.now - t1).toBeLessThan(RUNNER_SILENT_MS + 1500);
    play(net, left, LIMIT, over(left));
    agree(left);
    expect(runner(left)!.id).toBe('net2');
  });

  it('a page that was cut off while running follows the room when it is back, and ends with the room’s result', () => {
    const { net, pages, by } = room({ ids: ['habc', 'net1', 'net2'], seed: 5, name: 'room-cut' });
    play(net, pages, 40);
    net.cut('habc', true);
    play(net, pages, 8);
    expect(by('net1').online.running).toBe(true);
    net.cut('habc', false);
    play(net, pages, 4);
    expect(pages.filter((p) => p.online.running).map((p) => p.id)).toEqual(['net1']);
    expect(by('habc').online.runner).toBe('net1');
    play(net, pages, LIMIT, over(pages));
    agree(pages);
  });

  it('a playing page that is cut off does not start a match of its own', () => {
    const { net, pages, by } = room({ ids: ['habc', 'net1', 'net2'], seed: 5, name: 'room-cut2' });
    play(net, pages, 30);
    net.cut('net2', true);
    play(net, pages, 12);
    expect(by('net2').online.running).toBe(false);
    expect(by('net2').online.silentMs()).toBeGreaterThan(5000);
    net.cut('net2', false);
    play(net, pages, 3);
    expect(by('net2').online.silentMs()).toBeLessThan(500);
    expect(runner(pages)!.id).toBe('habc');
  });
});

describe('somebody drops, and comes back', () => {
  it('a bot holds the controls while they are away; the same fighter is theirs again', () => {
    const { net, pages, by } = room({ ids: ['habc', 'net1', 'net2'], seed: 21, name: 'room-drop' });
    play(net, pages, 14);
    const host = by('habc').online.match, id = personId(2);
    expect(host.bots.has(id)).toBe(false);
    by('net2').online.dispose(); net.leave('net2');
    const left = pages.filter((p) => p.id !== 'net2');
    play(net, left, AWAY_MS / 1000 + 1);
    expect(host.bots.has(id)).toBe(true);
    // a new page under the same seat (a reload)
    const again = openPage(net, 'net2', { room: 'room-drop', expected: 3, thumbs: 5 });
    play(net, [...left, again], 2);   // still loading: the match does not wait for it
    expect(again.online.runner).toBe('habc');
    again.online.setReady();
    const all = [...left, again];
    play(net, all, 3);
    if (host.fighter(id)!.status !== 'out') expect(host.bots.has(id)).toBe(false);
    expect(host.fighter(id)!.status).toBe(again.online.match.fighter(id)!.status);
    expect(again.online.match.alive).toBe(host.alive);
    expect(again.online.match.loot.items.map((i) => i.uid).sort()).toEqual(host.loot.items.map((i) => i.uid).sort());
    play(net, all, LIMIT, over(all));
    agree(all);
  });
});

describe('a page that never loads', () => {
  it('does not hold the others up: the match starts, a bot plays the empty seat, everyone else finishes', () => {
    const { net, pages, by } = room({ ids: ['habc', 'net1', 'net2'], late: ['net2'], seed: 2, name: 'room-never' });
    play(net, pages, LOAD_WAIT_MS / 1000 - 3);
    expect(pages.map((p) => p.online.phase)).toEqual(['gather', 'gather', 'gather']);
    play(net, pages, 6);
    expect(by('habc').online.phase).toBe('play');
    expect(by('habc').online.match.bots.has(personId(2))).toBe(true);
    const here = [by('habc'), by('net1')];
    play(net, here, LIMIT, over(here));
    agree(here);
  });
  it('the room’s maker can start without them', () => {
    const { net, pages, by } = room({ ids: ['habc', 'net1', 'net2'], late: ['net2'], name: 'room-now' });
    play(net, pages, 4);
    expect(by('habc').online.phase).toBe('gather');
    by('habc').online.begin();
    play(net, pages, 1);
    expect(by('net1').online.phase).toBe('play');
  });
});

describe('phones', () => {
  it('a phone does not run the match while a computer is in the room, even when it made the room', () => {
    const { net, pages, by } = room({ ids: ['habc', 'net1', 'net2'], phones: ['habc', 'net1'], name: 'room-phone' });
    play(net, pages, 5);
    expect(runner(pages)!.id).toBe('net2');
    // the only computer goes: a phone takes it, in seat order
    by('net2').online.dispose(); net.leave('net2');
    const left = pages.filter((p) => p.id !== 'net2');
    play(net, left, 3);
    expect(runner(left)!.id).toBe('habc');
    // a computer comes: the phone hands the match over
    const pc = openPage(net, 'net3', { room: 'room-phone', expected: 3 });
    const all = [...left, pc];
    play(net, all, 1);
    expect(runner(all)!.id).toBe('habc');
    pc.online.setReady();
    play(net, all, 4);
    expect(all.filter((p) => p.online.running).map((p) => p.id)).toEqual(['net3']);
    expect(pc.online.stats.takeovers).toBe(1);
  });
  it('a hidden tab hands the match to the next page at once', () => {
    const { net, pages, by } = room({ ids: ['habc', 'net1'], name: 'room-hide' });
    play(net, pages, 10);
    by('habc').online.setHidden(true);
    play(net, [by('net1')], 1);
    expect(by('net1').online.running).toBe(true);
  });
});

describe('a page from another version', () => {
  it('is told so, and does not disturb the match', () => {
    const net = new FakeNet({ ...ROUGH, seed: 1 });
    const a = openPage(net, 'habc', { expected: 2 }), b = openPage(net, 'net1', { expected: 2, mode: 'duo' });
    a.online.setReady(); b.online.setReady();
    play(net, [a, b], 6);
    const o: BrOnline = b.online;
    expect(o.outdated).toBe(true);
    expect(a.online.outdated).toBe(false);
    expect(a.online.phase).toBe('play');
  });
});
