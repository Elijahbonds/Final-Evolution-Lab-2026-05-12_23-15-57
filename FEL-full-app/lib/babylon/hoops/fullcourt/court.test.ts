// five-on-five slice 1: the full court's geometry, its two half-court frames, and the throw-in spots.
import { describe, it, expect } from 'vitest';
import {
  FULL_COURT, HALF_LENGTH_M, HALF_WIDTH_M, RIM_FROM_CENTRE_M, MID_LOCAL_Z, BASELINE_LOCAL_Z, RIM_LOCAL,
  rimWorld, toHalf, toWorld, turnDir, attackEnd, defendEnd, inFrontcourt, clampToFullCourt, isOutOfBounds, inLane, type End,
} from './court';
import { inboundSpotFor, inboundAfterMake, nearestBoundary, BEHIND_BOARD_CLEAR_M, AFTER_MAKE_SIDE_M, INBOUNDER_OFF_LINE_M, INBOUND_SEC } from './inbound';
import { VENUE_HOOP } from '../../core/courtDims';

describe('full court: the floor', () => {
  it('is the public rules\' court: 28 m by 15 m, the rim 1.575 m inside each end line', () => {
    expect(FULL_COURT.LENGTH_M).toBe(28); expect(FULL_COURT.WIDTH_M).toBe(15); expect(FULL_COURT.RIM_FROM_BASELINE_M).toBe(1.575);
    expect(HALF_LENGTH_M).toBe(14); expect(HALF_WIDTH_M).toBe(7.5); expect(RIM_FROM_CENTRE_M).toBeCloseTo(12.425, 9);
    expect(rimWorld(0)).toEqual({ x: 0, z: -12.425 }); expect(rimWorld(1)).toEqual({ x: 0, z: 12.425 });
  });
  it('each end\'s half-court frame is the existing game\'s: its rim at (0, -0.6), the floor toward +z', () => {
    expect(FULL_COURT.RIM_LOCAL_Z).toBe(VENUE_HOOP.RIM_Z);
    for (const end of [0, 1] as End[]) {
      const r = toHalf(end, rimWorld(end));
      expect(r.x).toBeCloseTo(RIM_LOCAL.x, 9); expect(r.z).toBeCloseTo(RIM_LOCAL.z, 9);
      expect(toHalf(end, { x: 0, z: 0 }).z).toBeCloseTo(MID_LOCAL_Z, 9);                       // the centre line
      expect(toHalf(end, { x: 0, z: end === 0 ? -14 : 14 }).z).toBeCloseTo(BASELINE_LOCAL_Z, 9); // its own end line
      expect(toHalf(end, rimWorld((1 - end) as End)).z).toBeCloseTo(2 * MID_LOCAL_Z + 0.6, 9);   // the far rim is far up the floor
    }
    expect(MID_LOCAL_Z).toBeCloseTo(11.825, 9); expect(BASELINE_LOCAL_Z).toBeCloseTo(-2.175, 9);
  });
  it('toWorld undoes toHalf, and the far end is a half turn (a player facing his rim keeps his left on his left)', () => {
    for (const end of [0, 1] as End[]) for (const p of [{ x: 3.2, z: -7.7 }, { x: -6, z: 13 }, { x: 0, z: 0 }]) {
      const b = toWorld(end, toHalf(end, p));
      expect(b.x).toBeCloseTo(p.x, 9); expect(b.z).toBeCloseTo(p.z, 9);
    }
    // a rotation, not a mirror: the far end's frame has determinant +1 (world x → −x and world z → −z together)
    const o = toHalf(1, { x: 0, z: 0 }), ex = toHalf(1, { x: 1, z: 0 }), ez = toHalf(1, { x: 0, z: 1 });
    expect((ex.x - o.x) * (ez.z - o.z) - (ex.z - o.z) * (ez.x - o.x)).toBeCloseTo(1, 9);
    expect(ex.x - o.x).toBeCloseTo(-1, 9); expect(ez.z - o.z).toBeCloseTo(-1, 9);
    expect(turnDir(1, { x: 1, z: -2 })).toEqual({ x: -1, z: 2 }); expect(turnDir(0, { x: 1, z: -2 })).toEqual({ x: 1, z: -2 });
    expect(turnDir(1, turnDir(1, { x: 0.3, z: 0.4 }))).toEqual({ x: 0.3, z: 0.4 });
  });
  it('a rotation keeps distances: the existing brains\' ranges mean the same at both ends', () => {
    const p = { x: 4, z: 9 }, q = { x: -2, z: 11.5 };
    for (const end of [0, 1] as End[]) {
      const a = toHalf(end, p), b = toHalf(end, q);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(Math.hypot(p.x - q.x, p.z - q.z), 9);
    }
  });
  it('team 0 attacks +z first; the teams change ends at half time; a one-period game never changes', () => {
    expect(attackEnd(0, 1, 4)).toBe(1); expect(attackEnd(1, 1, 4)).toBe(0); expect(attackEnd(0, 2, 4)).toBe(1);
    expect(attackEnd(0, 3, 4)).toBe(0); expect(attackEnd(1, 4, 4)).toBe(1);
    expect(attackEnd(0, 1, 2)).toBe(1); expect(attackEnd(0, 2, 2)).toBe(0);
    expect(attackEnd(0, 1, 1)).toBe(1); expect(defendEnd(0, 1, 1)).toBe(0); expect(defendEnd(1, 3, 4)).toBe(0);
  });
  it('the frontcourt is past the centre line; the line itself is backcourt', () => {
    expect(inFrontcourt(1, { x: 0, z: 0.01 })).toBe(true); expect(inFrontcourt(1, { x: 0, z: 0 })).toBe(false); expect(inFrontcourt(1, { x: 0, z: -3 })).toBe(false);
    expect(inFrontcourt(0, { x: 0, z: -0.01 })).toBe(true); expect(inFrontcourt(0, { x: 0, z: 0 })).toBe(false);
  });
  it('clampToFullCourt keeps a body on the floor; the lines are out of bounds', () => {
    expect(clampToFullCourt({ x: 9, z: -20 })).toEqual({ x: 7.5, z: -14 });
    expect(clampToFullCourt({ x: -9, z: 20 }, 0.3)).toEqual({ x: -7.2, z: 13.7 });
    expect(clampToFullCourt({ x: 1, z: 2 })).toEqual({ x: 1, z: 2 });
    const o = { x: 8, z: 0, y: 5 }; expect(clampToFullCourt(o)).toBe(o);   // in place, other fields kept
    expect(isOutOfBounds({ x: 7.5, z: 0 })).toBe(true); expect(isOutOfBounds({ x: 7.49, z: 13.99 })).toBe(false);
    expect(isOutOfBounds({ x: 0, z: -14 })).toBe(true); expect(isOutOfBounds({ x: 0, z: 0 })).toBe(false);
  });
  it('the lane is 4.9 m wide and 5.8 m deep from the end line', () => {
    expect(inLane({ x: 2.45, z: BASELINE_LOCAL_Z + 5.8 })).toBe(true); expect(inLane({ x: 2.5, z: 0 })).toBe(false);
    expect(inLane({ x: 0, z: BASELINE_LOCAL_Z + 5.9 })).toBe(false); expect(inLane(RIM_LOCAL)).toBe(true);
  });
});

