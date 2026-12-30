// lane/anim-polish — the pure parts of the polish layer: the foot lock's state machine, the look's limits and damping, the palm on the
import { POLISH_LAND } from './cleanMotion';
import { Quaternion, Vector3 } from '@babylonjs/core';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import {
  LEG_RE, LAND_FLAT_M, LAND_FROM_M, LAND_TOP_MPS, landPace,
  carryIdle, stepCarry, stepLift, STEP_LIFT_MAX_M,
  BALL_R, CATCH_LIFT_M, CATCH_MIN_M, CATCH_SEC, LOCK_DRIFT_M, LOCK_GROUND_M, LOCK_LIFT_M, MAN_CHEST_Y, PALM_M, POLISH_FOOT_LOCK, POLISH_HAND_BALL, POLISH_LOOK, POLISH_PHONE,
  SNAP_FLOOR_DEG_S, SNAP_K, damp, handWeight, lockIdle, snapPace, lookWant, palmOnBall, polishLookTarget, polishSwitches, stepLock, type LockIn, type LockState, ARM_CARRY_SEC, ARM_TOP_DEG, capPace } from './animPolish';

const DT = 1 / 60;
/** A foot at (x, h over the root's floor), the body moving, not swinging. */
const foot = (x: number, h: number, extra: Partial<LockIn> = {}): LockIn => ({ c: { x, y: 0.07 + h, z: 0 }, h: 0.07 + h, v: 0.3, floor: 0.07, rootY: 0, dt: DT, bodyStill: false, swing: -1, ...extra });
const run = (s: LockState, ins: LockIn[]) => ins.map((i) => stepLock(s, i));

