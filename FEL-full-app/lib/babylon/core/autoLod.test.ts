// perf.autoLod (lane/art-pipeline, art plan phase 2): which file a body loads, against the real LOD manifest.
import { describe, expect, it } from 'vitest';
import { AUTO_LOD_ON, AUTO_LOD_ROWS, AUTO_LOD_ROWS_ON, autoLodValueOf, bodyFileForTier, hasLodSet, lodFileFor, lodSets } from './autoLod';
import { heightShare, partKey } from './autoLodDistance';
import { KIT_BODY_MOBILE_URL, KIT_BODY_URL, SCAN_BODY_MOBILE_URL, SCAN_BODY_URL } from './heroBody';

describe('the file a body loads', () => {
  it('the kit bodies and the 24 rivals have sets; the owner\'s scan and the coach do not', () => {
    expect(hasLodSet(KIT_BODY_URL.male) && hasLodSet(KIT_BODY_URL.female)).toBe(true);
    expect(Object.keys(lodSets()).filter((u) => u.startsWith('/models/rivals/')).length).toBe(24);
    expect(hasLodSet(SCAN_BODY_URL)).toBe(false);
  });
  it('ships off (measured: the 1v1 row went up): a phone loads exactly as before', () => {
    expect(AUTO_LOD_ON).toBe(0);
    expect(bodyFileForTier(KIT_BODY_URL.male, 'mobile', 'player')).toBe(KIT_BODY_MOBILE_URL.male);
    expect(bodyFileForTier('/models/rivals/ace.glb', 'mobile', 'opponent')).toBe('/models/rivals/ace.glb');
  });
  it('on a phone with the knob on: the player LOD1, a rival LOD2, against the real manifest', () => {
    expect(lodFileFor(KIT_BODY_URL.male, KIT_BODY_MOBILE_URL.male, 'player', 'mobile', 1)).toBe('/models/candidates/fel-kit-male.lod1.glb');
    expect(lodFileFor('/models/rivals/ace.glb', '/models/rivals/ace.glb', 'opponent', 'mobile', 1)).toBe('/models/rivals/ace.lod2.glb');
  });
  it('desktop, high and TV load the full body; a body with no set keeps its old phone rule', () => {
    for (const tier of ['desktop', 'high', 'tv']) {
      expect(bodyFileForTier(KIT_BODY_URL.male, tier, 'player')).toBe(KIT_BODY_URL.male);
      expect(bodyFileForTier('/models/rivals/ace.glb', tier, 'opponent')).toBe('/models/rivals/ace.glb');
    }
    expect(bodyFileForTier(SCAN_BODY_URL, 'mobile', 'player')).toBe(SCAN_BODY_MOBILE_URL);
    expect(KIT_BODY_MOBILE_URL.male).toBe('/models/candidates/fel-kit-male.mobile.glb');   // still there for the knob off
  });
});

describe('perf.autoLodRows (lane/models-p): mode by mode', () => {
  it('a mode is on when perf.autoLod is, or when the rows knob is on and lists it; nothing else', () => {
    expect(autoLodValueOf('onevone', 0, 0, ['onevone'])).toBe(0);
    expect(autoLodValueOf('onevone', 0, 1, ['onevone'])).toBe(1);
    expect(autoLodValueOf('threevthree', 0, 1, ['onevone'])).toBe(0);
    expect(autoLodValueOf(null, 0, 1, ['onevone'])).toBe(0);
    expect(autoLodValueOf('threevthree', 1, 0, [])).toBe(1);   // the global switch still wins
  });
  it('ships as measured: the knob and its list, and with the knob at its default a phone in a listed mode loads its LOD', () => {
    expect([0, 1]).toContain(AUTO_LOD_ROWS_ON);
    for (const m of AUTO_LOD_ROWS) expect(typeof m).toBe('string');
    const listed = AUTO_LOD_ROWS[0];
    if (AUTO_LOD_ROWS_ON && listed) expect(bodyFileForTier('/models/rivals/ace.glb', 'mobile', 'opponent', listed)).toBe('/models/rivals/ace.lod2.glb');
    else expect(bodyFileForTier('/models/rivals/ace.glb', 'mobile', 'opponent', listed ?? 'onevone')).toBe('/models/rivals/ace.glb');
    expect(bodyFileForTier('/models/rivals/ace.glb', 'mobile', 'opponent', 'not-a-mode')).toBe('/models/rivals/ace.glb');
  });
});

describe('the size-on-screen measure', () => {
  it('a body\'s share of the screen\'s height, and its part names without the spawn suffix', () => {
    expect(heightShare(800, 760, 1000)).toBeCloseTo(0.04);
    expect(heightShare(100, 300, 0)).toBe(1);
    expect(partKey('Kit_tops_top_tee_c42')).toBe('Kit_tops_top_tee');
    expect(partKey('Body_primitive0_c7')).toBe('Body_primitive0');
  });
});
