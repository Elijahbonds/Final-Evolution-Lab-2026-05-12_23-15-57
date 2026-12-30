// QUALITY PASS 11 — the rooms' dressing (city.dressRooms, ships 0). Held here:
//   * off, a room is the one mesh it was; on, at most two more meshes and two more materials, no texture, all given back
//   * every room you can go into today has a theme, and its dressing is under the triangle cap
//   * NOTHING is solid: a room's solids are the same list with the switch on, so the dressing cannot trap anyone
//   * every raised piece is inside the walls, touches nothing the room already has, keeps off the door, and stands clear of both
//     rings, the arrival spot and the straight walks between them (door to desk, desk to door)
//   * a theme is plain data (it survives JSON) and the same input builds the same output
// How any of it LOOKS is the owner's eye on real frames: nothing here says it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NullEngine, Scene } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { DOORS_ALL, doorsOnList, type DoorsOn } from '../cityDoors';
import { cityDarkArches } from '../cityArches';
import { cityServiceDoors } from '../cityServices';
import { ARTS_ROOMS, artsRoomDoors, cityArtsDoors } from '../cityArts';
import { SPORTS_ROOMS, citySportsDoors, sportsRoomDoors } from '../citySports';
import { EDGES_ROOMS, cityEdgesDoors, edgesRoomDoors } from '../cityEdges';
import { CORNER_STORE_ROOM, cityStormDoors, stormRoomDoors } from '../cityStormside';
import { cityLifeDoors } from '../cityLifePlaces';
import { HOUSE_ROOMS, houseRoomDoors } from '../cityHouseRooms';
import { CITY_DRESS_ROOMS, cityDressRoomsOn } from '../cityDressSwitches';
import { ROOM_DRESS_THEMES, ROOM_THEME_OF, roomDressThemeOf } from '../cityRoomDressSpecs';
import { DOOR_W, ROOM_H, ROOM_MAX_TRIS, ROOM_RING_R, entryAt, exitAt, roomBoxes, roomSolids, roomTris, type RoomSpec } from './roomKit';
import { mountRoom } from './roomView';
import {
  ROOM_DRESS_ADDS, ROOM_DRESS_COLS, ROOM_DRESS_FLAT_Y, ROOM_DRESS_HEAD_Y, ROOM_DRESS_KINDS, ROOM_DRESS_LANE, ROOM_DRESS_MAX_TRIS, ROOM_DRESS_RING_GAP,
  roomDressDraw, roomDressGeometry, roomDressTris, roomWalkLines, type DressBox, type RoomDressTheme,
} from './roomDress';

const ROOT = process.cwd();
/** These ship on since 2026-12-30 (the owner's pick); each test here says which it wants, so it starts from all of them off. */
const allOff = (): void => { setFeelUser(true); setFeelSession(null); for (const id of ['city.dressKit', 'city.dressAll', 'city.districtDressed', 'city.dressCrossroads', 'city.dressRooms', 'city.worldEvents', 'city.peopleReact', 'city.peopleRemember', 'city.peopleGreetLines']) setFeelOverride(id, 0); };
beforeEach(allOff);
afterEach(() => resetFeelForTests());
const on = (...ids: string[]): void => { setFeelUser(true); setFeelSession(null); for (const id of ids) setFeelOverride(id, 1); };

/** Every room there is, from the five sets that hold them. */
const ROOMS: Readonly<Record<string, RoomSpec>> = { ...ARTS_ROOMS, ...SPORTS_ROOMS, ...EDGES_ROOMS, [CORNER_STORE_ROOM.id]: CORNER_STORE_ROOM, ...HOUSE_ROOMS };
const EVERY: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, life: true, stormside: true };
const raised = (b: DressBox): boolean => b.y1 > ROOM_DRESS_FLAT_Y;
const distToRect = (x: number, z: number, r: Pick<DressBox, 'minX' | 'maxX' | 'minZ' | 'maxZ'>): number => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));

