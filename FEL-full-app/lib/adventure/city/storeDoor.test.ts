// lane/homes-cities (city.storeDoor, ships 0): the Build Store's door on Soundcheck Row, and that its model can be changed without touching anything else
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { Animation, AnimationGroup, FreeCamera, Vector3, MeshBuilder, NullEngine, Scene, TransformNode } from '@babylonjs/core';
import { cityPieces } from './cityBlocks';
import { DOORS_ALL, type DoorsOn } from './cityDoors';
import { cityArtsDoors } from './cityArts';
import { wrapCityWorld } from './cityWorld';
import { buildHubWorld } from '../venice/hubWorld';
import { wallMarks } from '@/lib/homes/wallMarks';
import { cityPageOpen } from './cityClosedRooms';
import { CITY_SPOT_IDS } from './cityReturn';
import { backCardById } from './cityBackCards';
import { CITY_STORE_DOOR, STORE_BLOCK, STORE_CARD, STORE_DOOR, STORE_HREF, STORE_NEAR, STORE_SPOT, storeWants } from './storeDoor';
import { STORE_DOOR_MODEL, mountStoreDoor, type DoorLoader, type DoorModelSpec } from './storeDoorModel';
import { cityStoreDoorOn, mountStoreDoorView } from './storeDoorView';
import { StoreDoorCard } from '@/app/play/city/storeDoorCard';

