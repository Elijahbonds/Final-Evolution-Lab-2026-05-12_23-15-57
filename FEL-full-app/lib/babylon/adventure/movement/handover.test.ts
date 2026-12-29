// lane/travel (2026-12-28): the hand-overs a flowing trip is made of, on the shipped movement with no knob. Each block failed before the
// repair, with the number it measured then (docs/TRAVEL-PLAN.md section 1; scripts/probes/travel/handover-faults.ts prints them).
import { describe, expect, it } from 'vitest';
import type { AdventureActor, Vec3 } from '../contracts';
import { createMovementSystem, DEFAULT_MOVEMENT } from './index';
import { fakeWorld, makeActor, Runner } from './testkit';

const planar = (v: Vec3): number => Math.hypot(v.x, v.z);
const G = DEFAULT_MOVEMENT.ground;
const FUSED: AdventureActor['fusion'] = { ...makeActor('x').fusion, active: true, tier: 1, grantsFlight: true };

function rig(ground: (x: number, z: number) => number | null, over: Partial<AdventureActor> = {}, top?: number) {
  const world = fakeWorld({ ground });
  const a = world.add(makeActor('p', 'player', over));
  const m = createMovementSystem({ localId: 'p', solidAir: true, ...(top ? { rideTopOf: () => top } : {}) });
  return { a, r: new Runner(world, [m]) };
}

describe('a ramp throws you', () => {
  // 8 m long, 2.4 m up, then a drop to the street
  const ramp = (_x: number, z: number): number => (z > 40 && z < 48 ? (z - 40) * 0.3 : 0);
  const off = (g: (x: number, z: number) => number, top?: number) => {
    const { a, r } = rig(g, {}, top);
    let vy = NaN, speed = NaN, apex = 0;
    r.runUntil(() => a.state === 'ground' && a.pos.z > 50, 12, () => {
      r.input('p').move.y = 1;
      if (Number.isNaN(vy) && a.state === 'air') { vy = a.vel.y; speed = planar(a.vel); }
      apex = Math.max(apex, a.pos.y);
    });
    return { vy, speed, apex };
  };
  it('at a run and at the board\'s pace: the climb becomes lift, by the board\'s own lip rule (it was 0.00 m/s)', () => {
    for (const top of [undefined, 13]) {
      const o = off(ramp, top);
      expect(o.vy).toBeGreaterThan(o.speed * 0.3 * G.lipShare - 0.5);   // up to one tick of gravity is already gone
      expect(o.vy).toBeLessThanOrEqual(o.speed * 0.3 + 1e-6);
      expect(o.apex).toBeGreaterThan(2.4);
    }
  });
  it('a low kicker throws you too: its lip is inside the drop the feet used to stick to', () => {
    const kicker = (_x: number, z: number): number => (z > 40 && z < 41.5 ? (z - 40) * 0.36 : 0);   // 0.54 m
    expect(off(kicker, 13).vy).toBeGreaterThan(G.lipMinRise * G.lipShare - 0.5);
  });
  it('a ledge, a kerb before a ledge and a stair never do', () => {
    const ledge = (_x: number, z: number): number => (z < 48 ? 3 : 0);
    const kerb = (_x: number, z: number): number => (z < 47.6 ? 3 : z < 48 ? 3.2 : 0);
    const stairs = (_x: number, z: number): number => (z < 44 ? 0 : z < 48 ? Math.floor((z - 44) / 0.4) * 0.17 : 0);
    for (const g of [ledge, kerb, stairs]) {
      const { a, r } = rig(g, { pos: { x: 0, y: g(0, 30), z: 30 } });
      let up = 0;
      r.run(6, () => { r.input('p').move.y = 1; if (a.state === 'air') up = Math.max(up, a.vel.y); });
      expect(up).toBe(0);
      expect(a.pos.z).toBeGreaterThan(50);
    }
  });
});

