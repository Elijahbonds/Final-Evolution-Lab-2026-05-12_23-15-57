import { describe, expect, it } from 'vitest';
import type { Scene } from '@babylonjs/core';
import { BR_STORM_CLEAR, stormClear } from './stormClear';

describe('the storm does not black out the island (story.brStormClear)', () => {
  const scene = (g: unknown) => ({ geometryBufferRenderer: g }) as unknown as Scene;
  it('is on', () => expect(BR_STORM_CLEAR).toBe(1));
  it('leaves see-through things out of the depth, once, and puts them back when it is off', () => {
    const g = { renderTransparentMeshes: true };
    expect([stormClear(scene(g), true), g.renderTransparentMeshes, stormClear(scene(g), true)]).toEqual([true, false, false]);
    expect([stormClear(scene(g), false), g.renderTransparentMeshes]).toEqual([true, true]);
  });
  it('does nothing where there is no such pass (a phone)', () => { expect(stormClear(scene(null), true)).toBe(false); expect(stormClear({} as Scene, true)).toBe(false); });
});
