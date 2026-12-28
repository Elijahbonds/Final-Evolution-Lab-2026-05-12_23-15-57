// owner 2026-12-26: the Night Rooftop at night (court.rooftopNight). The off value, that the PLACE went dark and the players' light did not, and
// what the material pass touches on a real scene.
import { describe, expect, it } from 'vitest';
import { Color3, MeshBuilder, NullEngine, PBRMaterial, Scene, TransformNode } from '@babylonjs/core';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { COURT_HOURS } from '../scene/courtHours';
import { onNightRooftop, pickedPlaceLight } from '../scene/placeLight';
import { applyLocation, COURT_LOCATIONS } from './courtLocations';
import { COURT_PAINT, courtPaintFor } from './courtPaint';
import type { NexusWebSpec } from './NexusWebScene';
import { isRooftopSet, mountRooftopNight, NIGHT_SHARE, ROOFTOP_NIGHT, ROOFTOP_NIGHT_HOUR, ROOFTOP_NIGHT_SKY } from './rooftopNight';
import { VENUE_SPECS } from './venueSpecs';

const lum = (h: string): number => { const c = Color3.FromHexString(h).toLinearSpace(); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };

describe('the Night Rooftop at night', () => {
  it('ships beside its knob; off, the place, its light and its floor are what they were', () => {
    expect(FEEL_KNOB_BY_ID.get('court.rooftopNight')?.def).toBe(ROOFTOP_NIGHT); expect(ROOFTOP_NIGHT).toBe(1);   // on since 2026-12-27
    const spec = VENUE_SPECS.basketball_h2h as NexusWebSpec;
    setFeelUser(true); setFeelSession(null); setFeelOverride('court.rooftopNight', 0); setFeelOverride('court.ownFloor', 0);   // both ship 1: the old evening on the old blue is both off
    try {
      expect(applyLocation(spec, 'rooftop').environment).toEqual(COURT_LOCATIONS.rooftop.environment);
      expect(courtPaintFor('rooftop', undefined)).toBeNull(); expect(pickedPlaceLight('dunk')).toBeNull(); expect(onNightRooftop('onevone')).toBe(false);
      setFeelOverride('court.rooftopNight', 1);
      expect(applyLocation(spec, 'rooftop').environment).toEqual({ ...COURT_LOCATIONS.rooftop.environment, ...ROOFTOP_NIGHT_SKY });
      expect(applyLocation(spec, 'canopy').environment).toEqual(COURT_LOCATIONS.canopy.environment);   // the rooftop alone
      expect(courtPaintFor('rooftop')).toBe(COURT_PAINT.rooftop); expect(courtPaintFor('canopy')).toBeNull();
    } finally { resetFeelForTests(); }
  });

  it('the players keep their light: the key, the fill, the exposure and the side they come from are the rooftop hour\'s own', () => {
    const was = COURT_HOURS.rooftop.light, now = ROOFTOP_NIGHT_HOUR.light;
    expect([now.sunIntensity, now.hemiIntensity, now.exposure, now.contrast, now.sunDir]).toEqual([was.sunIntensity, was.hemiIntensity, was.exposure, was.contrast, was.sunDir]);
    expect(lum(now.sun)).toBeGreaterThanOrEqual(lum(was.sun)); expect(lum(now.sky)).toBeGreaterThanOrEqual(lum(was.sky) * 0.95);
    expect(ROOFTOP_NIGHT_HOUR.kicker.intensity).toBeGreaterThanOrEqual(COURT_HOURS.rooftop.kicker.intensity);
    expect(ROOFTOP_NIGHT_HOUR.dusk).toBeNull();
  });

  it('the place goes dark: a sky a fraction of today\'s, the set gives back under a third of the light, the floor more than the set', () => {
    const E = COURT_LOCATIONS.rooftop.environment!;
    expect(lum(ROOFTOP_NIGHT_SKY.skyBottom)).toBeLessThan(lum(E.skyBottom) * 0.35); expect(lum(ROOFTOP_NIGHT_SKY.skyTop)).toBeLessThan(lum(E.skyTop) * 0.35);
    expect(NIGHT_SHARE.set).toBeLessThan(0.34); expect(NIGHT_SHARE.floor).toBeGreaterThan(NIGHT_SHARE.set);
  });

  it('only the rooftop\'s own things are dimmed, once each, late ones too; the hoop, the ball and a body are not; the lamps are three meshes', () => {
    expect(isRooftopSet(['loc_rooftop_slabmesh', 'loc_rooftop'])).toBe(true); expect(isRooftopSet(['fence-low', 'prop_fence_3', 'venue_props_night-rooftop'])).toBe(true);
    expect(isRooftopSet(['rim', 'prop_hoop_0_-11'])).toBe(false); expect(isRooftopSet(['loc_rooftop_lamp_heads', 'loc_rooftop_lamps'])).toBe(false);
    const engine = new NullEngine(), scene = new Scene(engine), root = new TransformNode('nexus_basketball_h2h', scene);
    const put = (name: string, parent: TransformNode): PBRMaterial => { const m = MeshBuilder.CreateBox(name, {}, scene), mat = new PBRMaterial(`${name}_m`, scene); m.parent = parent; m.material = mat; return mat; };
    const hoop = new TransformNode('prop_hoop_0_-0.6', scene); hoop.parent = root;
    const deck = put('venue_surround', root), rim = put('rim', hoop), body = put('body', new TransformNode('hero', scene)), floor = put('venue_ground', root);
    const h = mountRooftopNight(scene, root, { minX: -8, maxX: 8, minZ: -2.2 });
    expect([deck.directIntensity, rim.directIntensity, body.directIntensity, floor.directIntensity]).toEqual([NIGHT_SHARE.set, 1, 1, NIGHT_SHARE.floor]);
    const props = new TransformNode('venue_props_night-rooftop', scene); props.parent = root; const fence = put('fence-low', props);
    h.dim(); h.dim();
    expect(fence.directIntensity).toBe(NIGHT_SHARE.set); expect(deck.directIntensity).toBe(NIGHT_SHARE.set);
    expect(scene.meshes.filter((m) => m.name.startsWith('loc_rooftop_lamp')).length).toBe(3);
    expect(scene.lights.length).toBe(0);   // the lamps are things to see: no light is added
    engine.dispose();
  });
});
