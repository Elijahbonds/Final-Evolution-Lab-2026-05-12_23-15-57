import { describe, expect, it } from 'vitest';
import { CAM_DUNK_FRAMING_ON } from '@/lib/babylon/core/dunkCamFraming';
import { DUNK_PRELOAD_SET_ON } from '@/lib/babylon/modes/dunkContestDefer';
import { PHONE_SHADOW_DEPTH } from '@/lib/babylon/scene/phoneCasters';
import { VENICE_TRUNK_SHADOWS } from '@/lib/babylon/nexus/veniceBoardwalk';
import { GLOSSY_COURT_ONES } from '@/lib/babylon/scene/GlossyFloor';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

describe('switch-flip-5 defaults', () => {
  it('the five reviewed switches ship ON, and venue.freezeV1 stays OFF', () => {
    expect(CAM_DUNK_FRAMING_ON).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('cam.dunkFraming')?.def).toBe(CAM_DUNK_FRAMING_ON);
    expect(DUNK_PRELOAD_SET_ON).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('dunk.preloadSet')?.def).toBe(DUNK_PRELOAD_SET_ON);
    expect(PHONE_SHADOW_DEPTH).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('look.phoneShadowDepth')?.def).toBe(PHONE_SHADOW_DEPTH);
    expect(VENICE_TRUNK_SHADOWS).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('venue.veniceTrunkShadows')?.def).toBe(VENICE_TRUNK_SHADOWS);
    expect(GLOSSY_COURT_ONES).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('look.glossyCourtOnes')?.def).toBe(GLOSSY_COURT_ONES);
    expect(FEEL_KNOB_BY_ID.get('venue.freezeV1')?.def).toBe(0);
  });
});
