import { describe, expect, it } from 'vitest';
import { MeshBuilder, NullEngine, Scene } from '@babylonjs/core';
import { COMBAT_LOCK_RING_LOW, RING, layRing, ringUnder } from './lockRing';

describe('the lock ring off the face (combat.lockRingLow)', () => {
  const at = () => ({ x: 0, y: 0, z: 0, size: 1 });
  it('ships off', () => expect(COMBAT_LOCK_RING_LOW).toBe(0));
  it('lies round the feet, just under a foe in the air, and as wide as the body', () => {
    const small = ringUnder({ pos: { x: 1, y: 0, z: 2 }, radius: 0.3, grounded: true }, at()), fly = ringUnder({ pos: { x: 1, y: 3, z: 2 }, radius: 0.5, grounded: false }, at()), big = ringUnder({ pos: { x: 0, y: 0, z: 0 }, radius: 1.1, grounded: true }, at());
    expect([small.x, small.y, small.z]).toEqual([1, RING.overM, 2]); expect(fly.y).toBeCloseTo(3 - RING.underM); expect(big.size * 0.9).toBeCloseTo((1.1 + RING.roomM) * 2); expect(small.size * 0.9).toBeGreaterThanOrEqual(RING.leastM);
  });
  it('a weak point puts it back to the camera, its own size', () => {
    const s = new Scene(new NullEngine()), r = MeshBuilder.CreateTorus('adv_lock_reticle', { diameter: 0.9, thickness: 0.05, tessellation: 8 }, s); r.billboardMode = 7; r.rotation.x = Math.PI / 2;
    layRing(r, { pos: { x: 0, y: 0, z: 0 }, radius: 1.1, grounded: true }); expect(r.billboardMode).toBe(0); expect(r.scaling.x).toBeGreaterThan(2);
    layRing(r, null); expect([r.billboardMode, r.scaling.x]).toEqual([7, 1]); expect(r.rotation.x).toBeCloseTo(Math.PI / 2); s.dispose();
  });
});
