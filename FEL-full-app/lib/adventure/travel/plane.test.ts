// lane/travel, slice 5: the plane, on the movement system, headless. Roll, lift, fly, land, step out on the ground and in the air.
import { describe, expect, it } from 'vitest';
import { createMovementSystem } from '@/lib/babylon/adventure/movement';
import { fakeWorld, makeActor, Runner } from '@/lib/babylon/adventure/movement/testkit';
import { PLANE, Plane } from './plane';
import type { TravelPiece } from './templates';

const STRIP: TravelPiece = { id: 's', kind: 'strip', at: [0, 0, 192], yaw: 0, length: 384, width: 20 };
function rig(ground: (x: number, z: number) => number = () => 0, edge: (x: number, z: number) => boolean = () => false, top = PLANE.topDesk) {
  const world = fakeWorld({ ground });
  world.edge = edge; world.bounds = { minX: -1500, maxX: 1500, minZ: -1500, maxZ: 3000 };
  const a = world.add(makeActor('p', 'player', { pos: { x: 2, y: 0, z: 14 } }));
  const m = createMovementSystem({ localId: 'p', solidAir: true, flow: () => true });
  const plane = new Plane(STRIP, top);
  m.setCarrier(plane);
  const r = new Runner(world, [m]), i = r.input('p');
  let worst = 0, stop = 0, prev = { ...a.pos }, sp = 0;
  const watch = () => {
    worst = Math.max(worst, Math.hypot(a.pos.x - prev.x, a.pos.y - prev.y, a.pos.z - prev.z)); prev = { ...a.pos };
    const n = Math.hypot(a.vel.x, a.vel.z); stop = Math.max(stop, sp - n); sp = n;
  };
  return { a, m, plane, r, i, run: (s: number) => r.run(s, watch), until: (f: () => boolean, s: number) => r.runUntil(f, s, watch), worst: () => worst, stop: () => stop };
}
const up = (x: ReturnType<typeof rig>) => { x.i.move.y = 1; x.run(0.4); x.plane.getIn(); x.i.jumpHeld = true; expect(x.until(() => x.plane.mode === 'air', 8)).toBe(true); };

describe('one flight, from a walk to a run', () => {
  it('get in with the run you have, roll, lift, climb, turn, come down, roll out, step off running: nothing jumps, nothing stops', () => {
    const x = rig();
    x.i.move.y = 1; x.run(0.4);
    const came = x.a.vel.z;
    x.plane.getIn(); x.run(1 / 60);
    expect(x.a.vel.z).toBeGreaterThan(came - 0.2);
    x.i.jumpHeld = true;
    expect(x.until(() => x.plane.mode === 'air', 8)).toBe(true);
    expect(x.a.pos.z).toBeLessThan(120);                       // well inside the strip
    x.run(3); expect(x.a.pos.y).toBeGreaterThan(20);
    x.i.jumpHeld = false; x.i.dashHeld = true; x.run(3);
    expect(Math.hypot(x.a.vel.x, x.a.vel.y, x.a.vel.z)).toBeCloseTo(PLANE.topDesk, 0);
    x.i.move.x = 1; const h = x.plane.s.heading; x.run(1); x.i.move.x = 0;
    expect(Math.abs(x.plane.s.heading - h)).toBeGreaterThan(1);
    x.i.dashHeld = false; x.i.guardHeld = true;                // L1, as the mapper sends it
    expect(x.until(() => x.plane.mode === 'roll', 12)).toBe(true);
    x.i.guardHeld = false; x.i.move.y = 0; x.run(0.5);
    expect(x.plane.mode).toBe('roll');
    const roll = Math.hypot(x.a.vel.x, x.a.vel.z);
    x.plane.getOut(); x.i.move.y = 1; x.run(2 / 60);
    expect(x.a.state).toBe('ground');
    expect(Math.hypot(x.a.vel.x, x.a.vel.z)).toBeGreaterThan(roll - 1);
    x.run(0.5);
    expect(x.worst()).toBeLessThan(0.75);                      // 40 m/s and a little: the step out is a drift, never a hop
    expect(x.stop()).toBeLessThan(1);
    x.run(1); expect(x.a.state).toBe('ground');
  });

  it('out in the air: you fly on at its pace, and it is on its strip again', () => {
    const x = rig(); up(x); x.run(3);
    const v = Math.hypot(x.a.vel.x, x.a.vel.z);
    x.i.jumpHeld = false; x.plane.getOut(); x.run(2 / 60);
    expect(x.a.state).toBe('flight');
    expect(Math.hypot(x.a.vel.x, x.a.vel.z)).toBeGreaterThan(v - 1.5);
    x.run(4);
    expect(x.plane.mode).toBe('parked');
    expect(x.plane.s.pos.z).toBeCloseTo(20, 5);
  });
});

