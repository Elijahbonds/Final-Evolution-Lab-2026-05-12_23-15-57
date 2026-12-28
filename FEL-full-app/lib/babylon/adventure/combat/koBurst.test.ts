import { describe, expect, it } from 'vitest';
import { KoBurstTracker } from './koBurst';
import { KO_STARLIGHT_HEX } from './barsTuning';

describe('KoBurstTracker (#67)', () => {
  it('dissolves KO body within 0.6 s and hides root without leaving bodies on the floor', () => {
    const tr = new KoBurstTracker();
    tr.onKo('m1');
    const mid = tr.stepKo('m1', 0.3, false);
    expect(mid.hideRoot).toBe(false);
    expect(mid.scale).toBeLessThan(1);
    expect(mid.motesActive).toBe(true);
    expect(mid.colorHex).toBe(KO_STARLIGHT_HEX);
    expect(mid.flash).toBe(false);

    const end = tr.stepKo('m1', 0.3, false);
    expect(end.hideRoot).toBe(true);
    expect(end.scale).toBe(0);
    expect(end.opacity).toBe(0);
  });

  it('uses steady ring and zero flash in reduced motion', () => {
    const tr = new KoBurstTracker();
    tr.onKo('m2');
    const f = tr.stepKo('m2', 0.2, true);
    expect(f.motesActive).toBe(false);
    expect(f.steadyRing).toBe(true);
    expect(f.flash).toBe(false);
  });

  it('fires stagger aura pop once per stagger transition for 200 ms', () => {
    const tr = new KoBurstTracker();
    expect(tr.stepStaggerPop('m1', true, 0.05, false).active).toBe(true);
    expect(tr.stepStaggerPop('m1', true, 0.16, false).active).toBe(false);
    // Still staggered -> does not re-fire
    expect(tr.stepStaggerPop('m1', true, 0.05, false).active).toBe(false);
    // Recovers then staggers again -> fires again
    tr.stepStaggerPop('m1', false, 0.05, false);
    expect(tr.stepStaggerPop('m1', true, 0.02, true)).toMatchObject({ active: true, flash: false, steadyRing: true });
  });
});
