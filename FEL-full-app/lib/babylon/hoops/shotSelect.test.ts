// lane/game-shots: the pick, the odds and the run-up — each switch's 0 is the game before.
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride as setOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import {
  selectShot, readSituation, contestSideK, contestBiteFactor, shotTypeGreen, frontCosOf, runUpFamily, RunUp,
  type ShotSituation,
} from './shotSelect';
import { contestFrom } from './contest';
import { releaseHalfSec, aiRelease } from '../core/SharedShot';
import type { ShotContext } from '../core/BasketballCore';

const RIM = { x: 0, z: -0.6 }, OUT = { x: 0, z: 1 };
const JUMPER: ShotContext = { style: 'jumper', label: 'JUMPER', pctMod: 0.95, drift: 'none' };
const LAYUP: ShotContext = { style: 'layup', label: 'LAYUP', pctMod: 1.18, drift: 'none' };
const FLOATER: ShotContext = { style: 'floater', label: 'FLOATER', pctMod: 1.0, drift: 'none' };
const sit = (o: Partial<ShotSituation>): ShotSituation => ({ shooter: { x: 0, z: 4 }, rimFloor: RIM, courtOut: OUT, vel: { x: 0, z: 0 }, defender: null, contest: 0, stick: { x: 0, z: 0 }, ballHand: 'right', ...o });

const setFeelOverride = (id: string, v: number): void => { setFeelUser(true); setFeelSession(null); setOverride(id, v); };
afterEach(() => resetFeelForTests());

describe('the read', () => {
  it('reads the spot, the drive and the man in the shooter\'s frame', () => {
    const r = readSituation(sit({ shooter: { x: 0, z: 4 }, vel: { x: 0, z: -4 }, defender: { x: 0.3, z: 2.6 }, stick: { x: 0, z: -1 } }));
    expect(r.distM).toBeCloseTo(4.6, 5); expect(r.spotDeg).toBeCloseTo(0, 5);
    expect(r.inMps).toBeCloseTo(4, 5); expect(r.lateral01).toBeCloseTo(0, 5); expect(r.stickAtRim).toBeCloseTo(1, 5);
    expect(r.def!.frontCos).toBeGreaterThan(0.9);
    // facing −z the athlete's right is −x: a man at x = +0.3 is on my LEFT
    expect(r.def!.side).toBe('left');
    // the baseline: a spot level with the rim, off to the side
    expect(readSituation(sit({ shooter: { x: 3, z: -0.6 } })).spotDeg).toBeCloseTo(90, 5);
    // facing the rim from the top, x < 0 is the right side of the floor
    expect(readSituation(sit({ shooter: { x: -2, z: 2 } })).floorSide).toBe('right');
  });
});

