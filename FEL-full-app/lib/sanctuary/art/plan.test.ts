// lane/env-sanctuary: the look pass never stands in a body's way, and the garden's walk rules are exactly as before it.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CLIMB, COURT, GARDEN_HALF, PLAZA, POND, SAND, SHELTER, SOLIDS, creatureCanStand, gardenGroundY, walkable } from '../layout';
import {
  DECK, FLAT_HALF, HEART_TREE, PATHS, SPRING, busy, butterflyAt, coverSpots, distToLine, farTrees, flowerSpots, hillY, moteAt, onPath,
  pathRibbon, pondStones, reedSpots, smoothLine, swayAt,
} from './plan';
import { ART_COUNTS } from './gardenArt';

/** FNV-1a over the walk rules on a 0.25 m grid (ground height in mm, walkable, creature-can-stand). */
function walkHash(): string {
  let h = 2166136261 >>> 0;
  const mix = (v: number) => { h ^= v & 0xffff; h = Math.imul(h, 16777619) >>> 0; };
  for (let x = -31; x <= 31; x += 0.25) for (let z = -31; z <= 31; z += 0.25) {
    mix(Math.round(gardenGroundY(x, z) * 1000)); mix(walkable(x, z) ? 1 : 0); mix(creatureCanStand(x, z) ? 1 : 0);
  }
  return h.toString(16);
}

describe('the Sanctuary look pass: where things go (plan.ts)', () => {
  it('the walk rules are the ones before the pass (hash taken at lane/finish-release ff02ad0f): no collider, no ground change', () => {
    expect(walkHash()).toBe('65de80cb');
    expect(SOLIDS.length).toBe(23);
    // the look pass imports the layout and never writes it
    for (const f of ['lib/sanctuary/art/plan.ts', 'lib/sanctuary/art/gardenArt.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/\b(SOLIDS|walkable|gardenGroundY|creatureCanStand)\s*(=|\.push|\.splice)/);
    }
  });

  it('ground cover (tufts, flowers) sits on open walkable grass, never busy, inside the fence', () => {
    const cover = [...coverSpots(ART_COUNTS.tufts.desktop, 3, 0.7, 1.35), ...flowerSpots(ART_COUNTS.flowers.desktop, 5)];
    expect(cover.length).toBeGreaterThan(300);
    for (const p of cover) {
      expect(walkable(p.x, p.z)).toBe(true);
      expect(busy(p.x, p.z)).toBe(false);
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThan(GARDEN_HALF - 2);
      expect(gardenGroundY(p.x, p.z)).toBe(0);   // on the grass, not a solid's top
    }
  });

  it('nothing tall is placed where a body walks: reeds, pond stones and the spring stand in the pond; far trees, boulders and the old tree past the fence', () => {
    for (const p of [...reedSpots(ART_COUNTS.reeds.desktop, 7), ...pondStones(28, 11)]) expect(Math.hypot(p.x - POND.x, p.z - POND.z)).toBeLessThan(POND.r);
    expect(Math.hypot(SPRING.x - POND.x, SPRING.z - POND.z) + SPRING.r).toBeLessThan(POND.r);
    for (const p of farTrees(ART_COUNTS.farTrees.desktop, 21)) expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeGreaterThan(GARDEN_HALF + 3);
    expect(HEART_TREE.z - HEART_TREE.crownR).toBeGreaterThan(GARDEN_HALF);
    // the deck lies under the shelter's roof; the walk rules there are the grass's, as before
    expect(DECK.minX).toBeGreaterThanOrEqual(SHELTER.minX); expect(DECK.maxZ).toBeLessThanOrEqual(SHELTER.maxZ);
  });

  it('the land is flat at 0 wherever the garden is (inside FLAT_HALF), and rises only past it', () => {
    for (let x = -FLAT_HALF; x <= FLAT_HALF; x += 2.5) for (let z = -FLAT_HALF; z <= FLAT_HALF; z += 2.5) expect(hillY(x, z)).toBe(0);
    expect(FLAT_HALF).toBeGreaterThan(GARDEN_HALF);
    expect(hillY(0, 80)).toBeGreaterThan(4);
    expect(hillY(0, 200)).toBeGreaterThan(hillY(0, 80));
  });

  it('paths join the gate, the plaza and every corner, and stay off the plaza disc, the court, the sand and the pond', () => {
    expect(PATHS.map((p) => p.id)).toEqual(['gate', 'south', 'pond', 'court', 'sand', 'climb']);
    for (const p of PATHS) {
      const line = smoothLine(p.pts);
      for (const q of line) {
        expect(Math.hypot(q.x - POND.x, q.z - POND.z)).toBeGreaterThan(POND.r - 0.1);
        expect(q.x > COURT.minX && q.x < COURT.maxX && q.z > COURT.minZ && q.z < COURT.maxZ).toBe(false);
        expect(Math.hypot(q.x - SAND.x, q.z - SAND.z)).toBeGreaterThan(SAND.r - 0.1);
        expect(q.x > CLIMB.minX).toBe(false);
      }
      const r = pathRibbon(p, 0.014, 3.2, 1);
      expect(r.positions.length / 3).toBe(smoothLine(p.pts, 0.5).length * 2);
      expect(r.indices.length).toBe((smoothLine(p.pts, 0.5).length - 1) * 6);
    }
    // the south path runs from the deck's north edge to the plaza; the gate path from the gate to the deck's south edge
    expect(onPath(0, -12)).toBe(true); expect(onPath(0, -28.5)).toBe(true); expect(onPath(15, 15)).toBe(false);
    expect(Math.hypot(PATHS[1].pts[3].x - PLAZA.x, PATHS[1].pts[3].z - PLAZA.z)).toBeLessThan(PLAZA.r);
    expect(distToLine([{ x: 0, z: 0 }, { x: 10, z: 0 }], 5, 3)).toBeCloseTo(3, 6);
  });

  it('is fixed: the same spots every load, and the life is a pure function of time', () => {
    expect(coverSpots(50, 3, 0.7, 1.35)).toEqual(coverSpots(50, 3, 0.7, 1.35));
    expect(farTrees(30, 21)).toEqual(farTrees(30, 21));
    expect(swayAt(3.2, 4, 5)).toBe(swayAt(3.2, 4, 5));
    expect(Math.abs(swayAt(1, 2, 3))).toBeLessThanOrEqual(1);
    const b = butterflyAt(2, 10, { x: 0, z: 8.6 });
    expect(b.y).toBeGreaterThan(0.25); expect(b.y).toBeLessThan(1.6);
    expect(Math.hypot(b.x, b.z - 8.6)).toBeLessThan(5.5);
    const m = moteAt(3, 7, { x: 0, z: 0, r: 2, y0: 0.5, y1: 3 });
    expect(m.y).toBeGreaterThanOrEqual(0.5); expect(m.y).toBeLessThanOrEqual(3); expect(m.a).toBeGreaterThanOrEqual(0);
  });

  it('phones get fewer of everything', () => {
    for (const [k, v] of Object.entries(ART_COUNTS)) expect(v.phone, k).toBeLessThan(v.desktop);
    expect(ART_COUNTS.shafts.phone).toBe(0);   // fill rate: no additive beams on a phone
  });
});
