// CAM-2 / CAM-4 switches: both ship ON since 2026-12-30 (owner: "New camera"). With the knobs at 0 the 1v1 role change cuts or chases as before, and no mode holds
// the air framing; the orbit and the hold run only when the owner's knobs hoops.camFlipOn / hoops.camDunkHoldOn are 1.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAM_DUNK_HOLD_ON, CAM_FLIP_ON, camDunkHoldOn, camFlipOn } from './CameraDirector';
import { FEEL_KNOBS } from '../../feel-panel/knobs';

const src = (f: string) => readFileSync(join(__dirname, '..', 'modes', f), 'utf8');

describe('CAM-2 / CAM-4 are behind switches, on by default', () => {
  it('both constants are 1 and, with no override, both switches read on', () => {
    expect(CAM_FLIP_ON).toBe(1);
    expect(CAM_DUNK_HOLD_ON).toBe(1);
    expect(camFlipOn()).toBe(true);
    expect(camDunkHoldOn()).toBe(true);
  });

  it('the knobs exist, default to 1 and name their source constants', () => {
    for (const [id, source] of [
      ['hoops.camFlipOn', 'lib/babylon/core/CameraDirector.ts CAM_FLIP_ON'],
      ['hoops.camDunkHoldOn', 'lib/babylon/core/CameraDirector.ts CAM_DUNK_HOLD_ON'],
    ] as const) {
      const k = FEEL_KNOBS.find((x) => x.id === id);
      expect(k, id).toBeDefined();
      expect(k!.def, id).toBe(1);
      expect(k!.source, id).toBe(source);
    }
  });

  it('1v1 asks for the flip only with the switch on (both role changes)', () => {
    const s = src('OneVOneMode.ts');
    expect(s).toMatch(/if \(roleChange && camFlipOn\(\)\) \{ camSnapPending = false; camFlipPending = true; \}/);
    expect(s).toMatch(/if \(possession === 'mine' && camFlipOn\(\)\) \{ camSnapPending = false; camFlipPending = true; \}/);
    expect(s).not.toMatch(/if \(roleChange\) \{/);
  });

  it('1v1 and 3v3 hold the air framing only with the switch on', () => {
    for (const f of ['OneVOneMode.ts', 'ThreeVThreeMode.ts']) {
      const s = src(f);
      const holds = s.match(/ctx\.camDirector\.holdAir\(true\)/g) ?? [];
      expect(holds.length, f).toBe(1);
      expect(s, f).toMatch(/if \(camDunkHoldOn\(\)\) ctx\.camDirector\.holdAir\(true\);/);
    }
  });
});
