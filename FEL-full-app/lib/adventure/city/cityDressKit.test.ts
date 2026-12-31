// QUALITY PASS 10 — the dressing kit and Crossroads Court dressed (city.dressKit, city.dressCrossroads; both ship 0). Held here:
//   * off, nothing of the kit is constructed; pass 7's switch alone still draws Floodlight Hill by pass 7's builder
//   * Floodlight Hill in the kit is pass 7's output, vertex for vertex, on a phone and a desktop, with any doors
//   * the kit adds three meshes, three materials and no texture however many districts are dressed, under triangle caps per tier
//   * in Crossroads Court no raised piece stands in a walk-up ring, on a door, inside a solid, in a street or on a walk line
//   * a spec is plain data (it survives JSON) and the same input builds the same output
// How any of it LOOKS is the owner's eye on real frames: nothing here says it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NullEngine, TransformNode, Scene } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import budget from '@/lib/babylon/config/mobileBudget.json';
import {
  CITY_RING_R, CITY_STOPS, CITY_WALKUPS, FIRST_STOP, FOUNTAIN, GATE_ARCHES, MAP_STONE, SQUARE, cityDistrictById, districtRect, pieceRect, stopById, type Rect,
} from './cityLayout';
import { ROAD_HALF, isSquarePiece, lotOf } from './cityBlocks';
import { DOORS_ALL, DOORS_OFF, doorsOnList, type DoorsOn } from './cityDoors';
import { cityDarkArches } from './cityArches';
import { cityServiceDoors } from './cityServices';
import { cityArtsDoors } from './cityArts';
import { citySportsDoors } from './citySports';
import { cityEdgesDoors } from './cityEdges';
import { cityLifeDoors } from './cityLifePlaces';
import { ERRAND_PLACES, ERRAND_RING_R } from './cityErrands';
import { citySolids } from './cityWorld';
import { DRESS_ADDS, DRESS_MAX_TRIS, cityDistrictDressedOn, dressGeometry, dressKindOf, dressTris, dressedCells, mountDressView } from './cityDress';
import { CITY_DRESS_CROSSROADS, CITY_DRESS_KIT, cityDressCrossroadsOn, cityDressKitOn } from './cityDressSwitches';
import { CROSSROADS_DRESS, DRESS_SPECS, FLOODLIGHT_DRESS, dressSpecsOn } from './cityDressSpecs';
import {
  DRESS_PIECE_KINDS, FLAT_Y, HEAD_Y, KIT_ADDS, KIT_MAX_TRIS, OVER_ROAD_Y, dressKeepOut, dressKitDistricts, kitGeometry, kitNearAt, kitTris, lotKindOf,
  mountDressKit, specCells, type DistrictDressSpec, type DressPart, type KitGeometry,
} from './cityDressKit';
import { dressKitWanted, mountDressKitLater } from './cityDressLater';

const ROOT = process.cwd();
/** These ship on since 2026-12-30 (the owner's pick); each test here says which it wants, so it starts from all of them off. */
const allOff = (): void => { setFeelUser(true); setFeelSession(null); for (const id of ['city.dressKit', 'city.dressAll', 'city.districtDressed', 'city.dressCrossroads', 'city.dressRooms', 'city.worldEvents', 'city.peopleReact', 'city.peopleRemember', 'city.peopleGreetLines']) setFeelOverride(id, 0); };
beforeEach(allOff);
afterEach(() => resetFeelForTests());
const on = (...ids: string[]): void => { setFeelUser(true); setFeelSession(null); for (const id of ids) setFeelOverride(id, 1); };

/** The mixes of door switches the kit is held under: none, C2's, and every family on. */
const EVERY: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, life: true };
const MIXES: ReadonlyArray<[string, DoorsOn]> = [['no doors', DOORS_OFF], ['C2 doors', DOORS_ALL], ['every door', EVERY], ['every door, Stormside built', { ...EVERY, stormside: true }]];
/** Every place a player can stand that could bring either district near: the middle of each piece in and round them. */
const standings = (): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let k = 6; k <= 17; k++) for (let r = 0; r <= 12; r++) { const p = pieceRect(k, r); out.push([(p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2]); }
  return out;
};
const same = (a: KitGeometry, b: KitGeometry): void => {
  expect(a.near.pos).toEqual(b.near.pos); expect(a.near.col).toEqual(b.near.col); expect(a.near.idx).toEqual(b.near.idx); expect(a.near.nrm).toEqual(b.near.nrm);
  expect(a.glow.pos).toEqual(b.glow.pos); expect(a.glow.col).toEqual(b.glow.col); expect(a.glow.idx).toEqual(b.glow.idx); expect(a.feet).toEqual(b.feet);
};
const raised = (p: DressPart): boolean => p.mesh !== 'feet' && p.y1 > FLAT_Y;
const distToRect = (x: number, z: number, r: Rect): number => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));
const distToSeg = (r: Rect, a: readonly [number, number], b: readonly [number, number]): number => {
  let best = Infinity;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.25));
  for (let i = 0; i <= n; i++) best = Math.min(best, distToRect(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, r));
  return best;
};