describe('landing fast runs out, it does not stop dead', () => {
  const land = (v: number, held = true) => {
    const { a, r } = rig(() => 0, { pos: { x: 0, y: 1, z: 0 }, vel: { x: 0, y: 0, z: v }, grounded: false, state: 'air' });
    const speeds: number[] = [];
    r.run(3, () => { r.input('p').move.y = held ? 1 : 0; if (a.state === 'ground') speeds.push(planar(a.vel)); });
    return speeds;
  };
  it('no tick takes more than the run-out\'s share (40 became 22.0 in one tick)', () => {
    for (const v of [24, 32, 40]) {
      const s = land(v);
      expect(s[0]).toBeCloseTo(v, 0);
      for (let k = 1; k < s.length; k++) expect(s[k - 1] - s[k]).toBeLessThanOrEqual(G.runOutDecel / 60 + 1e-6);
      expect(s[s.length - 1]).toBeLessThanOrEqual(G.maxSpeed);
    }
    const under = land(40).findIndex((x) => x <= G.maxSpeed) / 60;
    expect(under).toBeGreaterThan(0.8);
    expect(under).toBeLessThan(1.2);
  });
  it('a landing under the cap is today\'s, and the cap still holds a downhill run', () => {
    expect(land(18)[1]).toBeCloseTo(18 - G.overspeedDecay / 60, 3);
    const { a, r } = rig((_x, z) => -z * 0.8, { pos: { x: 0, y: 0, z: 0 } });
    let top = 0;
    r.run(8, () => { r.input('p').move.y = 1; if (a.state === 'ground') top = Math.max(top, planar(a.vel)); });
    expect(top).toBeLessThanOrEqual(G.maxSpeed + 1e-9);
    expect(top).toBeGreaterThan(20);
  });
});

describe('a wall is a wall in the air', () => {
  const building = (x: number, z: number): number => (z > 6 && z < 40 && x > -20 && x < 20 ? 12 : 0);
  const biggestRise = (a: AdventureActor, r: Runner, sec: number, each: (t: number) => void): number => {
    let worst = 0, py = a.pos.y;
    r.run(sec, (t) => { each(t); worst = Math.max(worst, a.pos.y - py); py = a.pos.y; });
    return worst;
  };
  it('jumping at a 12 m building leaves you on the street (it was on the roof, 10.48 m up in a tick)', () => {
    const { a, r } = rig(building, { pos: { x: 0, y: 0, z: 3 } });
    const rise = biggestRise(a, r, 3, (t) => { const i = r.input('p'); i.move.y = 1; if (t > 0.1 && t < 0.12) { i.jump = true; i.jumpHeld = true; } });
    expect(rise).toBeLessThan(0.3);
    expect(a.pos.y).toBe(0);
    expect(a.pos.z).toBeLessThanOrEqual(6);
  });
  it('at a slant it slides: the free axis keeps its speed', () => {
    const { a, r } = rig(building, { pos: { x: -10, y: 1, z: 5.5 }, vel: { x: 9, y: 6, z: 9 }, grounded: false, state: 'air' });
    r.run(0.3);
    expect(a.pos.z).toBeLessThanOrEqual(6);
    expect(a.vel.z).toBe(0);
    expect(a.vel.x).toBeCloseTo(9, 5);
  });
  it('a fused flyer, free and at cruise, slides along the face from every side and never pops to the roof', () => {
    for (const deg of [0, 30, 60, 89]) for (const cruise of [false, true]) {
      const { a, r } = rig(building, { pos: { x: 0, y: 5, z: -20 }, grounded: false, state: 'air', wantsFlight: true, fusion: FUSED });
      const rise = biggestRise(a, r, 4, () => { const i = r.input('p'); i.camYaw = deg * Math.PI / 180; i.move.y = 1; i.dashHeld = cruise; });
      expect(a.state, `${deg} ${cruise}`).toBe('flight');
      expect(rise, `${deg} ${cruise}`).toBeLessThan(0.7);
    }
  });
  it('a hill is not a wall: flying over a steep slope at cruise follows it', () => {
    const hill = (_x: number, z: number): number => (z > 20 ? Math.min(30, (z - 20) * 0.9) : 0);
    const { a, r } = rig(hill, { pos: { x: 0, y: 4, z: 0 }, grounded: false, state: 'air', wantsFlight: true, fusion: FUSED });
    r.run(5, () => { const i = r.input('p'); i.move.y = 1; i.dashHeld = true; });
    expect(a.pos.z).toBeGreaterThan(60);   // a wall would hold it at the foot, z 20
  });
  it('a jump still lands on what it could reach before: 2.2 m of jump and the step', () => {
    const box = (_x: number, z: number): number => (z > 4 ? 2.1 : 0);
    const { a, r } = rig(box, { pos: { x: 0, y: 0, z: 2.5 } });
    r.run(2, (t) => { const i = r.input('p'); i.move.y = 1; if (t > 0.05 && t < 0.07) i.jump = true; i.jumpHeld = true; });
    expect(a.pos.y).toBe(2.1);
  });
});
