import { afterEach, describe, expect, it } from 'vitest';
import { Color3, MeshBuilder, NullEngine, PBRMaterial, Scene, StandardMaterial, Texture, TransformNode } from '@babylonjs/core';
import { ONE_LOOK, ONE_LOOK_MODES, ONE_MOODS, oneLookMood, oneLookOn, oneLookReaches, oneLookToSun } from './oneLook';
import { BAKE_SHOWS, HORIZONS, ONE_PLACES, SKY_PALETTES, cloudPixels, mountOneSky, onePlace, oneSkyDrawn, placePalette } from './oneLookSky';
import { ONE_LATE_S, ONE_SURFACE, ONE_SURFACE_PLUGIN, OneSurfacePlugin, mountOneSurfaces, oneSurfaceAt, oneSurfaceKind, oneSurfaceSkip, stillContactFor, stillContacts, washedBoard, faceIn, hidesSign, trimAt, ONE_TRIM, ONE_LAND, type OneKind } from './oneLookSurfaces';
import { FEL_LOOK_FIRST_WAVE, felLookSliceOn } from './lookPolicy';
import { felGradeForMood } from './felGrade';
import { felBloomForMood } from './felBloom';
import { felHazeForMood } from './felHaze';
import { felHeroCamOn } from './felHeroCam';
import { SKY_LOOKS, mountSkyDome } from './SkyDome';
import { mountAtmosphere } from './Atmosphere';
import { MOODS, type VenueMood } from './moods';
import { addStillContacts, attachContactShadow, contactPoolAlphas, contactPoolBodies } from '../visual/contactShadow';

const g = globalThis as { window?: unknown };
const withKnob = (v: number | null): void => { if (v === null) delete g.window; else g.window = { location: { search: `?look.oneLook=${v}` }, localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }, addEventListener: () => undefined, removeEventListener: () => undefined }; };
afterEach(() => withKnob(null));

const scenes: Scene[] = [];
const newScene = (modeId = 'tennis', tier = 'mobile'): Scene => { const s = new Scene(new NullEngine()); s.metadata = { felModeId: modeId, felTier: tier }; scenes.push(s); return s; };
afterEach(() => { for (const s of scenes.splice(0)) { const e = s.getEngine(); s.dispose(); e.dispose(); } });
const purple = (h: string): boolean => { const c = Color3.FromHexString(h).toHSV(); return c.g > 0.12 && c.b > 0.12 && c.r > 262 && c.r < 335; };

describe('who takes it', () => {
  it('ships on for the proven modes only; at 0 it reaches nobody', () => {
    expect(ONE_LOOK).toBe(1);
    for (const m of ONE_LOOK_MODES) expect(oneLookOn(m)).toBe(true);
    for (const m of ['karate', 'surf', 'dunk', null]) expect(oneLookOn(m)).toBe(false);
    withKnob(0);
    for (const m of [...ONE_LOOK_MODES, 'karate', 'dunk', null]) expect(oneLookOn(m)).toBe(false);
    for (const m of ONE_LOOK_MODES) expect(felLookSliceOn(1, false, m)).toBe(false);
  });
  it('1 is the proven list, 2 is every mode, and the first four are never touched', () => {
    expect([...ONE_LOOK_MODES].sort()).toEqual(['baseball', 'derby', 'football', 'golf', 'onevone', 'soccer', 'sprint', 'tennis', 'threepoint', 'threevthree', 'tiebreak']);
    expect([oneLookReaches(1, false, 'tennis'), oneLookReaches(1, false, 'surf'), oneLookReaches(2, false, 'surf')]).toEqual([true, false, true]);
    for (const m of FEL_LOOK_FIRST_WAVE) for (const v of [0, 1, 2]) expect(oneLookReaches(v, false, m)).toBe(false);
    expect([oneLookReaches(2, true, 'tennis'), oneLookReaches(2, false, null), oneLookReaches(NaN, false, 'tennis')]).toEqual([false, false, false]);
  });
  it('on, the FEL slices reach its modes but the camera slice never does', () => {
    withKnob(1);
    expect([oneLookOn('golf'), oneLookOn('surf')]).toEqual([true, false]);
    expect([felLookSliceOn(1, false, 'golf'), felLookSliceOn(0, false, 'golf'), felLookSliceOn(1, true, 'golf')]).toEqual([true, false, false]);
    expect([felHeroCamOn('golf'), felHeroCamOn('dunk')]).toEqual([false, true]);
  });
});

