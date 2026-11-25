// DEPTH PASS phase 5 (lane depth-sets, 2026-11-25): the baked footprints — the pool's shape, its quad, the mesh, and where the
// Venice set's pools land (docs/DEPTH-PASS-AUDIT.md finding 2).
import { describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { FOOTPRINT_CORE, FOOTPRINT_MIN_M, FOOTPRINT_PAD, footprintFalloff, footprintQuad, mountFootprints } from './GroundDecals';
import {
  boardwalkRowFootprints, footprintOf, palmFootprints, PROP_FOOTPRINTS, propSetFootprints, VENICE_BOARDWALK_ROW, VENICE_HERO_PALMS,
  VENICE_ROW_BASES, VENICE_ROW_PALMS, VENUE_PROP_SETS,
} from './venuePropSets';

describe('the pool', () => {
  it('is full strength at its core, falls smoothly, and is nothing at the quad edge', () => {
    expect(footprintFalloff(0, 0)).toBe(1);
    expect(footprintFalloff(FOOTPRINT_CORE * 0.99, 0)).toBe(1);
    expect(footprintFalloff(1, 0)).toBe(0);
    expect(footprintFalloff(0.9, 0.9)).toBe(0);   // the corners too
    let last = 1;
    for (let u = 0; u <= 1; u += 0.05) { const a = footprintFalloff(u, 0); expect(a).toBeLessThanOrEqual(last + 1e-12); last = a; }
    expect(footprintFalloff(0.7, 0)).toBeGreaterThan(0.1);
    expect(footprintFalloff(0.7, 0)).toBeLessThan(0.9);
  });
  it('a quad covers its base with the core and spreads at least the pad past it; a thin pole still gets a pool', () => {
    for (const b of [0.1, 0.5, 1, 3, 9]) {
      const [w] = footprintQuad({ w: b, d: b });
      expect(w * FOOTPRINT_CORE).toBeGreaterThanOrEqual(Math.max(b, FOOTPRINT_MIN_M) - 1e-9);
      expect(w).toBeGreaterThanOrEqual(Math.max(b, FOOTPRINT_MIN_M) + 2 * FOOTPRINT_PAD - 1e-9);
    }
    expect(footprintQuad({ w: 0.05, d: 0.05 })).toEqual(footprintQuad({ w: FOOTPRINT_MIN_M, d: FOOTPRINT_MIN_M }));
  });
});

describe('the mesh', () => {
  it('is one thin-instanced mesh (one draw), named out of the shadow map, unpickable, its darkness per instance', () => {
    const scene = new Scene(new NullEngine());
    new FreeCamera('c', new Vector3(0, 5, -5), scene);
    expect(mountFootprints(scene, [])).toBeNull();
    const m = mountFootprints(scene, [{ x: 1, z: 2, w: 1, d: 1, dark: 0.6 }, { x: -3, z: 0, w: 0.1, d: 0.1 }])!;
    expect(m.name).toMatch(/^fel_decal_/);   // LightRig NEVER_CAST
    expect(m.thinInstanceCount).toBe(2);
    expect(m.isPickable).toBe(false);
    const mats = m.thinInstanceGetWorldMatrices();
    expect(mats[0].getTranslation().x).toBeCloseTo(1, 6);
    expect(mats[0].getTranslation().z).toBeCloseTo(2, 6);
    expect(mats[0].getTranslation().y).toBeGreaterThan(0.02);   // over the court (0.02) and every flat
    m.dispose();
    expect(scene.materials.some((x) => x.name === 'fel_decal_footprint_m')).toBe(false);
    scene.dispose();
  });
});

describe('where the Venice set leaves its pools', () => {
  it('a Kenney lamp post\'s pool is at its post: VenueProps drops the kit node\'s (−0.35, −0.65), so the post stands on its origin', () => {
    const p = VENUE_PROP_SETS['venice-dunk'].find((q) => q.model === 'lightPostModern' && q.yaw === Math.PI)!;
    const [f] = propSetFootprints([p]);
    expect(f.x).toBeCloseTo(p.at[0], 6);
    expect(f.z).toBeCloseTo(p.at[2], 6);
  });
  it('a Kenney tent\'s shade hangs off its corner origin, turned with it', () => {
    const p = VENUE_PROP_SETS['venice-dunk'].find((q) => q.model === 'tent')!;   // yaw −π/2, scale 2.6: centre (0.5, −0.5) → (−0.5, −0.5) × 2.6
    const [f] = propSetFootprints([p]);
    const k = p.scale ?? 1, c = Math.cos(p.yaw!), s = Math.sin(p.yaw!);
    expect(f.x).toBeCloseTo(p.at[0] + (0.5 * c - 0.5 * s) * k, 6);
    expect(f.z).toBeCloseTo(p.at[2] + (-0.5 * s - 0.5 * c) * k, 6);
  });
  it('every standing kit model on both Venice hoops sets has a pool; the water and the foliage do not', () => {
    for (const key of ['venice-dunk', 'venice-court-meshy']) {
      const set = VENUE_PROP_SETS[key];
      const standing = set.filter((p) => /lightPost|tent|flag|hoopbus|sedan|tree_palm/.test(p.model));
      expect(propSetFootprints(set).length, key).toBe(standing.length);
      expect(set.filter((p) => /pier|sail/.test(p.model)).every((p) => !PROP_FOOTPRINTS[`${p.kit}/${p.model}`])).toBe(true);
    }
  });
  it('a box turned and scaled: footprintOf follows Babylon\'s turn about +Y', () => {
    const f = footprintOf([1, 0, 3, 0], 0.5, [10, 20], Math.PI / 2, 2, 2);   // centre (2, 0) × 2 = (4, 0), turned 90°: (0, −4)
    expect(f.x).toBeCloseTo(10, 6); expect(f.z).toBeCloseTo(16, 6);
    expect(f.w).toBeCloseTo(4, 6); expect(f.d).toBeCloseTo(0, 6);
  });
  it('a palm\'s pool is at its trunk, as wide as its trunk grows', () => {
    const feet = palmFootprints([...VENICE_HERO_PALMS, ...VENICE_ROW_PALMS]);
    expect(feet).toHaveLength(VENICE_HERO_PALMS.length + VENICE_ROW_PALMS.length);
    feet.forEach((f, i) => { const p = [...VENICE_HERO_PALMS, ...VENICE_ROW_PALMS][i]; expect(f.x).toBeCloseTo(p.at[0], 6); expect(f.z).toBeCloseTo(p.at[2], 6); expect(f.w).toBeGreaterThan(0.5); });
  });
  it('the boardwalk row\'s pools run its width, mirrored in x as the glTF loader mirrors the row, in front of its origin', () => {
    const feet = boardwalkRowFootprints();
    expect(feet).toHaveLength(Object.keys(VENICE_ROW_BASES).length);
    const R = VENICE_BOARDWALK_ROW;
    const xs = feet.flatMap((f) => [f.x - f.w / 2, f.x + f.w / 2]);
    expect(Math.min(...xs)).toBeCloseTo(-14, 6); expect(Math.max(...xs)).toBeCloseTo(14, 6);
    const cart = feet[Object.keys(VENICE_ROW_BASES).indexOf('stall_cart')];
    expect(cart.x).toBeCloseTo(-(VENICE_ROW_BASES.stall_cart.box[0] + VENICE_ROW_BASES.stall_cart.box[2]) / 2, 6);   // file +x → world −x
    for (const f of feet) expect(f.z).toBeGreaterThan(R.at[2] + R.depth[0]);
  });
});
