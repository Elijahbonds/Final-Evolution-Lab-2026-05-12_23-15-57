// QUALITY PASS 11 — the other ten districts dressed (city.dressAll, ships 0). Held here, in pass 10's file's style:
//   * off, nothing changes: pass 10's switches decide alone; on, every district that has a spec is drawn, Floodlight Hill never twice
//   * every walkable district of Lanternside has a spec, each with its own palette and motif, placed by rule, with a phone cut
//   * in every district, under four mixes of door switches, no raised piece stands in a ring, on a door, in a solid, in a street, on a
//     stop or on a walk line
//   * wherever the player stands (every piece of the map, its borders and beyond its edges), the near triangles are under the
//     district's own cap and, with all twelve dressed, under the kit's cap; three meshes and three materials at most
//   * a spec is plain data (it survives JSON) and the same input builds the same output
// How any of it LOOKS is the owner's eye on real frames: nothing here says it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NullEngine, Scene } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import {
  CITY_COLS, CITY_DISTRICTS, CITY_MAX_X, CITY_MAX_Z, CITY_MIN_X, CITY_MIN_Z, CITY_RING_R, CITY_ROWS, CITY_STOPS, CITY_WALKUPS, cityDistrictById, districtRect, pieceRect, type Rect,
} from './cityLayout';
import { ROAD_HALF, WALKABLE_DISTRICTS, isSquarePiece, lotOf } from './cityBlocks';
import { DOORS_ALL, DOORS_OFF, doorsOnList, type DoorsOn } from './cityDoors';
import { cityDarkArches } from './cityArches';
import { cityServiceDoors } from './cityServices';
import { cityArtsDoors } from './cityArts';
import { citySportsDoors } from './citySports';
import { cityEdgesDoors } from './cityEdges';
import { cityLifeDoors } from './cityLifePlaces';
import { ERRAND_PLACES, ERRAND_RING_R } from './cityErrands';
import { citySolids } from './cityWorld';
import { CITY_DRESS_ALL, cityDressAllOn } from './cityDressSwitches';
import { ALL_DRESS_SPECS, CROSSROADS_DRESS, DRESS_SPECS, FLOODLIGHT_DRESS, dressSpecsOn } from './cityDressSpecs';
import { DISTRICT_DRESS_11 } from './cityDressDistricts';
import {
  FLAT_Y, HEAD_Y, KIT_ADDS, KIT_MAX_TRIS, OVER_ROAD_Y, dressKitDistricts, kitCellTris, kitGeometry, kitNearAt, kitNearCapped, kitTris, mountDressKit, specCells,
  type DistrictDressSpec, type DressPart, type KitGeometry,
} from './cityDressKit';

const ROOT = process.cwd();
/** These ship on since 2026-12-30 (the owner's pick); each test here says which it wants, so it starts from all of them off. */
const allOff = (): void => { setFeelUser(true); setFeelSession(null); for (const id of ['city.dressKit', 'city.dressAll', 'city.districtDressed', 'city.dressCrossroads', 'city.dressRooms', 'city.worldEvents', 'city.peopleReact', 'city.peopleRemember', 'city.peopleGreetLines']) setFeelOverride(id, 0); };
beforeEach(allOff);
afterEach(() => resetFeelForTests());
const on = (...ids: string[]): void => { setFeelUser(true); setFeelSession(null); for (const id of ids) setFeelOverride(id, 1); };

/** The mixes of door switches every district is held under (pass 10's four). */
const EVERY: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, life: true };
const MIXES: ReadonlyArray<[string, DoorsOn]> = [['no doors', DOORS_OFF], ['C2 doors', DOORS_ALL], ['every door', EVERY], ['every door, Stormside built', { ...EVERY, stormside: true }]];
const TIERS = ['mobile', 'desktop'] as const;

/** Where a player can stand. The near pieces depend only on the piece under the player (cityTiersAround), so the middle of every
 *  piece of the map is every case there is; the seams between pieces (a hair each side of every line), the corners and points
 *  beyond the map's edges are sampled too, to show it. */