describe('the switch', () => {
  it('ships on (owner 2026-12-30); off, a room is the one mesh and one material it was', () => {
    expect(CITY_DRESS_ROOMS).toBe(1); expect(cityDressRoomsOn()).toBe(false);
    const k = FEEL_KNOBS.find((q) => q.id === 'city.dressRooms')!;
    expect(k.def).toBe(1); expect(k.group).toBe('City · quality pass 11'); expect(k.label + k.hint).not.toMatch(/['"]/);
    const s = new Scene(new NullEngine()); void s.defaultMaterial;
    const before = { meshes: s.meshes.length, materials: s.materials.length, textures: s.textures.length };
    for (const spec of Object.values(ROOMS)) {
      const v = mountRoom(s, spec, [0, 0]);
      expect(s.meshes.length - before.meshes, spec.id).toBe(1); expect(s.materials.length - before.materials, spec.id).toBe(1);
      expect(s.meshes.some((m) => m.name.includes('room_dress')), spec.id).toBe(false);
      v.dispose();
      expect({ meshes: s.meshes.length, materials: s.materials.length, textures: s.textures.length }).toEqual(before);
    }
    // the dressing is mounted in one place, behind the switch
    const view = fs.readFileSync(path.join(ROOT, 'lib/adventure/city/interior/roomView.ts'), 'utf8');
    expect(view.match(/mountRoomDress\(/g)).toHaveLength(1);
    expect(view).toMatch(/const theme = cityDressRoomsOn\(\) \? roomDressThemeOf\(spec\.id\) : undefined;/);
    expect(view.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '').match(/new Mesh\(/g)).toHaveLength(1);
  });
  it('on: at most two more meshes and two more materials a room, no texture, never picked, all given back', () => {
    const s = new Scene(new NullEngine()); void s.defaultMaterial;
    const before = { meshes: s.meshes.length, materials: s.materials.length, textures: s.textures.length };
    on('city.dressRooms');
    for (const spec of Object.values(ROOMS)) {
      const v = mountRoom(s, spec, [1152, 600]);
      const add = { meshes: s.meshes.length - before.meshes - 1, materials: s.materials.length - before.materials - 1, textures: s.textures.length - before.textures };
      expect(add.meshes, spec.id).toBeGreaterThanOrEqual(1); expect(add.meshes, spec.id).toBeLessThanOrEqual(ROOM_DRESS_ADDS.meshes);
      expect(add.materials, spec.id).toBeLessThanOrEqual(ROOM_DRESS_ADDS.materials); expect(add.textures).toBe(ROOM_DRESS_ADDS.textures);
      for (const m of s.meshes) { expect(m.isPickable, m.name).toBe(false); expect(m.name.startsWith('venue_props_city_room_'), m.name).toBe(true); expect(m.parent, m.name).toBe(v.root); }
      v.dispose();
      expect({ meshes: s.meshes.length, materials: s.materials.length, textures: s.textures.length }, spec.id).toEqual(before);
    }
    expect(ROOM_DRESS_ADDS).toEqual({ meshes: 2, materials: 2, textures: 0 });
    const src = fs.readFileSync(path.join(ROOT, 'lib/adventure/city/interior/roomDress.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    expect(src).not.toMatch(/\.glb|\.ktx2|\.png|\.jpg|SceneLoader|ImportMesh|new Texture\(|DynamicTexture/);
    expect(src.match(/new StandardMaterial\(/g)).toHaveLength(1); expect(src.match(/new Mesh\(/g)).toHaveLength(1);   // one line, run for the lit mesh and for the lamp light
  });
});

describe('the audit: which doors have a room behind them', () => {
  it('23 rooms today, each behind a door that is there, and every one has a theme; no new room was added', () => {
    const rooms = [...artsRoomDoors(EVERY), ...sportsRoomDoors(EVERY), ...edgesRoomDoors(EVERY), ...stormRoomDoors(EVERY), ...houseRoomDoors(EVERY)];
    expect(rooms.map((r) => r.id).sort()).toEqual(Object.keys(ROOMS).sort());
    expect(Object.keys(ROOMS)).toHaveLength(23);
    expect(Object.keys(ROOM_THEME_OF).sort()).toEqual(Object.keys(ROOMS).sort());
    for (const id of Object.keys(ROOMS)) { expect(ROOMS[id].id, id).toBe(id); expect(roomDressThemeOf(id), id).toBeTruthy(); }
    for (const [id, t] of Object.entries(ROOM_DRESS_THEMES)) { expect(t.id).toBe(id); expect(Object.values(ROOM_THEME_OF).includes(id), id).toBe(true); }
    expect(roomDressThemeOf('no.such.room')).toBeUndefined(); expect(roomDressThemeOf(null)).toBeUndefined();
    // the doors of the city with every family on, by family, and how many of each lead into a room (the rest are a front and a card)
    const withRoom = new Set(rooms.map((r) => r.id));
    const fam: Record<string, ReadonlyArray<{ id: string }>> = {
      'C2 games': doorsOnList(EVERY), 'dark arches': cityDarkArches(EVERY), services: cityServiceDoors(EVERY), arts: cityArtsDoors(EVERY), sports: citySportsDoors(EVERY),
      edges: cityEdgesDoors(EVERY), stormside: cityStormDoors(EVERY), 'life places': cityLifeDoors(EVERY),
    };
    const line = Object.entries(fam).map(([k, v]) => `${k} ${v.filter((d) => withRoom.has(d.id)).length} of ${v.length}`).join(', ');
    console.info(`[quality pass 11] doors that lead into a room: ${line}; rooms by district: ${[...new Set(rooms.map((r) => r.district))].map((d) => `${d} ${rooms.filter((r) => r.district === d).length}`).join(', ')}`);
    expect(fam.arts.filter((d) => withRoom.has(d.id))).toHaveLength(9); expect(fam.sports.filter((d) => withRoom.has(d.id))).toHaveLength(5);
    expect(fam.edges.filter((d) => withRoom.has(d.id))).toHaveLength(2); expect(fam.services.filter((d) => withRoom.has(d.id))).toHaveLength(6);
    expect(fam.stormside.filter((d) => withRoom.has(d.id))).toHaveLength(1);
    for (const k of ['C2 games', 'dark arches', 'life places']) expect(fam[k].filter((d) => withRoom.has(d.id)), k).toHaveLength(0);
    // the districts with no room at all today
    const districts = new Set(rooms.map((r) => r.district));
    for (const d of ['market', 'dawnline', 'yard', 'skyfield']) expect(districts.has(d), d).toBe(false);
  });
});

describe('every room, dressed', () => {
  for (const [id, spec] of Object.entries(ROOMS)) {
    it(`${id}: under the cap; every raised piece inside the walls, off what is there, off the door, clear of the rings and the walks`, () => {
      const theme = roomDressThemeOf(id)!, d = roomDressDraw(spec, theme), hw = spec.w / 2, hd = spec.d / 2, h = spec.h ?? ROOM_H;
      expect(roomDressTris(d)).toBeLessThanOrEqual(ROOM_DRESS_MAX_TRIS); expect(roomDressTris(d)).toBeGreaterThan(100);
      expect(roomTris(spec) + roomDressTris(d), 'with the room').toBeLessThanOrEqual(ROOM_MAX_TRIS);
      expect(d.placed.length, 'placed').toBeGreaterThanOrEqual(8);
      expect(new Set(d.placed.map((p) => p.kind)).size, 'kinds').toBeGreaterThanOrEqual(4);
      expect(d.dropped.length, `dropped ${d.dropped.map((q) => `${q.kind}: ${q.why}`).join('; ')}`).toBeLessThanOrEqual(3);
      const own = roomBoxes(spec).boxes.filter((b) => b.y1 > 0.14 + 1e-6), exit = exitAt(spec), entry = entryAt(spec), lines = roomWalkLines(spec);
      expect(lines).toHaveLength(3);
      d.boxes.forEach((b, i) => {
        const tag = `${b.kind} at ${b.minX.toFixed(2)},${b.minZ.toFixed(2)} y ${b.y0}..${b.y1}`;
        expect(b.color, tag).toMatch(/^#[0-9A-F]{6}$/); expect(b.color, `${tag} magenta`).not.toBe('#FF00FF');
        expect(b.maxX > b.minX && b.maxZ > b.minZ && b.y1 > b.y0, tag).toBe(true);
        expect(b.minX >= -hw - 0.001 && b.maxX <= hw + 0.001 && b.minZ >= -hd - 0.001 && b.maxZ <= hd + 0.001 && b.y0 >= 0 && b.y1 <= h, `${tag} outside the room`).toBe(true);
        if (!raised(b)) return;
        // nothing of the room's own inside it, and no other piece of the dressing (a piece's own boxes may touch)
        for (const o of own) expect(b.y0 < o.y1 - 0.001 && b.y1 > o.y0 + 0.001 && b.minX < o.maxX - 0.001 && b.maxX > o.minX + 0.001 && b.minZ < o.maxZ - 0.001 && b.maxZ > o.minZ + 0.001, `${tag} in the room's own piece`).toBe(false);
        // the door: nothing beside or over it
        expect(b.maxZ > hd - 1.2 && b.minX < DOOR_W / 2 + 0.5 && b.maxX > -DOOR_W / 2 - 0.5 && b.kind !== 'band', `${tag} at the door`).toBe(false);
        if (b.y0 >= ROOM_DRESS_HEAD_Y) return;
        expect(distToRect(spec.desk[0], spec.desk[1], b), `${tag} in the desk ring`).toBeGreaterThanOrEqual(ROOM_RING_R + ROOM_DRESS_RING_GAP - 0.001);
        expect(distToRect(exit[0], exit[1], b), `${tag} in the way out ring`).toBeGreaterThanOrEqual(ROOM_RING_R + ROOM_DRESS_RING_GAP - 0.001);
        // the walks, door to desk and desk to door: sampled every 5 cm, a body's width clear each side
        for (const [p, q] of [[entry, spec.desk], [spec.desk, exit], [entry, exit]] as const) {
          const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / 0.05));
          for (let j = 0; j <= n; j++) {
            const dist = distToRect(p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n, b);
            if (dist < ROOM_DRESS_LANE - 0.01) expect(dist, `${tag} on a walk (box ${i})`).toBeGreaterThanOrEqual(ROOM_DRESS_LANE - 0.01);
          }
        }
      });
    });
  }
  it('nothing is solid: a room\'s solids are the same with the switch on, and no solid is a dressing piece', () => {
    for (const spec of Object.values(ROOMS)) {
      const off = JSON.stringify(roomSolids(spec, [1152, 600]));
      on('city.dressRooms');
      const onSolids = roomSolids(spec, [1152, 600]);
      expect(JSON.stringify(onSolids), spec.id).toBe(off);
      resetFeelForTests();
      // and the room kit's own data is not touched: the spec's item list is what it was
      const before = JSON.stringify(spec);
      roomDressDraw(spec, roomDressThemeOf(spec.id)!);
      expect(JSON.stringify(spec), spec.id).toBe(before);
    }
    const src = fs.readFileSync(path.join(ROOT, 'lib/adventure/city/interior/roomDress.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    expect(src).not.toMatch(/roomSolids|GroundPiece|block\(|world\/pieces/);
  });
  it('every kind of piece is in a theme and placed in a room; each theme has its own palette and words', () => {
    const placed = new Set<string>(), inTheme = new Set<string>(), words = new Set<string>();
    for (const [id, spec] of Object.entries(ROOMS)) for (const p of roomDressDraw(spec, roomDressThemeOf(id)!).placed) placed.add(p.kind);
    for (const t of Object.values(ROOM_DRESS_THEMES)) {
      for (const p of t.pieces) {
        inTheme.add(p.kind);
        expect(p.cols.length, `${t.id} ${p.kind}`).toBeGreaterThanOrEqual(ROOM_DRESS_COLS[p.kind].length === 3 ? 3 : ROOM_DRESS_COLS[p.kind].length);
        for (const c of p.cols) expect(c.startsWith('room.') || !!t.palette[c], `${t.id} ${p.kind} ${c}`).toBe(true);
      }
      for (const hex of Object.values(t.palette)) expect(hex, t.id).toMatch(/^#[0-9A-F]{6}$/);
      expect(words.has(t.identity.palette) || words.has(t.identity.motif), t.id).toBe(false);
      words.add(t.identity.palette); words.add(t.identity.motif);
    }
    for (const k of ROOM_DRESS_KINDS) { expect(inTheme.has(k), k).toBe(true); expect(placed.has(k), k).toBe(true); }
    expect(Object.keys(ROOM_DRESS_COLS).sort()).toEqual([...ROOM_DRESS_KINDS].sort());
    expect(Object.keys(ROOM_DRESS_THEMES)).toHaveLength(10);
  });
  it('a theme is data: it survives JSON and builds the same dressing; two builds are the same build; five quads a box', () => {
    for (const [id, spec] of Object.entries(ROOMS)) {
      const theme = roomDressThemeOf(id)!, copy = JSON.parse(JSON.stringify(theme)) as RoomDressTheme;
      const a = roomDressDraw(spec, theme), b = roomDressDraw(spec, copy), c = roomDressDraw(spec, theme);
      expect(b).toEqual(a); expect(c).toEqual(a);
      const lit = roomDressGeometry(a.boxes, 'lit'), glow = roomDressGeometry(a.boxes, 'glow');
      expect((lit.indices.length + glow.indices.length) / 3).toBe(roomDressTris(a));
      expect(lit.positions.length / 3).toBe(a.boxes.filter((q) => q.mesh === 'lit').length * 20);
      for (const v of [...lit.positions, ...glow.positions, ...lit.colors, ...glow.colors]) expect(Number.isFinite(v)).toBe(true);
    }
  });
  it('the control: a piece asked for on the walk is refused (the rule is what keeps the walks clear)', () => {
    const spec = ROOMS['ev.hall'];
    const theme: RoomDressTheme = { id: 't', identity: { palette: '', motif: '' }, palette: { a: '#102030' }, pieces: [{ kind: 'counter', wall: 'door', tries: [0.5], cols: ['a', 'a'] }, { kind: 'lamp', wall: 'door', tries: [0.5, 0.42, 0.58], cols: ['a', 'a'] }] };
    const d = roomDressDraw(spec, theme);
    expect(d.placed).toEqual([]); expect(d.dropped.map((q) => q.kind)).toEqual(['counter', 'lamp']);
    for (const q of d.dropped) expect(q.why).toMatch(/the door|ring|walk|arrival/);
  });
  it('the docs name the switch, the nine kinds and the ten themes', () => {
    const doc = fs.readFileSync(path.join(ROOT, 'docs/FEEL-PANEL.md'), 'utf8');
    const at = doc.indexOf('## quality pass 11'), end = doc.indexOf('## quality pass 15');
    const section = doc.slice(at, end > at ? end : undefined);
    expect(section).toContain('`city.dressRooms`');
    for (const k of ROOM_DRESS_KINDS) expect(section, k).toContain(`\`${k}\``);
    for (const t of Object.keys(ROOM_DRESS_THEMES)) expect(section, t).toContain(`\`${t}\``);
  });
});
