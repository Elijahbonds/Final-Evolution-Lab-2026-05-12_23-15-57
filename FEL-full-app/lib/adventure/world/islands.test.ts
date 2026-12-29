/** lane/travel, world.seams step 4: the Sanctuary's island in the world: reached and left with your pace, over open water, and closed with its door. */
import { describe, expect, it } from 'vitest';
import { approach, comeOut, CROSS, PLACES, type Motion } from './crossings';
import { ISLE_HALF, openPlaces, WORLD, type WorldPlace } from './islands';
import { goFromGarden, mapPlaces } from './worldMap';
import { sailTo, setSail } from './sail';
import { terrainY } from '@/lib/adventure/coast/zoneLayout';
import { stopById } from '@/lib/adventure/city/cityLayout';
import { isleGroundY, isleSource, isleStand, ISLE, ISLE_LANDING } from '@/lib/sanctuary/island';
import { FENCE_TOP, inPond, POND, SOLIDS } from '@/lib/sanctuary/layout';

const fly = (x: number, z: number, vx: number): Motion => ({ x, y: 40, z, vx, vy: 0, vz: 0 });
describe('the island in the world', () => {
  it('the city and the Coast keep every way they had; the garden adds one, west of the Coast', () => {
    expect(WORLD.city).toBe(PLACES.city); expect(WORLD.coast.exits.slice(0, PLACES.coast.exits.length)).toEqual(PLACES.coast.exits);
    expect(approach('coast', fly(-300, 0, -40))).toMatchObject({ veil: 0, cross: false, near: false });   // the two-place table: nothing that way
    expect(approach<WorldPlace>('coast', fly(-300, 0, -40), WORLD)?.exit.to).toBe('sanctuary');
  });
  it('its door shut: no way there', () => { const p = openPlaces(false); expect(p.sanctuary).toBeUndefined(); expect(approach<WorldPlace>('coast', fly(-300, 0, -40), p)?.exit.to).toBe('city'); expect(openPlaces(true)).toBe(WORLD); });
  it('both ways you come out with your pace, inside, in whole cloud, over nothing taller than the crossing height, and do not cross back', () => {
    for (const [from, x, vx] of [['coast', PLACES.coast.rect.minX + 44, -40], ['sanctuary', ISLE_HALF - 44, 40]] as const) for (let z = -190; z <= 190; z += 19) {
      const a = approach<WorldPlace>(from, fly(x, z, vx), WORLD)!; expect(a.cross).toBe(true);
      const o = comeOut<WorldPlace>(from, a.exit, fly(x, z, vx), WORLD); expect([o.vx, o.vy, o.vz]).toEqual([vx, 0, 0]);
      const b = approach<WorldPlace>(a.exit.to, o, WORLD)!; expect([b.exit.to, b.veil, b.cross, b.near]).toEqual([from, 1, false, false]);
      const ground = a.exit.to === 'coast' ? terrainY : isleGroundY;
      for (let s = 0; s < 4; s += 0.1) expect(ground(o.x + vx * s, o.z)).toBeLessThan(CROSS.floorY - 1);
    }
  });
  it('a link asks first, and does what it always did when no world is running', () => { expect(sailTo('sanctuary')).toBe(false); setSail((to) => to === 'coast'); expect(sailTo('coast')).toBe(true); expect(sailTo('city')).toBe(false); setSail(null); });
  it('from the garden the map leads everywhere but the garden, each with an address to fall back on', () => {
    const p = mapPlaces('sanctuary', { sanctuary: true, story: 'The story' }); expect(p.some((q) => q.go === 'sanctuary')).toBe(false); expect(p.some((q) => q.go === 'coast')).toBe(true);
    for (const q of p) { const g = goFromGarden(q.go); expect(g.href, q.go).toMatch(/^\/play\//); if (g.stop) expect(stopById(g.stop)).toBeTruthy(); }
  });
});

describe('the island itself', () => {
  it('you land on the beach before the gate, walk in through it, and nowhere else through the fence', () => {
    const l = ISLE_LANDING.pos; expect(isleStand(l.x, l.z)).toBe(true); expect(isleGroundY(l.x, l.z)).toBe(l.y);
    for (let z = l.z; z <= -27.5; z += 0.25) expect(isleGroundY(0, z), `${z}`).toBeLessThan(0.4);
    for (const [x, z] of [[10, -29.5], [-10, -29.5], [29.5, 0], [-29.5, 5], [0, 29.5]]) expect(isleGroundY(x, z)).toBe(FENCE_TOP);
  });
  it('the pond and the deep water turn you back; the sea is flown over and never landed on', () => {
    expect(inPond(POND.x, POND.z)).toBe(true); expect(isleStand(POND.x, POND.z)).toBe(false); expect(isleStand(0, -(ISLE.wade + 1))).toBe(false);
    const s = isleSource(); expect(s.edge!(0, -100)).toBe(true); expect(s.edge!(0, -40)).toBe(false); expect(isleGroundY(0, -100)).toBeLessThan(ISLE.seaY);
  });
  it('what stood in the garden stands on the island', () => { for (const q of SOLIDS) expect(isleGroundY((q.minX + q.maxX) / 2, (q.minZ + q.maxZ) / 2)).toBeGreaterThanOrEqual(q.top); });
});
