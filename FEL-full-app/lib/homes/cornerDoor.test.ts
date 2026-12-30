// lane/homes-cities (homes.cornerDoor, 1): the Corner Store, the one old room whose door looks south, walked into like the thirteen others
import { describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { cityPieces } from '../adventure/city/cityBlocks';
import { cityStormDoors, stormRoomDoors } from '../adventure/city/cityStormside';
import { stormNearGeometry } from '../adventure/city/cityRestoreView';
import { DOORS_ALL, type DoorsOn } from '../adventure/city/cityDoors';
import { farGeometry, facadeGeometry } from '../adventure/city/cityView';
import { PieceIndex, citySolids } from '../adventure/city/cityWorld';
import type { HubWorld } from '../adventure/venice/hubWorld';
import { flat } from '../babylon/adventure/world/pieces';
import { doorwayOf, hollowOf, hollowQuads, hollowSolids, hollowSouthOf, inHollow, mirrorQuad, roomPoint } from './hollow';
import { keeperAt, keeperSeats } from './hollowFolk';
import { splitSeats } from '../babylon/visual/crowd/crowdLayout';
import { mountHollows } from './hollowView';
import { wrapCityWorld } from '../adventure/city/cityWorld';
import { buildHubWorld } from '../adventure/venice/hubWorld';
import { roofThings } from './blockDress';
import { dressedPieces, withStreetWorld } from './cityStreetView';
import { HOMES_CORNER_DOOR, homesCornerDoorOn } from './knobs';

const ON = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, stormside: true, life: true } as DoorsOn;
const pieces = cityPieces(ON), buildings = pieces.flatMap((p) => p.buildings), door = stormRoomDoors(ON)[0], h = hollowSouthOf(door, buildings)!;

