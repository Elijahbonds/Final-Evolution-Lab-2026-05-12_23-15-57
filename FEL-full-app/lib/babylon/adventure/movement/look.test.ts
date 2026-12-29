// What traversal looks like (lane A1): every clip the movement view can ask for is a REAL clip (a missing one renders
// bind pose), its suite is one A4's scope must allow, and the tilt / sparks / boom / streak decisions are what the
// views apply.
import { describe, expect, it } from 'vitest';
import { REAL_CLIPS, isResolvable } from '@/lib/babylon/anim/clipRegistry';
import { suiteOfClip } from '@/lib/babylon/anim/clipScope';
import { MOVEMENT_STATES, type MovementState } from '../contracts';
import type { MovementTelemetry } from './index';
import {
  BOOM_SEC, CRUISE_BODY_PITCH, MOVEMENT_CLIP_SUITES, RAIL_TRICK_TURN_RATE, STAND_CLIP, boomProgress, moveClip, movementClipFor, poseTiltFor,
  sparkTierFor, streakFracFor,
} from './look';

const tele = (over: Partial<MovementTelemetry> = {}): MovementTelemetry => ({
  id: 'p', state: 'ground', speed: 0, speed01: 0, flowTier: 0, flow01: 0, spinning: false, skidding: false,
  airDashing: false, homingTargetId: null, homingChain: 0,
  rail: { lean: 0, needle: 0, turn: 0, tricking: false, trickChain: 0, switching: false },
  flight: { mode: 'free', bank: 0, pitch: 0, glide: false, dashing: false, boomAtSec: null, reserve01: 1 },
  mountStamina01: null, jumpedAt: -Infinity, landedAt: -Infinity, landedMps: 0, ...over,
});

describe('look: the flying body (lane/travel, travel.poses)', () => {
  const fly = (mode: 'free' | 'cruise', bank: number, was = '', on = true) =>
    movementClipFor({ state: 'flight', stateSec: 1 }, tele({ flight: { mode, bank, pitch: 0, glide: false, dashing: false, boomAtSec: null, reserve01: 1 } }), 1, { clip: was, loop: true, fadeSec: 0, speedRatio: 1 }, on).clip;
  it('hover, cruise and a bank into each turn, held through a wobble; off, the one air hold', () => {
    expect([fly('free', 0), fly('cruise', 0), fly('cruise', 0.8), fly('cruise', -0.8)]).toEqual(['freerun_fly_hover', 'freerun_fly_cruise', 'freerun_fly_bank_right', 'freerun_fly_bank_left']);
    expect(fly('cruise', 0.33)).toBe('freerun_fly_cruise');
    expect(fly('cruise', 0.33, 'freerun_fly_bank_right')).toBe('freerun_fly_bank_right');
    expect(fly('cruise', -0.33, 'freerun_fly_bank_right')).toBe('freerun_fly_cruise');
    for (const m of ['free', 'cruise'] as const) for (const b of [0, 0.8]) expect(fly(m, b, '', false)).toBe('freerun_air_hold');
    for (const n of ['hover', 'cruise', 'bank_left', 'bank_right']) expect(REAL_CLIPS.has(`freerun_fly_${n}`)).toBe(true);
  });
});

describe('look: clips', () => {
  it('every state, in every variant, asks only for a real clip from an allowed suite', () => {
    const variants: Partial<MovementTelemetry>[] = [
      {}, { speed: 2 }, { speed: 4 }, { speed: 6 }, { speed: 14 }, { landedAt: 0 }, { landedAt: 0, landedMps: 20 }, { jumpedAt: 0 }, { jumpedAt: 0, speed: 6 },
      { spinning: true }, { spinning: true, homingTargetId: 'x' },
      { airDashing: true, spinning: true },
      { rail: { lean: 1, needle: 0, turn: 0.1, tricking: true, trickChain: 1, switching: false } },
      { rail: { lean: 0, needle: 0, turn: 0, tricking: false, trickChain: 0, switching: true } },
      { flight: { mode: 'cruise', bank: 0.5, pitch: 0, glide: false, dashing: false, boomAtSec: null, reserve01: 1 } },
    ];
    const seen = new Set<string>();
    for (const state of MOVEMENT_STATES as readonly MovementState[]) {
      for (const v of variants) for (const stateSec of [0, 2]) for (const y of [8, 0, -8, -20]) {
        const c = movementClipFor({ state, stateSec, vel: { x: 0, y, z: 0 } }, tele(v), 0.05);
        seen.add(c.clip);
        expect(REAL_CLIPS.has(c.clip) || isResolvable(c.clip), c.clip).toBe(true);
        if (c.clip !== STAND_CLIP) expect(['core', ...MOVEMENT_CLIP_SUITES]).toContain(suiteOfClip(c.clip));   // lane/homes-cities: the standing pose is borrowed (standing.test.ts holds every scope to it)
        expect(c.speedRatio).toBeGreaterThan(0);
      }
    }
    expect(seen).toEqual(new Set([
      STAND_CLIP, 'walk', 'freerun_jog', 'freerun_run', 'freerun_sprint', 'freerun_land_light', 'freerun_land_heavy',
      'jump_up', 'freerun_takeoff', 'freerun_rise', 'freerun_leap', 'freerun_fall', 'freerun_drop', 'freerun_air_hold', 'freerun_kick',
      'freerun_twist', 'board_grind', 'prop_bike_rider', 'karate_hit_react', 'karate_knockdown', 'karate_floor_hold',
    ]));
  });

  it('nothing ever curls into a ball: not a jump, a homing dash or a rail trick (owner: "Not doing sonic flips anywhere")', () => {
    for (const homingTargetId of [null, 'x']) for (const y of [9, 0, -9]) for (const speed of [0, 6, 14]) {
      const t = tele({ spinning: true, homingTargetId, speed });
      expect(movementClipFor({ state: 'air', stateSec: 1, vel: { x: 0, y, z: 0 } }, t, 5).clip).not.toBe('freerun_tuck');
      expect(poseTiltFor({ state: 'air' }, t)).toEqual({ pitch: 0, roll: 0, turnRate: 0 });
    }
  });

  const run = (speed: number) => movementClipFor({ state: 'ground', stateSec: 1 }, tele({ speed }), 5);
  it('a faster body runs differently, not just faster', () => {
    expect([1.5, 3.5, 6, 14].map((v) => run(v).clip)).toEqual(['walk', 'freerun_jog', 'freerun_run', 'freerun_sprint']);
    for (const v of [3.5, 6, 9, 14]) expect(run(v).speedRatio, `${v} m/s`).toBeLessThanOrEqual(1.7);
  });

  it('a running jump drives up off one leg, strides over the top, reaches for the floor', () => {
    const air = (y: number, sinceJump: number, speed = 8) => movementClipFor({ state: 'air', stateSec: sinceJump, vel: { x: 0, y, z: speed } }, tele({ speed, jumpedAt: 5 - sinceJump }), 5).clip;
    expect([air(11, 0.1), air(7, 0.4), air(0, 0.6), air(-8, 0.8), air(-20, 1.4)]).toEqual(['freerun_takeoff', 'freerun_rise', 'freerun_leap', 'freerun_fall', 'freerun_drop']);
    expect(air(11, 0.1, 0)).toBe('jump_up');   // from a stand: off both feet
  });

  it('the landing answers the drop: a hop is a soft knee, a long fall goes down to a hand, a sprint runs straight out', () => {
    const land = (landedMps: number, speed: number) => movementClipFor({ state: 'ground', stateSec: 0.1 }, tele({ landedAt: 4.95, landedMps, speed }), 5).clip;
    expect([land(11, 0), land(11, 6), land(20, 0), land(20, 6), land(11, 13)]).toEqual(['freerun_land_light', 'freerun_land_light', 'freerun_land_heavy', 'freerun_land_light', 'freerun_sprint']);
    expect(movementClipFor({ state: 'ko', stateSec: 2 }, tele(), 5).clip).toBe('karate_floor_hold');
  });
});

