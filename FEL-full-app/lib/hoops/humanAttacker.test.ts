// lane/hoops-online SIDE BY SIDE: P2's offence in the 1v1, through the rival's decision seam (AttackerBrain's delegate).
import { describe, it, expect } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { AttackerBrain, BLOWBY_SPEED, CHECK_HOLD_SEC, GATHER_SEC, RIVAL_DRIVE_SPEED, type AttackDecision } from '@/lib/babylon/core/BasketballCore';
import type { Intent } from '@/lib/babylon/core/PlayerSlot';
import { HumanAttacker, HUMAN_SHOT_CLOCK_SEC } from './humanAttacker';

const HOOP = new Vector3(0, 0, 0);
const neutral = (): Intent => ({ moveX: 0, moveY: 0, sprint: false, action: false, actionHeld: 0, pass: false, steal: false });
function rig(start = new Vector3(0, 0, 6), defender = new Vector3(4, 0, 4)) {
  let it = neutral();
  const brain = new AttackerBrain(() => 0.5);
  const h = new HumanAttacker(() => it, (mx, my) => ({ x: mx, z: -my }));
  brain.useKit(h);
  const self = start.clone();
  const step = (dt = 1 / 60): AttackDecision => brain.decide(dt, self, defender, HOOP, { defenderAirborne: false });
  return { brain, set: (p: Partial<Intent>) => { it = { ...neutral(), ...p }; }, step, self };
}
const run = (r: ReturnType<typeof rig>, sec: number) => { let d: AttackDecision | null = null; for (let t = 0; t < sec; t += 1 / 60) d = r.step(); return d!; };

describe('HumanAttacker: P2 on the ball', () => {
  it('the check holds until the AI\'s own check time has passed AND P2 moves', () => {
    const r = rig();
    expect(run(r, CHECK_HOLD_SEC + 0.2).phase).toBe('check');   // past the hold, but no push
    r.set({ moveY: 1 });
    const d = r.step();
    expect(d.phase).toBe('drive');
    expect(d.wish.z).toBeLessThan(0);   // up the stick = toward the rim (−z)
    expect(d.wish.length()).toBeCloseTo(RIVAL_DRIVE_SPEED, 5);
  });
  it('turbo drives at the blow-by speed', () => {
    const r = rig(); run(r, CHECK_HOLD_SEC + 0.05);
    r.set({ moveX: 1, turbo: true });
    const d = r.step();
    expect(d.phase).toBe('blowby');
    expect(d.wish.length()).toBeCloseTo(BLOWBY_SPEED, 5);
  });
  it('Square out on the floor: a jumper — gathered for GATHER_SEC (the block cue), then released', () => {
    const r = rig(); run(r, CHECK_HOLD_SEC + 0.05);
    r.set({ moveY: 1 }); r.step();
    r.set({ actionHeld: 1 });
    const g = r.step();
    expect(g.phase).toBe('gather'); expect(g.shotPlan).toBe('jumper'); expect(g.shot).toBeNull();
    let d = g; let t = 0;
    while (d.phase === 'gather' && t < 1) { d = r.step(); t += 1 / 60; }
    expect(d.phase).toBe('released'); expect(d.shot).toBe('jumper');
    expect(t).toBeGreaterThanOrEqual(GATHER_SEC - 2 / 60);
  });
  it('at the rim: a layup; with the turbo held and nobody in the lane, a dunk', () => {
    const r = rig(new Vector3(0, 0, 1.2)); run(r, CHECK_HOLD_SEC + 0.05);
    r.set({ actionHeld: 1 }); expect(r.step().shotPlan).toBe('layup');
    const r2 = rig(new Vector3(0, 0, 1.2)); run(r2, CHECK_HOLD_SEC + 0.05);
    r2.set({ actionHeld: 1, turbo: true }); expect(r2.step().shotPlan).toBe('dunk');
  });
  it('a held Square is one shot, not one a frame (press edges)', () => {
    const r = rig(); run(r, CHECK_HOLD_SEC + 0.05);
    r.set({ actionHeld: 1 });
    const shots: string[] = [];
    for (let i = 0; i < 120; i++) { const d = r.step(); if (d.shot) shots.push(d.shot); }
    expect(shots).toEqual(['jumper']);
  });
  it('Circle crosses over: a crossover side, and the ball exposed to the poke while it crosses', () => {
    const r = rig(); run(r, CHECK_HOLD_SEC + 0.05);
    r.set({ moveY: 1 }); r.step();
    r.set({ moveY: 1, screen: true });
    const d = r.step();
    expect(d.crossover === 'left' || d.crossover === 'right').toBe(true);
    r.set({ moveY: 1 });
    const exposures: number[] = [];
    for (let i = 0; i < 40; i++) exposures.push(r.step().exposure);
    expect(Math.max(...exposures)).toBe(1);
    expect(exposures.at(-1)!).toBeLessThan(1);
  });
  it('the clock: no shot by the Side by Side shot clock and he pulls up', () => {
    const r = rig(); run(r, CHECK_HOLD_SEC + 0.05);
    r.set({ moveX: 0.5 });
    const d = run(r, HUMAN_SHOT_CLOCK_SEC);
    expect(['gather', 'released']).toContain(d.phase);
  });
  it('a whiffed reach does not drive him (the human decides), and a reset starts a fresh check', () => {
    const r = rig(); run(r, CHECK_HOLD_SEC + 0.05);
    r.set({}); r.brain.blowBy();
    expect(r.step().wish.length()).toBe(0);
    r.brain.reset();
    expect(r.brain.phase).toBe('check');
  });
});