describe('where it fits, and where it does not', () => {
  it('lets down over the sea or a short square and never lands there; it lands past them', () => {
    // sea from z 500 to 900; low walls 30 m apart from 900 to 1200; open ground after
    const x = rig((_x, z) => (z > 500 && z < 900 ? 6 : z >= 900 && z < 1200 && (z - 900) % 40 < 10 ? 1.5 : 0), (_x, z) => z > 500 && z < 900);
    up(x); x.run(1); x.i.jumpHeld = false;
    expect(x.until(() => x.a.pos.z > 520, 40)).toBe(true);
    x.i.guardHeld = true;
    let refused = false;
    x.until(() => { if (x.plane.refused) refused = true; if (x.a.pos.z > 520 && x.a.pos.z < 1190) expect(x.plane.mode, `z ${x.a.pos.z.toFixed(0)}`).toBe('air'); return x.a.pos.z > 1190; }, 60);
    expect(refused).toBe(true);
    expect(x.until(() => x.plane.mode === 'roll', 20)).toBe(true);
    expect(x.worst()).toBeLessThan(1.2);
  });
  it('a building is a wall: from many headings it turns the plane, never puts it on the roof, never stops it', () => {
    for (let k = 0; k < 12; k++) {
      const x = rig((px, pz) => (Math.abs(px) < 60 && pz > 420 && pz < 480 ? 60 : 0)); up(x);
      x.i.jumpHeld = false; x.plane.s.pos.x = -70 + k * 12; x.plane.s.pos.y = 15; x.plane.s.pitch = 0; x.run(1 / 60);
      let rise = 0, py = x.a.pos.y, slow = Infinity;
      x.r.run(14, () => { rise = Math.max(rise, x.a.pos.y - py); py = x.a.pos.y; slow = Math.min(slow, x.plane.s.speed); });
      expect(rise, `${k}`).toBeLessThan(0.6);
      expect(x.a.pos.y, `${k}`).toBeLessThan(40);
      expect(slow, `${k}`).toBeGreaterThanOrEqual(13.9);
    }
  });
  it('the world\'s side turns it back', () => {
    const x = rig(); up(x); x.i.jumpHeld = false; x.i.dashHeld = true;
    for (let t = 0; t < 180; t += 5) { x.run(5); expect(x.a.pos.z).toBeLessThanOrEqual(3000); expect(x.a.pos.y).toBeLessThanOrEqual(PLANE.ceilingY + 1e-6); }
  });
});

describe('without it', () => {
  it('no carrier, or a parked plane nobody got into: the same body tick for tick', () => {
    const one = rig(), two = rig(); two.m.setCarrier(null);
    for (let k = 0; k < 600; k++) {
      for (const x of [one, two]) { x.i.move.x = Math.sin(k / 50); x.i.move.y = Math.cos(k / 70); x.i.jump = k % 90 === 0; x.i.jumpHeld = k % 90 < 20; x.r.tick(); }
      expect(one.a.pos).toEqual(two.a.pos);
    }
  });
});