describe('the foot lock', () => {
  it('ships on, and every switch has its 0 (the game as before)', () => {
    expect(POLISH_FOOT_LOCK).toBe(1); expect(POLISH_LOOK).toBe(1); expect(POLISH_HAND_BALL).toBe(1); expect(POLISH_PHONE).toBe(3);
  });
  it('a foot on the floor two frames running locks where it is, and holds there while the clip creeps it', () => {
    const s = lockIdle();
    const out = run(s, [foot(0, 0), foot(0.002, 0), foot(0.01, 0), foot(0.02, 0), foot(0.05, 0.002)]);
    expect(out[0]).toBeNull();            // one frame down is not a stance yet
    expect(s.mode).toBe('locked');
    expect(out[2]!.x).toBeCloseTo(0.002, 6);   // held at the touch-down point while the clip slid it 2, 5 cm
    expect(out[4]!.x).toBeCloseTo(0.002, 6);
    expect(out[4]!.y).toBeCloseTo(0.072, 6);    // at the clip's height (a heel it lifts), never under the floor
  });
  it('a landing foot slows as it comes down and stands where it touches, only with the knob on', () => {
    expect(POLISH_LAND).toBe(1); expect(landPace(LAND_FROM_M)).toBeCloseTo(LAND_TOP_MPS, 6); expect(landPace(LAND_FLAT_M)).toBe(0);
    const step = 0.045, hs = [0.05, 0.03, 0.02, 0.01, 0.0, 0.0], ins = (land: boolean) => hs.map((h, k) => foot(k * step, h, { v: step / DT, swing: 2, land }));   // 2.7 m/s, coming down
    expect(run(lockIdle(), ins(false)).every((x) => x === null)).toBe(true);   // as before: it slides in
    const s = lockIdle(), out = run(s, ins(true)), xs = out.map((o, k) => o?.x ?? k * step), d = xs.slice(1).map((x, k) => x - xs[k]);
    expect(out[0]).toBeNull(); for (let k = 2; k < d.length; k++) expect(d[k]).toBeLessThanOrEqual(d[k - 1] + 1e-9);   // never faster on the way down
    expect(d[4]).toBeCloseTo(0, 6); expect(s.mode).toBe('locked'); for (const o of out) if (o) expect(o.y).toBeGreaterThanOrEqual(0.07);
  });
  it('a leg is known by its name on a spawned body too (the nodes carry a suffix there)', () => {
    for (const n of ['LeftUpLeg', 'mixamorig:RightLeg', 'LeftFoot_c86', 'RightUpLeg_p3']) expect(LEG_RE.test(n), n).toBe(true);
    for (const n of ['Hips_c86', 'LeftForeArm_c86', 'RightHand', 'Spine2_p3']) expect(LEG_RE.test(n), n).toBe(false);
  });
  it('a one-frame touch (a swing brushing the floor) never locks', () => {
    const s = lockIdle();
    run(s, [foot(0, 0.05), foot(0.05, 0.0), foot(0.1, 0.05), foot(0.15, 0.06)]);
    expect(s.mode).toBe('free');
  });
  it('no new lock on a still body (footGlide holds and steps those feet) nor on a foot the clip swings forward', () => {
    const a = lockIdle(); run(a, [foot(0, 0, { bodyStill: true }), foot(0, 0, { bodyStill: true }), foot(0, 0, { bodyStill: true })]); expect(a.mode).toBe('free');
    const b = lockIdle(); run(b, [foot(0, 0, { swing: 1.2 }), foot(0.02, 0, { swing: 1.2 }), foot(0.04, 0, { swing: 1.2 })]); expect(b.mode).toBe('free');
  });
  it('the clip lifting the foot lets it go: it catches up IN THE AIR (lifted over the floor) and lands on the clip', () => {
    const s = lockIdle(); run(s, [foot(0, 0), foot(0, 0), foot(0.06, 0.002)]);
    expect(s.mode).toBe('locked');
    const lift = stepLock(s, foot(0.1, LOCK_LIFT_M + 0.005, { v: 2 }));
    expect(s.mode).toBe('catch');
    expect(lift).not.toBeNull();
    // the catch: from the lock to the clip's foot within CATCH_SEC, the ankle over the floor by up to CATCH_LIFT_M on the way
    let maxY = 0; let last = lift!;
    for (let k = 0; k < 20 && s.mode === 'catch'; k++) { const o = stepLock(s, foot(0.12, 0.0, { v: 0.2, swing: 1 })); if (o) { last = o; maxY = Math.max(maxY, o.y); } }
    expect(s.mode).toBe('free');
    expect(maxY - 0.07).toBeGreaterThan(CATCH_LIFT_M * 0.5);
    expect(Math.abs(last.x - 0.12)).toBeLessThan(0.01);
    expect(CATCH_SEC).toBeGreaterThan(0.05);
  });
  it('a lock the clip pulls past LOCK_DRIFT_M steps; one it never pulled from hands straight back', () => {
    const s = lockIdle(); run(s, [foot(0, 0), foot(0, 0)]);
    stepLock(s, foot(LOCK_DRIFT_M + 0.01, 0)); expect(s.mode).toBe('catch');
    const t = lockIdle(); run(t, [foot(0, 0), foot(0, 0)]);
    expect(stepLock(t, foot(CATCH_MIN_M * 0.5, LOCK_LIFT_M + 0.01))).toBeNull(); expect(t.mode).toBe('free');
  });
  it('a foot taken while the body still comes down is let go of from where it was drawn, not from the height it was taken at (anim.legReachOn)', () => {
    // the floor a foot stands on in the air goes down with the body: taken with the body 18 cm up, let go of with it on the floor
    const up = [0.18, 0.18, 0.12, 0.06, 0, 0, 0], jump = (drawn: boolean) => { const s = lockIdle(); let was = 0, most = 0;
      [...up.map((r, k) => foot(0.012 * k, 0, { rootY: r, drawn, c: { x: 0.012 * k, y: r + 0.07, z: 0 } })), foot(0.09, LOCK_LIFT_M + 0.005, { v: 2, drawn })].forEach((i, k) => { const o = stepLock(s, i), y = o?.y ?? i.c.y; if (k > 0) most = Math.max(most, y - was); was = y; });
      expect(s.mode).toBe('catch'); return most; };
    expect(jump(false)).toBeGreaterThan(0.15);   // as before: up again by all of it, in one frame
    expect(jump(true)).toBeLessThanOrEqual(LOCK_LIFT_M + 0.006);   // no more than the clip's own foot lifts
  });
  it('an unknown floor locks nothing', () => {
    const s = lockIdle(); run(s, [foot(0, 0, { floor: NaN }), foot(0, 0, { floor: NaN }), foot(0, 0, { floor: NaN })]); expect(s.mode).toBe('free');
    expect(LOCK_GROUND_M).toBeLessThan(LOCK_LIFT_M);
  });
});

