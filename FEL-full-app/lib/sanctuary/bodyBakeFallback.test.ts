// lane/models-c (models pass §4 item 5, "a creature can never brick a mode"): a garden bake that throws leaves the body as its parts,
// still whole, still animating, still disposable. The bake is made to fail here; the real one is tested in bodyBake.test.ts.
import { describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';

vi.mock('./bodyBake', () => ({ bakeGardenBody: () => { throw new Error('bake failed on purpose'); } }));

import { animateBody, buildGardenBody } from './body';

describe('a garden bake that fails', () => {
  it('keeps the body as its parts, with its face, and it animates and disposes', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const sc = new Scene(new NullEngine());
      const g = buildGardenBody(sc, { id: 'fb', shape: 'quad', element: 'fire', stage: 2, branch: 'war', reads: true, bake: true });
      expect(g.baked ?? false).toBe(false);
      expect(g.meshes.length).toBeGreaterThan(1);
      expect(g.face).toBeTruthy();
      expect(warn).toHaveBeenCalled();
      expect(() => animateBody(g, 'wander', 1.2, 0.4, 1, 0)).not.toThrow();
      g.dispose();
      expect(sc.meshes.length).toBe(0);
    } finally { warn.mockRestore(); }
  });
});