describe('the moods', () => {
  it('a mood keeps the FEL Look numbers where it has them, and only a one-look mode reads the new ones', () => {
    for (const m of ['goldenHour', 'nightGame'] as VenueMood[]) { expect(ONE_MOODS[m]).toBeUndefined(); expect(oneLookMood(m, MOODS[m])).toBe(MOODS[m]); }
    for (const m of Object.keys(ONE_MOODS) as VenueMood[]) {
      expect([felGradeForMood(m), felHazeForMood(m)]).toEqual([null, null]);
      expect(felGradeForMood(m, true)).toBe(ONE_MOODS[m]!.grade); expect(felHazeForMood(m, true)).toBe(ONE_MOODS[m]!.haze); expect(felBloomForMood(m, true)).toBe(ONE_MOODS[m]!.bloom);
      expect(MOODS[m].sun).not.toBe(oneLookMood(m, MOODS[m]).sun);
    }
    expect(Object.keys({ ...ONE_MOODS, goldenHour: 1, nightGame: 1 }).sort()).toEqual(Object.keys(MOODS).sort());
  });
  it('the key is stronger than the fill and leans, the grade is warm over cool, and nothing is purple', () => {
    for (const [m, o] of Object.entries(ONE_MOODS)) {
      const L = oneLookMood(m as VenueMood, MOODS[m as VenueMood]);
      expect(L.sunIntensity, m).toBeGreaterThan(L.hemiIntensity * 1.9);
      expect(Math.hypot(L.sunDir[0], L.sunDir[2]), m).toBeGreaterThan(0.4);
      expect(o.grade.highlightsHue, m).toBeLessThan(60); expect(o.grade.shadowsHue, m).toBeGreaterThan(190); expect(o.grade.shadowsHue, m).toBeLessThan(230);
      for (const h of [L.sun, L.sky, L.ground, L.clearColor, o.kicker.color, o.haze.color]) expect(purple(h), `${m} ${h}`).toBe(false);
      const s = oneLookToSun(m as VenueMood); expect(Math.hypot(s.x, s.y, s.z)).toBeCloseTo(1); expect(s.y).toBeGreaterThan(0.3);
    }
  });
});

describe('the sky belongs to the place', () => {
  it('every shipped photograph says what it shows, and only an outdoor place draws its own', () => {
    expect(Object.keys(BAKE_SHOWS).sort()).toEqual(Object.keys(SKY_LOOKS).sort());
    expect(BAKE_SHOWS.stadium).toBe('indoor');
    expect([onePlace('tennis'), onePlace('volleyball', 'gym').kind, onePlace('volleyball', 'night-beach').kind, onePlace('nobody').kind]).toEqual([ONE_PLACES.tennis, 'indoor', 'outdoor', 'outdoor']);
    expect([oneSkyDrawn(onePlace('golf')), oneSkyDrawn(onePlace('volleyball', 'gym')), oneSkyDrawn(onePlace('bigair'))]).toEqual([true, false, false]);
  });
  it('has a palette an hour and a horizon a place, none purple', () => {
    expect(Object.keys(SKY_PALETTES).sort()).toEqual(Object.keys(MOODS).sort());
    for (const p of Object.values(SKY_PALETTES)) for (const h of Object.values(p)) if (typeof h === 'string') expect(purple(h), h).toBe(false);
    for (const p of Object.values(ONE_PLACES)) expect(HORIZONS[p.horizon]).toBeTruthy();
    expect([placePalette('daylight', 'desert').ground === SKY_PALETTES.daylight.ground, placePalette('daylight', 'park'), placePalette('nightGame', 'desert')]).toEqual([false, SKY_PALETTES.daylight, SKY_PALETTES.nightGame]);
  });
  it('the cloud tile wraps and is not flat', () => {
    const n = 64, d = cloudPixels(n), at = (x: number, y: number, c: number) => d[(y * n + x) * 4 + c];
    for (let c = 0; c < 4; c++) {
      let lo = 255, hi = 0, seam = 0, inner = 0;
      for (let y = 0; y < n; y++) { seam += Math.abs(at(0, y, c) - at(n - 1, y, c)); inner += Math.abs(at(32, y, c) - at(31, y, c)); for (let x = 0; x < n; x++) { lo = Math.min(lo, at(x, y, c)); hi = Math.max(hi, at(x, y, c)); } }
      expect(hi - lo).toBeGreaterThan(60); expect(seam).toBeLessThan(inner * 3 + n * 6);
    }
  });
  const dome = (s: Scene): StandardMaterial => { const m = MeshBuilder.CreateSphere('nexus_sky', { diameter: 800, segments: 4 }, s), mat = new StandardMaterial('sky', s); m.material = mat; return mat; };
  it('goes on the dome that is there, adds no mesh, and is not mounted with the knob off', () => {
    withKnob(0);
    const off = newScene('tennis', 'desktop'), m0 = dome(off);
    mountSkyDome(off, 'daylight', 'desktop'); expect(m0.pluginManager?.getPlugin('FELOneSky') ?? null).toBeNull();
    withKnob(1);
    const s = newScene('tennis', 'mobile'), mat = dome(s), n = s.meshes.length, h = mountSkyDome(s, 'daylight', 'mobile')!;
    expect(h.keys).toEqual(['one:outdoor']); expect(mat.pluginManager!.getPlugin('FELOneSky')).toBeTruthy(); expect(s.meshes.length).toBe(n);
    h.dispose();
    expect(mountOneSky(newScene(), 'daylight', 'mobile', onePlace('tennis'), { x: 0, y: 1, z: 0 })).toBeNull();
  });
  it('the air is the hour\'s own even in a venue with a fog of its own, and the venue\'s comes back', () => {
    withKnob(0);
    const s = newScene(); dome(s); s.fogMode = Scene.FOGMODE_EXP2; s.fogDensity = 0.02;
    expect(mountAtmosphere(s, 'daylight')).toBeNull(); expect(s.fogDensity).toBe(0.02);
    withKnob(1);
    const h = mountAtmosphere(s, 'daylight')!; expect(s.fogDensity).toBe(ONE_MOODS.daylight!.haze.density);
    h.dispose(); expect(s.fogDensity).toBe(0.02);
  });
});

