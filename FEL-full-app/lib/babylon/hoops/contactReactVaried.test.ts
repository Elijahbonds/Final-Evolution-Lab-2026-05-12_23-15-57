import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import {
  CONTACT_REACT_MAX_FOREARM_DEG,
  ContactReactVariedLayer,
  resolveContactReaction,
  type UpperBodyTrack,
} from './contactReactVaried';
import { quatAngleDeg, type Quat4 } from '../anim/handChangeSmooth';
import { setHoopsPhase4ServerFlags, resetHoopsPhase4ServerFlags } from './phase4Switches';

function xRot(deg: number): Quat4 {
  const r = (deg * Math.PI) / 180;
  return [Math.sin(r * 0.5), 0, 0, Math.cos(r * 0.5)];
}

// on since 2026-12-30 (lane/switch-on-2): each case starts with it at 0, so the "at 0" cases still hold what 0 does
beforeEach(() => { setFeelUser(true); setFeelSession(null); for (const id of ['hoops.contactReactVariedOn']) setFeelOverride(id, 0); });
afterEach(() => resetFeelForTests());
afterEach(() => resetHoopsPhase4ServerFlags());

describe('#20 Varied contact reactions (hoops.contactReactVariedOn)', () => {
  it('switch 0 returns null so callers play bball_contact_react unchanged', () => {
    const res = resolveContactReaction({ x: 0, z: 2 }, { x: 0, z: 0 }, 0, 3.2);
    expect(res).toBeNull();
  });

  it('switch 1 produces >= 3 distinct reactions over front / left / right and left !== right', () => {
    setHoopsPhase4ServerFlags({ contactReactVariedOn: true });
    // Victim at origin facing +Z (facingY = 0): front is +Z, right is +X, left is -X
    const front = resolveContactReaction({ x: 0, z: 1.5 }, { x: 0, z: 0 }, 0, 3.0)!;
    const left = resolveContactReaction({ x: -1.5, z: 0 }, { x: 0, z: 0 }, 0, 3.0)!;
    const right = resolveContactReaction({ x: 1.5, z: 0 }, { x: 0, z: 0 }, 0, 3.0)!;

    const ids = new Set([front.id, left.id, right.id]);
    expect(ids.size).toBeGreaterThanOrEqual(3);
    expect(left.id).not.toBe(right.id);
    expect(Math.sign(left.spineRollDeg)).toBe(-Math.sign(right.spineRollDeg));
    expect(front.baseClip).toBe('bball_contact_react');
  });

  it('limits forearm turn to <= 25 deg/frame', () => {
    setHoopsPhase4ServerFlags({ contactReactVariedOn: true });
    const layer = new ContactReactVariedLayer();
    const pose = resolveContactReaction({ x: -1.5, z: 0 }, { x: 0, z: 0 }, 0, 4.5)!;
    const f0: UpperBodyTrack = { spine: xRot(0), leftForeArm: xRot(0), rightForeArm: xRot(0) };
    const p0 = layer.step(f0, pose, 0.2);
    const f1: UpperBodyTrack = { spine: xRot(0), leftForeArm: xRot(85), rightForeArm: xRot(-85) };
    const p1 = layer.step(f1, pose, 1.0);
    expect(quatAngleDeg(p0.leftForeArm, p1.leftForeArm)).toBeLessThanOrEqual(CONTACT_REACT_MAX_FOREARM_DEG + 1e-3);
    expect(quatAngleDeg(p0.rightForeArm, p1.rightForeArm)).toBeLessThanOrEqual(CONTACT_REACT_MAX_FOREARM_DEG + 1e-3);
  });
});
