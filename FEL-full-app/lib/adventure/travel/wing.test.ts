// lane/travel, slice 4: whistle in the air, on the movement system with your own flight, headless. It comes, takes your pace, carries you, lets
// you off, and never moves you.
import { describe, expect, it } from 'vitest';
import { createMovementSystem } from '@/lib/babylon/adventure/movement';
import { fakeWorld, makeActor, Runner } from '@/lib/babylon/adventure/movement/testkit';
import { travelUi, Travel } from './travel';
import { Wing, WING } from './wing';

const gap = (w: Wing, a: { pos: { x: number; y: number; z: number } }) => Math.hypot(w.pos.x - a.pos.x, w.pos.y - a.pos.y, w.pos.z - a.pos.z);
function rig(withWing = true) {
  const world = fakeWorld();
  const a = world.add(makeActor('p', 'player'));
  const wing = new Wing(() => 0);
  const t = new Travel(() => a, null);
  if (withWing) t.useWing(wing);
  const r = new Runner(world, [createMovementSystem({ localId: 'p', solidAir: true, flow: () => true, rideTopOf: () => wing.rideTop() })]), i = r.input('p');
  let hop = 0, prev = { ...wing.pos };
  const run = (s: number) => r.run(s, () => { t.frame(1 / 60); if (wing.here) { if (prev.y || prev.x || prev.z) hop = Math.max(hop, Math.hypot(wing.pos.x - prev.x, wing.pos.y - prev.y, wing.pos.z - prev.z)); prev = { ...wing.pos }; } else prev = { x: 0, y: 0, z: 0 }; });
  return { a, wing, t, r, i, run, hop: () => hop, look: () => { t.frame(1 / 60); prev = { ...wing.pos }; } };
}

describe('whistle in the air', () => {
  it('off a jump: you fly, it comes from behind, takes your pace, carries you, lets you off beside it', () => {
    const x = rig(), plain = rig(false);
    for (const q of [x, plain]) { q.i.move.y = 1; q.run(1); q.i.jump = true; q.i.jumpHeld = true; q.run(0.25); q.i.jumpHeld = false; }
    expect(x.a.state).toBe('air');
    x.t.press(); x.run(0.1);
    expect(x.a.state).toBe('flight');                                 // the fall is over at once, at the pace you had
    expect(Math.hypot(x.a.vel.x, x.a.vel.z)).toBeGreaterThan(8.5);
    expect(x.wing.pos.z).toBeLessThan(x.a.pos.z - 15);               // from behind, not out of nothing beside you
    let sec = 0; while (x.wing.mode === 'coming' && sec < 6) { x.run(0.1); sec += 0.1; }
    expect(sec).toBeGreaterThan(0.8); expect(sec).toBeLessThan(4);
    x.i.dash = true; x.i.dashHeld = true; x.run(3);                    // a cruise at 40: it keeps up
    expect(Math.hypot(x.wing.vel.x, x.wing.vel.z)).toBeGreaterThan(38);
    expect(gap(x.wing, x.a)).toBeLessThan(4.5);
    x.t.press(); x.run(WING.mountSec + 0.3);
    expect(x.wing.under).toBe(1);
    x.look();                                                         // the mode asks after the sim's step
    expect(gap(x.wing, x.a)).toBeCloseTo(WING.seat, 5);
    expect(travelUi.getSnapshot().way).toBe('partner');
    x.t.press(); x.run(1);
    expect(x.wing.mode).toBe('beside');
    expect(gap(x.wing, x.a)).toBeGreaterThan(1.5);
    expect(x.a.state).toBe('flight');
    expect(x.hop()).toBeLessThan((40 + WING.over) / 60 + 0.05);        // it never jumps either
  });

  it('it carries you down and runs with you, then you are off; walking about, it leaves', () => {
    const x = rig(); x.i.move.y = 1; x.run(1); x.i.jump = true; x.run(0.2);
    x.t.press(); x.run(3); x.t.press(); x.run(1);
    x.i.descendHeld = true; expect(x.r.runUntil(() => x.a.grounded, 20, () => x.t.frame(1 / 60))).toBe(true);
    x.i.descendHeld = false; x.run(2);
    expect(x.wing.carrying).toBe(true);
    expect(Math.hypot(x.a.vel.x, x.a.vel.z)).toBeCloseTo(WING.runTop, 0);
    expect(x.wing.pos.y).toBeCloseTo(0, 5);
    x.t.press(); x.run(1); expect(x.wing.mode).toBe('beside');
    x.run(WING.waitSec + WING.leaveSec + 0.5);
    expect(x.wing.mode).toBe('away');
  });

  it('it never moves you: the same flight with it and without it, tick for tick', () => {
    const one = rig(true), two = rig(false);
    for (const q of [one, two]) { q.i.move.y = 1; q.run(1); q.i.jump = true; q.i.jumpHeld = true; q.run(0.3); q.i.jump = true; q.run(0.5); q.i.jumpHeld = false; }
    expect(one.a.state).toBe('flight');
    one.t.press(); one.r.tick(); two.r.tick();
    for (let k = 0; k < 400; k++) {
      if (k === 150 || k === 300) one.t.press();
      for (const q of [one, two]) { q.i.move.x = Math.sin(k / 40); q.i.dashHeld = k > 60; q.i.dash = k === 60; q.t.frame(1 / 60); q.r.tick(); }
      expect(one.a.pos).toEqual(two.a.pos);
    }
  });
});
