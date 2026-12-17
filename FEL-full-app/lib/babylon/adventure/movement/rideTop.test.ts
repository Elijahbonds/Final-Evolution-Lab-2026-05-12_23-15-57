// lane/city-c9 (2026-12-17): movement's `rideTopOf` (the city's bike and board, `city.vehicles`). Absent = every mode's run exactly
// (the same positions tick for tick); a body given a ride's top runs at that top (like a mount's pace), the stick's magnitude scaling
// it; undefined from the hook = the body's own run; a mount's own pace is never overridden.
import { describe, expect, it } from 'vitest';
import { createMovementSystem, type MovementSystemOptions } from './index';
import { DEFAULT_MOVEMENT } from './params';
import { fakeWorld, makeActor, Runner } from './testkit';

const g = DEFAULT_MOVEMENT.ground;
function rig(opts?: MovementSystemOptions) {
  const world = fakeWorld();
  const r = new Runner(world, [opts ? createMovementSystem(opts) : createMovementSystem()]);
  const p = world.add(makeActor('p1'));
  return { r, p, inp: r.input('p1') };
}
const planar = (v: { x: number; z: number }) => Math.hypot(v.x, v.z);

describe('movement rideTopOf (lane/city-c9)', () => {
  it('absent, or answering undefined: the run exactly, tick for tick', () => {
    const a = rig(), b = rig({ rideTopOf: () => undefined });
    a.inp.move.y = 1; b.inp.move.y = 1;
    for (let i = 0; i < 240; i++) { a.r.tick(); b.r.tick(); expect(b.p.pos).toEqual(a.p.pos); }
    expect(planar(a.p.vel)).toBeLessThanOrEqual(g.flowTopSpeeds[3] + 0.01);   // the run builds through its flow tiers (9 → 14), never past them
  });

  it('a ride at twice the run: the body reaches about that top and stays under it', () => {
    const top = 2 * g.runSpeed;
    const { r, p, inp } = rig({ rideTopOf: (x) => (x.kind === 'player' ? top : undefined) });
    inp.move.y = 1;
    r.run(6);
    expect(planar(p.vel)).toBeGreaterThan(g.runSpeed + 3);
    expect(planar(p.vel)).toBeLessThanOrEqual(top + 0.01);
  });

  it('a walk-pace ride (among people) holds the body at that pace', () => {
    const { r, p, inp } = rig({ rideTopOf: () => 3.2 });
    inp.move.y = 1;
    r.run(3);
    expect(planar(p.vel)).toBeLessThanOrEqual(3.2 + 0.01);
    expect(planar(p.vel)).toBeGreaterThan(2.5);
  });
});
