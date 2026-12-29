import { readdirSync } from 'node:fs';
import { NullEngine, PBRMaterial, Scene } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { ClothInsidePlugin, INSIDE_SHADE, insideOn, insideShare } from './clothInside';
import { GI_MODES, isGiSet } from './clothTailored';

describe('the inside of a gi in its own colour (clothInside)', () => {
  it('cloth turned away from the camera is an inside; cloth facing it, and a real edge, are left alone', () => {
    expect(insideShare(-0.9, 0.9)).toBe(1); expect(insideShare(-0.2, -0.8)).toBe(1); expect(insideShare(0, 0.7)).toBe(1); expect(insideShare(-0.3, 0.05)).toBe(1);
    expect(insideShare(1, 1)).toBe(0); expect(insideShare(0.6, 0.65)).toBe(0); expect(insideShare(0.02, 0.05)).toBe(0); expect(insideShare(0.1, 0.4)).toBeGreaterThan(0);
    expect(INSIDE_SHADE).toBeGreaterThan(0.6); expect(INSIDE_SHADE).toBeLessThan(0.9);   // a little darker, not black
  });
  it('a tint clones the cloth and the clone keeps it', () => {
    const scene = new Scene(new NullEngine()), mat = new PBRMaterial('jersey.top_gi', scene); insideOn(mat); const p = mat.clone('jersey.top_gi_wear')!.pluginManager!.getPlugin('FELClothInside') as ClothInsidePlugin;
    expect(p).toBeInstanceOf(ClothInsidePlugin); expect(p.isEnabled).toBe(true); const d: Record<string, unknown> = {}; p.prepareDefines(d); expect(d.FEL_CLOTH_INSIDE).toBe(true);
  });
  it('only a gi gets it, and only the karate match wears one: not Karate Endless, the Dunk Contest, the Dunk Duel or the Physics Arena', () => {
    const all = ['', '/rivals'].flatMap((d) => readdirSync(`public/models/kits/sets${d}`)).filter((f) => f.endsWith('.glb')); expect(all.filter(isGiSet)).toHaveLength(16); expect(all.filter((f) => !isGiSet(f)).length).toBeGreaterThan(50);
    expect([...GI_MODES]).toEqual(['karate-vs']); for (const m of ['karate', 'dunk', 'dunkduel', 'physics']) expect(GI_MODES.has(m)).toBe(false);
  });
});
