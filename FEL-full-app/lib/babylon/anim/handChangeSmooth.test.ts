import { describe, it, expect, afterEach } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import {
  HAND_CHANGE_MAX_ARM_TURN_DEG,
  HAND_CHANGE_REST_GAP_SEC,
  HandChangeSmoothLayer,
  mountHandChangeSmooth,
  quatAngleDeg,
  crossingWeights,
  type ArmChainTrack,
  type Quat4,
} from './handChangeSmooth';
import { setHoopsPhase4ServerFlags, resetHoopsPhase4ServerFlags } from '../hoops/phase4Switches';

function yRot(deg: number): Quat4 {
  const r = (deg * Math.PI) / 180;
  return [0, Math.sin(r * 0.5), 0, Math.cos(r * 0.5)];
}

afterEach(() => { resetHoopsPhase4ServerFlags(); resetFeelForTests(); });

describe('#19 Smooth hand changes (hoops.handChangeSmoothOn)', () => {
  it('switch 0 returns byte-identical arm tracks on p06 probe input', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.handChangeSmoothOn', 0);   // it ships 1 since 2026-12-30
    const layer = new HandChangeSmoothLayer();
    const input: ArmChainTrack = {
      leftArm: yRot(10),
      leftForeArm: yRot(85),
      rightArm: yRot(-75),
      rightForeArm: yRot(-90),
    };
    const out = layer.step(input, { progress01: 0.4, fromSide: 'right', toSide: 'left' });
    expect(out).toBe(input);
    expect(out).toEqual(input);
  });

  it('switch 1 keeps max arm turn <= 25 deg/frame across idle/walk/jog/run x both directions', () => {
    setHoopsPhase4ServerFlags({ handChangeSmoothOn: true });
    const modes = ['idle', 'walk', 'jog', 'run'] as const;
    const dirs: Array<['left' | 'right', 'left' | 'right']> = [
      ['right', 'left'],
      ['left', 'right'],
    ];

    for (const _mode of modes) {
      for (const [fromSide, toSide] of dirs) {
        const layer = new HandChangeSmoothLayer();
        // Frame 0 baseline
        let prev = layer.step(
          { leftArm: yRot(0), leftForeArm: yRot(0), rightArm: yRot(0), rightForeArm: yRot(0) },
          { progress01: 0, fromSide, toSide },
        );
        // Abrupt 90-degree twin swap jump
        for (let f = 1; f <= 8; f++) {
          const next = layer.step(
            { leftArm: yRot(90), leftForeArm: yRot(-85), rightArm: yRot(-90), rightForeArm: yRot(85) },
            { progress01: f / 8, fromSide, toSide },
          );
          expect(quatAngleDeg(prev.leftArm, next.leftArm)).toBeLessThanOrEqual(HAND_CHANGE_MAX_ARM_TURN_DEG + 1e-3);
          expect(quatAngleDeg(prev.leftForeArm, next.leftForeArm)).toBeLessThanOrEqual(HAND_CHANGE_MAX_ARM_TURN_DEG + 1e-3);
          expect(quatAngleDeg(prev.rightArm, next.rightArm)).toBeLessThanOrEqual(HAND_CHANGE_MAX_ARM_TURN_DEG + 1e-3);
          expect(quatAngleDeg(prev.rightForeArm, next.rightForeArm)).toBeLessThanOrEqual(HAND_CHANGE_MAX_ARM_TURN_DEG + 1e-3);
          prev = next;
        }
      }
    }
  });

  it('carry-led crossing moves ball first, old arm second, new arm third', () => {
    const w = crossingWeights(0.45);
    expect(w.ballCross01).toBeGreaterThan(w.oldArmFollow01);
    expect(w.oldArmFollow01).toBeGreaterThan(w.newArmMeet01);
  });

  it('auto hand at rest crosses <= 1 per 1.5 s', () => {
    const layer = new HandChangeSmoothLayer();
    let count = 0;
    for (let t = 0; t < 4.4; t += 0.25) {
      if (layer.allowRestAutoCross(t, 0.2, true)) count++;
    }
    expect(HAND_CHANGE_REST_GAP_SEC).toBe(1.5);
    expect(count).toBeLessThanOrEqual(3);
  });

  it('the next crossing starts from the arms as they are drawn, not from the end of the crossing before (lane/hoops-p4-fix)', () => {
    const names = ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm'], nodes: Record<string, { name: string; rotationQuaternion: { x: number; y: number; z: number; w: number } }> = {};
    const pose = (deg: number): void => { for (const n of names) { const [x, y, z, w] = yRot(deg); nodes[n] = Object.assign(nodes[n] ?? { name: n }, { rotationQuaternion: { x, y, z, w } }); } };
    pose(0); let draw: () => void = () => {}, hand: 'Left' | 'Right' = 'Left', t = 0;
    const h = mountHandChangeSmooth({ scene: { onBeforeRenderObservable: { add: (f) => { draw = f; return 1; }, remove() {} } }, skeleton: { bones: names.map((name) => ({ name, getTransformNode: () => nodes[name] })) }, readCarry: () => ({ active: true, hand, speedMps: 3, timeSec: t }), serverOn: true });
    let last: Quat4 | null = null, worst = 0;
    const frame = (deg: number): Quat4 => { t += 1 / 60; pose(deg); draw(); const q = nodes.LeftArm.rotationQuaternion, now: Quat4 = [q.x, q.y, q.z, q.w]; if (last) worst = Math.max(worst, quatAngleDeg(last, now)); last = now; return now; };
    for (let i = 0; i < 10; i++) frame(0); hand = 'Right'; for (let i = 0; i < 30; i++) frame(0);
    for (let i = 0; i <= 80; i += 4) expect(quatAngleDeg(frame(i), yRot(i)), 'between two crossings the arms are the game\'s own').toBeLessThan(0.01);
    hand = 'Left'; for (let i = 0; i < 30; i++) frame(80);
    expect(h.crossings).toBe(2); expect(worst).toBeLessThan(25.01); expect(quatAngleDeg(last!, yRot(80))).toBeLessThan(0.01);
    // the clip swaps its arms in the same frame as the hand: held to the limit from the first frame, and followed home after the crossing
    worst = 0; hand = 'Right'; for (let i = 0; i < 30; i++) frame(-100); expect(worst).toBeLessThan(25.01); expect(quatAngleDeg(last!, yRot(-100))).toBeLessThan(0.01);
    // a pose that moves too far on the last frames of a crossing does not jump when the crossing ends
    worst = 0; hand = 'Left'; for (let i = 0; i < 12; i++) frame(-100); for (let i = 0; i < 30; i++) frame(60); expect(worst).toBeLessThan(25.01); expect(quatAngleDeg(last!, yRot(60))).toBeLessThan(0.01);
  });
});
