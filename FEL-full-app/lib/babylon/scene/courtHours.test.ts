// owner 2026-12-25: each picked hoops court lit by its own hour (court.ownLight). The table, the knob-off identity, and the rule the
// table is held to: a key from the camera's side, strong enough to read by.
import { describe, expect, it } from 'vitest';
import { Color3 } from '@babylonjs/core';
import { COURT_HOURS, COURT_OWN_LIGHT, courtHourFor, hourMood, pickedCourtHour } from './courtHours';
import { COURT_SUNSET, courtMood } from './oneLookCourt';
import { COURT_LOCATION_IDS } from '../nexus/courtLocations';
import { MOODS } from './moods';

const places = Object.keys(COURT_HOURS).sort();

describe('each court lit by its own hour', () => {
  it('every picked place but Venice has an hour, and Venice has none (its sunset is the one look\'s)', () => {
    expect(places).toEqual(COURT_LOCATION_IDS.filter((id) => id !== 'venice').sort());
    expect(courtHourFor('venice', true)).toBeNull();
    for (const id of places) expect(courtHourFor(id, true), id).toBe(COURT_HOURS[id as keyof typeof COURT_HOURS]);
    expect(courtHourFor('nowhere', true)).toBeNull(); expect(courtHourFor(null, true)).toBeNull(); expect(courtHourFor(undefined, true)).toBeNull();
  });

  it('knob off: no place has an hour, and the mood comes back as the same object (exactly as before)', () => {
    for (const id of [...places, 'venice']) expect(courtHourFor(id, false), id).toBeNull();
    const M = MOODS.goldenHour;
    expect(hourMood(M, null)).toBe(M);
    expect(courtMood(M, false, null)).toBe(M);
    expect(pickedCourtHour()).toBeNull();   // no page, no pick: Venice
    expect(courtMood(M, false)).toBe(M);
  });

  it('Venice keeps its sunset whatever the hour passed', () => {
    const M = MOODS.goldenHour, v = courtMood(M, true, COURT_HOURS.rooftop);
    expect([v.sun, v.sunIntensity, v.sunDir, v.sky, v.ground, v.hemiIntensity]).toEqual([COURT_SUNSET.sun, COURT_SUNSET.sunIntensity, COURT_SUNSET.sunDir, COURT_SUNSET.sky, COURT_SUNSET.ground, COURT_SUNSET.hemiIntensity]);
    expect([v.exposure, v.contrast, v.curves]).toEqual([M.exposure, M.contrast, M.curves]);
  });

  it('a place\'s hour is laid over the mood: its light and grade, the mood\'s other fields, and nothing shared with the table', () => {
    const M = MOODS.goldenHour;
    for (const id of places) {
      const H = COURT_HOURS[id as keyof typeof COURT_HOURS], m = courtMood(M, false, H);
      expect(m, id).not.toBe(M);
      for (const k of Object.keys(H.light) as (keyof typeof H.light)[]) expect(m[k], `${id}.${k}`).toEqual(H.light[k]);
      expect([m.bloomScale, m.skyWash, m.shadowDarkness], id).toEqual([M.bloomScale, M.skyWash, M.shadowDarkness]);
      expect(m.sunDir, id).not.toBe(H.light.sunDir); expect(m.curves, id).not.toBe(H.light.curves);
    }
    expect(MOODS.goldenHour.sun).toBe('#ffb36b');   // the mood itself is not written
  });

  it('readability: every key comes down from the golden hour\'s side, and no court has a weaker key, exposure or grade than the golden hour it replaces', () => {
    for (const id of places) {
      const L = COURT_HOURS[id as keyof typeof COURT_HOURS].light;
      expect(L.sunDir[1], id).toBeLessThan(0);   // down
      expect(L.sunDir[2], id).toBeLessThan(0);   // toward −z: onto the faces the game camera sees (it looks down −z at the rim)
      expect(L.sunDir[0], id).toBeLessThan(0);   // and toward −x, the golden hour's side
      const slope = -L.sunDir[1] / Math.hypot(L.sunDir[0], L.sunDir[2]);
      expect(slope, id).toBeGreaterThan(0.5);    // no shadow longer than twice the body (the Venice rule, oneLookCourt.test)
      expect(L.sunIntensity, id).toBeGreaterThanOrEqual(MOODS.goldenHour.sunIntensity); expect(L.sunIntensity, id).toBeLessThanOrEqual(3);   // never a weaker key than the one it replaces
      expect(L.hemiIntensity, id).toBeGreaterThanOrEqual(0.3); expect(L.hemiIntensity, id).toBeLessThanOrEqual(0.85);
      expect(L.exposure, id).toBeGreaterThanOrEqual(MOODS.goldenHour.exposure); expect(L.exposure, id).toBeLessThanOrEqual(1.5);
      expect(L.contrast, id).toBeGreaterThanOrEqual(MOODS.goldenHour.contrast); expect(L.contrast, id).toBeLessThanOrEqual(1.4);
      for (const hex of [L.sun, L.sky, L.ground, L.clearColor]) expect(hex, id).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('the Night Rooftop is a night: a cool key and fill, no sun in its sky, and no dusk colour (its night only deepens); Orbit has no dusk at all', () => {
    const R = COURT_HOURS.rooftop, sun = Color3.FromHexString(R.light.sun), sky = Color3.FromHexString(R.light.sky), gold = Color3.FromHexString(MOODS.goldenHour.sun);
    expect(sun.b).toBeGreaterThan(sun.r); expect(sky.b).toBeGreaterThan(sky.r + 0.1);
    expect(gold.r).toBeGreaterThan(gold.b + 0.3);   // the control: the golden hour's key is what this test would fail
    expect(R.sky.disc).toBe(false); expect(R.sky.glow).toBe(0);
    expect(COURT_HOURS.orbit.dusk).toBeNull();
    expect(R.dusk).not.toBeNull(); expect([R.dusk!.mix, R.dusk!.sun, R.dusk!.sky]).toEqual([0, R.light.sun, R.light.sky]);   // strength only, never a sunset colour
    expect(COURT_HOURS.blossom.dusk).not.toBeNull(); expect(COURT_HOURS.canopy.dusk).not.toBeNull();
  });

  it('a court\'s dusk ends a notch down, never a night: the key and the fill keep most of their strength', () => {
    for (const id of places) {
      const d = COURT_HOURS[id as keyof typeof COURT_HOURS].dusk; if (!d) continue;
      for (const k of [d.sunEnd, d.hemiEnd]) { expect(k, id).toBeGreaterThanOrEqual(0.6); expect(k, id).toBeLessThanOrEqual(1); }
      expect(d.mix, id).toBeGreaterThanOrEqual(0); expect(d.mix, id).toBeLessThan(1);
      expect(d.lampGain, id).toBeGreaterThanOrEqual(1); expect(d.glowGain, id).toBeGreaterThanOrEqual(1);
    }
  });

  it('ships beside its constant', () => { expect([0, 1]).toContain(COURT_OWN_LIGHT); });
});