describe('look: tilt, sparks, boom, streaks', () => {
  it('the rail leans and its trick turns upright, cruise lies flat and banks', () => {
    const rail = (tricking: boolean) => poseTiltFor({ state: 'grind' }, tele({ rail: { lean: 1, needle: 0, turn: 0, tricking, trickChain: 0, switching: false } }));
    expect(rail(false).roll).toBeGreaterThan(0); expect(rail(false).turnRate).toBe(0);
    expect(rail(true).turnRate).toBe(RAIL_TRICK_TURN_RATE); expect(rail(true).pitch).toBe(0);
    const c = poseTiltFor({ state: 'flight' }, tele({ flight: { mode: 'cruise', bank: 0.8, pitch: 0, glide: false, dashing: false, boomAtSec: null, reserve01: 1 } }));
    expect(c.pitch).toBeCloseTo(CRUISE_BODY_PITCH); expect(c.roll).toBeCloseTo(0.8);
    expect(poseTiltFor({ state: 'ground' }, tele({ speed: 14 }))).toEqual({ pitch: 0, roll: 0, turnRate: 0 });
  });

  it('sparks only on a rail, hotter with speed and against the curve', () => {
    const r = (lean: number, turn: number) => ({ lean, needle: 0, turn, tricking: false, trickChain: 0, switching: false });
    expect(sparkTierFor('ground', tele({ speed01: 1 }))).toBe(0);
    expect(sparkTierFor('grind', tele({ speed01: 0.2, rail: r(0, 0) }))).toBe(1);
    expect(sparkTierFor('grind', tele({ speed01: 0.5, rail: r(0, 0) }))).toBe(2);
    expect(sparkTierFor('grind', tele({ speed01: 0.5, rail: r(-1, 0.1) }))).toBe(3);
    expect(sparkTierFor('grind', tele({ speed01: 0.9, rail: r(0, 0) }))).toBe(3);
  });

  it('the boom ring lives BOOM_SEC from the boom; streaks read cruise, a fast rail and a fast run', () => {
    const t = tele({ flight: { mode: 'cruise', bank: 0, pitch: 0, glide: false, dashing: false, boomAtSec: 10, reserve01: 1 } });
    expect(boomProgress(t, 9.9)).toBeNull();
    expect(boomProgress(t, 10 + BOOM_SEC / 2)).toBeCloseTo(0.5);
    expect(boomProgress(t, 10 + BOOM_SEC + 0.01)).toBeNull();
    expect(streakFracFor('flight', t)).toBeGreaterThanOrEqual(0.8);
    expect(streakFracFor('riding', t)).toBe(0);
    expect(streakFracFor('ground', tele({ speed01: 0.9 }))).toBeCloseTo(0.9);
  });
  it('ANIM-WIRING: a body that was down gets up, and walking off cuts it short', () => {
    const out = moveClip(), at = (state: 'ko' | 'ground', stateSec: number, speed = 0) => movementClipFor({ state, stateSec }, tele({ speed }), 5, out).clip;
    expect(at('ko', 2)).toBe('karate_floor_hold');
    expect([at('ground', 0), at('ground', 0.3), at('ground', 0.7)]).toEqual(['karate_get_up', 'karate_get_up', STAND_CLIP]);
    expect(at('ground', 0.1)).toBe(STAND_CLIP);   // only out of the floor, never out of standing
    at('ko', 2); expect(at('ground', 0.1, 4)).not.toBe('karate_get_up');
  });
});
