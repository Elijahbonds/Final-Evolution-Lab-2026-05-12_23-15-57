/** lane/rich-city: the rich city's plan and light, that it replaces and never adds a solid, and that at 0 nothing of it is there. */
import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { FreeCamera, Mesh, NullEngine, Scene, StandardMaterial, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { ART_RICH_CITY, RICH_HOURS, mountRichCityLater, richCityOn, richLightAt } from './richCity';
import { BEDS, RICH_RECT, SHADE_TOP, inBed, naturePlan, palmSpots, paintCityShade, shadeBuildings, streetPlan } from './richCityPlan';
import { mountRichCity, withoutFlat } from './richCityView';
import { squareFurniture, cityPieces } from './cityBlocks';
import { mapStoneGeo } from './richCityStone';
import { FOUNTAIN, GATE_ARCHES, MAP_STONE, SQUARE } from './cityLayout';
import { farGeometry, mountCityView } from './cityView';
import { CROSSROADS_DRESS, dressSpecsOn } from './cityDressSpecs';

// the view paints DynamicTextures, which reach for OffscreenCanvas — a no-op 2D surface lets it build under node.
if (typeof (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas === 'undefined') {
  const ctx2d = new Proxy({}, {
    get: (_t, k) => (k === 'measureText' ? () => ({ width: 0 })
      : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: () => undefined })
      : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : () => undefined),
    set: () => true,
  });
  (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class {
    width: number; height: number;
    constructor(w: number, h: number) { this.width = w; this.height = h; }
    getContext(): unknown { return ctx2d; }
  };
}

const set = (o: Record<string, number>): void => { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, v); };
afterEach(() => resetFeelForTests());