describe('the pick', () => {
  it('a drive still pushing at the rim with a body ahead, 3.4–4.6 m out, is a runner on the hand away from him', () => {
    const s = sit({ shooter: { x: 0, z: 3.4 }, vel: { x: 0, z: -4.5 }, defender: { x: 0.3, z: 1.8 }, stick: { x: 0, z: -1 } });
    const c = selectShot(s, JUMPER, 'pullup');
    expect(c.pick).toBe('runner'); expect(c.shot.style).toBe('floater'); expect(c.shot.label).toBe('RUNNER'); expect(c.hand).toBe('right');
    // let go of the stick: the pull-up
    expect(selectShot({ ...s, stick: { x: 0, z: 0 } }, JUMPER, 'pullup').pick).toBe('pullup');
    // past the runner's band: the pull-up
    expect(selectShot({ ...s, shooter: { x: 0, z: 5 } }, JUMPER, 'pullup').pick).toBe('pullup');
    // the knob closes the band
    setFeelOverride('hoops.runnerMaxM', 3.4);
    expect(selectShot(s, JUMPER, 'pullup').pick).toBe('pullup');
  });
  it('set up with him on your chest and the stick pulled back is the face-up fade; a man further off keeps the step-back', () => {
    const s = sit({ shooter: { x: 0, z: 4 }, defender: { x: 0, z: 2.9 }, stick: { x: 0, z: 1 } });
    const c = selectShot(s, JUMPER, 'stepback');
    expect(c.pick).toBe('fadeaway'); expect(c.shot.style).toBe('fadeaway');
    const far = selectShot({ ...s, defender: { x: 0, z: 2.3 } }, JUMPER, 'stepback');
    expect(far.pick).toBe('stepback'); expect(far.shot.pctMod).toBe(0.92);
  });
  it('a pull-up is priced by its pace, its drift and the hand it comes off', () => {
    const slow = selectShot(sit({ vel: { x: 0, z: -1.5 } }), JUMPER, 'pullup').shot.pctMod;
    const fast = selectShot(sit({ vel: { x: 0, z: -6 } }), JUMPER, 'pullup').shot.pctMod;
    const across = selectShot(sit({ vel: { x: 4, z: 0 } }), JUMPER, 'pullup');
    const offHand = selectShot(sit({ vel: { x: 0, z: -1.5 }, ballHand: 'left' }), JUMPER, 'pullup').shot.pctMod;
    expect(fast).toBeLessThan(slow); expect(across.shot.label).toBe('PULL-UP — ACROSS'); expect(offHand).toBeLessThan(slow);
    expect(slow).toBeLessThanOrEqual(0.95);
  });
  it('the layups by approach angle: the middle rolls it, the baseline takes the outside hand, the wing euros a man in the path', () => {
    const mid = selectShot(sit({ shooter: { x: 0, z: 1.2 }, vel: { x: 0, z: -4 }, contest: 0 }), LAYUP);
    expect(mid.pick).toBe('fingerRoll'); expect(mid.shot.style).toBe('fingerRoll');
    const base = selectShot(sit({ shooter: { x: -1.6, z: -0.3 }, vel: { x: 3, z: -0.3 } }), LAYUP);
    expect(base.pick).toBe('baselineLayup'); expect(base.hand).toBe('right');   // x < 0 is the right of the floor: the outside hand
    // off the wing (45°), driving at the rim, him 1.6 m ahead in the path
    const p = { x: -1.9, z: 1.3 }; const to = { x: RIM.x - p.x, z: RIM.z - p.z }; const L = Math.hypot(to.x, to.z);
    const wing = selectShot(sit({ shooter: p, vel: { x: (to.x / L) * 4, z: (to.z / L) * 4 }, defender: { x: p.x + (to.x / L) * 1.6, z: p.z + (to.z / L) * 1.6 } }), LAYUP);
    expect(wing.pick).toBe('euro'); expect(wing.euroSell).toBeDefined(); expect(wing.hand).not.toBe(wing.euroSell);
  });
  it('a floater goes up on the hand away from him; anything else is today\'s pick, untouched', () => {
    expect(selectShot(sit({ shooter: { x: 0, z: 2.4 }, defender: { x: -0.4, z: 1.5 } }), FLOATER).hand).toBe('left');
    const hook: ShotContext = { style: 'hook', label: 'JUMP HOOK', pctMod: 1.06, drift: 'none' };
    const c = selectShot(sit({}), hook);
    expect(c.pick).toBe('today'); expect(c.shot).toBe(hook);
    expect(selectShot(sit({}), JUMPER, 'set').shot).toBe(JUMPER);
  });
});

