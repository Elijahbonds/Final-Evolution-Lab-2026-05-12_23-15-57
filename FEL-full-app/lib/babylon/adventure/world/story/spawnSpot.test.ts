import { describe, expect, it } from 'vitest';
import { SPAWN_SPOT, spawnSpot } from './spawnSpot';

const flat = () => 0, far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
describe('a story enemy never appears on top of the player', () => {
  it('leaves a clear spot alone, and moves a close one straight out', () => {
    expect(spawnSpot({ x: 0, y: 0, z: 8 }, { x: 0, y: 0, z: 0 }, flat)).toEqual({ x: 0, y: 0, z: 8 });
    const p = spawnSpot({ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 0 }, flat); expect(p.x).toBeCloseTo(0, 5); expect(p.z).toBeGreaterThanOrEqual(SPAWN_SPOT.clearM);
    expect(far(spawnSpot({ x: 2, y: 0, z: 2 }, { x: 2, y: 0, z: 2 }, flat), { x: 2, z: 2 })).toBeGreaterThanOrEqual(SPAWN_SPOT.clearM);
  });
  it('never moves it over a drop: the nearest level ground, or where the map put it', () => {
    const ledge = (x: number, z: number) => (z > 3 ? null : 0), p = spawnSpot({ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 0 }, ledge);
    expect(ledge(p.x, p.z)).toBe(0); expect(far(p, { x: 0, z: 0 })).toBeGreaterThanOrEqual(SPAWN_SPOT.clearM);
    expect(spawnSpot({ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 0 }, () => null)).toEqual({ x: 0, y: 0, z: 1 });
  });
});
