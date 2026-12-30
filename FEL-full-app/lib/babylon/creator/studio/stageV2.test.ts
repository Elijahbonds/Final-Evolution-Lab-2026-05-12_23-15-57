// closet.stageV2 (the outfit pass, 2026-12-26): off, the stage is exactly the one that shipped; on, the fabric light and (where a 2D
// canvas exists) one more plinth mesh for the shadow under the feet, never pickable, and it takes its texture down with it.
import { describe, expect, it } from 'vitest';
import { ArcRotateCamera, Color3, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { FRONT_ALPHA, STAGE_SHADOW, STUDIO_KEY_DIR_V2, STUDIO_LIGHT, STUDIO_LIGHT_V2, StudioStage, lightFor } from './stageRig';
import { CLOSET_STAGE_V2 } from '../../../outfits/switches';

const make = (v2: boolean) => {
  const scene = new Scene(new NullEngine({ renderWidth: 400, renderHeight: 800, textureSize: 512, deterministicLockstep: false, lockstepMaxSteps: 1 }));
  const cam = new ArcRotateCamera('c', FRONT_ALPHA, 1.3, 3, Vector3.Zero(), scene);
  return { scene, st: new StudioStage(scene, cam, { tier: 'mobile', env: false, v2 }) };
};

describe('the Closet stage, v2', () => {
  it('ships on (owner, 2026-12-30: Whole outfits), and off it is the stage as it was: two plinth meshes, the first light, the first key direction', () => {
    expect(CLOSET_STAGE_V2).toBe(1);
    const { st, scene } = make(false);
    expect(st.plinth).toHaveLength(2);
    expect(st.lights.key.intensity).toBe(STUDIO_LIGHT.keyI);
    expect(st.lights.back.intensity).toBe(STUDIO_LIGHT.backI);
    expect(st.lights.key.direction.asArray()).toEqual([0.45, -0.75, 0.6]);
    expect(lightFor('studio')).toBe(STUDIO_LIGHT);
    expect(scene.lights).toHaveLength(4);
  });
  it('on: the fabric light, still four lights, and at most one more mesh (the shadow), never pickable', () => {
    const { st, scene } = make(true);
    expect(scene.lights).toHaveLength(4);                       // a fifth would recompile every material
    expect(st.lights.key.intensity).toBe(STUDIO_LIGHT_V2.keyI);
    expect(st.lights.back.intensity).toBe(STUDIO_LIGHT_V2.backI);
    expect(st.lights.key.direction.asArray()).toEqual([...STUDIO_KEY_DIR_V2]);
    expect(st.lights.fill.diffuse.equals(Color3.FromHexString(STUDIO_LIGHT_V2.sky))).toBe(true);
    expect(st.plinth.length === 2 || st.plinth.length === 3).toBe(true);   // no 2D canvas under a NullEngine: the stage goes without
    for (const m of st.plinth) { expect(m.isPickable).toBe(false); expect((m.metadata as { felStudioStage?: boolean }).felStudioStage).toBe(true); }
    st.setVenue('goldenHour');
    expect(st.lights.key.intensity).not.toBe(STUDIO_LIGHT_V2.keyI);        // a venue's light is the venue's, as before
    st.setVenue('studio');
    expect(st.lights.key.intensity).toBe(STUDIO_LIGHT_V2.keyI);
    st.dispose();
    expect(scene.meshes.filter((m) => (m.metadata as { felStudioStage?: boolean } | null)?.felStudioStage)).toHaveLength(0);
  });
  it('the light keeps the cyan as an accent and the shadow inside the plinth', () => {
    expect(STUDIO_LIGHT_V2.backI).toBeLessThan(STUDIO_LIGHT.backI);
    expect(STUDIO_LIGHT_V2.back).toBe(STUDIO_LIGHT.back);
    expect(STAGE_SHADOW.radius).toBeLessThan(0.62);            // the plinth's radius
    expect(STAGE_SHADOW.alpha).toBeGreaterThan(0.3);
    expect(STAGE_SHADOW.alpha).toBeLessThan(0.8);
  });
});
