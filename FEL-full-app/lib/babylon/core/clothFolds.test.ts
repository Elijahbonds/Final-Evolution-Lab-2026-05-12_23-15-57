import { NullEngine, PBRMaterial, Scene } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { ClothFoldsPlugin, foldWeights, foldsOn } from './clothFolds';

const v = (x: number, y: number, z: number) => ({ x, y, z });
/** A person standing at the origin, facing +z (or, mirrored as the game draws them, still facing +z with left and right swapped). */
const stand = (m = 1) => ({ hips: v(0, 1, 0), chest: v(0, 1.3, 0), armL: v(0.18 * m, 1.4, 0), elbowL: v(0.2 * m, 1.15, 0), armR: v(-0.18 * m, 1.4, 0), elbowR: v(-0.2 * m, 1.15, 0),
  thighL: v(0.1 * m, 0.9, 0), kneeL: v(0.1 * m, 0.5, 0), thighR: v(-0.1 * m, 0.9, 0), kneeR: v(-0.1 * m, 0.5, 0), foot: v(0.1 * m, 0.07, 0), toe: v(0.1 * m, 0.02, 0.15) });

describe('the folds that answer the body (clothFolds)', () => {
  for (const m of [1, -1]) describe(m === 1 ? 'as modelled' : 'mirrored, as the game draws bodies', () => {
    it('standing: only the standing folds', () => { for (const w of Object.values(foldWeights(stand(m)))) expect(w).toBe(0); });
    it('one arm straight up shows that side alone', () => {
      const w = foldWeights({ ...stand(m), elbowL: v(0.2 * m, 1.65, 0) }); expect(w.armL).toBeGreaterThan(0.95); expect(w.armR).toBe(0);
    });
    it('a crouch shows the crouch and both thighs drawn up', () => {
      const w = foldWeights({ ...stand(m), kneeL: v(0.1 * m, 0.9, 0.4), kneeR: v(-0.1 * m, 0.9, 0.4) }); expect(w.crouch).toBe(1); expect(w.liftL).toBe(1); expect(w.trailL).toBe(0);
    });
    it('a stride: the front thigh drawn up, the back one trailing', () => {
      const w = foldWeights({ ...stand(m), kneeL: v(0.1 * m, 0.65, 0.31), kneeR: v(-0.1 * m, 0.56, -0.2) });
      expect(w.liftL).toBeGreaterThan(0.3); expect(w.trailL).toBe(0); expect(w.trailR).toBeGreaterThan(0.5); expect(w.liftR).toBe(0); expect(w.crouch).toBe(0);
    });
  });
  it('a tint clones the material: the clone is the same cloth (an unregistered or blank plugin broke 1v1 once)', () => {
    const scene = new Scene(new NullEngine()), mat = new PBRMaterial('jersey.top_basketball', scene); foldsOn(mat, 'tee', 1.04, null);
    const c = mat.clone('jersey.top_basketball_wear')!.pluginManager?.getPlugin('FELClothFolds') as ClothFoldsPlugin;
    expect(c).toBeInstanceOf(ClothFoldsPlugin); expect(c.isEnabled).toBe(true); expect(c.cloth).toBe('tee'); expect(c.side).toBeCloseTo(1.04);
  });
});
