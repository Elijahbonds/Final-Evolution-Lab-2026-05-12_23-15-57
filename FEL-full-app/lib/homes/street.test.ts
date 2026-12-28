// lane/homes-cities: the street of templates: each building stands by its own rules, can be reached, entered and left, opens only real pages, keeps its
// people off its furniture and inside a phone's cap, and the city without it is as it was.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DAY_PARTS, PHONE_MAX_PEOPLE } from '@/lib/adventure/city/cityLifePeople';
import { cityPieces } from '@/lib/adventure/city/cityBlocks';
import { DOORS_ALL, type DoorsOn } from '@/lib/adventure/city/cityDoors';
import { cityDarkArches } from '@/lib/adventure/city/cityArches';
import { farGeometry } from '@/lib/adventure/city/cityView';
import { DOORS_OFF } from '@/lib/adventure/city/cityDoors';
import { standable, wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { CITY_SPOT_IDS } from '@/lib/adventure/city/cityReturn';
import { cityOpensSplit } from '@/lib/adventure/city/cityClosedRooms';
import { buildHubWorld } from '@/lib/adventure/venice/hubWorld';
import { groundYOf } from '@/lib/babylon/adventure/world/pieces';
import { homesCityOn, HOMES_CITY } from './knobs';
import { CELL, floorCells, insideAt, readBuild } from './doc';
import { homeProblems, insideBoxes, whyNot, yardBoxes } from './plan';
import { readKit } from './kitFile';
import { buildHome } from './build';
import { STREET, streetBoxes, streetBuilding } from './cityStreet';
import { STREET_BLOCKS, STREET_CELLS, STREET_CLEARED, STREET_SITES, STREET_SPOTS } from './streetSites';
import { STREET_PHONE_FOLK, folkSeats, onStreet, streetDoor } from './cityStreetView';
import { houseMid, roomEntry, roomPieces, toBay } from './room';

const ALL: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, stormside: true, life: true, home: true };
const on: DoorsOn = { ...ALL, street: true };
const file = (n: string) => { const b = readFileSync(join(process.cwd(), 'public/models/homes', n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const kit = new Map([...readKit(file('kit-phone.glb')), ...readKit(file('city-phone.glb'))]);

describe('the street of templates', () => {
  it('ships off; on, only its own pieces change, and no arch moves', () => {
    expect(HOMES_CITY).toBe(0); expect(homesCityOn()).toBe(false);
    const a = cityPieces(ALL), b = cityPieces(on);
    a.forEach((p, i) => { if (!STREET_CELLS.has(`${p.k}.${p.r}`)) expect(b[i]).toEqual(p); });
    for (const id of STREET_CLEARED) expect(a.some((p) => p.buildings.some((q) => q.id === id)), id).toBe(true);
    for (const block of STREET_BLOCKS) { const now = b.find((p) => p.k === block.cell[0] && p.r === block.cell[1])!;
    expect(now.buildings.length).toBe(4 - block.cleared.length + block.sites.length);
    for (const x of now.buildings) for (const y of now.buildings) if (x !== y) expect(x.minX < y.maxX && x.maxX > y.minX && x.minZ < y.maxZ && x.maxZ > y.minZ, `${x.id} in ${y.id}`).toBe(false); }
    expect(cityDarkArches(on)).toEqual(cityDarkArches(ALL));
  });
  it('the far mesh stays inside its cap with everything on', () => { expect(farGeometry(on).idx.length / 3 - farGeometry(DOORS_OFF).idx.length / 3).toBeLessThanOrEqual(4500); });
  for (const b of STREET) it(`${b.id}: stands by its own rules, its plain box inside its walls, its door reached from the street, its way back known`, () => {
    const d = b.make(), r = readBuild(JSON.parse(JSON.stringify(d)));
    expect(r.ok && r.dropped).toBe(0); expect(r.ok && r.doc).toEqual(d); expect(homeProblems(d)).toEqual([]);
    for (const i of d.items) expect([i.k, whyNot(d, i)]).toEqual([i.k, null]);
    const s = STREET_SITES.find((q) => q.spot === b.spot)!, box = streetBoxes().find((q) => q.id === `street.${b.id}`)!, [w, dep] = [d.size[0] * CELL, d.size[1] * CELL];
    const cs = [...floorCells(d)].filter((c) => c.startsWith('0:')).map((c) => c.split(':').map(Number)).flatMap(([, x, z]) => [[x, z], [x + 1, z + 1]]).map(([x, z]) => onStreet(b, x * CELL - w / 2, z * CELL - dep / 2));
    expect([Math.min(...cs.map((c) => c[0])), Math.max(...cs.map((c) => c[0])), Math.min(...cs.map((c) => c[1])), Math.max(...cs.map((c) => c[1]))]).toEqual([s.minX, s.maxX, s.minZ, s.maxZ]);
    expect(box.minX).toBeGreaterThan(s.minX); expect(box.maxZ).toBeLessThan(s.maxZ);
    const world = wrapCityWorld(buildHubWorld(), on), at = streetDoor(b, d);
    for (const p of [at.ring, at.back]) expect(standable(world, p[0], p[1])).toBe(true);
    expect(standable(world, at.face[0], at.face[1])).toBe(false);
    expect(CITY_SPOT_IDS).toContain(b.spot); expect(streetBuilding(`room.${b.spot}.out`)?.id).toBe(b.id); expect(STREET_SPOTS).toContain(b.spot);
  });
  it('inside: you come in on the floor, you can walk to the keeper, and nobody stands in the furniture', () => {
    for (const b of STREET) {
      const d = b.make(), mid = houseMid(d), pieces = roomPieces(d, mid, 't'), e = roomEntry(d, mid), k = b.folk.find((f) => f.who === 'keeper')!, cells = floorCells(d), boxes = insideBoxes(d);
      const free = (x: number, z: number) => { const y = groundYOf(pieces, x, z); return y !== null && y < 0.46; };
      expect(free(...e.at), `${b.id} doorstep`).toBe(true);
      const desk = toBay(mid, k.at[0] + Math.sin(k.yaw) * 1.6, k.at[1] + Math.cos(k.yaw) * 1.6), G = 0.25, seen = new Set<string>(), q: Array<[number, number]> = [[Math.round(e.at[0] / G), Math.round(e.at[1] / G)]];
      let met = false;
      while (q.length && !met) { const [i, j] = q.pop()!; if (seen.has(`${i},${j}`) || seen.size > 9000 || !free(i * G, j * G)) continue; seen.add(`${i},${j}`); if (Math.hypot(i * G - desk[0], j * G - desk[1]) < 1.7) met = true; q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
      expect(met, `${b.id}: walk to the keeper`).toBe(true);
      for (const f of b.folk) {
        expect(insideAt(d, cells, f.at[0], f.at[1], 0), `${b.id} ${f.at}`).toBe(!f.out);
        if (!f.sit) for (const x of f.out ? yardBoxes(d) : boxes) expect(f.at[0] > x.minX - 0.12 && f.at[0] < x.maxX + 0.12 && f.at[1] > x.minZ - 0.12 && f.at[1] < x.maxZ + 0.12, `${b.id}: ${f.who} at ${f.at} in ${d.items.find((i) => i.id === x.id)?.k ?? x.id}`).toBe(false);
      }
    }
  });
  it('people keep hours: someone is there in the day, a keeper at every counter, never more than a phone may draw', () => {
    expect(STREET_PHONE_FOLK).toBeLessThanOrEqual(PHONE_MAX_PEOPLE);
    for (const part of DAY_PARTS) {
      const out = STREET.flatMap((b) => b.folk.filter((f) => f.out).map((f) => ({ f, at: f.at, turn: b.t })));
      expect(folkSeats(out, part, true, 's').length).toBeLessThanOrEqual(STREET_PHONE_FOLK);
      for (const b of STREET) { const s = folkSeats(b.folk.filter((f) => !f.out).map((f) => ({ f, at: f.at, turn: 0 })), part, true, 's'); expect(s.length).toBeLessThanOrEqual(STREET_PHONE_FOLK); if (part !== 'night') expect(s.length, `${b.id} ${part}`).toBeGreaterThan(0); }
    }
    const counts = DAY_PARTS.map((p) => STREET.flatMap((b) => b.folk).filter((f) => f.when.includes(p)).length);
    expect(counts[2]).toBeGreaterThan(counts[3]); expect(new Set(counts).size).toBeGreaterThan(2);
  });
  it('every card has at least one page open today, and every page exists', () => {
    for (const b of STREET) { expect(cityOpensSplit(b.opens).open.length, b.id).toBeGreaterThan(0); for (const o of b.opens) expect(() => readFileSync(join(process.cwd(), 'app', o.href.split('?')[0], 'page.tsx')), o.href).not.toThrow(); }
  });
  it('each block of the street is under a phone\'s triangles, and each room under a home\'s', () => {
    for (const block of STREET_BLOCKS) expect(STREET.filter((b) => block.sites.some((s) => s.spot === b.spot)).reduce((a, b) => { const g = buildHome(b.make(), kit, { mode: 'yard' }); return a + g.solid.tris + g.glow.tris + g.shade.tris; }, 0)).toBeLessThan(45_000);
    for (const b of STREET) { const g = buildHome(b.make(), kit, { mode: 'inside' }); expect(g.solid.tris + g.glow.tris, b.id).toBeLessThan(26_000); }
  });
});
