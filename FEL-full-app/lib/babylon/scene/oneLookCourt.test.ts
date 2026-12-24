// lane/one-look-b (docs/ONE-LOOK.md, batch 1): the sunset courts in the one look.
import { afterEach, describe, expect, it } from 'vitest';
import { Color3, MeshBuilder, NullEngine, PBRMaterial, RawTexture, Scene, StandardMaterial } from '@babylonjs/core';
import { COURT_AIR, COURT_MURAL, COURT_SUNSET, courtLand, courtMood, mountOneCourt, oneLookCourt } from './oneLookCourt';
import { FEL_LOOK_FIRST_WAVE, ONE_COURTS, felLookSliceOn } from './lookPolicy';
import { mountSkyDome } from './SkyDome';
import { mountAtmosphere } from './Atmosphere';
import { MOODS } from './moods';
import { ONE_GROUNDS, mountOneSurfaces } from './oneLookSurfaces';

const g = globalThis as { window?: unknown };
const withKnob = (v: number | null, extra = ''): void => { if (v === null) delete g.window; else g.window = { location: { search: `?look.oneLook=${v}${extra}` }, localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }, addEventListener: () => undefined, removeEventListener: () => undefined }; };
const scenes: Scene[] = [];
const newScene = (modeId = 'onevone', tier = 'mobile'): Scene => { const s = new Scene(new NullEngine()); s.metadata = { felModeId: modeId, felTier: tier }; scenes.push(s); return s; };
afterEach(() => { withKnob(null); for (const s of scenes.splice(0)) { const e = s.getEngine(); s.dispose(); e.dispose(); } });

describe('the sunset courts in the one look', () => {
  it('are the three hoops courts and nobody else, and look.oneLook 0 puts them back', () => {
    expect([...ONE_COURTS].sort()).toEqual(['onevone', 'threepoint', 'threevthree']);
    withKnob(2);
    for (const m of ONE_COURTS) expect(oneLookCourt(m), m).toBe(true);
    for (const m of [...FEL_LOOK_FIRST_WAVE, 'tennis', 'golf', null]) expect(oneLookCourt(m), String(m)).toBe(false);
    withKnob(0);
    for (const m of ONE_COURTS) expect(oneLookCourt(m), m).toBe(false);
  });
  it('keep their own sky, grade and bloom: no FEL Look slice reaches them', () => {
    withKnob(2);
    for (const m of ONE_COURTS) expect(felLookSliceOn(1, false, m), m).toBe(false);
    expect(felLookSliceOn(1, false, 'surf')).toBe(true);
    const s = newScene(), dome = MeshBuilder.CreateSphere('nexus_sky', { diameter: 800, segments: 4 }, s), mat = new StandardMaterial('sky', s); dome.material = mat;
    const h = mountSkyDome(s, 'goldenHour', 'mobile');
    expect(h?.keys ?? []).not.toContain('one:outdoor'); expect(mat.pluginManager?.getPlugin('FELOneSky') ?? null).toBeNull();
    s.fogMode = Scene.FOGMODE_EXP2; s.fogDensity = 0.008;
    expect(mountAtmosphere(s, 'goldenHour')).toBeNull(); expect(s.fogDensity).toBe(0.008);
  });
  it('Venice gets a lower sun and the evening air; a picked place keeps its own', () => {
    const M = MOODS.goldenHour, v = courtMood(M, true);
    expect(courtMood(M, false)).toBe(M);
    expect([courtLand('coast', true), courtLand('coast', false)]).toEqual(['coast', undefined]);   // no sand round a rooftop
    expect([v.sky, v.sunDir]).toEqual([COURT_SUNSET.sky, COURT_SUNSET.sunDir]); expect(v.exposure).toBe(M.exposure); expect(v.clearColor).toBe(M.clearColor);
    const slope = (d: readonly number[]): number => -d[1] / Math.hypot(d[0], d[2]);
    expect(slope(v.sunDir)).toBeLessThan(slope(M.sunDir)); expect(slope(v.sunDir)).toBeGreaterThan(0.5);   // lower, but no shadow longer than twice the body
    const s = newScene(), sea = new PBRMaterial('vb_sea_mat', s); sea.albedoColor = Color3.FromHexString('#010B19'); const was = sea.albedoColor;
    s.fogMode = Scene.FOGMODE_EXP2; s.fogDensity = 0.008; s.fogColor = Color3.FromHexString('#2A3C7A');
    expect(mountOneCourt(s, false)).toBeNull(); expect(s.fogDensity).toBe(0.008);
    const h = mountOneCourt(s, true)!;
    expect(s.fogColor.toHexString().toLowerCase()).toBe(COURT_AIR.color); expect(s.fogColor.r).toBeGreaterThan(s.fogColor.b); expect(sea.albedoColor).not.toBe(was);
    h.dispose();
    expect(s.fogDensity).toBe(0.008); expect(s.fogColor.toHexString()).toBe('#2A3C7A'); expect(sea.albedoColor).toBe(was);
  });
  it('a mural keeps its glow at sunset, where a noon board is turned down', () => {
    const s = newScene(), wall = MeshBuilder.CreateBox('court_graffiti_7', { width: 12, height: 3, depth: 0.2 }, s), mat = new PBRMaterial('court_graffiti_7_art1', s); wall.position.y = 1.5; wall.computeWorldMatrix(true);
    mat.emissiveTexture = RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, s); mat.emissiveColor = Color3.White(); wall.material = mat;
    mountOneSurfaces(s, 0, true, undefined, false).dispose(); const h = mountOneSurfaces(s, 0, true, undefined, false); expect(mat.emissiveColor.r).toBe(1); h.dispose();
    const noon = mountOneSurfaces(s, 0, true); expect(mat.emissiveColor.r).toBeLessThan(1); noon.dispose(); expect(mat.emissiveColor.r).toBe(1);
    mat.emissiveColor = Color3.White().scale(0.08); const eve = mountOneCourt(s, true)!; expect(mat.emissiveColor.r).toBe(COURT_MURAL.glow); eve.dispose(); expect(mat.emissiveColor.r).toBe(0.08);   // in the fence's shade
  });
  it('the sand, the walks and the painted court take the grain by name', () => {
    expect(Object.keys(ONE_GROUNDS).sort()).toEqual(['court_street_mat', 'vb_ground_concrete_mat', 'vb_sand_mat']);
    for (const p of Object.values(ONE_GROUNDS)) { expect(p.weight).toBeGreaterThan(0); expect(p.weight).toBeLessThanOrEqual(2); }
  });
});
