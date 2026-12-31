import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { classifyRimNetBucket, rimNetResponseFor, checkBallNoPassThrough } from './rimNetFeel';
import { RIM_HEIGHT_M } from '../core/courtDims';
import { setHoopsPhase4ServerFlags, resetHoopsPhase4ServerFlags } from './phase4Switches';

// on since 2026-12-30 (lane/switch-on-2): each case starts with it at 0, so the "at 0" cases still hold what 0 does
beforeEach(() => { setFeelUser(true); setFeelSession(null); for (const id of ['hoops.rimNetFeelOn']) setFeelOverride(id, 0); });
afterEach(() => resetFeelForTests());
afterEach(() => resetHoopsPhase4ServerFlags());

describe('#23 Rim, backboard and net response (hoops.rimNetFeelOn)', () => {
  it('switch 0 returns null so rim/net stay unchanged', () => {
    expect(rimNetResponseFor('swish')).toBeNull();
  });

  it('maps each rim-play kind to its bucket and produces four distinct responses', () => {
    setHoopsPhase4ServerFlags({ rimNetFeelOn: true });
    expect(classifyRimNetBucket('swish')).toBe('swish');
    expect(classifyRimNetBucket('roll_in')).toBe('rim_in');
    expect(classifyRimNetBucket('rattle_in')).toBe('rim_in');
    expect(classifyRimNetBucket('back_iron_in')).toBe('rim_in');
    expect(classifyRimNetBucket('roll_around_in')).toBe('rim_in');
    expect(classifyRimNetBucket('front_iron')).toBe('rim_out');
    expect(classifyRimNetBucket('back_iron')).toBe('rim_out');
    expect(classifyRimNetBucket('glass_out')).toBe('glass');

    const swish = rimNetResponseFor('swish', 0, 0)!;
    const rimIn = rimNetResponseFor('rattle_in', 0.1, 0)!;
    const rimOut = rimNetResponseFor('front_iron', 0, 0.2)!;
    const glass = rimNetResponseFor('glass_out', 0, 0)!;

    expect(swish.allowIronSound).toBe(false);
    expect(swish.netDownImpulse).toBeGreaterThan(rimIn.netDownImpulse);
    expect(rimIn.netLateralImpulseX).toBeGreaterThan(0.5);
    expect(rimOut.ironRingVolume).toBeGreaterThan(rimIn.ironRingVolume);
    expect(glass.netDownImpulse).toBe(0);
    expect(glass.glassThudVolume).toBeGreaterThan(0);
  });

  it('detects clean swish with zero rim or net pass-through and keeps RIM_HEIGHT_M at 3.05', () => {
    expect(RIM_HEIGHT_M).toBe(3.05);
    const cleanSwish = [
      { x: 0, y: 3.45, z: -0.6 },
      { x: 0, y: 3.2, z: -0.6 },
      { x: 0, y: 3.05, z: -0.6 },
      { x: 0, y: 2.85, z: -0.6 },
      { x: 0, y: 2.55, z: -0.6 },
    ];
    const report = checkBallNoPassThrough(cleanSwish, { made: true });
    expect(report.ok).toBe(true);
    expect(report.rimPenetrationCount).toBe(0);
    expect(report.netSideCrossCount).toBe(0);
  });
});
