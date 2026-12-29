import { describe, expect, it } from 'vitest';
import { approach, comeOut, CROSS, heldBack, PLACES, type Motion, type PlaceId } from './crossings';
import { CITY_RECT } from '@/lib/adventure/city/cityLayout';
import { buildCoastWorld } from '@/lib/adventure/coast/zoneWorld';
import { terrainY } from '@/lib/adventure/coast/zoneLayout';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';

/** The city's real ground (its buildings are its ground). */
let world: ReturnType<typeof wrapCityWorld> | null = null;
function cityGroundY(x: number, z: number): number {
  if (!world) { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); world = wrapCityWorld(v); }
  return world.source.groundY(x, z) ?? -99;
}

const m = (x: number, z: number, vx: number, vz: number, y = 40): Motion => ({ x, y, z, vx, vy: 0, vz });

describe('crossing from place to place', () => {
  it('the rectangles are the places\' own', () => {
    expect(PLACES.city.rect).toEqual({ minX: CITY_RECT.minX, maxX: CITY_RECT.maxX, minZ: CITY_RECT.minZ, maxZ: CITY_RECT.maxZ });
    const b = buildCoastWorld({ town: true, spawn: null, swim: undefined }).source.bounds!;
    expect(PLACES.coast.rect).toEqual({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ });
  });
  it('nothing in the middle of a place, nor on a side that leads nowhere', () => {
    expect(approach('city', m(500, 100, -40, 0))).toBeNull();
    expect(approach('city', m(1150, 100, 40, 0))).toBeNull();
    expect(approach('city', m(500, 600, 0, 40))).toBeNull();
  });
  it('the next place is called for well before the cloud, the cloud is whole before the line', () => {
    const far = approach('city', m(-160 + 200, 0, -40, 0))!, mid = approach('city', m(-160 + 90, 0, -40, 0))!, at = approach('city', m(-160 + CROSS.line - 1, 0, -40, 0))!;
    expect([far.near, far.veil, far.cross]).toEqual([true, 0, false]);
    expect(mid.veil).toBeGreaterThan(0.2); expect(mid.veil).toBeLessThan(0.8);
    expect([at.veil, at.cross]).toEqual([1, true]);
    expect(approach('city', m(-160 + 20, 0, 40, 0))!.cross).toBe(false);   // turning back is always free
  });
  it('held in the cloud you never reach the side', () => {
    const p = { x: -160 + 10, z: 5 }, e = PLACES.city.exits[0];
    expect(heldBack('city', e, p)).toEqual({ x: -160 + CROSS.line - 5, z: 5 });
    expect(heldBack('city', e, { x: -100, z: 5 })).toEqual({ x: -100, z: 5 });
  });
  it('you come out with your pace, heading and height, inside the far place, in whole cloud, over nothing solid, and do not cross back', () => {
    const ground: Record<PlaceId, (x: number, z: number) => number> = { city: cityGroundY, coast: terrainY };
    for (const from of ['city', 'coast'] as const) for (const e of PLACES[from].exits) {
      const r = PLACES[from].rect, v = { w: [-30, 9], e: [30, 9], n: [9, -30], s: [9, 30] }[e.side];
      for (let t = 0; t <= 1; t += 0.05) for (const y of [5, 60]) {
        const x = e.side === 'w' ? r.minX + 44 : e.side === 'e' ? r.maxX - 44 : r.minX + (r.maxX - r.minX) * t;
        const z = e.side === 'n' ? r.minZ + 44 : e.side === 's' ? r.maxZ - 44 : r.minZ + (r.maxZ - r.minZ) * t;
        const o = comeOut(from, e, m(x, z, v[0], v[1], y)), b = PLACES[e.to].rect;
        expect([o.vx, o.vz]).toEqual(v);
        expect(o.y).toBe(Math.max(CROSS.floorY, y));
        expect(o.x > b.minX && o.x < b.maxX && o.z > b.minZ && o.z < b.maxZ).toBe(true);
        const a = approach(e.to, o)!;
        expect(a.exit.to, `${from} ${e.side}`).toBe(from);
        expect([a.veil, a.cross, a.near]).toEqual([1, false, false]);   // and the place you left is not built again
        for (let s = 0; s < 4; s += 0.05) expect(ground[e.to](o.x + o.vx * s, o.z + o.vz * s), `${from} ${e.side} ${t} ${s}`).toBeLessThan(CROSS.floorY - 1);   // the first four seconds are clear of every roof
      }
    }
  });
});