const standings = (): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let k = 0; k < CITY_COLS; k++) for (let r = 0; r < CITY_ROWS; r++) {
    const p = pieceRect(k, r), mx = (p.minX + p.maxX) / 2, mz = (p.minZ + p.maxZ) / 2;
    out.push([mx, mz], [p.minX + 0.01, mz], [p.maxX - 0.01, mz], [mx, p.minZ + 0.01], [mx, p.maxZ - 0.01], [p.minX + 0.01, p.minZ + 0.01], [p.maxX - 0.01, p.maxZ - 0.01]);
  }
  out.push([CITY_MIN_X - 200, 0], [CITY_MAX_X + 200, 0], [0, CITY_MIN_Z - 200], [0, CITY_MAX_Z + 200], [CITY_MAX_X + 50, CITY_MAX_Z + 50]);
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
const nearTris = (specs: readonly DistrictDressSpec[], x: number, z: number, tier: 'mobile' | 'desktop', doors: DoorsOn): number =>
  kitNearAt(specs, x, z, tier).reduce((s, c) => s + kitCellTris(c, doors, tier === 'mobile'), 0);

describe('the switch', () => {
  it('ships on (owner 2026-12-30); off, pass 10\'s switches decide alone and nothing of pass 11 is drawn', () => {
    expect(CITY_DRESS_ALL).toBe(1); expect(cityDressAllOn()).toBe(false);
    const k = FEEL_KNOBS.find((q) => q.id === 'city.dressAll')!;
    expect(k.def).toBe(1); expect(k.group).toBe('City · quality pass 11'); expect(k.label + k.hint).not.toMatch(/['"]/);
    expect(dressKitDistricts()).toEqual([]); expect(dressSpecsOn()).toEqual([]);
    // every pass 10 mix gives what it gave: none of the ten, whatever pass 10's switches say
    for (const ids of [['city.districtDressed'], ['city.dressKit'], ['city.dressCrossroads'], ['city.districtDressed', 'city.dressKit', 'city.dressCrossroads']]) {
      resetFeelForTests(); allOff(); on(...ids);
      for (const s of dressKitDistricts()) expect(DISTRICT_DRESS_11.includes(s), ids.join('+')).toBe(false);
    }
    // pass 10's registry is as pass 10 left it: the ten are not in it (one switch, not ten)
    expect(DRESS_SPECS.map((d) => d.spec.district)).toEqual(['floodlight', 'crossroads']);
    // no line of CityMode is pass 11's: the kit's one mount line picks the districts up
    const mode = fs.readFileSync(path.join(ROOT, 'lib/babylon/modes/CityMode.ts'), 'utf8');
    expect(mode).not.toMatch(/cityDressDistricts|dressAll|quality pass 11/);
  });
  it('on: every district that has a spec is drawn by the kit, all twelve; Floodlight Hill never twice', () => {
    on('city.dressAll');
    expect(dressKitDistricts().map((s) => s.district)).toEqual(['floodlight', 'crossroads', 'market', 'yard', 'soundcheck', 'commons', 'stormside', 'dawnline', 'cedar', 'harbor', 'skyfield', 'highpine']);
    // pass 7's own builder is drawing Floodlight Hill (its switch on, the kit's off): the kit leaves it alone
    resetFeelForTests(); allOff(); on('city.dressAll', 'city.districtDressed');
    expect(dressKitDistricts().map((s) => s.district)).toEqual(['crossroads', ...DISTRICT_DRESS_11.map((s) => s.district)]);
    // the kit draws it (both of pass 10's switches): all twelve again, each once
    resetFeelForTests(); allOff(); on('city.dressAll', 'city.districtDressed', 'city.dressKit');
    expect(dressKitDistricts()).toEqual([...ALL_DRESS_SPECS]);
    resetFeelForTests(); allOff(); on('city.dressAll', 'city.dressCrossroads');
    expect(dressKitDistricts()).toEqual([...ALL_DRESS_SPECS]);
    expect(new Set(ALL_DRESS_SPECS.map((s) => s.district)).size).toBe(12);
  });
  it('a scene: with all twelve on the kit is still three meshes and three materials at most, no texture, and gives them all back', () => {
    const s = new Scene(new NullEngine()); void s.defaultMaterial;
    const before = { meshes: s.meshes.length, materials: s.materials.length, textures: s.textures.length };
    const now = () => ({ meshes: s.meshes.length, materials: s.materials.length, textures: s.textures.length });
    on('city.dressAll');
    for (const tier of TIERS) {
      const here = { x: 0, z: 0 };
      const v = mountDressKit(s, null, { tier, streamOn: true, doors: EVERY, at: () => here });
      expect(v.stats().districts).toHaveLength(12);
      // a stop in every district, the borders between them, and Venice (nothing near)
      const places: Array<[number, number]> = [...CITY_STOPS.map((q) => [q.at[0], q.at[1]] as [number, number]), [608, -100], [480, 130], [736, 60], [352, -260], [544, 320], [96, -250]];
      for (const [x, z] of places) {
        here.x = x; here.z = z;
        s.onBeforeRenderObservable.notifyObservers(s);
        const d = { meshes: now().meshes - before.meshes, materials: now().materials - before.materials, textures: now().textures - before.textures };
        expect(d.meshes, `${tier} ${x},${z}`).toBeLessThanOrEqual(KIT_ADDS.meshes); expect(d.materials).toBe(KIT_ADDS.materials); expect(d.textures).toBe(KIT_ADDS.textures);
        expect(v.stats().tris, `${tier} ${x},${z}`).toBeLessThanOrEqual(KIT_MAX_TRIS[tier]);
        for (const m of s.meshes) { expect(m.isPickable, m.name).toBe(false); expect(m.name.startsWith('city_dress_kit_'), m.name).toBe(true); }
      }
      v.dispose();
      expect(now(), tier).toEqual(before);
    }
  });
});

describe('every district has a spec of its own', () => {
  it('the ten that were left, and with pass 10\'s two every walkable district of the city', () => {
    expect(DISTRICT_DRESS_11).toHaveLength(10);
    expect([...ALL_DRESS_SPECS.map((s) => s.district)].sort()).toEqual([...WALKABLE_DISTRICTS].sort());
    for (const spec of DISTRICT_DRESS_11) {
      const d = cityDistrictById(spec.district)!;
      expect(d, spec.district).toBeTruthy();
      expect(spec.knob).toBe('city.dressAll'); expect(spec.clear, spec.district).toBe(true); expect(spec.reach).toBe('full');
      expect(specCells(spec)).toHaveLength(d.cells.length);
      for (const tier of TIERS) expect(spec.maxTris[tier], `${spec.district} ${tier}`).toBeLessThanOrEqual(KIT_MAX_TRIS[tier]);
      expect(spec.identity.palette.length).toBeGreaterThan(20); expect(spec.identity.motif.length).toBeGreaterThan(40);
    }
  });
  it('its own palette and motif: no two districts share a colour or a line of words; no rule names a colour its palette lacks', () => {
    const seen = new Map<string, string>(), words = new Set<string>();
    for (const spec of ALL_DRESS_SPECS) {
      for (const [key, hex] of Object.entries(spec.palette)) {
        expect(hex, `${spec.district}.${key}`).toMatch(/^#[0-9A-F]{6}$/);
        // pass 10's two share the kit's one lamp colour and nothing else; the ten share nothing with anyone
        if (DISTRICT_DRESS_11.includes(spec)) { expect(seen.get(hex), `${spec.district}.${key} ${hex}`).toBeUndefined(); }
      }
      for (const hex of new Set(Object.values(spec.palette))) seen.set(hex, spec.district);
      expect(words.has(spec.identity.palette)).toBe(false); expect(words.has(spec.identity.motif)).toBe(false);
      words.add(spec.identity.palette); words.add(spec.identity.motif);
    }
    for (const spec of DISTRICT_DRESS_11) for (const lite of [false, true]) {
      const g = kitGeometry(specCells(spec), EVERY, lite);
      for (const geo of [g.near, g.glow]) for (let i = 0; i < geo.col.length; i += 4) expect(geo.col[i] === 1 && geo.col[i + 1] === 0 && geo.col[i + 2] === 1, `${spec.district} magenta`).toBe(false);
    }
    // each district's look is made of different pieces: its set of piece kinds, with how many rules of each, is no other district's
    const shape = (s: DistrictDressSpec): string => { const n: Record<string, number> = {}; for (const q of s.rules) n[q.piece.kind] = (n[q.piece.kind] ?? 0) + 1; return Object.entries(n).sort().map(([k, v]) => `${k}${v}`).join(' '); };
    expect(new Set(ALL_DRESS_SPECS.map(shape)).size).toBe(12);
  });
  it('every piece of every district is dressed, on a phone too, and the phone gets a lighter cut', () => {
    for (const spec of DISTRICT_DRESS_11) {
      for (const [name, doors] of MIXES) for (const lite of [false, true]) for (const c of specCells(spec)) {
        expect(kitCellTris(c, doors, lite), `${spec.district} ${c.k},${c.r} ${name}${lite ? ' phone' : ''}`).toBeGreaterThan(40);
      }
      const phone = kitTris(kitGeometry(specCells(spec), DOORS_OFF, true)), desk = kitTris(kitGeometry(specCells(spec), DOORS_OFF, false));
      expect(phone, spec.district).toBeLessThan(desk * 0.7);
      // more than streets: something stands in it (a raised part that is not a kerb) and something glows, on both tiers
      for (const lite of [false, true]) {
        const g = kitGeometry(specCells(spec), DOORS_OFF, lite);
        expect(g.parts.filter((p) => raised(p) && p.kind !== 'kerb').length, `${spec.district} raised`).toBeGreaterThan(specCells(spec).length);
        expect(g.glow.empty, `${spec.district} glow`).toBe(false); expect(g.feet.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('placed by rule: the keep-out, in every district, under every mix of doors', () => {
  for (const spec of DISTRICT_DRESS_11) {
    it(`${spec.district}: no raised piece in a ring, on a door, inside a solid, in a street, on a stop or on a walk line; all of it in the district`, () => {
      const rect = districtRect(cityDistrictById(spec.district)!), cells = specCells(spec);
      for (const [name, doors] of MIXES) {
        const rings: Array<{ id: string; x: number; z: number; r: number }> = [
          ...CITY_WALKUPS.map((w) => ({ id: w.id, x: w.x, z: w.z, r: CITY_RING_R })),
          ...[...doorsOnList(doors), ...cityDarkArches(doors), ...cityServiceDoors(doors), ...cityArtsDoors(doors), ...citySportsDoors(doors), ...cityEdgesDoors(doors), ...cityLifeDoors(doors)]
            .map((d) => ({ id: d.id, x: d.ring[0], z: d.ring[1], r: CITY_RING_R })),
          ...ERRAND_PLACES.map((e) => ({ id: e.id, x: e.ring[0], z: e.ring[1], r: ERRAND_RING_R })),
        ].filter((q) => distToRect(q.x, q.z, rect) < 20);
        const bases = [...cityDarkArches(doors), ...cityServiceDoors(doors), ...cityArtsDoors(doors), ...citySportsDoors(doors), ...cityLifeDoors(doors)].map((d) => ({ id: d.id, x: d.x, z: d.z })).filter((q) => distToRect(q.x, q.z, rect) < 20);
        const solids = citySolids(doors).filter((b) => b.maxX > rect.minX - 6 && b.minX < rect.maxX + 6 && b.maxZ > rect.minZ - 6 && b.minZ < rect.maxZ + 6);
        expect(solids.length, `${name} solids`).toBeGreaterThan(4);
        for (const lite of [false, true]) {
          const g = kitGeometry(cells, doors, lite);
          expect(g.parts.length).toBeGreaterThan(cells.length * 4);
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
              if (hit) expect(hit, `${tag} inside the solid ${s.id}`).toBe(false);
            }
            if (low) for (const l of spec.lanes ?? []) expect(distToSeg(p, l.a, l.b), `${tag} on a walk line`).toBeGreaterThanOrEqual(l.half - 0.05);
            if (low) for (const st of CITY_STOPS) expect(distToRect(st.at[0], st.at[1], p), `${tag} on the stop ${st.id}`).toBeGreaterThanOrEqual(1.98);
            // out of the streets: inside its own lot; a canopy may reach over the kerb from OVER_ROAD_Y up
            if (p.y0 < OVER_ROAD_Y) {
              const [k, r] = p.cell.split(',').map(Number), home = lotOf(k, r);
              expect(isSquarePiece(k, r)).toBe(false);
              expect(p.minX >= home.minX - 0.02 && p.maxX <= home.maxX + 0.02 && p.minZ >= home.minZ - 0.02 && p.maxZ <= home.maxZ + 0.02, `${tag} in a street`).toBe(true);
            }
          }
          // what the rule left out, and why (never silently)
          for (const d of g.dropped) expect(d.why, `${name}: ${d.kind} in ${d.cell}`).toMatch(/^(door|ring|way|place|rack|stop|people) |^a street$|^walk line$|^a solid$|^no wall to hang from$/);
          expect(g.dropped.length, `${name} dropped`).toBeLessThan(cells.length * 2);
        }
      }
    });
  }
  it('the control: without the keep-out the same rules DO put pieces where they must not be (the rule is what holds them out)', () => {
    let hits = 0;
    for (const spec of DISTRICT_DRESS_11) {
      const loose: DistrictDressSpec = { ...spec, clear: false };
      const tight = kitGeometry(specCells(spec), EVERY, false), g = kitGeometry(specCells(loose), EVERY, false);
      expect(g.dropped.filter((d) => d.kind !== 'string')).toEqual([]);
      hits += tight.dropped.filter((d) => d.kind !== 'string').length;
      expect(g.parts.filter(raised).length).toBeGreaterThanOrEqual(tight.parts.filter(raised).length - 200);   // kerbs are cut into more strips when placed by rule
    }
    expect(hits).toBeGreaterThan(30);
  });
});

describe('the budget, wherever the player stands', () => {
  const pts = standings();
  it('samples every piece of the map, every seam and the map\'s edges', () => {
    expect(pts.length).toBe(CITY_COLS * CITY_ROWS * 7 + 5);
  });
  it('each district alone: never more near triangles than its own cap, phone or desktop, with any doors', () => {
    const worst: Record<string, number> = {};
    for (const spec of DISTRICT_DRESS_11) for (const tier of TIERS) for (const [name, doors] of MIXES) for (const [x, z] of pts) {
      const tris = nearTris([spec], x, z, tier, doors), id = `${spec.district} ${tier}`;
      worst[id] = Math.max(worst[id] ?? 0, tris);
      if (tris > spec.maxTris[tier]) expect(tris, `${id} at ${x},${z} with ${name}`).toBeLessThanOrEqual(spec.maxTris[tier]);
      // the full ring only, on a desktop too
      expect(kitNearAt([spec], x, z, tier).length).toBeLessThanOrEqual(tier === 'mobile' ? 9 : 25);
    }
    for (const spec of DISTRICT_DRESS_11) for (const tier of TIERS) {
      const w = worst[`${spec.district} ${tier}`];
      expect(w, `${spec.district} ${tier} is dressed`).toBeGreaterThan(400);
      expect(w, `${spec.district} ${tier}: the cap is close to what is built`).toBeGreaterThan(spec.maxTris[tier] * 0.6);
    }
    console.info(`[quality pass 11] worst near triangles, phone/desktop (cap): ${DISTRICT_DRESS_11.map((s) => `${s.district} ${worst[`${s.district} mobile`]}/${worst[`${s.district} desktop`]} (${s.maxTris.mobile}/${s.maxTris.desktop})`).join(', ')}`);
  });
  it('all twelve together: under the kit\'s cap at every position on both tiers; the phone never has to leave a piece out', () => {
    const stat = { mobile: { worst: 0, raw: 0, cutAt: 0, cutMax: 0 }, desktop: { worst: 0, raw: 0, cutAt: 0, cutMax: 0 } };
    for (const tier of TIERS) for (const [name, doors] of MIXES) for (const [x, z] of pts) {
      const c = kitNearCapped(ALL_DRESS_SPECS, x, z, tier, doors), st = stat[tier], raw = nearTris(ALL_DRESS_SPECS, x, z, tier, doors);
      if (c.tris > KIT_MAX_TRIS[tier]) expect(c.tris, `${tier} at ${x},${z} with ${name}`).toBeLessThanOrEqual(KIT_MAX_TRIS[tier]);
      // the number the cap is held on is the number that is built
      st.worst = Math.max(st.worst, c.tris); st.raw = Math.max(st.raw, raw);
      if (c.cut) { st.cutAt++; st.cutMax = Math.max(st.cutMax, c.cut); }
      expect(c.cells.length + c.cut).toBe(kitNearAt(ALL_DRESS_SPECS, x, z, tier).length);
      if (!c.cut) expect(c.tris).toBe(raw);
    }
    expect(stat.mobile.worst).toBeLessThanOrEqual(KIT_MAX_TRIS.mobile); expect(stat.desktop.worst).toBeLessThanOrEqual(KIT_MAX_TRIS.desktop);
    expect(stat.mobile.cutAt).toBe(0); expect(stat.mobile.raw).toBeLessThanOrEqual(KIT_MAX_TRIS.mobile);
    // the desktop does reach the cap near Floodlight Hill and Crossroads Court (pass 10's two fill 13260 of the 14000 by themselves):
    // there the farthest pieces are left undressed. Measured, not hidden.
    expect(stat.desktop.raw).toBeGreaterThan(KIT_MAX_TRIS.desktop); expect(stat.desktop.cutAt).toBeGreaterThan(0);
    expect(stat.desktop.cutAt / (pts.length * MIXES.length)).toBeLessThan(0.25);
    console.info(`[quality pass 11] all twelve: phone worst ${stat.mobile.worst} of ${KIT_MAX_TRIS.mobile} (never cut); desktop worst ${stat.desktop.worst} of ${KIT_MAX_TRIS.desktop}, uncapped it would be ${stat.desktop.raw}; the cap leaves pieces out at ${stat.desktop.cutAt} of ${pts.length * MIXES.length} sampled positions, ${stat.desktop.cutMax} pieces at most`);
  });
  it('what is built is what was counted: the capped list builds exactly its triangles, nearest pieces kept, and pass 10\'s two districts are never cut', () => {
    for (const tier of TIERS) for (const [x, z] of [[608, -100], [480, 130], [736, 60], [608, 52], [352, -128], [800, -128]] as Array<[number, number]>) {
      const c = kitNearCapped(ALL_DRESS_SPECS, x, z, tier, EVERY);
      expect(kitTris(kitGeometry(c.cells, EVERY, tier === 'mobile')), `${tier} ${x},${z}`).toBe(c.tris);
      // nearest first: no piece left out is nearer than a piece kept
      const here = [Math.floor((x - CITY_MIN_X) / 64), Math.floor((z - CITY_MIN_Z) / 64)], ring = (q: { k: number; r: number }): number => Math.max(Math.abs(q.k - here[0]), Math.abs(q.r - here[1]));
      const kept = new Set(c.cells.map((q) => `${q.k},${q.r}`)), all = kitNearAt(ALL_DRESS_SPECS, x, z, tier);
      const farKept = Math.max(...c.cells.map(ring)), nearCut = Math.min(Infinity, ...all.filter((q) => !kept.has(`${q.k},${q.r}`)).map(ring));
      expect(nearCut, `${tier} ${x},${z}`).toBeGreaterThanOrEqual(farKept);
    }
    const two = [FLOODLIGHT_DRESS, CROSSROADS_DRESS];
    for (const tier of TIERS) for (const [, doors] of MIXES) for (let k = 6; k <= 17; k++) for (let r = 0; r <= 12; r++) {
      const p = pieceRect(k, r), x = (p.minX + p.maxX) / 2, z = (p.minZ + p.maxZ) / 2, c = kitNearCapped(two, x, z, tier, doors);
      expect(c.cut).toBe(0); expect(c.cells).toEqual(kitNearAt(two, x, z, tier));
    }
  });
});

describe('a spec is data, and the build is deterministic', () => {
  it('each of the ten survives JSON and builds the same geometry; two builds are the same build; a piece does not depend on its neighbours', () => {
    for (const spec of DISTRICT_DRESS_11) {
      const copy = JSON.parse(JSON.stringify(spec)) as DistrictDressSpec;
      expect(copy.rules).toHaveLength(spec.rules.length); expect(copy).toEqual(JSON.parse(JSON.stringify(copy)));
      for (const lite of [false, true]) for (const doors of [DOORS_OFF, EVERY]) {
        const a = kitGeometry(specCells(spec), doors, lite), b = kitGeometry(specCells(copy), doors, lite), c = kitGeometry(specCells(spec), doors, lite);
        same(a, b); same(a, c);
        expect(b.parts).toEqual(a.parts); expect(b.dropped).toEqual(a.dropped);
      }
      const all = kitGeometry(specCells(spec), EVERY, false), one = specCells(spec).flatMap((c) => kitGeometry([c], EVERY, false).parts);
      expect(one).toEqual(all.parts);
      expect(specCells(spec).reduce((s, c) => s + kitCellTris(c, EVERY, false), 0)).toBe(kitTris(all));
    }
  });
  it('no texture, no file, no model in the ten; the docs have the table of all twelve and the switch', () => {
    const src = fs.readFileSync(path.join(ROOT, 'lib/adventure/city/cityDressDistricts.ts'), 'utf8');
    expect(src).not.toMatch(/\.glb|\.ktx2|\.png|\.jpg|SceneLoader|ImportMesh|new Texture\(|DynamicTexture|@babylonjs/);
    const doc = fs.readFileSync(path.join(ROOT, 'docs/FEEL-PANEL.md'), 'utf8');
    const at = doc.indexOf('## quality pass 11'), end = doc.indexOf('## quality pass 15');
    expect(at).toBeGreaterThan(0);
    const section = doc.slice(at, end > at ? end : undefined);
    expect(section).toContain('`city.dressAll`');
    for (const spec of ALL_DRESS_SPECS) {
      const name = CITY_DISTRICTS.find((d) => d.id === spec.district)!.name;
      expect(section, name).toContain(`| ${name} |`);
    }
  });
});