describe('the switches', () => {
  it('both ship on (owner 2026-12-30), and off the city mounts none of the kit', () => {
    expect([CITY_DRESS_KIT, CITY_DRESS_CROSSROADS]).toEqual([1, 1]);
    expect(cityDressKitOn()).toBe(false); expect(cityDressCrossroadsOn()).toBe(false);
    for (const id of ['city.dressKit', 'city.dressCrossroads']) {
      const k = FEEL_KNOBS.find((q) => q.id === id)!;
      expect(k.def, id).toBe(1); expect(k.group).toBe('City · quality pass 10'); expect(k.label + k.hint).not.toMatch(/['"]/);
    }
    expect(dressKitDistricts()).toEqual([]); expect(dressSpecsOn()).toEqual([]);
    // the one place the kit is mounted is behind its districts' switches; no other file constructs it
    const mode = fs.readFileSync(path.join(ROOT, 'lib/babylon/modes/CityMode.ts'), 'utf8');
    expect(mode.match(/mountDressKitLater\(/g)).toHaveLength(1);
    expect(mode).not.toMatch(/cityDressKit'|cityDressSpecs'|cityDressDistricts'/);   // the kit is never in the mode's own download
    expect(dressKitWanted()).toBe(false);
    const engine = new NullEngine(), scene = new Scene(engine);
    expect(mountDressKitLater(scene, null, { tier: 'high', streamOn: true })).toBeNull();
    scene.dispose(); engine.dispose();
    expect(mode).toMatch(/dressKit\?\.dispose\(\);/);
    const users: string[] = [];
    const walk = (dir: string): void => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') walk(f); } else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) && /mountDressKit\(|kitGeometry\(/.test(fs.readFileSync(f, 'utf8'))) users.push(path.relative(ROOT, f)); } };
    for (const d of ['lib', 'app', 'components']) walk(path.join(ROOT, d));
    expect(users.sort()).toEqual(['lib/adventure/city/cityDressKit.ts', 'lib/adventure/city/cityDressLater.ts']);
    expect(fs.readFileSync(path.join(ROOT, 'lib/adventure/city/cityView.ts'), 'utf8')).not.toMatch(/cityDressKit|cityDressSpecs/);
  });
  it('which districts the kit draws: Floodlight Hill only with both its switch and the kit, Crossroads Court with its own', () => {
    on('city.districtDressed');
    expect(cityDistrictDressedOn()).toBe(true); expect(dressKitDistricts()).toEqual([]);   // pass 7's switch alone: pass 7's builder, no kit
    resetFeelForTests(); allOff(); on('city.dressKit');
    expect(dressKitDistricts()).toEqual([]);   // the kit with nothing dressed: nothing is mounted
    resetFeelForTests(); allOff(); on('city.districtDressed', 'city.dressKit');
    expect(dressKitDistricts().map((s) => s.district)).toEqual(['floodlight']);
    resetFeelForTests(); allOff(); on('city.dressCrossroads');
    expect(dressKitDistricts().map((s) => s.district)).toEqual(['crossroads']);
    resetFeelForTests(); allOff(); on('city.districtDressed', 'city.dressKit', 'city.dressCrossroads');
    expect(dressKitDistricts().map((s) => s.district)).toEqual(['floodlight', 'crossroads']);
    expect(DRESS_SPECS.map((d) => d.spec.knob)).toEqual(['city.districtDressed', 'city.dressCrossroads']);
    for (const d of DRESS_SPECS) expect(FEEL_KNOBS.some((k) => k.id === d.spec.knob), d.spec.knob).toBe(true);
  });
  it('the door CityMode holds: it asks for the kit exactly when a district is the kit\'s to draw, mounts it when it arrives, and takes it down', async () => {
    const ids = ['city.districtDressed', 'city.dressKit', 'city.dressCrossroads', 'city.dressAll'];
    for (let n = 0; n < 16; n++) {
      resetFeelForTests(); allOff(); on(...ids.filter((_, i) => n & (1 << i)));
      expect(dressKitWanted(), String(n)).toBe(dressKitDistricts().length > 0);
    }
    const s = new Scene(new NullEngine()); void s.defaultMaterial;
    const meshes = s.meshes.length;
    const at = () => ({ x: 608, z: -100 });
    const v = mountDressKitLater(s, null, { tier: 'desktop', streamOn: true, at })!;
    await v.ready;
    expect(v.view()!.stats().pieces).toBeGreaterThan(0); expect(s.meshes.length).toBeGreaterThan(meshes);
    v.dispose(); expect(s.meshes.length).toBe(meshes); expect(v.view()).toBeNull();
    const left = mountDressKitLater(s, null, { tier: 'desktop', streamOn: true, at })!;   // the city closed before the file came: nothing is built
    left.dispose(); await left.ready; expect(s.meshes.length).toBe(meshes);
  });
  it('lane/world-on: while the city is put away (you are on the Coast) it does not follow you; it does again at home', async () => {
    resetFeelForTests(); allOff(); on('city.dressKit', 'city.dressCrossroads', 'city.districtDressed');
    const s = new Scene(new NullEngine()), root = new TransformNode('city_root', s), me = { x: 608, z: -100 }; void s.defaultMaterial;
    const v = mountDressKitLater(s, root, { tier: 'desktop', streamOn: true, at: () => me })!;
    await v.ready;
    const step = () => { s.onBeforeRenderObservable.notifyObservers(s); return s.meshes.map((m) => m.uniqueId).join(); }, home = step();
    root.setEnabled(false); me.x = -4000; me.z = 4000;
    expect(step()).toBe(home);
    root.setEnabled(true); me.x = 608; me.z = -100; expect(step()).toBe(home);
    me.x = -4000; me.z = 4000; expect(step()).not.toBe(home);
    v.dispose();
  });
  it('a scene: off it is the scene it was; on, the kit adds three meshes and materials for both districts and gives them all back', () => {
    const s = new Scene(new NullEngine()); void s.defaultMaterial;
    const before = { meshes: s.meshes.length, materials: s.materials.length, textures: s.textures.length };
    const now = () => ({ meshes: s.meshes.length, materials: s.materials.length, textures: s.textures.length });
    on('city.districtDressed', 'city.dressKit', 'city.dressCrossroads');
    // pass 7's own view stands down while the kit draws its district: no mesh, no material, twice over nothing
    const old = mountDressView(s, null, { tier: 'desktop', streamOn: true });
    old.stream(608, -192);
    expect(now()).toEqual(before); expect(old.stats()).toEqual({ pieces: 0, tris: 0, meshes: 0 });
    old.dispose();
    for (const tier of ['mobile', 'desktop']) {
      const here = { x: 608, z: -100 };   // a block on the border: pieces of both districts are near
      const v = mountDressKit(s, null, { tier, streamOn: true, at: () => here });
      expect(v.stats().districts).toEqual(['floodlight', 'crossroads']);
      expect(now().meshes - before.meshes, tier).toBe(KIT_ADDS.meshes);
      expect(now().materials - before.materials, tier).toBe(KIT_ADDS.materials);
      expect(now().textures - before.textures, tier).toBe(KIT_ADDS.textures);
      expect(v.stats().tris).toBeGreaterThan(0); expect(v.stats().tris).toBeLessThanOrEqual(KIT_MAX_TRIS[tier as 'mobile' | 'desktop']);
      for (const m of s.meshes) { expect(m.isPickable, m.name).toBe(false); expect(m.name.startsWith('city_dress_kit_'), m.name).toBe(true); }
      // it follows the point it was given, once a frame: in Venice both districts are far and nothing is drawn
      here.x = -100; here.z = 0;
      s.onBeforeRenderObservable.notifyObservers(s);
      expect(now().meshes, `${tier} away`).toBe(before.meshes); expect(v.stats().pieces).toBe(0);
      here.x = 608; here.z = 52;
      s.onBeforeRenderObservable.notifyObservers(s);
      expect(now().meshes - before.meshes, `${tier} back`).toBe(KIT_ADDS.meshes);
      v.dispose();
      expect(now(), tier).toEqual(before);
      s.onBeforeRenderObservable.notifyObservers(s);   // a frame after dispose makes nothing
      expect(now(), `${tier} after`).toEqual(before);
    }
    // without the stream (the measuring control) every piece of both districts is built once
    const all = mountDressKit(s, null, { tier: 'desktop', streamOn: false });
    all.stream(0, 0);
    expect(all.stats().pieces).toBe(36); expect(now().meshes - before.meshes).toBe(KIT_ADDS.meshes);
    all.dispose();
    expect(now()).toEqual(before);
  });
});

describe('Floodlight Hill in the kit is pass 7\'s Floodlight Hill', () => {
  it('the same vertices, colours, triangles and pools in the same order, piece by piece, on a phone and a desktop, with any doors', () => {
    const kinds = { streets: 'door', concourse: 'open', venue: 'venue' } as const;
    for (const [name, doors] of MIXES) for (const lite of [false, true]) {
      for (const [k, r] of dressedCells()) {
        const a = dressGeometry([[k, r]], doors, lite), b = kitGeometry([{ spec: FLOODLIGHT_DRESS, k, r }], doors, lite);
        same({ ...a, parts: [], dropped: [] }, b);
        expect(b.dropped, `${name} ${k},${r}`).toEqual([]);
        expect(lotKindOf(k, r, doors), `${name} ${k},${r}`).toBe(kinds[dressKindOf(k, r, doors)]);
      }
      const whole = kitGeometry(specCells(FLOODLIGHT_DRESS), doors, lite);
      same({ ...dressGeometry(dressedCells(), doors, lite), parts: [], dropped: [] }, whole);
      expect(kitTris(whole)).toBe(dressTris(dressGeometry(dressedCells(), doors, lite)));
    }
    expect(specCells(FLOODLIGHT_DRESS).map((c) => [c.k, c.r])).toEqual(dressedCells().map(([k, r]) => [k, r]));
    expect(FLOODLIGHT_DRESS.maxTris).toEqual(DRESS_MAX_TRIS); expect(KIT_ADDS).toEqual(DRESS_ADDS);
  });
});

describe('the budget', () => {
  it('per district and together: never more near triangles than the caps, on a phone or a desktop, wherever the player stands', () => {
    const worst: Record<string, number> = {};
    const both = [FLOODLIGHT_DRESS, CROSSROADS_DRESS];
    for (const tier of ['mobile', 'desktop'] as const) for (const [name, doors] of MIXES) for (const [x, z] of standings()) {
      for (const set of [[FLOODLIGHT_DRESS], [CROSSROADS_DRESS], both]) {
        const cells = kitNearAt(set, x, z, tier), tris = cells.length ? kitTris(kitGeometry(cells, doors, tier === 'mobile')) : 0;
        const id = `${set.length > 1 ? 'both' : set[0].district} ${tier}`, cap = set.length > 1 ? KIT_MAX_TRIS[tier] : set[0].maxTris[tier];
        worst[id] = Math.max(worst[id] ?? 0, tris);
        expect(tris, `${id} at ${x},${z} with ${name}`).toBeLessThanOrEqual(cap);
        expect(cells.length, `${id} pieces`).toBeLessThanOrEqual(tier === 'mobile' ? 9 : 36);
      }
    }
    for (const s of both) for (const tier of ['mobile', 'desktop'] as const) expect(s.maxTris[tier], `${s.district} ${tier}`).toBeLessThanOrEqual(KIT_MAX_TRIS[tier]);
    expect(worst['crossroads mobile']).toBeGreaterThan(1200); expect(worst['crossroads desktop']).toBeGreaterThan(worst['crossroads mobile']);
    // the fuller district really is fuller: more triangles a piece than Floodlight Hill, on either tier
    for (const lite of [false, true]) {
      const f = kitTris(kitGeometry(specCells(FLOODLIGHT_DRESS), DOORS_OFF, lite)) / 20, c = kitTris(kitGeometry(specCells(CROSSROADS_DRESS), DOORS_OFF, lite)) / 16;
      expect(c, lite ? 'phone' : 'desktop').toBeGreaterThan(f * (lite ? 1.1 : 1.5));
    }
    console.info(`[quality pass 10] worst near triangles: ${Object.entries(worst).map(([k, v]) => `${k} ${v}`).join(', ')} (caps: floodlight ${FLOODLIGHT_DRESS.maxTris.mobile}/${FLOODLIGHT_DRESS.maxTris.desktop}, crossroads ${CROSSROADS_DRESS.maxTris.mobile}/${CROSSROADS_DRESS.maxTris.desktop}, kit ${KIT_MAX_TRIS.mobile}/${KIT_MAX_TRIS.desktop})`);
  });
  it('three draws, meshes and materials, no texture, no file; the phone row where a record exists', () => {
    expect(KIT_ADDS).toEqual({ draws: 3, meshes: 3, materials: 3, textures: 0 });
    for (const f of ['cityDressKit.ts', 'cityDressSpecs.ts', 'cityDressSwitches.ts']) {
      const src = fs.readFileSync(path.join(ROOT, 'lib/adventure/city', f), 'utf8');
      expect(src, f).not.toMatch(/\.glb|\.ktx2|\.png|\.jpg|SceneLoader|ImportMesh|new Texture\(|DynamicTexture/);
    }
    const kit = fs.readFileSync(path.join(ROOT, 'lib/adventure/city/cityDressKit.ts'), 'utf8');
    expect(kit.match(/new StandardMaterial\(/g)).toHaveLength(3);
    expect((kit.match(/\.mesh\('city_dress_kit_/g) ?? []).length + (kit.match(/new Mesh\('city_dress_kit_/g) ?? []).length).toBe(3);
    const rows = fs.readFileSync(path.join(ROOT, 'scripts/probes/city-cull/record.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { place: string; drawsMax: number; meshesMax: number });
    const row = (budget.modes as Record<string, { budget: { drawCalls: number; activeMeshes: number } }>).city;
    for (const spec of [FLOODLIGHT_DRESS, CROSSROADS_DRESS]) {
      const here = rows.filter((r) => r.place === `at=${spec.district}`);
      // Crossroads Court has NO phone record (scripts/probes/city-cull/record.jsonl holds none at its stop): its headroom is owed, not held
      if (!here.length) { console.info(`[quality pass 10] no phone record at at=${spec.district}: the kit's ${KIT_ADDS.draws} draws there are unmeasured against the city row (${row.budget.drawCalls} draws, ${row.budget.activeMeshes} meshes)`); continue; }
      for (const r of here) {
        expect(r.drawsMax + KIT_ADDS.draws, `${spec.district} draws`).toBeLessThanOrEqual(row.budget.drawCalls);
        expect(r.meshesMax + KIT_ADDS.meshes, `${spec.district} active meshes`).toBeLessThanOrEqual(row.budget.activeMeshes);
      }
    }
  });
});

describe('Crossroads Court', () => {
  const XR = cityDistrictById('crossroads')!, rect = districtRect(XR);
  const cells = specCells(CROSSROADS_DRESS);

  it('is the district a first visit arrives in, and its look is its own', () => {
    expect(stopById(FIRST_STOP)?.district).toBe(CROSSROADS_DRESS.district);
    expect(cells).toHaveLength(16);
    // palette: no colour of Floodlight Hill's; motif: lanterns, strings, a compass, stalls, trees and bollards, none of them on the Hill
    const fh = new Set(Object.values(FLOODLIGHT_DRESS.palette));
    for (const [key, hex] of Object.entries(CROSSROADS_DRESS.palette)) { expect(hex, key).toMatch(/^#[0-9A-F]{6}$/); expect(fh.has(hex), `${key} ${hex}`).toBe(false); }
    const kindsOf = (s: DistrictDressSpec): Set<string> => new Set(s.rules.map((q) => q.piece.kind));
    const mine = kindsOf(CROSSROADS_DRESS), theirs = kindsOf(FLOODLIGHT_DRESS);
    for (const k of ['lantern', 'string', 'rays', 'stall', 'tree', 'bollard', 'sign', 'doorDress']) { expect(mine.has(k), k).toBe(true); expect(theirs.has(k), k).toBe(false); }
    for (const k of ['pole', 'gate']) { expect(theirs.has(k), k).toBe(true); expect(mine.has(k), k).toBe(false); }
    expect(CROSSROADS_DRESS.identity.palette).not.toBe(FLOODLIGHT_DRESS.identity.palette);
    // every palette key a rule names is in the palette (a missing one would draw magenta)
    for (const spec of [FLOODLIGHT_DRESS, CROSSROADS_DRESS]) {
      const g = kitGeometry(specCells(spec), EVERY, false);
      for (let i = 0; i < g.near.col.length; i += 4) expect(g.near.col[i] === 1 && g.near.col[i + 1] === 0 && g.near.col[i + 2] === 1, `${spec.district} magenta`).toBe(false);
    }
    // every kind of piece the kit has is used by a district
    const used = new Set([...mine, ...theirs]);
    for (const k of DRESS_PIECE_KINDS) expect(used.has(k), k).toBe(true);
  });

  it('every street, the whole square and every entrance is dressed, on a phone too', () => {
    for (const [name, doors] of MIXES) for (const lite of [false, true]) {
      for (const c of cells) {
        const g = kitGeometry([c], doors, lite), kinds = new Set(g.parts.map((p) => p.kind)), tag = `${name} ${c.k},${c.r}${lite ? ' phone' : ''}`;
        expect(g.near.empty, tag).toBe(false); expect(g.glow.empty, tag).toBe(false); expect(g.feet.length, tag).toBeGreaterThan(0);
        if (isSquarePiece(c.k, c.r)) { for (const k of ['paving', 'bollard', 'tree']) expect(kinds.has(k as DressPart['kind']), `${tag} ${k}`).toBe(true); }
        else {
          // a block's streets: its kerb, the studs down a street it owns, the star in its crossing; and its alleys or (the Tall Screen) its garden
          for (const k of ['kerb', 'laneDash', 'rays']) expect(kinds.has(k as DressPart['kind']), `${tag} ${k}`).toBe(true);
          expect((kinds.has('stall') && kinds.has('planter') && kinds.has('string')) || (kinds.has('tree') && kinds.has('awning')), `${tag} alley`).toBe(true);
        }
      }
      const g = kitGeometry(cells, doors, lite);
      // the entrances: a runner at every door of the district, an awning or a door on every tower's street face that has room
      const doorsHere = dressKeepOut(CROSSROADS_DRESS, doors).doorPoints.filter((d) => d.x > rect.minX && d.x < rect.maxX && d.z > rect.minZ && d.z < rect.maxZ);
      const mats = g.parts.filter((p) => p.kind === 'doorDress' && p.mesh === 'near' && p.y1 <= FLAT_Y);
      expect(mats.length, name).toBe(doorsHere.length);
      for (const d of doorsHere) expect(mats.some((m) => distToRect(d.x, d.z, m) < 0.5), `${name} runner at ${d.id}`).toBe(true);
      expect(g.parts.filter((p) => p.kind === 'awning' && p.mesh === 'near').length, name).toBeGreaterThanOrEqual(lite ? 14 : 30);
      // the gates, the Map Stone and the fountain: a lantern each side of each arch and of the stone, four round the fountain
      const lamps = g.parts.filter((p) => p.kind === 'lantern' && p.mesh === 'glow');
      for (const a of [...GATE_ARCHES, MAP_STONE]) expect(lamps.filter((l) => distToRect(a.x, a.z, l) < 6).length, `${name} ${a.id}`).toBe(2);
      expect(lamps.filter((l) => { const d = distToRect(FOUNTAIN.x, FOUNTAIN.z, l); return d > 12 && d < 16; }).length, name).toBe(4);
      expect(lamps).toHaveLength(lite ? 16 : 20);   // and one or two down each side of the square, in each of its four pieces
      // the stop a first visit lands on: its mat and its star (paint: the player stands on it)
      const stop = stopById(FIRST_STOP)!.at;
      expect(g.parts.filter((p) => p.kind === 'paving' && distToRect(stop[0], stop[1], p) === 0).length, name).toBe(1);
      expect(g.parts.filter((p) => p.kind === 'rays' && distToRect(stop[0], stop[1], p) < 0.5).length, name).toBe(4);
    }
  });

  it('no raised piece is in a walk-up ring, on a door, inside a solid, in a street or on a walk line; all of it is in the district', () => {
    for (const [name, doors] of MIXES) {
      // every ring the city can show with these switches (CityMode.citySpots' list, rebuilt here) and the errand places' rings
      const rings: Array<{ id: string; x: number; z: number; r: number }> = [
        ...CITY_WALKUPS.map((w) => ({ id: w.id, x: w.x, z: w.z, r: CITY_RING_R })),
        ...[...doorsOnList(doors), ...cityDarkArches(doors), ...cityServiceDoors(doors), ...cityArtsDoors(doors), ...citySportsDoors(doors), ...cityEdgesDoors(doors), ...cityLifeDoors(doors)]
          .map((d) => ({ id: d.id, x: d.ring[0], z: d.ring[1], r: CITY_RING_R })),
        ...ERRAND_PLACES.map((e) => ({ id: e.id, x: e.ring[0], z: e.ring[1], r: ERRAND_RING_R })),
      ];
      expect(rings.length).toBeGreaterThan(2);
      const bases = [...cityDarkArches(doors), ...cityServiceDoors(doors), ...cityArtsDoors(doors), ...citySportsDoors(doors), ...cityLifeDoors(doors)].map((d) => ({ id: d.id, x: d.x, z: d.z }));
      const solids = citySolids(doors).filter((b) => b.maxX > rect.minX - 70 && b.minX < rect.maxX + 70 && b.maxZ > rect.minZ - 70 && b.minZ < rect.maxZ + 70);
      expect(solids.length).toBeGreaterThan(100);
      // the walk lines, from the layout: the stop to the Map Stone's ring; the fountain's apron to each gate's ring; each block's two alleys
      const lines: Array<[readonly [number, number], readonly [number, number]]> = [[stopById(FIRST_STOP)!.at, [MAP_STONE.x, MAP_STONE.z + 3]]];
      for (const a of GATE_ARCHES) lines.push([[FOUNTAIN.x + Math.sin(a.yaw) * 13, FOUNTAIN.z - Math.cos(a.yaw) * 13], [a.x - Math.sin(a.yaw) * 3, a.z + Math.cos(a.yaw) * 3]]);
      for (const c of cells) if (lotKindOf(c.k, c.r, doors) === 'blocks' && !(c.k === 13 && c.r === 6)) {
        const l = lotOf(c.k, c.r), cx = (l.minX + l.maxX) / 2, cz = (l.minZ + l.maxZ) / 2;
        lines.push([[l.minX, cz], [l.maxX, cz]], [[cx, l.minZ], [cx, l.maxZ]]);
      }
      const stone = { minX: SQUARE.x - 64 + ROAD_HALF, maxX: SQUARE.x + 64 - ROAD_HALF, minZ: SQUARE.z - 64 + ROAD_HALF, maxZ: SQUARE.z + 64 - ROAD_HALF };
      for (const lite of [false, true]) {
        const g = kitGeometry(cells, doors, lite);
        expect(g.parts.length).toBeGreaterThan(300);
        for (const p of g.parts) {
          const tag = `${name}${lite ? ' phone' : ''}: ${p.kind} in ${p.cell} at ${p.minX.toFixed(1)},${p.minZ.toFixed(1)}`;
          expect(Number.isFinite(p.minX + p.maxX + p.minZ + p.maxZ + p.y0 + p.y1), tag).toBe(true);
          expect(p.minX >= rect.minX - ROAD_HALF && p.maxX <= rect.maxX + ROAD_HALF && p.minZ >= rect.minZ - ROAD_HALF && p.maxZ <= rect.maxZ + ROAD_HALF, `${tag} outside the district`).toBe(true);
          expect(p.y0 >= 0 && p.y1 <= 7, `${tag} y ${p.y0}..${p.y1}`).toBe(true);
          if (!raised(p)) continue;
          const low = p.y0 < HEAD_Y;
          if (low) for (const q of rings) expect(distToRect(q.x, q.z, p), `${tag} in the ring of ${q.id}`).toBeGreaterThanOrEqual(q.r - 0.02);
          for (const b of bases) expect(distToRect(b.x, b.z, p), `${tag} on the door ${b.id}`).toBeGreaterThanOrEqual(2.5);
          for (const s of solids) {
            const hit = p.y0 < s.top - 0.02 && p.y1 > s.y0 + 0.02 && p.minX < s.maxX - 0.02 && p.maxX > s.minX + 0.02 && p.minZ < s.maxZ - 0.02 && p.maxZ > s.minZ + 0.02;
            expect(hit, `${tag} inside the solid ${s.id}`).toBe(false);
          }
          if (low) for (const [a, b] of lines) expect(distToSeg(p, a, b), `${tag} on a walk line`).toBeGreaterThanOrEqual(1.45);
          if (low) for (const st of CITY_STOPS) expect(distToRect(st.at[0], st.at[1], p), `${tag} on the stop ${st.id}`).toBeGreaterThanOrEqual(1.98);
          // out of the streets: inside its own lot, or on the square's stone; an awning may reach over the kerb from OVER_ROAD_Y up
          if (p.y0 < OVER_ROAD_Y) {
            const [k, r] = p.cell.split(',').map(Number), home = isSquarePiece(k, r) ? stone : lotOf(k, r);
            expect(p.minX >= home.minX - 0.02 && p.maxX <= home.maxX + 0.02 && p.minZ >= home.minZ - 0.02 && p.maxZ <= home.maxZ + 0.02, `${tag} in a street`).toBe(true);
          }
        }
        // what the rule left out, and why (never silently): only pieces a door, a ring or a street took
        for (const d of g.dropped) expect(d.why, `${name}: ${d.kind} in ${d.cell}`).toMatch(/^(door|ring|way|place|rack|stop|people) |^a street$|^walk line$/);
        expect(g.dropped.length, name).toBeLessThan(40);
      }
    }
  });

  it('the control: without the keep-out the same rules DO put pieces in rings and doorways (the rule is what holds them out)', () => {
    const loose: DistrictDressSpec = { ...CROSSROADS_DRESS, clear: false };
    const keep = dressKeepOut(CROSSROADS_DRESS, EVERY), g = kitGeometry(specCells(loose), EVERY, false);
    const inRing = g.parts.filter((p) => raised(p) && p.y0 < HEAD_Y && keep.circles.some((c) => distToRect(c.x, c.z, p) < c.r - 0.02));
    expect(inRing.length).toBeGreaterThan(10);
    expect(g.dropped.filter((d) => d.kind !== 'string')).toEqual([]);
  });
});

describe('a spec is data, and the build is deterministic', () => {
  it('a spec survives JSON and builds the same geometry; two builds are the same build', () => {
    for (const spec of [FLOODLIGHT_DRESS, CROSSROADS_DRESS]) {
      const copy = JSON.parse(JSON.stringify(spec)) as DistrictDressSpec;
      expect(copy.rules).toHaveLength(spec.rules.length);
      for (const lite of [false, true]) for (const doors of [DOORS_OFF, EVERY]) {
        const a = kitGeometry(specCells(spec), doors, lite), b = kitGeometry(specCells(copy), doors, lite), c = kitGeometry(specCells(spec), doors, lite);
        same(a, b); same(a, c);
        expect(b.parts).toEqual(a.parts); expect(b.dropped).toEqual(a.dropped);
      }
    }
    // one piece at a time or all at once: the same parts (a piece's dressing does not depend on what else is near)
    const all = kitGeometry(specCells(CROSSROADS_DRESS), EVERY, false), one = specCells(CROSSROADS_DRESS).flatMap((c) => kitGeometry([c], EVERY, false).parts);
    expect(one).toEqual(all.parts);
  });
  it('the phone gets a lighter cut of every district', () => {
    for (const spec of [FLOODLIGHT_DRESS, CROSSROADS_DRESS]) expect(kitTris(kitGeometry(specCells(spec), DOORS_OFF, true))).toBeLessThan(kitTris(kitGeometry(specCells(spec), DOORS_OFF, false)) * 0.7);
  });
  it('the docs list every piece kind and both switches', () => {
    const doc = fs.readFileSync(path.join(ROOT, 'docs/FEEL-PANEL.md'), 'utf8');
    const at = doc.indexOf('## quality pass 10'), end = doc.indexOf('## quality pass 12');
    expect(at).toBeGreaterThan(0);
    const section = doc.slice(at, end > at ? end : undefined);
    for (const k of DRESS_PIECE_KINDS) expect(section, k).toContain(`\`${k}\``);
    for (const id of ['city.dressKit', 'city.dressCrossroads']) expect(section, id).toContain(`\`${id}\``);
  });
});

describe('a finding, measured not fixed: pass 7\'s Floodlight Hill was not placed by rule', () => {
  it('reports how many of its raised pieces stand in a walk-up ring or a doorway with every door on (its output is held unchanged)', () => {
    const keep = dressKeepOut(FLOODLIGHT_DRESS, EVERY), g = kitGeometry(specCells(FLOODLIGHT_DRESS), EVERY, false);
    const hits = g.parts.filter((p) => raised(p)).map((p) => ({ p, c: keep.circles.find((c) => !(c.low && p.y0 >= HEAD_Y) && /^(ring|door) /.test(c.why) && distToRect(c.x, c.z, p) < c.r - 0.02) })).filter((h) => h.c);
    const by = new Map<string, number>();
    for (const h of hits) by.set(`${h.p.kind} / ${h.c!.why}`, (by.get(`${h.p.kind} / ${h.c!.why}`) ?? 0) + 1);
    console.info(`[quality pass 10] Floodlight Hill (pass 7, unchanged): ${hits.length} raised parts in a ring or doorway with every door on${hits.length ? `: ${[...by].map(([k, n]) => `${k} ×${n}`).join('; ')}` : ''}`);
    expect(hits.length).toBeGreaterThanOrEqual(0);
  });
});