describe('the look', () => {
  const D = Math.PI / 180;
  it('turns the rest of the way to the target, inside the neck\'s range off the chest', () => {
    expect(lookWant(0, 0, 0, 30 * D, 0, 75 * D, 40 * D).yaw).toBeCloseTo(30 * D, 6);
    expect(lookWant(10 * D, 0, 0, 30 * D, 0, 75 * D, 40 * D).yaw).toBeCloseTo(20 * D, 6);   // the posture already turned it 10
    expect(lookWant(0, 0, 0, 120 * D, 0, 75 * D, 40 * D).yaw).toBeCloseTo(75 * D, 6);       // behind: stops at the limit
    expect(lookWant(0, 0, 0, 0, -70 * D, 75 * D, 40 * D).pitch).toBeCloseTo(-40 * D, 6);
  });
  it('follows critically damped: no overshoot, there in a few time constants', () => {
    let x = 0, v = 0, peak = 0;
    for (let i = 0; i < 60; i++) { [x, v] = damp(x, v, 1, 0.1, DT); peak = Math.max(peak, x); }
    expect(peak).toBeLessThanOrEqual(1 + 1e-9); expect(x).toBeGreaterThan(0.99);
  });
  it('who to watch: a defender the man\'s chest, the ball once it is loose; the carrier keeps the posture\'s own read', () => {
    const out = new Vector3(); const man = new Vector3(1, 0, 2), ball = new Vector3(0, 2.5, 0);
    expect(polishLookTarget('defender', man, ball, false, out)!.y).toBeCloseTo(MAN_CHEST_Y, 6);
    expect(polishLookTarget('defender', man, ball, true, out)!.y).toBeCloseTo(2.5, 6);
    expect(polishLookTarget('offball', man, ball, false, out)!.y).toBeCloseTo(2.5, 6);
    expect(polishLookTarget('carrier', man, ball, false, out)).toBeNull();
    expect(polishLookTarget(null, man, ball, false, out)).toBeNull();
  });
});

describe('the palm on the ball', () => {
  it('moves the wrist so the palm sits on the ball\'s surface, and reads the gap', () => {
    const fa = new Vector3(0, 1.0, -0.3), wr = new Vector3(0, 1.0, 0), ball = new Vector3(0, 1.0, PALM_M + BALL_R + 0.1);
    const w = new Vector3(); const gap = palmOnBall(fa, wr, ball, w);
    expect(gap).toBeCloseTo(0.1, 6);
    expect(w.z).toBeCloseTo(0.1, 6);   // the wrist moves the gap toward the ball
    const after = palmOnBall(fa, w, ball, new Vector3()); expect(after).toBeCloseTo(0, 6);
  });
  it('the hand\'s weight: none past the reach, full inside half of it, smooth between', () => {
    expect(handWeight(0.25, 0.2)).toBe(0); expect(handWeight(0.09, 0.2)).toBe(1); expect(handWeight(-0.02, 0.2)).toBe(1);
    const m = handWeight(0.15, 0.2); expect(m).toBeGreaterThan(0); expect(m).toBeLessThan(1);
  });
});

describe('the snap easing', () => {
  it('a one-frame jump far over the bone\'s own pace is eased; a bone moving fast at its own pace is not', () => {
    expect(snapPace(3000, [100, 120, 90, 110, 100, 95], false, 720)).toBe(720);
    expect(snapPace(1500, [1400, 1500, 1600, 1450, 1550, 1500], false, 720)).toBe(Infinity);   // a whip at its own pace
    expect(snapPace(400, [10, 10, 10, 10, 10, 10], false, 720)).toBe(Infinity);               // under the floor: not a snap
    expect(snapPace(100, [3000, 100, 100, 100, 100, 100], true, 720)).toBe(720);              // still catching up after a snap
    expect(SNAP_FLOOR_DEG_S).toBe(600); expect(SNAP_K).toBe(3.5);
  });
});

describe('the switches', () => {
  afterEach(() => { for (const k of ['anim.polishFootLock', 'anim.polishLook', 'anim.polishHandBall', 'anim.polishBlend', 'anim.polishPhone']) resetFeelOverride(k); setFeelUser(false); });
  it('every part on by default; a knob at 0 takes its part off', () => {
    expect(polishSwitches(false)).toEqual({ foot: true, look: true, hand: true, blend: true });
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.polishLook', 0);
    expect(polishSwitches(false)).toEqual({ foot: true, look: false, hand: true, blend: true });
  });
  it('a phone runs what anim.polishPhone allows', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.polishBlend', 1);
    setFeelOverride('anim.polishPhone', 0); expect(polishSwitches(true)).toEqual({ foot: false, look: false, hand: false, blend: false });
    setFeelOverride('anim.polishPhone', 1); expect(polishSwitches(true)).toEqual({ foot: true, look: false, hand: false, blend: false });
    setFeelOverride('anim.polishPhone', 2); expect(polishSwitches(true)).toEqual({ foot: true, look: false, hand: true, blend: false });
    setFeelOverride('anim.polishPhone', 3); expect(polishSwitches(true)).toEqual({ foot: true, look: true, hand: true, blend: true });
  });
});

