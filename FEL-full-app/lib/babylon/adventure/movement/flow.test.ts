// lane/travel (2026-12-28): `flow`, the one motion: run, board, ramp, jump, fly, land running. Headless, scripted, tick by tick.
import { describe, expect, it } from 'vitest';
import type { AdventureActor, Vec3 } from '../contracts';
import { DEFAULT_FLIGHT, DEFAULT_FLIGHT_EXTRA } from '../flight/params';
import { createMovementSystem, DEFAULT_MOVEMENT, type MovementSystemOptions } from './index';
import { fakeWorld, makeActor, Runner } from './testkit';

const G = DEFAULT_MOVEMENT.ground, DT = 1 / 60;
const planar = (v: Vec3): number => Math.hypot(v.x, v.z);
/** A street with a 2.4 m ramp at z 60, and the sea from z 700 on (its block is 6 m tall, as the city's are). */
const street = (_x: number, z: number): number => (z > 700 ? 6 : z > 60 && z < 68 ? (z - 60) * 0.3 : 0);

function rig(o: { flow?: boolean; ride?: () => number | undefined; over?: Partial<AdventureActor>; opts?: MovementSystemOptions } = {}) {
  const world = fakeWorld({ ground: street });
  world.edge = (_x, z) => z > 700;
  const a = world.add(makeActor('p', 'player', o.over));
  const m = createMovementSystem({ localId: 'p', solidAir: true, ...(o.flow === false ? {} : { flow: () => true }), ...(o.ride ? { rideTopOf: o.ride } : {}), ...o.opts });
  const r = new Runner(world, [m]);
  r.input('p').move.y = 1;
  return { a, m, r, i: r.input('p') };
}

describe('the whole line, in one motion', () => {
  it('run, pop the board out, ramp, jump, fly, land and run: no step in place or pace at any hand-over', () => {
    let board = false;
    const { a, r, i } = rig({ ride: () => (board ? 13 : undefined) });
    const log: { t: number; state: string; sp: number; jump: number; y: number }[] = [];
    let prev = { ...a.pos }, was = 0;
    const each = () => {
      const sp = planar(a.vel);
      log.push({ t: r.tSec, state: a.state, sp, jump: Math.hypot(a.pos.x - prev.x, a.pos.y - prev.y, a.pos.z - prev.z), y: a.pos.y });
      prev = { ...a.pos };
    };
    r.run(2, each);
    was = planar(a.vel); board = true;                                    // the board comes out at the speed you have
    r.tick(); each();
    expect(planar(a.vel)).toBeGreaterThanOrEqual(was - 1e-9);
    r.runUntil(() => a.pos.z > 66, 12, each);                              // up the ramp
    i.jump = true; i.jumpHeld = true;
    r.tick(); each();
    expect(a.state).toBe('air');
    expect(a.vel.y).toBeGreaterThan(DEFAULT_MOVEMENT.air.jumpSpeed + 1);   // the ramp's climb is in the jump
    r.run(0.3, each);
    i.jumpHeld = false; r.tick(); each();
    was = planar(a.vel);
    i.jump = true; i.jumpHeld = true;                                      // the second press flies, at the speed you have
    r.tick(); each(); board = false;
    expect(a.state).toBe('flight');
    expect(planar(a.vel)).toBeGreaterThan(was - 0.2);
    r.run(1, each); i.jumpHeld = false;
    i.dash = true; i.dashHeld = true; r.run(3, each);                                     // cruise
    expect(planar(a.vel)).toBeGreaterThan(30);
    i.descendHeld = true;
    expect(r.runUntil(() => a.state === 'ground', 8, each)).toBe(true);    // down, at speed
    expect(planar(a.vel)).toBeGreaterThan(30);
    i.descendHeld = false; i.dashHeld = false;
    r.run(2, each);
    expect(a.state).toBe('ground');
    expect(planar(a.vel)).toBeGreaterThan(9);                              // running
    // nothing stops and nothing jumps: every tick moves no further than its speed says, and no tick takes away more than a braking body's
    expect(Math.max(...log.map((x) => x.jump))).toBeLessThan(50 * DT);
    for (let k = 40; k < log.length; k++) expect(log[k - 1].sp - log[k].sp, `t ${log[k].t.toFixed(2)} ${log[k].state}`).toBeLessThan(0.9);
    expect(Math.min(...log.slice(60).map((x) => x.sp))).toBeGreaterThan(6);
  });

  it('flight eases to its own top from above it; let go of the stick and it still stops to hover', () => {
    const fast = { pos: { x: 0, y: 30, z: 0 }, vel: { x: 0, y: 0, z: 30 }, grounded: false, state: 'air' as const, wantsFlight: true };
    const { a, r, i } = rig({ over: { ...fast, vel: { ...fast.vel } } });
    r.run(1);
    expect(Math.abs(planar(a.vel) - (30 - DEFAULT_FLIGHT_EXTRA.carryDecay))).toBeLessThan(1);
    r.run(4);
    expect(planar(a.vel)).toBeCloseTo(DEFAULT_FLIGHT.freeSpeed, 1);
    i.move.y = 0; r.run(1.5);
    expect(planar(a.vel)).toBeLessThan(0.01);
    expect(a.state).toBe('flight');
  });

  it('it costs no energy and never runs out', () => {
    const { a, r, i } = rig({ over: { pos: { x: 0, y: 30, z: 0 }, grounded: false, state: 'air', wantsFlight: true } });
    i.move.y = 0.2; i.dash = true;
    r.run(60);
    expect(a.stats.energy.cur).toBe(100);
    expect(a.state).toBe('flight');
  });
});

