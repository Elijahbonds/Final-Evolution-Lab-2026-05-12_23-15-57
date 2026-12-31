/** lane/travel, travel.friendsAir: a friend off the ground is said, relayed and drawn where they are; an older server or build leaves them running below. */
import { afterEach, describe, expect, it } from 'vitest';
import { NullEngine, FreeCamera, Scene, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import { setAgentRunHooksAllowed } from '../../lib/agentRunHooks';
import { airOf, bankOf, CRAFT, friendsAirOn, lieOf, TRAVEL_FRIENDS_AIR } from '../../lib/adventure/city/cityPresenceAir';
import { mountCityTogether, setProbeFriends } from '../../lib/adventure/city/cityPresenceView';
import { Together, type Remote } from '../../lib/party/social/together';
import { AIR_TOP, cleanPlace } from '../../server/netd/src/togetherRules';

it('ships off', () => { expect(TRAVEL_FRIENDS_AIR).toBe(0); expect(friendsAirOn()).toBe(false); });

describe('what is said and passed on', () => {
  const at = { x: 10, z: 20, yaw: 0.5, act: 'run' };
  it('a way and a height come together or not at all, clamped and rounded; without them the frame is what it always was', () => {
    expect(cleanPlace({ ...at, air: 'fly', y: 33.333 }, false)).toEqual({ ...at, air: 'fly', y: 33.35 });
    expect(cleanPlace({ ...at, air: 'plane', y: 1e9 }, false)!.y).toBe(AIR_TOP); expect(cleanPlace({ ...at, air: 'partner', y: -4 }, false)!.y).toBe(0);
    for (const bad of [{ y: 30 }, { air: 'fly' }, { air: 'rocket', y: 30 }, { air: 'fly', y: 'high' }, { air: 'fly', y: NaN }, { air: ['fly'], y: 3 }]) expect(cleanPlace({ ...at, ...bad }, false), JSON.stringify(bad)).toEqual(at);
  });
  it('flying, on a partner and in the plane are said; a run, a jump and the board are not', () => {
    expect(airOf('fly', true, 30)).toEqual({ air: 'fly', y: 30 }); expect(airOf('partner', true, 9)).toEqual({ air: 'partner', y: 9 }); expect(airOf('plane', false, 0)).toEqual({ air: 'plane', y: 0 });
    for (const q of [airOf('foot', true, 2), airOf('board', true, 2), airOf('foot', false, 0), airOf('partner', false, 0)]) expect(q).toBeNull();
  });
  it('the page sends them with `act` a run (what an older server passes on), again when only the height changes, and reads them back', () => {
    const sent: Record<string, unknown>[] = []; let t = 0, tap: (f: Record<string, unknown>) => void = () => {};
    const state = { status: 'live', you: 'a', members: [{ peer: 'b', name: 'Bo', connected: true, pub: 'p' }] };
    const T = new Together({ getState: () => state as never, subscribe: () => () => {}, send: (m) => { sent.push(m); return true; }, supports: () => true, tap: (f) => { tap = f; return () => {}; }, blockedPubs: () => new Set() }, () => t);
    T.publish({ x: 1, z: 2, yaw: 0, act: 'run', air: 'fly', y: 30 }, null); t = 150; T.publish({ x: 1, z: 2, yaw: 0, act: 'run', air: 'fly', y: 31 }, null); t = 300; T.publish({ x: 1, z: 2, yaw: 0, act: 'idle' }, null);
    expect(sent).toEqual([{ t: 'p_city', on: true, x: 1, z: 2, yaw: 0, act: 'run', air: 'fly', y: 30 }, { t: 'p_city', on: true, x: 1, z: 2, yaw: 0, act: 'run', air: 'fly', y: 31 }, { t: 'p_city', on: true, x: 1, z: 2, yaw: 0, act: 'idle' }]);
    tap({ t: 'p_city', from: 'b', x: 5, z: 6, yaw: 0, act: 'run', air: 'plane', y: 40 }); expect(T.list()[0]).toMatchObject({ name: 'Bo', air: 'plane', y: 40 });
    tap({ t: 'p_city', from: 'b', x: 5, z: 6, yaw: 0, act: 'run' }); expect(T.list()[0].air).toBeUndefined();
    T.dispose();
  });
});

describe('how it is drawn', () => {
  let end = () => {};
  afterEach(() => { setProbeFriends([]); end(); setAgentRunHooksAllowed(false); });
  const rig = (on: boolean) => {
    setAgentRunHooksAllowed(true);
    const e = new NullEngine(), scene = new Scene(e); new FreeCamera('c', new Vector3(0, 5, -20), scene);
    const v = mountCityTogether(scene, new TransformNode('r', scene), { tier: 'mobile', player: { pos: { x: 0, y: 0, z: 0 }, facingYaw: 0 }, groundY: () => 2, inRoom: () => false, quiet: () => false, ride: () => 'none', ...(on ? { air: () => null } : {}) });
    end = () => { v.dispose(); e.dispose(); };
    const box = (n: string) => { const m = scene.getMeshByName(n); if (!m?.isEnabled()) return null; const p = m.getVerticesData(VertexBuffer.PositionKind)!, y = [], z = []; for (let i = 0; i < p.length; i += 3) { y.push(p[i + 1]); z.push(p[i + 2]); } return { lo: Math.min(...y), hi: Math.max(...y), long: Math.max(...z) - Math.min(...z) }; };
    return { v, box };
  };
  const friend = (o: Partial<Remote>): Remote => ({ peer: 'b', name: 'Bo', at: 0, x: 3, z: 3, yaw: 0, act: 'run', ...o });
  it('a flyer hangs at their height, lies out as they speed up and stands on the ground again; nothing under them', () => {
    const r = rig(true); setProbeFriends([friend({ air: 'fly', y: 30 })]); r.v.frame(1 / 60);
    let b = r.box('city_friends')!; expect(b.lo).toBeCloseTo(30, 1); expect(b.hi).toBeCloseTo(31.81, 1); expect(r.box('city_friends_craft')).toBeNull();
    for (let k = 1; k < 90; k++) { setProbeFriends([friend({ air: 'fly', y: 30, z: 3 + k * 0.5 })]); r.v.frame(1 / 60); }
    b = r.box('city_friends')!; expect(b.long).toBeGreaterThan(1.3); expect(b.hi - b.lo).toBeLessThan(1.2);
    setProbeFriends([friend({ z: 47 })]); r.v.frame(1 / 60); b = r.box('city_friends')!; expect(b.lo).toBeGreaterThan(1.9); expect(b.lo).toBeLessThan(2.3);
  });
  it('a plane and a partner are one mesh under their riders, and go with them; never under the ground', () => {
    const r = rig(true); setProbeFriends([friend({ air: 'plane', y: 20 }), friend({ peer: 'c', air: 'partner', y: 25, x: -3 })]); r.v.frame(1 / 60);
    const c = r.box('city_friends_craft')!; expect(c.lo).toBeGreaterThan(19.9); expect(c.hi).toBeLessThan(27); expect(c.long).toBeGreaterThan(2.9);
    setProbeFriends([friend({ air: 'plane', y: 0 })]); r.v.frame(1); r.v.frame(1); expect(r.box('city_friends_craft')!.lo).toBeGreaterThan(1.99);
    setProbeFriends([friend({})]); r.v.frame(1 / 60); expect(r.box('city_friends_craft')).toBeNull();
  });
  it('with the switch off a friend who says they fly is drawn running below, as today', () => {
    const r = rig(false); setProbeFriends([friend({ air: 'plane', y: 30 })]); r.v.frame(1 / 60); expect(r.box('city_friends')!.hi).toBeLessThan(4); expect(r.box('city_friends_craft')).toBeNull();
  });
  it('the numbers: upright at rest and in a seat, banked into the turn, a craft of a few boxes', () => {
    expect([lieOf('fly', 0), lieOf('plane', 30), lieOf(undefined, 30)]).toEqual([0, 0, 0]); expect(lieOf('fly', 40)).toBeCloseTo(1.25); expect(bankOf(1)).toBeGreaterThan(0); expect(bankOf(-9)).toBe(-0.7);
    for (const c of Object.values(CRAFT)) expect(c.length).toBeLessThan(6);
  });
});
