// lane/arena-calls (owner 2026-12-01, physics hands: "Turn on, then add arms"): the arm chain the arm capsules are laid on.
import { describe, expect, it } from 'vitest';
import { ARM, armChain, shoulderPoint } from './armChain';
import * as C from './arenaConfig';

const dist = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const feet = { x: 1, y: 0, z: 5 };

describe('armChain: two bones from the shoulder to the physics hand', () => {
  it('the shoulders stand either side of the body at shoulder height, turning with the facing', () => {
    const r = shoulderPoint(feet, 0, 1), l = shoulderPoint(feet, 0, -1);
    expect(r.y).toBeCloseTo(ARM.shoulderUp); expect(dist(r, l)).toBeCloseTo(2 * ARM.shoulderSide);
    expect(r.x).toBeGreaterThan(feet.x);   // facing +z, his right is +x
    const turned = shoulderPoint(feet, Math.PI / 2, 1);   // facing +x: his right is -z
    expect(turned.z).toBeLessThan(feet.z);
  });
  it('a hand within reach: the bones keep their lengths, the chain ends on the hand and starts on the shoulder', () => {
    for (const hand of [{ x: 1.3, y: 1.0, z: 5.3 }, { x: 1.2, y: 1.9, z: 5.5 }, { x: 1.45, y: 1.3, z: 5.0 }]) {
      const s = shoulderPoint(feet, 0, 1), c = armChain(s, hand, 0, 1);
      expect(dist(c.shoulder, s)).toBeLessThan(1e-9);
      expect(dist(c.shoulder, c.elbow)).toBeCloseTo(ARM.upper, 6);
      expect(dist(c.elbow, c.hand)).toBeCloseTo(ARM.fore, 6);
      expect(dist(c.hand, hand)).toBeLessThan(1e-9);
    }
  });
  it('the elbow bends down and out (the rig\'s rule), never up through the shoulder line', () => {
    const s = shoulderPoint(feet, 0, 1), hand = { x: 1.25, y: 1.35, z: 5.45 };   // the hand forward at chest height
    const c = armChain(s, hand, 0, 1);
    const mid = { x: (s.x + hand.x) / 2, y: (s.y + hand.y) / 2, z: (s.z + hand.z) / 2 };
    expect(c.elbow.y).toBeLessThan(mid.y);
    expect(c.elbow.x).toBeGreaterThan(mid.x - 1e-6);   // out to his right side
  });
  it('a hand out of reach (a contest on a hop): the chain stays on the hand, straight, its shoulder end drawn toward it', () => {
    const s = shoulderPoint(feet, 0, 1), hand = { x: 1.2, y: 2.9, z: 5.4 };
    const c = armChain(s, hand, 0, 1);
    expect(dist(c.hand, hand)).toBeLessThan(1e-9);
    expect(dist(c.shoulder, c.hand)).toBeCloseTo((ARM.upper + ARM.fore) * 0.999, 5);
    expect(dist(c.shoulder, c.elbow) + dist(c.elbow, c.hand)).toBeCloseTo(dist(c.shoulder, c.hand), 2);   // straight (to a millimetre: the chain stops at 0.999 of full reach)
  });
  it('degenerate inputs give numbers (the hand on the shoulder, the arm straight down the pole)', () => {
    const s = shoulderPoint(feet, 0, -1);
    for (const hand of [s, { x: s.x, y: s.y - 0.5, z: s.z }]) {
      const c = armChain(s, hand, 0, -1);
      for (const p of [c.shoulder, c.elbow, c.hand]) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    }
  });
  it('ships at the ball-only setting (owner 2026-12-01, round 2: "Ball-only arms (2)"; was 0. Measured: the arms meeting bodies (1) double the fouls)', () => {
    expect(C.ARENA_PHYSICS_ARMS).toBe(2);
    expect(C.physicsArmsMode()).toBe(2);
  });
});
