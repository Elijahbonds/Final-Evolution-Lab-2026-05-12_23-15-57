// lane/homes-cities (city.storeDoor, ships 0): the Build Store's building, made here from the owner's picture: it fits its place in the row, every face looks the right way, it is cheap, and it is solid
import { describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import { cityPieces } from './cityBlocks';
import { DOORS_ALL, type DoorsOn } from './cityDoors';
import { wrapCityWorld } from './cityWorld';
import { buildHubWorld } from '../venice/hubWorld';
import { wallMarks } from '@/lib/homes/wallMarks';
import { STORE_BLOCK, STORE_DOOR } from './storeDoor';
import { SHOP, shopFaces, shopNeon, shopSolids } from './storeShop';
import { standInDoor } from './storeDoorModel';
import { mountStoreDoorView } from './storeDoorView';

const ON = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, stormside: true, life: true } as DoorsOn;
const all = [...shopFaces(), ...shopNeon()], piece = cityPieces(ON).find((q) => q.buildings.some((b) => b.id === STORE_BLOCK))!, host = piece.buildings.find((b) => b.id === STORE_BLOCK)!;
describe('the Build Store building', () => {
  it('stands inside the building it is in, over its roof, clear of every other mark on the wall and every lamp and tree', () => {
    const x0 = STORE_DOOR.x - SHOP.half - 0.3, x1 = STORE_DOOR.x + SHOP.half + 0.3; expect(x0).toBeGreaterThan(host.minX + 1); expect(x1).toBeLessThan(host.maxX - 1); expect(STORE_DOOR.z + SHOP.depth).toBeLessThan(host.maxZ); expect(SHOP.h - 0.3).toBeGreaterThan(host.h);
    for (const m of wallMarks(ON)) expect(m.maxX > x0 && m.minX < x1 && m.maxZ > host.minZ - 2.2 && m.minZ < host.minZ + 0.1, JSON.stringify(m)).toBe(false);
    for (const p of cityPieces(ON).flatMap((q) => q.props)) expect(p.x > x0 && p.x < x1 && p.z > STORE_DOOR.z - 2.2 && p.z < host.maxZ, `${p.kind} ${p.x} ${p.z}`).toBe(false);
  });
  it('every face is wound the way its normal says (else it is not drawn), and none is behind the wall\'s own windows but the roof', () => {
    for (const { p, n } of all) { const u = p[1].map((v, i) => v - p[0][i]), w = p[2].map((v, i) => v - p[0][i]), c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; expect(c[0] * n[0] + c[1] * n[1] + c[2] * n[2], JSON.stringify(p)).toBeLessThan(0); }
    for (const { p } of all) if (p.some((q) => q[1] < 10)) for (const q of p) expect(q[2]).toBeLessThanOrEqual(0);
  });
  it('the doorway is left open, and the awning is over your head', () => {
    for (const { p, n } of shopFaces()) if (n[2] === -1) { const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); expect(Math.max(...xs) > -SHOP.door && Math.min(...xs) < SHOP.door && Math.min(...ys) < STORE_DOOR.h - 0.3).toBe(false); }
    expect(SHOP.awning.lo - 0.3).toBeGreaterThan(3.4); expect(STORE_DOOR.z + SHOP.awning.out).toBeGreaterThan(STORE_DOOR.ring[1]);
  });
  it('is cheap: four draws, two materials, under 1,600 triangles', () => {
    const scene = new Scene(new NullEngine()), n = scene.materials.length, d = standInDoor(scene, new TransformNode('p', scene)); expect(scene.meshes.length).toBe(4); expect(scene.materials.length - n).toBe(2); const tris = scene.meshes.reduce((a, m) => a + m.getTotalIndices() / 3, 0); expect(tris).toBeLessThan(1600);
    d.setOpen(1); expect(scene.getTransformNodeByName('city_store_door_hinge')!.rotation.y).toBeLessThan(-1); d.setOpen(0); expect(scene.getTransformNodeByName('city_store_door_hinge')!.rotation.y).toBeCloseTo(0, 6); d.dispose(); expect(scene.meshes.length).toBe(0); expect(scene.materials.length).toBe(n);
  });
  it('its front is solid and its roof is stood on; the doorstep and the ring are as they were', () => {
    const w = wrapCityWorld(buildHubWorld(), ON), { x, z } = STORE_DOOR; expect(w.source.groundY(x, z - 0.4)).toBeLessThan(0.45);
    const scene = new Scene(new NullEngine()), v = mountStoreDoorView({ scene, parent: new TransformNode('r', scene), tier: 'mobile', away: () => false, ground: w.index }); expect(shopSolids().length).toBe(1);
    expect(w.source.groundY(x, z - 0.4)).toBeCloseTo(SHOP.h - 0.3, 5); expect(w.source.groundY(x + 4, z + 9)).toBeCloseTo(SHOP.h - 0.3, 5); expect(w.source.groundY(x + 6, z - 0.4)).toBeLessThan(0.45); expect(w.source.groundY(x, z - 0.7)).toBeLessThan(0.45); expect(w.source.groundY(STORE_DOOR.ring[0], STORE_DOOR.ring[1])).toBeLessThan(0.45); v.dispose();
  });
  it('the camera, swung round through the wall, looks at no back of it; back in the street it is there', () => {
    const scene = new Scene(new NullEngine()), cam = new FreeCamera('c', Vector3.Zero(), scene), v = mountStoreDoorView({ scene, parent: new TransformNode('r', scene), tier: 'mobile', away: () => false }); scene.activeCamera = cam;
    const seen = (x: number, y: number, z: number): boolean => { cam.position.set(STORE_DOOR.x + x, y, STORE_DOOR.z + z); v.frame(1 / 60, STORE_DOOR.x, 0, STORE_DOOR.z - 4); return scene.getMeshByName('build_shop')!.isEnabled(); };
    expect(seen(0, 3.2, -8)).toBe(true); for (const [x, z] of [[-2.16, 1.13], [-4.9, 0.2], [0.4, 2.7], [6.8, 0.1]]) expect(seen(x, 3.2, z), `${x} ${z}`).toBe(false); expect(seen(-4.9, 3.2, -1.7)).toBe(true); expect(seen(0, 16, 5)).toBe(true);
    for (const n of ['city_store_door_frame', 'city_store_door_leaf']) { const k = scene.getMeshByName(n)!.getVerticesData(VertexBuffer.NormalKind)!; for (let i = 2; i < k.length; i += 3) expect(k[i]).toBeLessThan(0.5); } v.dispose();
  });
});