describe('the switch', () => {
  it('ships 1 (the owner, 2026-12-31), and at 0 nothing is fetched and the dressing keeps Crossroads Court', () => {
    expect(ART_RICH_CITY).toBe(1); expect(richCityOn()).toBe(true); set({ 'art.richCity': 0 }); expect(richCityOn()).toBe(false);
    const e = new NullEngine(), s = new Scene(e), n = s.meshes.length;
    expect(mountRichCityLater(s, new TransformNode('r', s), {} as never)).toBeNull(); expect(s.meshes.length).toBe(n); s.dispose(); e.dispose();
    set({ 'city.dressAll': 1, 'city.dressCrossroads': 1 }); expect(dressSpecsOn()).toContain(CROSSROADS_DRESS);
    set({ 'art.richCity': 1 }); expect(dressSpecsOn()).not.toContain(CROSSROADS_DRESS); expect(dressSpecsOn().length).toBeGreaterThan(5);
  });
  it('the mode holds only the door: the drawing code is fetched, never in the page itself', () => {
    const mode = fs.readFileSync('lib/babylon/modes/CityMode.ts', 'utf8');
    expect(mode.match(/mountRichCityLater\(/g)).toHaveLength(1); expect(mode).not.toMatch(/richCity(View|Shade|Plan|Stone)'/); expect(mode).toMatch(/rich\?\.dispose\(\);/);
    expect(fs.readFileSync('lib/adventure/city/richCity.ts', 'utf8')).not.toMatch(/^import .*richCity(View|Shade|Plan|Stone)'/m);
    // no solid is made here, and no other place's rule about solids reads this
    for (const f of ['richCity', 'richCityPlan', 'richCityShade', 'richCityStone', 'richCityView']) expect(fs.readFileSync(`lib/adventure/city/${f}.ts`, 'utf8')).not.toMatch(/from '\.\/cityWorld'|checkCollisions|index\.add\(/);
  });
});

describe('the light by the hour', () => {
  it('day is blue, evening pink, night dark with the lamps up; it closes on itself and never jumps', () => {
    const rgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), [day, eve, night] = [13, 18.6, 23].map(richLightAt);
    const [dr, , db] = rgb(day.low), [er, , eb] = rgb(eve.low); expect(db).toBeGreaterThan(dr); expect(er).toBeGreaterThan(eb);
    expect(day.lamps).toBe(0); expect(night.lamps).toBe(1); expect(night.sunI).toBeLessThan(day.sunI / 3); expect(richLightAt(24)).toMatchObject({ sunI: richLightAt(0).sunI, haze: richLightAt(0).haze });
    for (let h = 0; h < 24; h += 0.05) { const a = richLightAt(h), b = richLightAt(h + 0.05); expect(Math.abs(a.sunI - b.sunI)).toBeLessThan(0.2); expect(Math.abs(rgb(a.low)[0] - rgb(b.low)[0])).toBeLessThan(10); }
    for (let i = 1; i < RICH_HOURS.length; i++) expect(RICH_HOURS[i].h).toBeGreaterThan(RICH_HOURS[i - 1].h);
  });
});

describe('the plan', () => {
  it('every lamp stands exactly on a solid post of today, one for one', () => {
    const lamps = streetPlan().filter((p) => p.kind === 'lamp').map((p) => `${p.x},${p.z}`).sort();
    const today = cityPieces().filter((p) => p.k >= 10 && p.k <= 13 && p.r >= 5 && p.r <= 9).flatMap((p) => p.props.filter((q) => q.kind === 'lamp').map((q) => `${q.x},${q.z}`)).sort();
    expect(lamps).toEqual(today); expect(lamps.length).toBe(160);
  });
  it('trees, beds and benches leave the ways free: from the arrival to the fountain, the stone and each gate, and east and west', () => {
    const plants = naturePlan().filter((p) => p.kind !== 'grass' && p.kind !== 'flowers'), things = [...plants, ...streetPlan().filter((p) => p.kind !== 'lamp')];
    const ways: Array<[number, number, number, number]> = [[SQUARE.x, 52, SQUARE.x, 16], [SQUARE.x - 58, FOUNTAIN.z, FOUNTAIN.x - 8, FOUNTAIN.z], [FOUNTAIN.x + 8, FOUNTAIN.z, SQUARE.x + 58, FOUNTAIN.z], ...GATE_ARCHES.map((g) => [FOUNTAIN.x, FOUNTAIN.z, g.x, g.z] as [number, number, number, number])];
    for (const [x0, z0, x1, z1] of ways) for (let t = 0; t <= 1; t += 0.02) { const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; for (const p of things) expect(Math.hypot(p.x - x, p.z - z), `${p.kind} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBeGreaterThan(1.9); expect(inBed(x, z)).toBe(false); }
    for (const p of things) expect(Math.hypot(p.x - MAP_STONE.x, p.z - MAP_STONE.z)).toBeGreaterThan(5);
    expect(palmSpots().length).toBe(24); expect(BEDS.length).toBe(4);
    for (const p of plants) if (!/palm/.test(p.kind)) expect(inBed(p.x, p.z, 0.3)).toBe(true);
  });
  it('the shade falls away from the sun, the arrival stands in the sun, and a wall darkens its foot', () => {
    const sun = [-0.778, 0.529, 0.339] as const, px = paintCityShade(sun, shadeBuildings(), naturePlan()), at = (x: number, z: number, c = 0): number => px.data[((Math.floor(z) - RICH_RECT.minZ) * px.w + Math.floor(x) - RICH_RECT.minX) * 4 + c];
    expect([px.w, px.h]).toEqual([256, 320]); expect(at(608, 52)).toBeGreaterThan(200); expect(at(608, 30)).toBeGreaterThan(200);
    const b = shadeBuildings().find((q) => q.minX > 485 && q.minX < 500 && q.minZ > 0 && q.minZ < 20)!; expect(at(b.maxX + 2, (b.minZ + b.maxZ) / 2)).toBeLessThan(30); expect(at(b.maxX + 1, (b.minZ + b.maxZ) / 2, 1)).toBeLessThan(200);
    expect(SHADE_TOP).toBeLessThanOrEqual(18);
  });
});

describe('the map stone', () => {
  it('is dressed inside a hand of its solid, no higher than feet can stand on, near and far the same size', () => {
    for (const near of [true, false]) {
      const g = mapStoneGeo(near), ax = (k: number): number[] => Array.from(g.positions).filter((_, i) => i % 3 === k);
      expect(Math.max(...ax(0).map(Math.abs))).toBeLessThanOrEqual(1.4 + 0.13); expect(Math.max(...ax(2).map(Math.abs))).toBeLessThanOrEqual(0.9 + 0.13); expect(Math.max(...ax(1))).toBeLessThan(1.02); expect(Math.min(...ax(1))).toBeGreaterThanOrEqual(0);
      expect(g.positions.length / 3).toBeLessThan(2600); for (const u of g.uvs) { expect(u).toBeGreaterThanOrEqual(0); expect(u).toBeLessThanOrEqual(1); }
    }
    expect(squareFurniture().find((b) => b.id === 'xr.mapstone')).toMatchObject({ minX: 606.6, maxX: 609.4, minZ: 39.1, maxZ: 40.9, h: 1 });   // the solid is as it was
  });
});

describe('it replaces', () => {
  it('the flat patches and the fountain go from the far mesh, every wall stays', () => {
    const g = farGeometry(), left = withoutFlat(g.pos, g.idx), gone = (g.idx.length - left.length) / 3;
    expect(gone).toBeGreaterThan(60); expect(gone).toBeLessThan(400);
    const seen = new Set<string>(); for (let i = 0; i < left.length; i += 3) seen.add(left.slice(i, i + 3).join());
    let walls = 0; for (let i = 0; i < g.idx.length; i += 3) { const v = g.idx.slice(i, i + 3), ys = v.map((k) => g.pos[k * 3 + 1]); if (Math.max(...ys) > 0.75) { walls++; expect(seen.has(v.join())).toBe(true); } }
    expect(walls).toBeGreaterThan(1000);
  });
  it('mounted, it adds one mesh and rests the backdrop\'s dome, the ground is flat where it was, and it takes it all away again', () => {
    const e = new NullEngine(), s = new Scene(e), v = mountCityView(s, null, { tier: 'mobile', streamOn: true }), dome = new Mesh('bk_dome', s); dome.material = new StandardMaterial('bk_dome_m', s); v.stream(608, 52);
    const cam = new FreeCamera('c', new Vector3(608, 3, 60), s); s.activeCamera = cam; cam.computeWorldMatrix(true); const names = s.meshes.map((m) => m.name).sort(), mats = s.materials.length, tex = s.textures.length;
    const r = mountRichCity(s, v.root, { tier: 'mobile', lights: null, view: v, hour: () => 13, sky: () => null, at: () => ({ x: 608, y: 0, z: 52 }) });
    const more = s.meshes.map((m) => m.name).filter((n) => !names.includes(n)); expect(more).toEqual(['venue_props_city_rich_ground']); expect(dome.isEnabled()).toBe(false);
    const g = s.getMeshByName('venue_props_city_rich_ground')!; expect(g.alwaysSelectAsActiveMesh).toBe(true); expect(g.isPickable).toBe(false); expect(r.stats().tris).toBeGreaterThan(20000); expect(r.stats().tris).toBeLessThan(140000);
    const bytes = s.textures.slice(tex).filter((t) => t.getClassName() === 'RawTexture').reduce((a, t) => { const z = t.getSize(); return a + z.width * z.height * 4 * 1.33; }, 0); expect(bytes / 1048576).toBeLessThan(2.8);   // under the backdrop picture it lets go of (2.8 MB)
    r.dispose(); expect(s.meshes.map((m) => m.name).sort()).toEqual(names); expect(s.materials.length).toBe(mats); expect(s.textures.filter((t) => t !== s.environmentBRDFTexture).length).toBe(tex); v.dispose(); s.dispose(); e.dispose();
  });
  it('the view leaves the named lamps out and puts them back; the walls take another material and give it back', () => {
    const e = new NullEngine(), s = new Scene(e), v = mountCityView(s, null, { tier: 'mobile', streamOn: true });
    v.stream(608, 52); const all = v.stats().lamps; expect(all).toBeGreaterThan(30);
    v.dropLamps((p) => p.r === 8); v.stream(608, 52); expect(v.stats().lamps).toBeLessThan(all); v.dropLamps(null); v.stream(608, 52); expect(v.stats().lamps).toBe(all);
    const f = (): string => s.getMeshByName('city_facades')!.material!.name, m = new StandardMaterial('mine', s); expect(f()).toBe('city_facade_mat');
    v.skinWalls(m); expect(f()).toBe('mine'); expect(m.diffuseTexture).toBeTruthy(); v.skinWalls(null); expect(f()).toBe('city_facade_mat');
    expect(s.getMeshByName('city_facades')!.getVerticesData(VertexBuffer.UVKind)!.length).toBeGreaterThan(100);
    v.dispose(); s.dispose(); e.dispose();
  });
});
