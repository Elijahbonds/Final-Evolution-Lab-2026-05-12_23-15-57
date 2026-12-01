// DEPTH PASS phase 6 (lane depth-sets, 2026-11-25): the other courts stand somewhere — the ground disc's colour, the kerb's bars,
// the worn paint, and the off value (venue.locationGroundV1 = 0 builds exactly what it did).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Color3, FreeCamera, MeshBuilder, NullEngine, PBRMaterial, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { COURT_LOCATIONS, discTint, dressLocationGround, GROUND_DISC, GROUND_HEX, KERB, kerbBars, LOCATION_GROUND, LOCATION_GROUND_V1 } from './courtLocations';
import { SURROUND_KIND } from '../visual/venuePropSets';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const SRC = readFileSync('lib/babylon/nexus/courtLocations.ts', 'utf8');

describe('venue.locationGroundV1', () => {
  it('off is today: the knob default is the shipped constant and every location calls the dressing only behind it', () => {
    expect(FEEL_KNOB_BY_ID.get('venue.locationGroundV1')?.def).toBe(LOCATION_GROUND_V1);
    expect(SRC.match(/if \(locationGroundOn\(\)\) dressLocationGround\(/g)).toHaveLength(3);
    expect(SRC.match(/dressLocationGround\(scene, root, '(\w+)'/g)?.map((m) => m.split("'")[1]).sort()).toEqual(['blossom', 'canopy', 'rooftop']);
  });
  it('Venice and Orbit take none of it; only the two open-air courts get the disc', () => {
    expect(LOCATION_GROUND.venice).toBeUndefined();
    expect(LOCATION_GROUND.orbit).toBeUndefined();
    expect(Object.entries(LOCATION_GROUND).filter(([, v]) => v?.disc).map(([k]) => k).sort()).toEqual(['blossom', 'canopy']);
  });
  it('no new palette: the ground is the court surround colour every other court already stands on', () => {
    expect(GROUND_HEX).toBe(SURROUND_KIND.court.color);
  });
});

describe('the ground disc', () => {
  it('is the ground colour in the middle, the location fog at the rim, and eases between', () => {
    const g = Color3.FromHexString(GROUND_HEX), f = Color3.FromHexString(COURT_LOCATIONS.blossom.environment!.fogColor);
    expect(discTint(0, g, f).equals(g)).toBe(true);
    expect(discTint(GROUND_DISC.fadeFrom, g, f).equals(g)).toBe(true);
    const rim = discTint(1, g, f);
    expect(rim.r).toBeCloseTo(f.r, 6); expect(rim.g).toBeCloseTo(f.g, 6); expect(rim.b).toBeCloseTo(f.b, 6);
    const mid = discTint(0.65, g, f);
    expect(mid.r).toBeGreaterThan(Math.min(g.r, f.r)); expect(mid.r).toBeLessThan(Math.max(g.r, f.r));
  });
  it('stays inside the 200 m sky sphere', () => { expect(GROUND_DISC.radiusM).toBeLessThan(200); });
});

describe('the kerb', () => {
  it('four bars that frame the court exactly, corners filled, outside the painted court', () => {
    const bars = kerbBars(-8, 8, -1.9, 17.1);
    expect(bars).toHaveLength(4);
    const minX = Math.min(...bars.map((b) => b.x - b.w / 2)), maxX = Math.max(...bars.map((b) => b.x + b.w / 2));
    const minZ = Math.min(...bars.map((b) => b.z - b.d / 2)), maxZ = Math.max(...bars.map((b) => b.z + b.d / 2));
    expect(minX).toBeCloseTo(-8 - KERB.widthM, 6); expect(maxX).toBeCloseTo(8 + KERB.widthM, 6);
    expect(minZ).toBeCloseTo(-1.9 - KERB.widthM, 6); expect(maxZ).toBeCloseTo(17.1 + KERB.widthM, 6);
    for (const b of bars) {   // never over the court
      const e = 1e-9, inside = b.x - b.w / 2 < 8 - e && b.x + b.w / 2 > -8 + e && b.z - b.d / 2 < 17.1 - e && b.z + b.d / 2 > -1.9 + e;
      expect(inside).toBe(false);
    }
  });
});

describe('the dressing on a built court (headless)', () => {
  it('mounts its pieces under the venue root, nothing pickable, and goes with the root', () => {
    const scene = new Scene(new NullEngine());
    new FreeCamera('c', new Vector3(0, 5, -5), scene);
    const root = new TransformNode('venue', scene);
    const ground = MeshBuilder.CreateGround('venue_ground', { width: 16, height: 19 }, scene);
    ground.position.set(0, 0, 7.6); ground.parent = root; ground.material = new PBRMaterial('g', scene);
    const hoop = new TransformNode('prop_hoop_0_-1.32', scene); hoop.parent = root; hoop.position.set(0, 0, -1.32);
    const h = dressLocationGround(scene, root, 'blossom', [[11, -3, 1]])!;
    expect(h).not.toBeNull();
    const names = h.getChildMeshes().map((m) => m.name);
    expect(names).toContain('loc_blossom_kerb');
    expect(names).toContain('loc_blossom_ground_disc');
    expect(names).toContain('fel_decal_footprint');
    expect(h.getChildMeshes().every((m) => !m.isPickable)).toBe(true);
    expect(dressLocationGround(scene, root, 'orbit')).toBeNull();
    root.dispose();
    expect(scene.meshes.filter((m) => /^loc_|^fel_decal_/.test(m.name))).toHaveLength(0);
    scene.dispose();
  });
});
