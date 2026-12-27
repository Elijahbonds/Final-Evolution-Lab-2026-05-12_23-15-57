import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  SHOT_BODY_MAX_SLIDE_M,
  alignReleaseFrame,
  clampPlantedFootSlide,
  footSlideDistanceM,
} from './shotBodyFeel';
import { STOP_PLANT_ON } from '../anim/footGlide';
import { FEEL_KNOB_BY_ID } from '../../feel-panel/knobs';
import { setHoopsPhase4ServerFlags, resetHoopsPhase4ServerFlags } from './phase4Switches';

afterEach(() => resetHoopsPhase4ServerFlags());

describe('#24 Dunk, layup and jumper body feel in 1v1 and 3v3 (hoops.shotBodyFeelOn)', () => {
  it('switch 1 aligns ball release frame to clip release frame (0-frame gap) for dunk, layup and jumper', () => {
    setHoopsPhase4ServerFlags({ shotBodyFeelOn: true });
    for (const kind of ['dunk', 'layup', 'jumper'] as const) {
      const aligned = alignReleaseFrame(kind, 0.9, 0.75, 0.52, 60);
      expect(aligned.ballReleaseFrame).toBe(aligned.clipReleaseFrame);
      expect(aligned.gapFrames).toBe(0);
    }
  });

  it('switch 1 caps planted-foot slide to <= 1.5 cm/frame through gather, plant and release', () => {
    setHoopsPhase4ServerFlags({ shotBodyFeelOn: true });
    const prev = { x: 1.0, z: 2.0 };
    const drifted = { x: 1.08, z: 2.04 };
    const clamped = clampPlantedFootSlide(prev, drifted, true);
    expect(footSlideDistanceM(prev, clamped)).toBeLessThanOrEqual(SHOT_BODY_MAX_SLIDE_M + 1e-6);
  });

  it('keeps anim.stopPlant at default 0 and has zero imports from DunkMode.ts', () => {
    expect(STOP_PLANT_ON).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('anim.stopPlant')?.def).toBe(0);
    const src = readFileSync(resolve(__dirname, 'shotBodyFeel.ts'), 'utf8');
    expect(src).not.toContain('DunkMode');
    expect(src).not.toContain('DunkContact');
  });
});
