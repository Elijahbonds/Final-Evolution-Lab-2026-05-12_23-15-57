// lane/world-change, world.changeShared: the party's one ground, proven on a loopback: netd's OWN party state (server/netd/src/party.ts) between
// real fields, no socket. Ships 0, and a party server that was not started for it never speaks it.
import { afterEach, describe, expect, it } from 'vitest';
import { connect, createParty, handle, type Claims, type Effects, type Party } from '@/server/netd/src/party';
import { PARTY_FEATURES, RATE } from '@/server/netd/src/partyRules';
import { GROUND_CLAMP, GROUND_FEATURE, GROUND_KINDS, GROUND_MAX, GROUND_SOURCES, cleanGround, cleanStamp } from '@/server/netd/src/groundRules';
import type { TogetherHost } from '@/lib/party/social/together';
import type { PartyState } from '@/lib/party/social/state';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { coastKeepOuts } from '@/lib/adventure/coast/zoneChange';
import { TOWNSFOLK } from '@/lib/adventure/coast/zoneTown';
import { FALL, FREEZE, RAISE, CRATER } from '../cast';
import { CAPS, ChangeField, LIFE, familyOf, type NewStamp } from '../state';
import { SOURCES, STAMP_KINDS } from '../table';
import { SharedGround, GROUND_SEND_MS } from './sharedGround';
import { WORLD_CHANGE_SHARED, mountShared } from './sharedOn';

const T0 = 5_000_000; let ids = 0; const rand = () => `r${(++ids).toString(36)}`;
const claim = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: true });
const stamp = (k: NewStamp['k'], x: number, z: number, o: Partial<NewStamp> = {}): NewStamp => ({ k, x, z, y: 0.5, r: k === 'crater' ? 2 : k === 'floe' ? 2.2 : k === 'wall' ? 0.35 : 2, len: k === 'wall' ? 5 : k === 'floe' ? 8 : 0, yaw: 0.4, h: k === 'crater' ? 0.4 : k === 'wall' ? 1.9 : 0, src: 'earth', ...o });

interface Page { peer: string; field: ChangeField; g: SharedGround; tSec: number; frames: number; blocked: Set<string>; status: PartyState['status']; hear(f: Record<string, unknown>): void }
/** Pages of one party on netd's own rules. Each page's own clock starts somewhere else. */
function net(names: string[], o: { groundOn?: boolean; soft?: boolean; keep?: boolean } = {}) {
  const p: Party = createParty('ABCDEF', T0), pages = new Map<string, Page>(), at = { ms: 0 }, env = { groundOn: o.groundOn ?? true } as never;
  const deliver = (fx: Effects) => { for (const q of fx.out) for (const to of q.to) pages.get(to)?.hear(JSON.parse(JSON.stringify(q.msg))); };
  const join = (name: string): Page => {
    const r = connect(p, { claims: claim(name) }, T0, rand); if (!r.ok) throw new Error(r.reason);
    const peer = r.member.peer, taps = new Set<(f: Record<string, unknown>) => void>();
    const page: Page = { peer, field: new ChangeField(o.keep === false ? [] : coastKeepOuts(true)), g: null as never, tSec: 100 + pages.size * 731, frames: 0, blocked: new Set(), status: 'live', hear: (f) => taps.forEach((t) => t(f)) };
    const host: TogetherHost = {
      getState: () => ({ status: page.status, you: peer, members: [...p.members.values()].map((m) => ({ peer: m.peer, pub: m.pub, connected: true, name: m.name })) }) as unknown as PartyState,
      subscribe: () => () => {}, supports: (f) => (o.groundOn ?? true) && f === GROUND_FEATURE, blockedPubs: () => page.blocked, tap: (f) => { taps.add(f); return () => { taps.delete(f); }; },
      send: (m) => { page.frames++; deliver(handle(p, peer, JSON.parse(JSON.stringify(m)), T0 + at.ms, rand, env)); return true; },
    };
    page.field.t = page.tSec; page.g = new SharedGround(host, page.field, 'coast', o.soft ?? false, () => at.ms, () => 1_700_000_000_000 + at.ms); pages.set(peer, page); return page;
  };
  const run = (sec: number) => { for (let k = 0; k < sec * 60; k++) { at.ms += 1000 / 60; for (const q of pages.values()) { q.tSec += 1 / 60; q.field.step(q.tSec); q.g.step(); } } };
  return { p, join, run, at, list: names.map(join) };
}
const same = (a: ChangeField, b: ChangeField, x0: number, z0: number, r = 9) => { let worst = 0; for (let x = x0 - r; x <= x0 + r; x += 0.25) for (let z = z0 - r; z <= z0 + r; z += 0.25) worst = Math.max(worst, Math.abs(a.over(x, z, a.land(x, z, 0.5)) - b.over(x, z, b.land(x, z, 0.5)))); return worst; };
const ends: (() => void)[] = []; afterEach(() => { for (const f of ends.splice(0)) f(); });

