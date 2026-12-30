import { describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { cityPieces } from '../adventure/city/cityBlocks';
import { artsRoomDoors } from '../adventure/city/cityArts';
import { sportsRoomDoors } from '../adventure/city/citySports';
import { houseRoomDoors } from '../adventure/city/cityHouseRooms';
import { edgesRoomDoors } from '../adventure/city/cityEdges';
import { stormRoomDoors } from '../adventure/city/cityStormside';
import { DOORS_ALL, type DoorsOn } from '../adventure/city/cityDoors';
import { farGeometry, facadeGeometry } from '../adventure/city/cityView';
import { PieceIndex, citySolids } from '../adventure/city/cityWorld';
import type { HubWorld } from '../adventure/venice/hubWorld';
import { flat } from '../babylon/adventure/world/pieces';
import { HOLLOW, NO_DOORWAY, cutFace, hollowOf, hollowQuads, hollowSolids, inHollow, roomPoint, type FaceQuad, type Hollow } from './hollow';
import { mountHollows } from './hollowView';
import { HOMES_DOORS } from './knobs';

const ON = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, stormside: true, life: true } as DoorsOn;
const pieces = cityPieces(ON), buildings = pieces.flatMap((p) => p.buildings), doors = [...artsRoomDoors(ON), ...sportsRoomDoors(ON), ...houseRoomDoors(ON), ...edgesRoomDoors(ON), ...stormRoomDoors(ON)];
const all = doors.map((d) => hollowOf(d, buildings)).filter((h): h is Hollow => !!h);

