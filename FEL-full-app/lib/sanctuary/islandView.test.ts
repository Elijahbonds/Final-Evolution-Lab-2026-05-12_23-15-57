/** lane/travel, world.seams step 4: on its island the garden is the same garden in far fewer draws, with a gate you can walk through. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NullEngine, Scene, type AbstractMesh } from '@babylonjs/core';
vi.mock('@/lib/adventure/coast/zoneView', async (real) => ({ ...(await real<object>()), loadMasters: async () => [] }));
import { gardenViewSteps, mountGardenView } from './view';
import { throughSteps } from '@/lib/adventure/coast/steps';

let engine: NullEngine;
beforeEach(() => { engine = new NullEngine(); const pen = new Proxy({}, { get: (_, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4 * 1024 * 1024) }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true }); engine.createCanvas = ((width: number, height: number) => ({ width, height, getContext: () => pen })) as never; });
afterEach(() => engine.dispose());
const tris = (s: Scene, f: (m: AbstractMesh) => boolean = () => true) => s.meshes.filter(f).reduce((a, m) => a + m.getTotalIndices() / 3, 0);

it('every triangle but the split rail\'s, in a third of the meshes; the fruit and the ball still move on their own', () => {
  const own = new Scene(engine), isle = new Scene(engine);
  mountGardenView(own); throughSteps(gardenViewSteps(isle, true));
  expect(isle.meshes.length).toBeLessThan(own.meshes.length / 2);
  expect(tris(isle) - tris(own)).toBe(2 * 12);   // the gate side's two rails are two pieces each
  for (const n of ['sanct_ball', 'sanct_fruit0_0']) expect(isle.getMeshByName(n), n).not.toBeNull();
  const gate = isle.meshes.find((m) => m.name === 'sanct_all_sanct_fence')!; expect(gate).toBeTruthy();
  const p = gate.getVerticesData('position')!; let across = false;
  for (let i = 0; i < p.length; i += 3) if (p[i + 1] > 0.1 && p[i + 1] < 1.15 && Math.abs(p[i]) < 1.6 && p[i + 2] < -29) across = true;
  expect(across).toBe(false);
});
it('its own page is as it was: one lawn past the fence, whole rails', () => { const s = new Scene(engine); mountGardenView(s); expect(s.getMeshByName('sanct_ground')).not.toBeNull(); expect(s.meshes.some((m) => m.name.startsWith('sanct_all_') || m.name.includes('rail_gate'))).toBe(false); });
