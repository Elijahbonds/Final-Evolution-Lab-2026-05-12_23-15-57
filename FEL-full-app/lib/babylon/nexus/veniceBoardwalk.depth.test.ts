// DEPTH PASS phase 5 (lane depth-sets, 2026-11-25): the Venice set's footprints and the desktop trunk shadows. Each knob's off
// value restores the build before it (pinned here, with the source lines it gates).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { palmCopyCasts, PROP_FOOTPRINTS_ON, trunkShadowsFor, VENICE_TRUNK_SHADOWS } from './veniceBoardwalk';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const SRC = readFileSync('lib/babylon/nexus/veniceBoardwalk.ts', 'utf8');

describe('venue.propFootprints', () => {
  it('its knob default is the shipped constant, and the pools mount only behind it', () => {
    expect(FEEL_KNOB_BY_ID.get('venue.propFootprints')?.def).toBe(PROP_FOOTPRINTS_ON);
    expect(SRC).toMatch(/if \(propFootprintsOn\(\)\) \{/);
    expect(SRC.match(/mountFootprints\(/g)).toHaveLength(1);
  });
  it('the dressing failing still logs and resolves (no pools where nothing stands)', () => {
    expect(SRC).toMatch(/console\.warn\('\[FEL-VENICE\] dunk dressing failed to load:'/);
    expect(SRC).toMatch(/const all = h \? \[\.\.\.feet, \.\.\.lamps, \.\.\.palmFootprints/);
  });
});

describe('venue.veniceTrunkShadows', () => {
  it('off: exactly the rule before — hero palms whole, the near rows their trunk, the far rows nothing', () => {
    expect(VENICE_TRUNK_SHADOWS).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('venue.veniceTrunkShadows')?.def).toBe(VENICE_TRUNK_SHADOWS);
    for (const casts of ['whole', 'trunk', undefined] as const) for (const trunk of [true, false]) {
      const before = casts === 'whole' || (casts === 'trunk' && trunk);
      expect(palmCopyCasts(casts, trunk, false)).toBe(before);
    }
  });
  it('on: every trunk casts, never a far row\'s crown', () => {
    expect(palmCopyCasts(undefined, true, true)).toBe(true);
    expect(palmCopyCasts(undefined, false, true)).toBe(false);
    expect(palmCopyCasts('whole', false, true)).toBe(true);
  });
  it('a phone never gets it; desktop and high only when the knob is on', () => {
    expect(trunkShadowsFor('mobile', 1)).toBe(false);
    expect(trunkShadowsFor('desktop', 1)).toBe(true);
    expect(trunkShadowsFor('high', 1)).toBe(true);
    expect(trunkShadowsFor('desktop', 0)).toBe(false);
  });
});