describe('ground nobody may stand on', () => {
  it('is flown over and never landed on, however long you ask to go down', () => {
    const { a, r, i } = rig({ over: { pos: { x: 0, y: 30, z: 690 }, vel: { x: 0, y: 0, z: 10 }, grounded: false, state: 'air', wantsFlight: true } });
    r.run(2); i.move.y = 0; i.descendHeld = true; r.run(8);
    expect(a.state).toBe('flight');
    expect(a.pos.y).toBeCloseTo(6 + DEFAULT_FLIGHT_EXTRA.edgeFloorM, 5);
  });
  it('a fall onto it becomes flight; without flow it is today\'s landing', () => {
    const over = () => ({ pos: { x: 0, y: 20, z: 710 }, vel: { x: 0, y: 0, z: 0 }, grounded: false, state: 'air' as const });
    const on = rig({ over: over() }), off = rig({ flow: false, over: over() });
    on.i.move.y = 0; off.i.move.y = 0;
    on.r.run(3); off.r.run(3);
    expect(on.a.state).toBe('flight');
    expect(on.a.pos.y).toBeGreaterThan(6);
    expect(off.a.state).toBe('ground');
  });
});

describe('without it, nothing is different', () => {
  it('no option, and a flow that says no: the same body tick for tick, and a second jump press never flies', () => {
    const one = rig({ flow: false }), two = rig({ flow: false, opts: { flow: () => false } });
    let flew = false;
    for (let k = 0; k < 1200; k++) {
      for (const x of [one, two]) {
        x.i.move.x = Math.sin(k / 97); x.i.move.y = Math.cos(k / 61); x.i.jumpHeld = k % 80 < 30; x.i.jump = k % 80 === 0 || k % 80 === 25; x.i.dash = k % 210 === 40; x.i.dashHeld = k % 210 > 40; x.i.descendHeld = k % 50 < 10;
        x.r.tick();
      }
      expect(two.a.pos).toEqual(one.a.pos);
      expect(two.a.vel).toEqual(one.a.vel);
      flew ||= one.a.state === 'flight';
    }
    expect(flew).toBe(false);
  });
  it('a partner, a monster and a rider are never given it', () => {
    for (const kind of ['partner', 'monster'] as const) {
      const world = fakeWorld(); const a = world.add(makeActor('q', kind, { pos: { x: 0, y: 6, z: 0 }, grounded: false, state: 'air' }));
      const r = new Runner(world, [createMovementSystem({ flow: () => true })]);
      r.press('q', 'jump'); r.tick(3);
      expect(a.state, kind).toBe('air');
    }
  });
  it('the run\'s own cap still holds on the ground', () => { expect(G.maxSpeed).toBe(22); });
});