describe('the carry (lane/motion-bar)', () => {
  const X = new Vector3(1, 0, 0), deg = (d: number) => Quaternion.RotationAxis(X, (d * Math.PI) / 180), ang = (q: Quaternion) => (2 * Math.atan2(q.x, q.w) * 180) / Math.PI, dt = 1 / 60;
  const run = (path: number[], may = true) => { const s = carryIdle(); return path.map((a) => ang(stepCarry(s, deg(a), dt, may))); };
  const step = (v: number[]) => v.slice(1).map((x, i) => Math.abs(x - v[i]) / dt);
  it('a jump is spread, and the bone ends where the clip is', () => {
    const path = [...Array(12).fill(0), ...Array(40).fill(40)], out = run(path);
    expect(Math.max(...step(path))).toBeCloseTo(2400); expect(Math.max(...step(out))).toBeLessThan(600); expect(out[out.length - 1]).toBeCloseTo(40, 1); expect(out[12]).toBeLessThan(2);
    const v = step(out); expect(Math.max(...v.slice(1).map((x, i) => Math.abs(x - v[i])))).toBeLessThan(350);   // it speeds up and slows down, it does not start and stop dead
  });
  it('a bone moving at its own pace is not touched, and one that swings keeps its speed through a jump', () => {
    const swing = Array.from({ length: 40 }, (_, i) => i * 6), out = run(swing); out.slice(2).forEach((x, i) => expect(((x - swing[i + 2] + 540) % 360) - 180).toBeCloseTo(0, 3));
    const jump = Array.from({ length: 50 }, (_, i) => i * 1.5 + (i >= 20 ? 30 : 0)), o = run(jump); expect(o[20] - o[19]).toBeCloseTo(1.5, 1); expect(Math.max(...step(o))).toBeLessThan(600);
  });
  it('the arm the ball hangs from starts none', () => { const path = [...Array(12).fill(0), ...Array(9).fill(40)]; run(path, false).forEach((x, i) => expect(x).toBeCloseTo(path[i], 4)); });
});

describe('a foot the carry is still moving steps there', () => {
  it('goes up and comes down smoothly, never over the limit, and stays down when it has nowhere to go or is up already', () => {
    let l = 0; const up: number[] = []; for (let i = 0; i < 40; i++) { l = stepLift(l, i < 15 ? 0.2 : 0.2 * Math.exp(-(i - 15) / 4), 0, DT); up.push(l); }
    expect(Math.max(...up)).toBeCloseTo(STEP_LIFT_MAX_M, 3); up.slice(1).forEach((x, i) => expect(Math.abs(x - up[i])).toBeLessThan(0.026)); expect(up[39]).toBeLessThan(1e-6);
    expect(stepLift(0, 0.01, 0, DT)).toBe(0); expect(stepLift(0, 0.3, 0.1, DT)).toBe(0);
  });
});

describe('lane/motion-on: an arm thrown at the ball over three frames is held to an arm\'s pace', () => {
  const at = (d: number) => Quaternion.RotationAxis(new Vector3(0, 0, 1), d / 57.29578), deg = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 57.29578, DT = 1 / 60;
  const run = (path: number[], cap: boolean) => { const s = carryIdle(); return path.map((d) => { const q = at(d), o = stepCarry(s, q, DT, true, ARM_CARRY_SEC); return (cap ? capPace(s, q, o, ARM_TOP_DEG * 60 * DT) : o).clone(); }); };
  const steps = (o: Quaternion[]) => o.slice(1).map((q, i) => deg(o[i], q));
  it('37, 67 and 31 degrees in a row: no frame over 45, and the arm is there within a tenth of a second', () => {
    const path = [0, 20, 42, 67, 92, 119, 149, 186, 253, 284, ...Array(20).fill(290)]; expect(Math.max(...steps(run(path, false)))).toBeGreaterThan(50);
    const o = run(path, true); expect(Math.max(...steps(o))).toBeLessThan(ARM_TOP_DEG + 0.1); expect(deg(o[16], at(290))).toBeLessThan(4); expect(deg(o[28], at(290))).toBeLessThan(0.2);
  });
  it('an arm that keeps to the pace is drawn as it was', () => { const path = Array.from({ length: 40 }, (_, i) => 60 * Math.sin(i / 5)); expect(run(path, true).map((q, i) => deg(q, run(path, false)[i])).every((d) => d < 1e-4)).toBe(true); });
});