describe('full court: the throw-in spot', () => {
  it('is the nearest point on the lines to where the ball went out', () => {
    expect(inboundSpotFor({ x: 7.9, z: 3 })).toEqual({ at: { x: 7.5, z: 3 }, stand: { x: 7.5 + INBOUNDER_OFF_LINE_M, z: 3 }, line: 'side' });
    expect(inboundSpotFor({ x: -8, z: -5 }).at).toEqual({ x: -7.5, z: -5 });
    const e = inboundSpotFor({ x: 4, z: 14.3 });
    expect(e.line).toBe('end'); expect(e.at).toEqual({ x: 4, z: 14 }); expect(e.stand.z).toBe(14 + INBOUNDER_OFF_LINE_M);
    expect(nearestBoundary({ x: 1, z: 2 }).line).toBe('side');   // a violation in the middle of the floor: the nearer sideline
    expect(nearestBoundary({ x: 1, z: 2 }).at).toEqual({ x: 7.5, z: 2 });
  });
  it('is never directly behind a backboard', () => {
    expect(inboundSpotFor({ x: 0.2, z: -14.5 }).at).toEqual({ x: BEHIND_BOARD_CLEAR_M, z: -14 });
    expect(inboundSpotFor({ x: -0.2, z: 14.5 }).at).toEqual({ x: -BEHIND_BOARD_CLEAR_M, z: 14 });
  });
  it('after a made basket is behind the end line of the basket scored on', () => {
    const s = inboundAfterMake(1, -1);
    expect(s.line).toBe('end'); expect(s.at).toEqual({ x: -AFTER_MAKE_SIDE_M, z: 14 }); expect(s.stand.z).toBeGreaterThan(14);
    expect(inboundAfterMake(0).at).toEqual({ x: AFTER_MAKE_SIDE_M, z: -14 });
    expect(AFTER_MAKE_SIDE_M).toBeGreaterThanOrEqual(BEHIND_BOARD_CLEAR_M);
    expect(INBOUND_SEC).toBe(5);
  });
});
