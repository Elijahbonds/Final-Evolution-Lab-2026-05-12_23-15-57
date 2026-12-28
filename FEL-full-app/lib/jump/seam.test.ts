// readJumpTake (2026-12-28): a whole recorded take read the checked way in one call. The takes are the jump bench's own
// (lib/jump/protocolBench.ts: a still stand, then jumps of known height, filmed at a frame rate with a seed).
// What is pinned: it decides no number of its own. The same take read by the three calls it is made of gives the same
// height and the same verified answer.
import { describe, expect, it } from 'vitest';
import { gradeT5 } from '@/lib/assess/graders/t5-cmj';
import type { PoseFrame } from '@/lib/pose/landmarks';
import { calibrateTake } from './bench';
import { protocolTake } from './protocolBench';
import { bestJumpRecord, findStand, readJumpTake } from './seam';

const ASPECT = 4 / 3;
/** The bench's own way to read a take: its stand, the grader, the best record. */
function byHand(frames: readonly PoseFrame[]) {
  const cal = calibrateTake(frames, ASPECT)!;
  return bestJumpRecord(gradeT5(frames, { calibration: cal, aspect: ASPECT }).t5, { source: 'live' })!;
}

describe('readJumpTake: the checked jump read, in one call', () => {
  it('reads the same height and the same verified answer as the bench\'s three calls, at 30, 60 and 120 frames a second', () => {
    for (const fps of [30, 60, 120]) for (const seed of [1, 2, 3]) {
      const { frames } = protocolTake('cmjHips', { fps, seed });   // jumps of 40, 42 and 41 cm
      const hand = byHand(frames);
      const got = readJumpTake(frames, { aspect: ASPECT });
      expect(got, `${fps} fps, seed ${seed}`).toEqual({ bestCm: hand.heightCm, verified: hand.verified });
      expect(Math.abs(got.bestCm! - 42), `${fps} fps, seed ${seed}: ${got.bestCm}`).toBeLessThanOrEqual(2);
    }
  });

  it('verified follows the owner\'s rule, not this function: a 30 fps take is a number that is not verified; a clean 60 fps take is verified', () => {
    const slow = readJumpTake(protocolTake('cmjHips', { fps: 30 }).frames, { aspect: ASPECT });
    expect(slow.bestCm).not.toBeNull();
    expect(slow.verified).toBe(false);
    expect(readJumpTake(protocolTake('cmjHips', { fps: 60 }).frames, { aspect: ASPECT }).verified).toBe(true);
  });

  it('a bigger jump reads bigger (it is the take that is read, not a constant)', () => {
    const big = readJumpTake(protocolTake('cmjHips', { fps: 60, heightsM: [0.55] }).frames, { aspect: ASPECT });
    const small = readJumpTake(protocolTake('cmjHips', { fps: 60, heightsM: [0.25] }).frames, { aspect: ASPECT });
    expect(Math.abs(big.bestCm! - 55)).toBeLessThanOrEqual(2);
    expect(Math.abs(small.bestCm! - 25)).toBeLessThanOrEqual(2);
  });

  it('no still stand to measure from: no number, not a guess', () => {
    const { frames } = protocolTake('cmjHips', { fps: 60 });
    const midJump = frames.filter((f) => f.t > 3300);              // the stand cut off: the take starts at the first dip
    expect(findStand(midJump.slice(0, 60), ASPECT)).toBeNull();
    expect(readJumpTake(midJump.slice(0, 60), { aspect: ASPECT })).toEqual({ bestCm: null, verified: false });
  });

  it('a stand and no jump, an empty take, a bad aspect: no number', () => {
    const { frames } = protocolTake('cmjHips', { fps: 60 });
    expect(findStand(frames, ASPECT)).not.toBeNull();
    expect(readJumpTake(frames.filter((f) => f.t < 3000), { aspect: ASPECT })).toEqual({ bestCm: null, verified: false });
    expect(readJumpTake([], { aspect: ASPECT })).toEqual({ bestCm: null, verified: false });
    expect(readJumpTake(frames, { aspect: 0 })).toEqual({ bestCm: null, verified: false });
    expect(readJumpTake(frames, { aspect: NaN })).toEqual({ bestCm: null, verified: false });
  });

  it('the take\'s clock can start anywhere (a session\'s clock, not zero)', () => {
    const { frames } = protocolTake('cmjHips', { fps: 60 });
    const later = frames.map((f) => ({ ...f, t: f.t + 250_500 }));
    expect(readJumpTake(later, { aspect: ASPECT })).toEqual(readJumpTake(frames, { aspect: ASPECT }));
  });
});
