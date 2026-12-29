import { describe, expect, it } from 'vitest';
import { MeshBuilder, NullEngine, Scene } from '@babylonjs/core';
import { COMBAT_LOCK_RING_LOW, RING, layRing, markUnder, ringUnder } from './lockRing';

describe('the lock ring off the face (combat.lockRingLow)', () => {
  const at = () => ({ x: 0, y: 0, z: 0, size: 1 });
  it('ships off', () => expect(COMBAT_LOCK_RING_LOW).toBe(0));
  it('lies round the feet, just under a foe in the air, and as wide as the body', () => {
    const small = ringUnder({ pos: { x: 1, y: 0, z: 2 }, radius: 0.3, grounded: true }, at()), fly = ringUnder({ pos: { x: 1, y: 3, z: 2 }, radius: 0.5, grounded: false }, at()), big = ringUnder({ pos: { x: 0, y: 0, z: 0 }, radius: 1.1, grounded: true }, at());
    expect([small.x, small.y, small.z]).toEqual([1, RING.overM, 2]); expect(fly.y).toBeCloseTo(3 - RING.underM); expect(big.size * 0.9).toBeCloseTo((1.1 + RING.roomM) * 2); expect(small.size * 0.9).toBeGreaterThanOrEqual(RING.leastM);
  });
  it('gives way to a danger mark, whoever winds it up, and to nothing else', () => {
    const foe = (id: string, x: number, o: object = {}) => ({ id, kind: 'monster', pos: { x, z: 0 }, stats: { hp: { cur: 5 } }, ...o }), tell = (phase: string, range = 3, kind = 'melee') => () => ({ phase, kind, range });
    expect(markUnder({ x: 0, z: 0 }, 1, [foe('own', 0)], tell('windup'))).toBe(true); expect(markUnder({ x: 0, z: 0 }, 1, [foe('other', 3.5)], tell('windup'))).toBe(true);
    expect(markUnder({ x: 0, z: 0 }, 1, [foe('far', 9)], tell('windup'))).toBe(false); expect(markUnder({ x: 0, z: 0 }, 1, [foe('far', 9)], tell('windup', 10))).toBe(false); expect(markUnder({ x: 0, z: 0 }, 1, [foe('burst', 9)], tell('windup', 10, 'nova'))).toBe(true);
    expect(markUnder({ x: 0, z: 0 }, 1, [foe('own', 0)], tell('strike'))).toBe(false); expect(markUnder({ x: 0, z: 0 }, 1, [foe('own', 0)], () => null)).toBe(false); expect(markUnder({ x: 0, z: 0 }, 1, [foe('friend', 0, { kind: 'partner' })], tell('windup'))).toBe(false);
    expect(RING.quiet).toBeCloseTo(1 / 3, 1); expect(RING.thinM).toBeLessThan(0.025);
  });
  it('a weak point puts it back to the camera, its own size', () => {
    const s = new Scene(new NullEngine()), r = MeshBuilder.CreateTorus('adv_lock_reticle', { diameter: 0.9, thickness: 0.05, tessellation: 8 }, s); r.billboardMode = 7; r.rotation.x = Math.PI / 2;
    layRing(r, { pos: { x: 0, y: 0, z: 0 }, radius: 1.1, grounded: true }); expect(r.billboardMode).toBe(0); expect(r.scaling.x).toBeGreaterThan(2);
    layRing(r, null); expect([r.billboardMode, r.scaling.x]).toEqual([7, 1]); expect(r.rotation.x).toBeCloseTo(Math.PI / 2); s.dispose();
  });
});