describe('the surface rule', () => {
  const kind = (mesh: string, rgb: [number, number, number] = [0.5, 0.5, 0.5], flat = false, material = ''): OneKind => oneSurfaceKind({ mesh, material, rgb, flat });
  it('names a surface from its name, then its colour and how it lies', () => {
    expect([kind('fairway_3'), kind('bunker_1'), kind('palm_t_1'), kind('hedge_2'), kind('bench_seat'), kind('goal_post'), kind('wall_north')]).toEqual(['turf', 'sand', 'bark', 'leaf', 'wood', 'metal', 'plaster']);
    expect(kind('venue_ground', [0.2, 0.5, 0.25], true)).toBe('turf');
    expect(kind('venue_ground', [0.17, 0.42, 0.7], true)).toBe('concrete');
    expect([kind('x1', [0.2, 0.6, 0.2], true), kind('x1', [0.2, 0.6, 0.2]), kind('x1', [0.8, 0.65, 0.4], true), kind('x1'), kind('x1', undefined, true)]).toEqual(['turf', 'leaf', 'sand', 'plaster', 'concrete']);
  });
  it('every kind wraps, keeps the colour it is laid on (its mean is neutral) and stays gentle on a court', () => {
    for (const k of ['turf', 'court', 'sand', 'snow', 'plaster', 'tartan'] as const) {
      expect(oneSurfaceAt(k, 0, 0.3)).toBeCloseTo(oneSurfaceAt(k, 1, 0.3), 5); expect(oneSurfaceAt(k, 0.3, 0)).toBeCloseTo(oneSurfaceAt(k, 0.3, 1), 5);
      let lo = 1, hi = 0; for (let i = 0; i < 400; i++) { const v = oneSurfaceAt(k, (i * 0.137) % 1, (i * 0.311) % 1); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      expect(lo).toBeGreaterThanOrEqual(0); expect(hi).toBeLessThanOrEqual(1); expect(hi - lo, k).toBeGreaterThan(0.2);
    }
    expect(ONE_SURFACE.court.grain + ONE_SURFACE.court.drift).toBeLessThan(0.25);   // the ball and the lines are read against it
  });
  const box = (s: Scene, name: string, size: [number, number, number], y = size[1] / 2): { mesh: ReturnType<typeof MeshBuilder.CreateBox>; mat: PBRMaterial } => {
    const mesh = MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, s), mat = new PBRMaterial(`${name}_m`, s);
    mat.albedoColor = new Color3(0.3, 0.3, 0.32); mesh.material = mat; mesh.position.y = y; mesh.computeWorldMatrix(true); return { mesh, mat };
  };
  it('dresses what is large and plain, once a material, and leaves the ball, the lines, the lamps and the see-through', () => {
    const s = newScene(), wall = box(s, 'wall_a', [10, 4, 0.2]), tiny = box(s, 'peg', [0.1, 0.1, 0.1]), ball = box(s, 'ball', [3, 3, 3]), line = box(s, 'court_line_1', [9, 0.01, 0.1]);
    const glass = box(s, 'pane', [4, 4, 0.1]); glass.mat.alpha = 0.4;
    const lit = box(s, 'marquee', [4, 2, 0.2]); lit.mat.emissiveColor = new Color3(0.9, 0.9, 0.9);
    const rough = box(s, 'cliff', [6, 6, 6]); rough.mat.bumpTexture = new Texture(null, s);
    const second = MeshBuilder.CreateBox('wall_b', { size: 5 }, s); second.material = wall.mat; second.position.y = 2.5;
    const n = s.meshes.length, mats = s.materials.length, h = mountOneSurfaces(s);
    expect([...h.dressed]).toEqual([['wall_a_m', 'plaster']]);
    expect(s.meshes.filter((m) => !/contact/.test(m.name)).length).toBe(n); expect(s.materials.filter((m) => !/contact/.test(m.name)).length).toBe(mats);
    for (const o of [tiny, ball, line, glass, lit, rough]) expect(o.mat.pluginManager?.getPlugin(ONE_SURFACE_PLUGIN) ?? null).toBeNull();
    expect([oneSurfaceSkip(ball.mesh), oneSurfaceSkip(glass.mesh), oneSurfaceSkip(lit.mesh), oneSurfaceSkip(rough.mesh)]).toEqual(['name', 'see-through', 'lit from inside', 'has relief']);
    const p = wall.mat.pluginManager!.getPlugin(ONE_SURFACE_PLUGIN) as OneSurfacePlugin;
    expect([p.isEnabled, p.weight, p.foot[2] > 0]).toEqual([true, 1, true]);
    box(s, 'wall_late', [8, 3, 0.2]); expect(h.sweep()).toBe(1); expect(h.sweep()).toBe(0);
    h.dispose(); expect(p.isEnabled).toBe(false); expect(ONE_LATE_S).toBeGreaterThan(5);
  });
  it('a painted field is turf by its ground detail, and a green hill is grass', () => {
    const w: [number, number, number] = [1, 1, 1];
    expect(oneSurfaceKind({ mesh: 'venue_ground', material: 'venue_ground_mat', rgb: w, flat: true, detail: 'fel_ground_detail_grass_i' })).toBe('turf');
    expect(oneSurfaceKind({ mesh: 'venue_ground', material: 'm', rgb: w, flat: true, detail: 'fel_ground_detail_concrete_i' })).toBe('concrete');
    expect(oneSurfaceKind({ mesh: 'hill_far', material: 'm', rgb: [0.2, 0.5, 0.2], flat: false })).toBe('turf');
  });
  it('a sign shows its picture, not the white painted over it, and a glow mask keeps its colour', () => {
    const s = newScene(), sign = (name: string, e: Color3, mask = false): StandardMaterial => {
      const m = new StandardMaterial(name, s); m.disableLighting = true; m.emissiveColor = e; m.emissiveTexture = new Texture(null, s); if (mask) m.opacityTexture = new Texture(null, s);
      const p = MeshBuilder.CreatePlane(name, { size: 2 }, s); p.material = m; return m;
    };
    const board = sign('board', Color3.White().scale(0.9)), tint = sign('tinted', new Color3(1, 0.2, 0.1)), mask = sign('mask', Color3.White(), true);
    expect([washedBoard(board), washedBoard(tint), washedBoard(mask)]).toEqual([true, false, false]);
    const h = mountOneSurfaces(s);
    expect([board.emissiveColor.r, +board.emissiveTexture!.level.toFixed(2), tint.emissiveColor.r, mask.emissiveColor.r]).toEqual([0, 0.9, 1, 1]);
    h.dispose(); expect([board.emissiveColor.r, board.emissiveTexture!.level]).toEqual([0.9, 1]);
  });
  it('a venue wall that looks outward is turned to the field, once, and turned back', () => {
    const s = newScene(), wall = MeshBuilder.CreatePlane('wall_south', { width: 20, height: 7 }, s); wall.position.set(0, 3.5, 20); wall.rotation.y = Math.PI;
    const m = new PBRMaterial('wall_mat_south', s); wall.material = m; const nz = (): number => wall.getVerticesData('normal')![2], was = nz();
    const h = mountOneSurfaces(s); expect(nz()).toBe(-was); expect(faceIn(wall)).toBe(false);
    h.dispose(); expect(nz()).toBe(was);
  });
  it('a tree in front of a sign is in its way; one behind it, past its side or far down the field is not', () => {
    const p = { x: 0, z: 50 }, at = (x: number, z: number) => hidesSign(p, 0, -1, 5, { x, z });
    expect([at(1, 40), at(-7, 30), at(1, 55), at(12, 40), at(0, 10)]).toEqual([true, true, false, false, false]);
  });
  it("a mode's glowing plain parts get a finished paint, the same mesh, and give it back", () => {
    const s = newScene(), mat = new PBRMaterial('gp_ring_mat', s); mat.albedoColor = new Color3(0.3, 0.6, 1); box(s, 'gp_ring_1', [3, 3, 0.2]).mesh.material = mat;
    const n = s.meshes.length, h = mountOneSurfaces(s);
    expect(mat.albedoTexture?.name).toBe('fel_one_trim_band'); expect(mat.emissiveTexture).toBe(mat.albedoTexture); expect(s.meshes.length).toBe(n);
    h.dispose(); expect(mat.albedoTexture).toBeNull(); expect(mat.albedoColor.b).toBe(1);
    for (const t of Object.values(ONE_TRIM)) expect(new Set(Array.from({ length: 200 }, (_, i) => trimAt(t.paint, (i % 20) / 20, Math.floor(i / 20) / 10).join())).size, t.paint).toBeGreaterThan(1);
  });
  it('the land round a park court is grass; what a round builds after the first look-over is dressed too', () => {
    const s = newScene(), land = box(s, 'venue_surround', [80, 0.1, 80]).mat;
    const was = land.albedoColor, h = mountOneSurfaces(s, 0, true, 'park');
    expect(h.dressed.get('venue_surround_m')).toBe('turf'); expect(land.albedoColor).not.toBe(was);
    const late = box(s, 'green_2', [8, 0.1, 8]).mesh;
    expect(h.sweep([late])).toBe(1);
    h.dispose(); expect(land.albedoColor).toBe(was); expect(ONE_LAND.town).toBeUndefined();
  });
  it('a dressed material can be cloned and the copy keeps its surface', () => {
    const s = newScene(), wall = box(s, 'wall_a', [10, 4, 0.2]); mountOneSurfaces(s);
    const c = wall.mat.clone('copy')!, p = c.pluginManager!.getPlugin(ONE_SURFACE_PLUGIN) as OneSurfacePlugin;
    expect([p.kind, p.isEnabled, !!p.texture]).toEqual(['plaster', true, true]);
  });
});

