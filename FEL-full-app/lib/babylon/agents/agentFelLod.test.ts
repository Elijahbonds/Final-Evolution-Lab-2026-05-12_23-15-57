import { describe, expect, it } from 'vitest';
import {
  FEL_BODY_URLS, FEL_FAR_M, FEL_NEAR_M, felBodyKindFor, felBodyUrl, felLodForDistance,
  isAllowedFelBodyUrl, yardDrawsBefore, yardDrawsWithFelBodies,
} from './agentFelLod';

describe('FEL bodies for the agents', () => {
  it('loads only hero-one and cast-one, never a likeness file', () => {
    expect(FEL_BODY_URLS.length).toBe(4);
    for (const u of FEL_BODY_URLS) {
      expect(isAllowedFelBodyUrl(u)).toBe(true);
      expect(/owner-one|elijah/i.test(u)).toBe(false);
      expect(/\/models\/players\/(hero-one|cast-one)\//.test(u)).toBe(true);
    }
    expect(isAllowedFelBodyUrl('/models/players/owner-one/owner-one.glb')).toBe(false);
    expect(isAllowedFelBodyUrl('/models/elijah-hero.glb')).toBe(false);
  });

  it('uses the lighter copies: LOD2 near, LOD3 far', () => {
    expect(felBodyUrl('hero', 2)).toBe('/models/players/hero-one/hero-one.lod2.glb');
    expect(felBodyUrl('cast', 3)).toBe('/models/players/cast-one/cast-one.lod3.glb');
  });

  it('alternates the two bodies along the roster', () => {
    const kinds = Array.from({ length: 6 }, (_, i) => felBodyKindFor(i));
    expect(kinds).toEqual(['hero', 'cast', 'hero', 'cast', 'hero', 'cast']);
  });

  it('picks the far copy past the far distance and the near copy close up', () => {
    expect(felLodForDistance(10)).toBe(2);
    expect(felLodForDistance(80)).toBe(3);
  });

  it('holds its level between the two distances, so a body on the line does not flicker', () => {
    const mid = (FEL_FAR_M + FEL_NEAR_M) / 2;
    expect(felLodForDistance(mid + 1, 2)).toBe(2);
    expect(felLodForDistance(mid - 1, 3)).toBe(3);
    expect(felLodForDistance(FEL_FAR_M + 1, 2)).toBe(3);
    expect(felLodForDistance(FEL_NEAR_M - 1, 3)).toBe(2);
  });
});

describe('the yard budget with FEL bodies', () => {
  it('counts the old yard as 84 draws for 27 agents', () => {
    expect(yardDrawsBefore(27)).toBe(84);
  });

  it('counts each drawn copy, and keeps the simple figure for a body that did not load', () => {
    expect(yardDrawsWithFelBodies([2, 3])).toBe(2 * 2 + 3 + 9 + 8);
    expect(yardDrawsWithFelBodies([null, 3])).toBe(2 * 2 + 3 + 1 + 8);
  });

  it('is cheapest when every body wears its far copy', () => {
    const all3 = yardDrawsWithFelBodies(Array(27).fill(3));
    const all2 = yardDrawsWithFelBodies(Array(27).fill(2));
    expect(all3).toBeLessThan(all2);
    expect(all3).toBe(27 * 2 + 3 + 27 * 8);
  });
});