describe('the odds', () => {
  it('a man behind you contests his distance and hand terms at 0.4, beside at 0.7, in front in full; off = 1', () => {
    expect(contestSideK(1)).toBeCloseTo(1, 9); expect(contestSideK(0)).toBeCloseTo(0.7, 9); expect(contestSideK(-1)).toBeCloseTo(0.4, 9);
    expect(contestSideK(undefined)).toBe(1);
    setFeelOverride('hoops.shotOddsOn', 0);
    expect(contestSideK(-1)).toBe(1);
    expect(frontCosOf({ x: 0, z: 4 }, RIM, { x: 0, z: 5 })).toBeCloseTo(-1, 9);
  });
  it('contestFrom scales the distance, the hand and the closeout by sideK; the jump is never scaled; no sideK = as before', () => {
    const b = { dist: 1.1, facingCos: 1, handUp: true, jumpAge: Infinity, closeMps: 1.5 };
    const full = contestFrom(b), behind = contestFrom({ ...b, sideK: 0.4 });
    expect(contestFrom({ ...b, sideK: 1 })).toEqual(full);
    expect(behind.dist).toBeCloseTo(full.dist * 0.4, 9); expect(behind.closeout).toBeCloseTo(full.closeout * 0.4, 9);
    expect(behind.contest).toBeLessThan(full.contest);
    const jump = { ...b, handUp: false, jumpAge: 0.2 };
    expect(contestFrom({ ...jump, sideK: 0.4 }).jump).toBe(contestFrom(jump).jump);
  });
  it('a contested jump shot bites, a finish does not, an open shot is untouched', () => {
    expect(contestBiteFactor(true, 0)).toBe(1); expect(contestBiteFactor(true, 1)).toBeCloseTo(0.7, 9); expect(contestBiteFactor(false, 1)).toBe(1);
    setFeelOverride('hoops.shotOddsOn', 0); expect(contestBiteFactor(true, 1)).toBe(1);
  });
  it('a harder shot of its style has a narrower green; a plain one and an easier one are untouched', () => {
    expect(shotTypeGreen({ style: 'fadeaway', pctMod: 0.78 })).toBeCloseTo(0.78 / 0.84, 9);
    expect(shotTypeGreen({ style: 'floater', pctMod: 0.92 })).toBeCloseTo(0.92, 9);
    expect(shotTypeGreen({ style: 'jumper', pctMod: 0.95 })).toBe(1);
    expect(shotTypeGreen({ style: 'fadeaway', pctMod: 0.86 })).toBe(1);
    setFeelOverride('hoops.shotOddsOn', 0); expect(shotTypeGreen({ style: 'fadeaway', pctMod: 0.78 })).toBe(1);
  });
  it('the release window: the odds narrow it only with the knob on; the open green is the same', () => {
    const w = { style: 'jumper' as const, meterHalfSec: 0, releaseContest: 0.6, distM: 5 };
    const before = releaseHalfSec(w);
    expect(releaseHalfSec({ ...w, shotGreen: 1 })).toBe(before);
    expect(releaseHalfSec({ ...w, odds: '1v1' })).toBeCloseTo(before * 0.82, 9);
    expect(releaseHalfSec({ ...w, releaseContest: 0, odds: '1v1' })).toBe(releaseHalfSec({ ...w, releaseContest: 0 }));
    setFeelOverride('hoops.shotOddsOn', 0);
    expect(releaseHalfSec({ ...w, odds: '1v1', shotGreen: 1 })).toBe(before);
    // the 3v3 reads its own knob (off)
    resetFeelForTests(); expect(releaseHalfSec({ ...w, odds: '3v3' })).toBe(before);
  });
  it('the AI\'s release meets the same bite on a jump shot (one draw, nothing else)', () => {
    const seq = () => { let i = 0; const v = [0.3, 0.7, 0.2, 0.9]; return () => v[i++ % v.length]; };
    const a = aiRelease({ who: 'pro', style: 'jumper', contest: 0.8, distM: 5 }, seq());
    const b = aiRelease({ who: 'pro', style: 'jumper', contest: 0.8, distM: 5, odds: '1v1' }, seq());
    expect(b.halfSec).toBeCloseTo(a.halfSec * 0.76, 6);
  });
});

describe('dunks by run-up', () => {
  it('a short gather is the two-hand flush, a long straight run the one-foot dunk, an angle has no say', () => {
    expect(runUpFamily(0.5, 0)).toBe('two'); expect(runUpFamily(3.5, 0.1)).toBe('long'); expect(runUpFamily(2, 0)).toBeNull(); expect(runUpFamily(3.5, 0.6)).toBeNull();
    const r = new RunUp(); for (let i = 0; i < 60; i++) r.update(5, 1 / 60); expect(r.metres).toBeCloseTo(5, 6);
    r.update(2.5, 1 / 60); expect(r.metres).toBeCloseTo(5, 6);   // easing off a little keeps the run
    r.update(1, 1 / 60); expect(r.metres).toBe(0);
  });
});