describe('the Corner Store', () => {
  it('ships on (the owner\'s yes, 2026-12-29); the thirteen stay thirteen, and it fits inside its own block, its doorway in the south wall', () => {
    expect(HOMES_CORNER_DOOR).toBe(1); expect(homesCornerDoorOn()).toBe(true); expect(hollowOf(door, buildings)).toBeNull(); expect(h.id).toBe('sts.cornerstore');
    const b = h.host; expect(h.z).toBeCloseTo(b.maxZ, 5); expect(h.minX).toBeGreaterThanOrEqual(b.minX + 0.29); expect(h.maxX).toBeLessThanOrEqual(b.maxX - 0.29); expect(h.minZ).toBeGreaterThan(b.minZ + 0.29); expect(h.maxZ).toBeLessThan(b.maxZ);
  });
  it('from the street you reach the counter through the door and no other way', () => {
    const walls = hollowSolids(h), S = 0.25, way = doorwayOf(h).way, hit = (x: number, z: number) => walls.some((p) => p.top > 0.45 && x > p.minX - 0.3 && x < p.maxX + 0.3 && z > p.minZ - 0.3 && z < p.maxZ + 0.3), desk = roomPoint(h, h.spec.desk[0], h.spec.desk[1]), b = h.host;
    expect(inHollow(h, ...desk)).toBe(true); expect(desk[1]).toBeLessThan(h.z);
    const reach = (shut: boolean): boolean => { const seen = new Set<string>(), q: Array<[number, number]> = [[0, 8]]; let ok = false; while (q.length) { const [i, j] = q.pop()!, k = `${i},${j}`; if (seen.has(k)) continue; seen.add(k); const x = h.x + i * S, z = h.z + j * S; if (x < b.minX - 2 || x > b.maxX + 2 || z < b.minZ - 2 || z > b.maxZ + 3 || hit(x, z) || (shut && Math.abs(z - b.maxZ) < 0.3 && Math.abs(x - h.x) < way)) continue; if (Math.hypot(x - desk[0], z - desk[1]) < 1.6) ok = true; q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); } return ok; };
    expect(reach(false)).toBe(true); expect(reach(true)).toBe(false); const k = keeperAt(h); expect(k && inHollow(h, k.x, k.z)).toBe(true);
  });
  it('its keeper is a real body, never the flat picture a far crowd is made of, on a phone too', () => { for (const phone of [true, false]) expect(splitSeats(keeperSeats(h, 'midday', phone), 'desktop')).toMatchObject({ fans: [{}], cards: [] }); });
  it('with the street dressed too (homes.city), nothing on its roof stands in the room; on the roof it still stands', () => {
    const all = { ...ON, home: true, street: true } as DoorsOn, city = wrapCityWorld(buildHubWorld(), all), w = withStreetWorld(city, dressedPieces(cityPieces(all))), things = roofThings(cityPieces(all).flatMap((p) => p.buildings).find((b) => b.id === h.host.id)!); expect(things.some((t) => inHollow(h, (t.minX + t.maxX) / 2, (t.minZ + t.maxZ) / 2))).toBe(true);
    const mid = things.map((t) => [(t.minX + t.maxX) / 2, (t.minZ + t.maxZ) / 2, t.y1] as const); for (const [x, z, top] of mid) expect(w.source.groundY(x, z)).toBeCloseTo(top, 5);
    const whole = city.index.at(h.cx, h.cz).filter((p) => p.id === h.host.id); expect(whole.length).toBeGreaterThan(0); for (const p of whole) p.off = true; for (const [x, z] of mid) if (inHollow(h, x, z)) expect(w.source.groundY(x, z)!).toBeLessThan(1); for (const p of whole) p.off = false;
  });
  it('its new wall has the doorway where the street has it; a mirrored quad comes back the same', () => { const { wall } = hollowQuads(h), at = h.x - h.cx, covers = (x: number, y: number) => wall.some((q) => x > q.p[0][0] && x < q.p[2][0] && y > q.p[0][1] && y < q.p[2][1]); expect(covers(at, 1.5)).toBe(false); expect(covers(at + 1.6, 1.5)).toBe(true); const q = { p: [[1, 2, 3], [4, 2, 3], [4, 5, 3], [1, 5, 3]], n: [0, 0, 1], c: [1], uv: [] }; expect(mirrorQuad(mirrorQuad(q))).toEqual(q); });
  it('a solid block from afar, walls with a door on foot, its shop front goes with the wall, and all of it is given back', () => {
    const scene = new Scene(new NullEngine()), root = new TransformNode('r', scene), cam = new FreeCamera('c', new Vector3(0, 3, 0), scene); scene.activeCamera = cam;
    farGeometry(ON).mesh('city_far_ground', scene); facadeGeometry(pieces.filter((p) => p.district === 'stormside')).mesh('city_facades', scene, true);
    const front = stormNearGeometry(cityStormDoors(ON).filter((d) => d.id === 'sts.cornerstore')).mesh('city_restore_near', scene), was = front.getVerticesData('position')!, mine = new Map<number, number[]>();
    vi.spyOn(scene.getEngine(), 'updateDynamicVertexBuffer').mockImplementation((b, data, off = 0) => { if (b === front.getVertexBuffer('position')!.getBuffer()) mine.set(off / 12, [...(data as Float32Array)]); });
    const index = new PieceIndex([flat('floor', -200, 1200, -500, 700, 0), ...citySolids(ON)]), mount = (south: boolean) => mountHollows({ scene, parent: root, world: { index } as unknown as HubWorld, doors: [door], buildings, south, away: () => false }); expect(mount(false)).toBeNull();
    const m = mount(true)!, y = () => index.groundY(h.cx, h.maxZ - 3), at = (x: number, py: number, z: number) => { for (let i = 0; i < 40; i++) { cam.position.set(x, py + 2, z + 4); m.frame(1 / 60, x, py, z); } };
    expect(y()).toBe(h.host.h); at(h.x, 0, h.z + 5); expect(m.stats().ready).toBe('sts.cornerstore'); expect(y()).toBeLessThan(1.2); expect(m.indoors()).toBeNull(); expect(mine.size).toBeGreaterThan(4); const face = scene.getMeshByName('venue_props_hollow_face_city_restore_near')!, wall = scene.getMeshByName('venue_props_hollow_face_city_far_ground')!; expect(face).not.toBeNull(); expect(wall).not.toBeNull();
    const n = wall.getVerticesData('normal')!, p = wall.getVerticesData('position')!, idx = wall.getIndices()!; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], cz = (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[a]); expect(n[a + 2]).toBe(1); expect(cz * n[a + 2]).toBeLessThan(0); }   // as the city winds every wall
    at(h.x, 0, h.z - 4); expect(m.indoors()).toBe('sts.cornerstore'); const d = roomPoint(h, h.spec.desk[0], h.spec.desk[1]); expect(m.spot(d[0], d[1], 5)?.id).toBe('room.sts.cornerstore'); expect(m.savePos()).toMatchObject({ x: h.back[0], z: h.back[1], yaw: 0 });
    m.dispose(); expect(y()).toBe(h.host.h); for (const [v, now] of mine) expect(now).toEqual([...Float32Array.from(was.slice(v * 3, v * 3 + 12))]); expect(scene.meshes.filter((q) => /hollow|city_room/.test(q.name))).toEqual([]);
  });
});