const ON = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, stormside: true, life: true } as DoorsOn;
describe('the Build Store door', () => {
  it('ships off, with the stand-in', () => { expect(CITY_STORE_DOOR).toBe(0); expect(cityStoreDoorOn()).toBe(false); expect(STORE_DOOR_MODEL.url).toBeNull(); });
  it('stands on the street wall of its own building on Soundcheck Row, on wall nobody else uses, with room to walk up', () => {
    const p = cityPieces(ON).find((q) => q.buildings.some((b) => b.id === STORE_BLOCK))!, b = p.buildings.find((q) => q.id === STORE_BLOCK)!, x0 = STORE_DOOR.x - 1.9, x1 = STORE_DOOR.x + 1.9;
    expect(p.district).toBe('soundcheck'); expect(Math.abs(b.minZ - STORE_DOOR.z)).toBeLessThan(0.06); expect(x0).toBeGreaterThan(b.minX + 1); expect(x1).toBeLessThan(b.maxX - 1); expect(b.h).toBeGreaterThan(STORE_DOOR.h + 1);
    for (const m of wallMarks(ON)) expect(m.maxX > x0 && m.minX < x1 && m.maxZ > b.minZ - 1.2 && m.minZ < b.minZ + 0.1).toBe(false); for (const d of cityArtsDoors(ON)) expect(Math.hypot(d.x - STORE_DOOR.x, d.z - STORE_DOOR.z)).toBeGreaterThan(20);
    const w = wrapCityWorld(buildHubWorld(), ON).source; for (let z = STORE_DOOR.back[1]; z <= STORE_DOOR.ring[1] + 1; z += 0.25) for (const x of [-0.8, 0, 0.8]) expect(w.groundY(STORE_DOOR.x + x, z)!).toBeLessThan(0.45);
  });
  it('its page is there, you come back beside it, and it says no brand and nobody\'s name', () => { expect(cityPageOpen(STORE_HREF)).toBe(true); expect(fs.existsSync(`app${STORE_HREF}/page.tsx`)).toBe(true); expect(CITY_SPOT_IDS).toContain(STORE_SPOT); expect(backCardById(STORE_SPOT)).toBe(STORE_CARD); expect(`${STORE_CARD.name} ${STORE_CARD.line}`).toBe('The Build Store Small games on the shelves. Take one down and play it.'); });
  it('open, the card goes in; shut, it says so and offers no button', () => { const html = (open: boolean) => renderToStaticMarkup(createElement(StoreDoorCard, { open, onEnter() {} })); expect(html(true)).toContain('store-door-enter'); expect(html(true)).not.toContain('Opens soon'); expect(html(false)).toContain('Opens soon'); expect(html(false)).not.toContain('<button'); });
  it('the city asks the store\'s own switch and gate, and reads nothing while the switch is off', () => { const src = fs.readFileSync('app/play/city/page.tsx', 'utf8'); expect(src).toMatch(/if \(!isBuildStoreV1Enabled\(\)\) return false;\s+if \(!userId\) return true;/); expect(src).toMatch(/buildStoreAccess\(\{ storeOn: true, dobYear: await readDobYear/); });
  it('does not flutter on its line, and stays shut under somebody flying over', () => { expect(storeWants(STORE_NEAR.open - 0.1, false)).toBe(true); expect(storeWants(STORE_NEAR.open + 0.5, true)).toBe(true); expect(storeWants(STORE_NEAR.open + 0.5, false)).toBe(false); expect(storeWants(2, false, 6)).toBe(false); });
});
describe('walking up', () => {
  const setup = (spec?: DoorModelSpec, load?: DoorLoader) => { const scene = new Scene(new NullEngine()), root = new TransformNode('r', scene); MeshBuilder.CreateTorus('venice_ring', {}, scene); const v = mountStoreDoorView({ scene, parent: root, tier: 'mobile', away: () => false, spec, load }); return { scene, v, at: (z: number, y = 0, n = 60) => { for (let i = 0; i < n; i++) v.frame(1 / 60, STORE_DOOR.x, y, STORE_DOOR.z + z); } }; };
  it('made near, open at the step, shut behind you, gone when you are', () => {
    const { scene, v, at } = setup(), n = scene.meshes.length; at(-200); expect(v.stats()).toEqual({ drawn: false, open: 0, model: null }); expect(scene.meshes.length).toBe(n); expect(v.spot(STORE_DOOR.ring[0], STORE_DOOR.ring[1], 1)).toBeNull();
    at(-30); expect(v.stats()).toMatchObject({ drawn: true, open: 0, model: 'stand-in' }); expect(scene.meshes.filter((m) => /city_store_door/.test(m.name)).length).toBe(3); at(-2.5); expect(v.stats().open).toBe(1);
    expect(v.spot(STORE_DOOR.ring[0], STORE_DOOR.ring[1], 0.1)).toBeNull(); expect(v.spot(STORE_DOOR.ring[0], STORE_DOOR.ring[1], 0.3)?.id).toBe(STORE_SPOT); at(-20); expect(v.stats().open).toBe(0); at(-120); expect(v.stats().drawn).toBe(false); expect(scene.meshes.length).toBe(n); v.dispose(); expect(scene.meshes.map((m) => m.name)).toEqual(['venice_ring']);
  });
});
describe('the camera', () => { it('backed into the doorway, does not look at the inside of a post; in front of it, the door is there', () => {
  const scene = new Scene(new NullEngine()), cam = new FreeCamera('c', Vector3.Zero(), scene), v = mountStoreDoorView({ scene, parent: new TransformNode('r', scene), tier: 'mobile', away: () => false }), seen = (x: number, y: number, z: number) => { scene.activeCamera = cam; cam.position.set(STORE_DOOR.x + x, y, STORE_DOOR.z + z); v.frame(1 / 60, STORE_DOOR.x, 0, STORE_DOOR.z - 2.5); return scene.getMeshByName('city_store_door_frame')!.isEnabled(); };
  expect(seen(0, 2, -8)).toBe(true); expect(seen(1.5, 2, -0.7)).toBe(false); expect(seen(0, 2, -1)).toBe(false); expect(seen(6, 2, -1)).toBe(true); v.dispose();
}); });
describe('changing the model', () => {
  const file = (o: { leaves?: boolean; clip?: boolean }): DoorLoader & { gone: number } => { const f = Object.assign((async (scene: Scene) => { const root = new TransformNode('new_door', scene), a = [new TransformNode('leaf_l', scene), new TransformNode('leaf_r', scene)]; if (o.leaves) a.forEach((l) => { l.parent = root; MeshBuilder.CreateBox('new_leaf', {}, scene).parent = l; }); const clips: AnimationGroup[] = []; if (o.clip) { const g = new AnimationGroup('open', scene), n = new Animation('a', 'position.y', 30, Animation.ANIMATIONTYPE_FLOAT); n.setKeys([{ frame: 0, value: 0 }, { frame: 30, value: 3 }]); g.addTargetedAnimation(n, root); clips.push(g); } return { root, clips, dispose() { f.gone++; root.dispose(); } }; }) as DoorLoader, { gone: 0 }); return f; };
  const spec: DoorModelSpec = { ...STORE_DOOR_MODEL, url: '/models/new-door.glb', yaw: 0.5, lift: 0.1, scale: 2 }, scene = () => { const s = new Scene(new NullEngine()); return { s, p: new TransformNode('p', s) }; };
  it('a file with two hinged leaves takes over as far open as the stand-in was, and nothing of the stand-in stays', async () => {
    const { s, p } = scene(), d = mountStoreDoor(s, p, spec, file({ leaves: true })); expect(d.kind).toBe('stand-in'); d.setOpen(0.5); await d.ready; expect(d.kind).toBe('file'); expect(s.meshes.some((m) => /city_store_door/.test(m.name))).toBe(false); const l = s.getTransformNodeByName('leaf_l')!, r = s.getTransformNodeByName('leaf_r')!; expect(l.rotation.y).toBeLessThan(-0.5); expect(r.rotation.y).toBeCloseTo(-l.rotation.y, 6); d.setOpen(0); expect(l.rotation.y).toBeCloseTo(0, 6); expect(s.getTransformNodeByName('new_door')!.scaling.x).toBe(2);
  });
  it('or one with an opening clip', async () => { const { s, p } = scene(), d = mountStoreDoor(s, p, { ...spec, clip: 'open' }, file({ clip: true })); await d.ready; expect(d.kind).toBe('file'); d.setOpen(1); d.setOpen(0); d.dispose(); });
  it('a file that fails, or is not what its entry says, leaves the stand-in up; one that lands after you left is put away', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}), { s, p } = scene(), bad = mountStoreDoor(s, p, spec, async () => { throw new Error('404'); }); await bad.ready; expect(bad.kind).toBe('stand-in'); const wrong = file({}), w = mountStoreDoor(s, p, spec, wrong); await w.ready; expect(w.kind).toBe('stand-in'); expect(wrong.gone).toBe(1); expect(warn).toHaveBeenCalledTimes(2);
    const late = file({ leaves: true }), q = mountStoreDoor(s, p, spec, late); q.dispose(); await q.ready; expect(late.gone).toBe(1); warn.mockRestore();
  });
  it('nothing but its own file knows which model is up', () => { for (const f of ['lib/adventure/city/storeDoor.ts', 'lib/adventure/city/storeDoorView.ts', 'lib/babylon/modes/CityMode.ts', 'app/play/city/storeDoorCard.tsx']) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/standInDoor|leaf_l|\.glb.*store/i); });
});