describe('world.changeShared: off', () => {
  it('ships 0: nothing is mounted; and no party server speaks it until it is started for it', () => {
    expect(WORLD_CHANGE_SHARED).toBe(0); expect(FEEL_KNOB_BY_ID.get('world.changeShared')!.def).toBe(0);
    expect(mountShared(new ChangeField(), 'coast', false)).toBeNull();
    expect(PARTY_FEATURES).not.toContain(GROUND_FEATURE);
    const p = createParty('ABCDEF', T0), r = connect(p, { claims: claim('a') }, T0, rand); if (!r.ok) throw new Error();
    expect(handle(p, r.member.peer, { t: 'p_ground', at: 'coast' }, T0, rand).out[0].msg).toMatchObject({ t: 'p_error', code: 'unknown_message', got: 'p_ground' });
  });
  it('a server that does not speak it: alone, and not one frame sent', () => {
    const w = net(['a', 'b'], { groundOn: false }), [a, b] = w.list; a.field.add(stamp('crater', 92, 48)); w.run(1);
    expect(a.frames).toBe(0); expect(b.field.list).toHaveLength(0); expect(a.field.list).toHaveLength(1);
  });
});

describe('world.changeShared: the same ground', () => {
  it('the wire\'s kinds, sources and sizes are the game\'s own', () => {
    expect([...GROUND_KINDS]).toEqual([...STAMP_KINDS]); expect([...GROUND_SOURCES]).toEqual([...SOURCES]);
    expect(Math.max(...Object.values(LIFE).flat())).toBeLessThanOrEqual(GROUND_CLAMP.secs);
    expect(Math.max(FREEZE.lenM, RAISE.wall.len)).toBeLessThanOrEqual(GROUND_CLAMP.len); expect(CRATER.slamR[1]).toBeLessThanOrEqual(GROUND_CLAMP.r); expect(FALL.groundM).toBeGreaterThan(0);
    expect(1000 / GROUND_SEND_MS).toBeLessThan(RATE.ground.burst / (RATE.ground.perMs / 1000));
  });
  it('a crater, a wall and ice are on every page within a quarter of a second, to the millimetre, whatever each page\'s clock', () => {
    const w = net(['a', 'b', 'c']), [a, b, c] = w.list; w.run(0.5);
    a.field.add(stamp('crater', 92, 48)); a.field.add(stamp('floe', 92, 60, { src: 'ice' })); b.field.add(stamp('wall', 97, 50)); w.run(0.25);
    for (const q of [a, b, c]) expect(q.field.list).toHaveLength(3);
    w.run(1); expect(same(a.field, b.field, 94, 50)).toBeLessThan(0.002); expect(same(a.field, c.field, 94, 50)).toBeLessThan(0.002); expect(same(a.field, new ChangeField(), 94, 50)).toBeGreaterThan(1);
    w.run(20); expect(b.field.list.map((s) => s.k).sort()).toEqual(['crater', 'floe']);   // stone goes after 20 s on both
    expect(same(a.field, b.field, 94, 50)).toBeLessThan(0.002);
  });
  it('too many at once: every page drops the same ones, and no page holds more than it would alone', () => {
    const w = net(['a', 'b', 'c']); w.run(0.5); let q = 5; const rnd = () => ((q = (q * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let k = 0; k < 40; k++) { const who = w.list[Math.floor(rnd() * 3)]; who.field.add(stamp((['crater', 'wall', 'floe', 'scorch'] as const)[k % 4], 60 + rnd() * 60, 50 + rnd() * 40, { src: 'fire' })); w.run(0.3); }
    w.run(1); const names = (p: Page) => p.field.list.map((s) => (s.id.startsWith('me:') ? s.id.replace('me', p.peer) : s.id)).sort();
    expect(names(w.list[1])).toEqual(names(w.list[0])); expect(names(w.list[2])).toEqual(names(w.list[0])); expect(names(w.list[0]).length).toBeGreaterThan(12);
    for (const p of w.list) for (const f of ['land', 'stone', 'ice', 'mark'] as const) expect(p.field.list.filter((s) => familyOf(s.k) === f).length).toBeLessThanOrEqual(CAPS[f]);
  });
  it('a friend who comes in later is told what is there; ice one melts is gone for all, whoever made it', () => {
    const w = net(['a', 'b']), [a, b] = w.list; a.field.add(stamp('crater', 92, 48)); a.field.add(stamp('floe', 92, 60, { src: 'ice' })); w.run(2);
    const c = w.join('c'); w.run(0.7); expect(c.field.list).toHaveLength(2); expect(same(a.field, c.field, 92, 50)).toBeLessThan(0.002);
    b.field.melt(92, 60, 0.4); w.run(0.5);
    for (const p of [a, b, c]) expect(p.field.list.map((s) => s.k)).toEqual(['crater']);
  });
  it('a dropped connection: you go on alone; back again, the pages agree', () => {
    const w = net(['a', 'b']), [a, b] = w.list; w.run(0.3); a.status = 'reconnecting'; a.field.add(stamp('crater', 92, 48)); w.run(1);
    expect(b.field.list).toHaveLength(0); a.status = 'live'; w.run(0.5); expect(b.field.list).toHaveLength(1); expect(same(a.field, b.field, 92, 48)).toBeLessThan(0.002);
  });
  it('quiet: nothing is sent while nothing changes, and ice under your feet does not flood', () => {
    const w = net(['a', 'b']), [a] = w.list; w.run(1); const n = a.frames; w.run(5); expect(a.frames).toBe(n);
    a.field.add(stamp('floe', 92, 60, { src: 'ice', len: 0 }));
    for (let k = 0; k < 60 * 60; k++) { w.run(1 / 60); a.field.step(a.tSec, [{ x: 92, z: 60 }]); }
    expect(a.frames - n).toBeLessThan(80); expect(a.field.list).toHaveLength(1); expect(w.list[1].field.list).toHaveLength(1);
  });
});

describe('world.changeShared: never trusted', () => {
  it('only the party, never one you blocked, never yourself, never another place', () => {
    const w = net(['a', 'b']), [a, b] = w.list, s = [{ n: 1, k: 'crater', x: 92, y: 0, z: 48, r: 2, len: 0, yaw: 0, h: 0.4, src: 'fire', age: 0, left: 100, ord: 5 }];
    for (const f of [{ from: 'stranger', at: 'coast' }, { from: a.peer, at: 'coast' }, { from: 'me', at: 'coast' }, { from: b.peer, at: 'city' }, { from: b.peer, at: 'story' }]) a.g.onFrame({ t: 'p_ground', ...f, s });
    a.blocked.add('pub-b'); a.g.onFrame({ t: 'p_ground', from: b.peer, at: 'coast', s }); expect(a.field.list).toHaveLength(0);
    a.blocked.clear(); a.g.onFrame({ t: 'p_ground', from: b.peer, at: 'coast', s }); expect(a.field.list).toHaveLength(1);
  });
  it('a forged change is no bigger, no longer and no nearer a home than a real one', () => {
    const w = net(['a', 'b']), [a, b] = w.list, t = TOWNSFOLK[0].at;
    const forge = (o: Record<string, unknown>) => a.g.onFrame({ t: 'p_ground', from: b.peer, at: 'coast', s: [{ n: ++ids, k: 'wall', x: 92, y: 0, z: 48, r: 99, len: 99, yaw: 0, h: 99, src: 'earth', age: 0, left: 1e9, ord: 5, ...o }] });
    forge({}); const s = a.field.list[0]; expect([s.r, s.len, s.h]).toEqual([0.35, 5, 2.5]); expect(s.until - a.field.t).toBeLessThanOrEqual(LIFE.wall[0]);
    forge({ x: t[0], z: t[1] }); expect(a.field.list).toHaveLength(1);
    for (const bad of [{ x: 'a' }, { x: NaN }, { k: 'lava' }, { src: 'me' }, { n: -1 }, { ord: Infinity }, { left: 0 }]) forge(bad);
    expect(a.field.list).toHaveLength(1);
    expect(cleanGround({ at: 'coast', s: Array(50).fill({ ...s, n: 1, age: 0, left: 5, ord: 1 }) })!.s).toHaveLength(GROUND_MAX);
    expect(cleanStamp({ n: 1, k: 'wall', x: 1, y: 0, z: 1, r: 1, len: 1, yaw: 0, h: 1, src: 'earth', age: 0, left: 5, ord: 1, name: 'x', text: 'y' })).not.toHaveProperty('text');
  });
  it('where people live only soft kinds come in, for their short lives', () => {
    const w = net(['a', 'b'], { soft: true, keep: false }), [a, b] = w.list; let n = 0;
    for (const k of STAMP_KINDS) { n++; a.g.onFrame({ t: 'p_ground', from: b.peer, at: 'coast', s: [{ n, k, x: n * 9, y: 0, z: 0, r: 1, len: 0, yaw: 0, h: 1, src: 'light', age: 0, left: 300, ord: 5 }] }); }
    for (const s of a.field.list) { expect(['land', 'stone']).not.toContain(familyOf(s.k)); expect(s.until - a.field.t).toBeLessThanOrEqual(LIFE[s.k][1]); }
    expect(a.field.list.length).toBeGreaterThan(4);
  });
  it('netd: a flood is dropped quietly, nothing is kept but the place, and leaving it stops the frames', () => {
    const w = net(['a', 'b']), [a, b] = w.list; w.run(0.3); let heard = 0; const h = b.hear; b.hear = (f) => { heard++; h(f); };
    const env = { groundOn: true } as never; let last: Effects | null = null;
    for (let k = 0; k < 100; k++) { last = handle(w.p, a.peer, { t: 'p_ground', at: 'coast', hi: false }, T0 + w.at.ms + 1, rand, env); }
    expect(last!.out).toEqual([]); expect(w.p.members.get(a.peer)!.ground).toBe('coast'); expect(JSON.stringify([...w.p.members.values()].map((m) => ({ ...m, blocks: 0, buckets: 0 })))).not.toContain('"x"');
    b.g.dispose(); expect(w.p.members.get(b.peer)!.ground).toBeUndefined(); a.field.add(stamp('crater', 92, 48)); w.run(3); expect(heard).toBe(0);
  });
});