describe('things stand on the ground on a phone', () => {
  it('a prop on the ground gets a blob a little wider than itself; a wall, a sign in the air and a flat thing get none', () => {
    expect(stillContactFor(1, 2, 0, 0.5, 0.5, 0.25, 0)).toEqual({ x: 1, y: 0, z: 2, w: 1.75, l: 1, strength: expect.any(Number) });
    expect([stillContactFor(0, 0, 0, 10, 2, 0.1, 0), stillContactFor(0, 0, 3, 0.5, 0.5, 0.5, 0), stillContactFor(0, 0, 0, 1, 0.02, 1, 0)]).toEqual([null, null, null]);
  });
  it('the blobs join the bodies\' one pool, are written once, and never appear on desktop', () => {
    const s = newScene(), body = new TransformNode('b', s); attachContactShadow(s, body);
    const m = MeshBuilder.CreateBox('crate_1', { size: 1 }, s); m.position.set(4, 0.5, 0); m.computeWorldMatrix(true);
    const list = stillContacts(m, 0); expect(list.length).toBe(1); expect(list[0].x).toBeCloseTo(4);
    const n = s.meshes.length; expect(addStillContacts(s, new TransformNode('at', s), list)).toBe(1); expect(s.meshes.length).toBe(n);
    expect(contactPoolBodies(s)).toBe(2); s.onBeforeRenderObservable.notifyObservers(s); expect(contactPoolAlphas(s)[1]).toBeCloseTo(0.5);
    expect(addStillContacts(newScene('tennis', 'desktop'), new TransformNode('at', s), list)).toBe(0);
  });
});
