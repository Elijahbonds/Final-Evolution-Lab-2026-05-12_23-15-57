// trim-threepoint (lane/trim-threepoint, 2026-12-03; owner: "3-Point is well over its phone limits when sideways" -> "Trim it back under
// the limits", no visible change). The mode's switches; the batching itself is held in scene/thinLodBatch.test.ts, the shadow movers in
// scene/ShadowCache.test.ts (markShadowMover), and the pictures in scripts/probes/trim-threepoint (ab.mts: the same frozen frame, trims on and off).
import { describe, expect, it } from 'vitest';
import { THREE_POINT_TRIM, TP_PALM_CASTER, TP_THIN_TAGS } from './ThreePointMode';
import { movesByConstruction, markShadowMover } from '../scene/ShadowCache';

describe('3-Point phone trim (perf.threePointTrim)', () => {
  it('ships on (1); 0 is the old behaviour', () => {
    expect(THREE_POINT_TRIM).toBe(1);
    expect(TP_THIN_TAGS).toEqual(['tp_rack_balls', 'tp_rack_stands']);
  });
  it('the palm casters: the master of each part and every copy, as veniceBoardwalk names them, and nothing else', () => {
    for (const n of ['palm_hero_lod0_primitive0', 'palm_hero_lod0_primitive1', 'vb_palm_6_palm_hero_lod0_primitive0', 'vb_palm_33_palm_hero_lod0_primitive1']) expect(TP_PALM_CASTER.test(n), n).toBe(true);
    // the detail levels are not casters (veniceBoardwalk takes them out), and nothing else on the beach is a palm
    for (const n of ['palm_hero_lod1_primitive0', 'palm_hero_lod2_primitive1', '__felThin_vb_palm_palm_hero_lod0_primitive0_0', 'vb_palm_6', 'palm_trunk', 'vb_palm_6_palm_hero_lod0_primitive2']) expect(TP_PALM_CASTER.test(n), n).toBe(false);
    // a copy is made as "instance of <master>" and renamed after: the watch strips that prefix
    expect(TP_PALM_CASTER.test('instance of palm_hero_lod0_primitive0'.replace(/^instance of /, ''))).toBe(true);
  });
  it('a marked mesh is a mover for the shadow cache from the start (never baked)', () => {
    const m = { name: 'tp_ball_flight_0', isVisible: true, isEnabled: () => true, isDisposed: () => false, getWorldMatrix: () => ({ updateFlag: 0, m: new Float32Array(16) }) };
    expect(movesByConstruction(m)).toBe(false);
    markShadowMover(m);
    expect(movesByConstruction(m)).toBe(true);
  });
});