describe('the older rooms in their own buildings', () => {
  it('ships on (the owner\'s yes, 2026-12-29); thirteen rooms fit, each inside its building, its doorway in its own wall', () => {
    expect(HOMES_DOORS).toBe(1);
    expect(all.map((h) => h.id).sort()).toEqual(['cs.dojo', 'ev.hall', 'ev.print', 'ev.teachers', 'nx.classroom', 'nx.helpdesk', 'sr.chair', 'sr.cinema', 'sr.cypher', 'sr.maker', 'sr.records', 'sr.studio', 'sr.theatre']);
    for (const h of all) {
      const b = h.host; expect(h.minX, h.id).toBeGreaterThanOrEqual(b.minX + 0.29); expect(h.maxX, h.id).toBeLessThanOrEqual(b.maxX - 0.29); expect(h.minZ).toBeGreaterThan(b.minZ); expect(h.maxZ).toBeLessThan(b.maxZ - 0.29);
      expect(h.x - HOLLOW.half).toBeGreaterThan(h.minX + 0.3); expect(h.x + HOLLOW.half).toBeLessThan(h.maxX - 0.3); expect(b.h).toBeGreaterThan(HOLLOW.cut); expect(NO_DOORWAY.has(h.id)).toBe(false);
    }
  });
  it('from the street you reach the desk through the door and no other way, and nothing can be walked out of', () => {
    for (const h of all) {
      const walls = hollowSolids(h), M = 0.3, S = 0.25, hit = (x: number, z: number, m: number) => walls.some((p) => p.top > 0.45 && x > p.minX - m && x < p.maxX + m && z > p.minZ - m && z < p.maxZ + m);
      const desk = roomPoint(h, h.spec.desk[0], h.spec.desk[1]), b = h.host, reach = (shut: boolean): boolean => {
        const seen = new Set<string>(), q: Array<[number, number]> = [[0, -8]]; let ok = false;   // steps from the door; the street side of the house only
        while (q.length) { const [i, j] = q.pop()!, k = `${i},${j}`; if (seen.has(k)) continue; seen.add(k); const x = h.x + i * S, z = h.z + j * S;
          if (x < b.minX - 2 || x > b.maxX + 2 || z < b.minZ - 3 || z > b.maxZ + 2 || hit(x, z, M) || (shut && Math.abs(z - b.minZ) < 0.3 && Math.abs(x - h.x) < HOLLOW.way)) continue;
          if (Math.hypot(x - desk[0], z - desk[1]) < 1.6) ok = true; q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
        return ok; };
      expect(reach(false), h.id).toBe(true); expect(reach(true), `${h.id}, door shut`).toBe(false);
    }
  });
  it('the room keeps everything it had but its door wall and the way-out ring, and its new wall has the doorway where the building has it', () => {
    for (const h of all) {
      const { room, wall } = hollowQuads(h), hd = h.spec.d / 2, at = h.cx - h.x;
      expect(room.some((q) => q.n[2] === -1 && q.p.every((p) => p[2] > hd - 0.02))).toBe(false); expect(room.length).toBeGreaterThan(20);   // floor, ceiling, three walls, the desk's ring
      const covers = (x: number, y: number) => wall.some((q) => x > q.p[0][0] && x < q.p[2][0] && y > q.p[0][1] && y < q.p[2][1]);
      expect(covers(at, 1.5), h.id).toBe(false); expect(covers(at + HOLLOW.half + 0.6, 1.5), h.id).toBe(true); expect(covers(at, 4)).toBe(true); expect(covers(at + HOLLOW.half + 2, 1.7), 'a window').toBe(false);
    }
  });
  it('a street wall cut for a room loses nothing: the same area, the same picture', () => {
    const q: FaceQuad = { p: [[0, 0.4, 5], [20, 0.4, 5], [20, 12, 5], [0, 12, 5]], n: [0, 0, -1], c: [1, 1, 1, 1], uv: [[0, 0.1], [5, 0.1], [5, 3], [0, 3]] }, a = cutFace(q, { x0: 4, x1: 14, y0: 0, y1: 4 });
    const area = (l: FaceQuad[]) => l.reduce((n, f) => n + (f.p[2][0] - f.p[0][0]) * (f.p[2][1] - f.p[0][1]), 0); expect(area(a.cut)).toBeCloseTo(10 * 3.6, 6); expect(area([...a.cut, ...a.rest])).toBeCloseTo(20 * 11.6, 6);
    for (const f of [...a.cut, ...a.rest]) for (let i = 0; i < 4; i++) { expect(f.uv[i][0]).toBeCloseTo(f.p[i][0] / 4, 6); expect(f.uv[i][1]).toBeCloseTo(0.1 + ((f.p[i][1] - 0.4) / 11.6) * 2.9, 6); }
    expect(cutFace(q, { x0: 30, x1: 40, y0: 0, y1: 4 }).rest).toEqual([q]);
  });
});

describe('walking up, in, out and flying over', () => {
  const setup = () => {
    const scene = new Scene(new NullEngine()), root = new TransformNode('r', scene), cam = new FreeCamera('c', new Vector3(0, 3, 0), scene); scene.activeCamera = cam;
    const far = farGeometry(ON).mesh('city_far_ground', scene), h = all.find((q) => q.id === 'sr.studio')!, fac = facadeGeometry(pieces.filter((p) => p.district === 'soundcheck')).mesh('city_facades', scene, true);
    const index = new PieceIndex([flat('floor', -200, 1200, -500, 700, 0), ...citySolids(ON)]), mine = new Map<number, number[]>(), was = far.getVerticesData('position')!;
    vi.spyOn(scene.getEngine(), 'updateDynamicVertexBuffer').mockImplementation((b, data, off = 0) => { if (b === far.getVertexBuffer('position')!.getBuffer()) mine.set(off / 12, [...(data as Float32Array)]); });
    const m = mountHollows({ scene, parent: root, world: { index } as unknown as HubWorld, doors, buildings, away: () => false })!;
    const at = (x: number, y: number, z: number, n = 40) => { for (let i = 0; i < n; i++) { cam.position.set(x, y + 2, z - 4); m.frame(1 / 60, x, y, z); } };
    return { scene, far, fac, h, index, mine, was, m, at };
  };
  it('is a solid house from afar and from the air, walls with a door on foot, and a solid house again when you have gone', () => {
    const { h, index, m, at } = setup(), y = () => index.groundY(h.cx, h.minZ + 3);
    expect(y()).toBe(h.host.h); at(h.x, 0, h.z - 60); expect(y()).toBe(h.host.h);
    at(h.x, 0, h.z - 5); expect(y()).toBeLessThan(0.5); expect(m.stats().ready).toBe('sr.studio'); expect(m.indoors()).toBeNull(); expect(m.spot(h.x, h.z - 2.5, 1)).toBeUndefined();
    at(h.x, 0, h.z + 4); expect(m.indoors()).toBe('sr.studio'); expect(inHollow(h, h.x, h.z + 4)).toBe(true); const d = roomPoint(h, h.spec.desk[0], h.spec.desk[1]); expect(m.spot(d[0], d[1], 5)?.id).toBe('room.sr.studio'); expect(m.savePos()).toMatchObject({ x: h.back[0], z: h.back[1] });
    at(h.x, 0, h.z - 5); expect(m.indoors()).toBeNull(); at(h.x, 12, h.z - 5); expect(y()).toBe(h.host.h); expect(m.stats().ready).toBeNull(); m.dispose(); expect(y()).toBe(h.host.h);
  });
  it('takes only this wall out of the big mesh, and gives back exactly what it took', () => {
    const { h, scene, mine, was, m, at } = setup(); at(h.x, 0, h.z - 5); expect(mine.size).toBeGreaterThan(0); expect(mine.size).toBeLessThan(8);
    for (const [v, now] of mine) { expect(now.every((n) => n === -50)).toBe(true); for (let i = 0; i < 4; i++) expect(Math.abs(was[(v + i) * 3 + 2] - h.host.minZ)).toBeLessThan(0.2); }
    expect(scene.meshes.some((q) => q.name === 'venue_props_hollow_face_city_far_ground')).toBe(true); expect(scene.meshes.some((q) => q.name === 'venue_props_hollow_face_city_facades')).toBe(true);
    m.dispose(); for (const [v, now] of mine) expect(now).toEqual([...Float32Array.from(was.slice(v * 3, v * 3 + 12))]); expect(scene.meshes.filter((q) => /hollow|city_room/.test(q.name))).toEqual([]);
  });
  it('the city made its near walls anew while you stood at the door: the new ones are cut too', () => {
    const { h, scene, fac, m, at } = setup(); at(h.x, 0, h.z - 5); fac.dispose(); at(h.x, 0, h.z - 5, 1); expect(scene.getMeshByName('venue_props_hollow_face_city_facades')).toBeNull();
    facadeGeometry(pieces.filter((p) => p.district === 'soundcheck')).mesh('city_facades', scene, true); at(h.x, 0, h.z - 5, 1); expect(scene.getMeshByName('venue_props_hollow_face_city_facades')).not.toBeNull(); m.dispose();
  });
});
