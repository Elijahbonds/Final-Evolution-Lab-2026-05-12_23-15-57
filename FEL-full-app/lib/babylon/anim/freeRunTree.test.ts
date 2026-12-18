// The gait decision, and the hold band that stopped it flickering (2026-09-15).
//
// The scorecard measured free run changing clip 3 times a second — the Body rubric charges a point for churn, and a
// runner who re-decides every frame reads as broken from outside. The cause was a hard edge at speed01 0.5: a runner
// riding it (cornering, brushing a wall, easing off the stick) alternated run/walk frame by frame.
import { describe, expect, it } from 'vitest';
import { FreeRunAnimTree, chooseFreeRunClip, type FreeRunAnimInput } from './freeRunTree';

const ground = (speed01: number): FreeRunAnimInput => ({
  speed01, airborne: false, jumpBeat: false, tricking: false, wallrun: false, sliding: false, landing: 'none', down: false,
});

describe('freeRunTree gaits', () => {
  it('picks the gait from the speed when nothing is playing yet', () => {
    expect(chooseFreeRunClip(ground(0.8)).state).toBe('run');
    expect(chooseFreeRunClip(ground(0.3)).state).toBe('walk');
    expect(chooseFreeRunClip(ground(0)).state).toBe('idle');
  });

  it('a run already playing holds through a dip under its entry speed', () => {
    expect(chooseFreeRunClip(ground(0.45)).state).toBe('walk');            // from a standstill, 0.45 is a walk
    expect(chooseFreeRunClip(ground(0.45), 'run').state).toBe('run');      // but a runner at 0.45 is still running
    expect(chooseFreeRunClip(ground(0.35), 'run').state).toBe('walk');     // he does drop out eventually
  });

  it('a walk holds down to a near stop, so easing off does not flicker to idle', () => {
    expect(chooseFreeRunClip(ground(0.05)).state).toBe('idle');
    expect(chooseFreeRunClip(ground(0.05), 'walk').state).toBe('walk');
    expect(chooseFreeRunClip(ground(0.02), 'walk').state).toBe('idle');
  });

  it('a speed riding the run edge never alternates', () => {
    const wobble = [0.52, 0.49, 0.51, 0.47, 0.5, 0.46, 0.52];
    let gait = chooseFreeRunClip(ground(wobble[0])).state;
    const seen = new Set([gait]);
    for (const s of wobble.slice(1)) { gait = chooseFreeRunClip(ground(s), gait).state; seen.add(gait); }
    expect([...seen]).toEqual(['run']);
  });

  it('the hold band never outranks the air, a landing or a bail', () => {
    expect(chooseFreeRunClip({ ...ground(0.45), airborne: true }, 'run').state).toBe('air');
    expect(chooseFreeRunClip({ ...ground(0.45), landing: 'clean' }, 'run').state).toBe('land_clean');
    expect(chooseFreeRunClip({ ...ground(0.45), down: true }, 'run').state).toBe('bail');
  });
});

// MOVEMENT DEPTH (2026-12-17, owner: "not just 1 speed 1 animation but different intensities")
describe('freeRunTree intensities', () => {
  const at = (o: Partial<FreeRunAnimInput>) => chooseFreeRunClip({ ...ground(0.9), ...o }).clip;
  it('the run is a jog, a run or a sprint by the ground it covers', () => {
    expect([3.4, 6, 9].map((speedMps) => at({ speedMps }))).toEqual(['freerun_jog', 'freerun_run', 'freerun_sprint']);
  });
  it('a running jump goes off one leg; the air follows the rise and the fall', () => {
    expect(at({ airborne: true, jumpBeat: true, speedMps: 5 })).toBe('freerun_takeoff');
    expect(at({ airborne: true, jumpBeat: true, speedMps: 0 })).toBe('jump_up');
    expect([5, 0, -6, -14].map((vy) => at({ airborne: true, vy }))).toEqual(['freerun_rise', 'freerun_leap', 'freerun_fall', 'freerun_drop']);
  });
  it('a hop lands through a soft knee, an unrolled big drop goes down to a hand', () => {
    expect(at({ landing: 'clean', dropM: 0.5 })).toBe('freerun_land_light');
    expect(at({ landing: 'clean', dropM: 2 })).toBe('jump_land');
    expect(at({ landing: 'sketchy', dropM: 3 })).toBe('freerun_land_heavy');
    expect(at({ landing: 'sketchy', dropM: 0 })).toBe('jump_land');   // a hit, not a drop
  });
  it('a gear change is one new play, at the stride the body is in; riding an edge plays nothing new', () => {
    const log: { clip: string; phase01?: number }[] = [];
    const tree = new FreeRunAnimTree({ play: (clip: string, o: { phase01?: number }) => { log.push({ clip, phase01: o.phase01 }); return null; }, setPlaybackScale: () => {} } as never);
    for (let i = 0; i < 20; i++) tree.update({ ...ground(0.7), speedMps: 4 });
    for (let i = 0; i < 20; i++) tree.update({ ...ground(0.9), speedMps: i % 2 ? 4.6 : 4.9 });
    expect(log.map((l) => l.clip)).toEqual(['freerun_jog', 'freerun_run']);
    expect(log[1].phase01!).toBeGreaterThan(0.3);
  });
});
