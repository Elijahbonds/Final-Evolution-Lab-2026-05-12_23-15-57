// lane/homes-cities (city.storeDoor): a finished model with ONE door on its own hinge and its own colliders, made facing +z (3D Art's shape), takes the stand-in's place
import { describe, expect, it, vi } from 'vitest';
import { MeshBuilder, NullEngine, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { STORE_DOOR_MODEL, mountStoreDoor, type DoorLoader, type DoorModelSpec } from './storeDoorModel';

const spec: DoorModelSpec = { ...STORE_DOOR_MODEL, url: '/models/made-up.glb', leaves: ['Door_Main'], yaw: Math.PI };
const setup = () => { const scene = new Scene(new NullEngine()), p = new TransformNode('p', scene), load: DoorLoader = async (s) => {
  const root = new TransformNode('shop', s), wall = MeshBuilder.CreateBox('Shop_Wall', {}, s), hinge = new TransformNode('Door_Main', s), leaf = MeshBuilder.CreateBox('door_mesh', {}, s), col = MeshBuilder.CreateBox('COL_Wall', {}, s), colDoor = MeshBuilder.CreateBox('COL_Door', {}, s);
  wall.parent = root; hinge.parent = root; hinge.position.set(-0.5, 0, 0.6); leaf.parent = hinge; leaf.position.x = 0.5; col.parent = root; colDoor.parent = hinge; return { root, clips: [], dispose() { root.dispose(); } }; }; return { scene, p, load }; };
const world = (s: Scene, n: string): Vector3 => { const m = s.getMeshByName(n)!; m.computeWorldMatrix(true); return m.getAbsolutePosition(); };

describe('one door on its own hinge', () => {
  it('takes over, turned to face the street, its colliders never drawn', async () => {
    const { scene, p, load } = setup(), d = mountStoreDoor(scene, p, spec, load); await d.ready; expect(d.kind).toBe('file'); expect(scene.meshes.some((m) => /city_store_door/.test(m.name))).toBe(false);
    expect(scene.getMeshByName('Shop_Wall')!.isEnabled()).toBe(true); expect(scene.getMeshByName('COL_Wall')!.isEnabled()).toBe(false); expect(scene.getMeshByName('COL_Door')!.isEnabled()).toBe(false); expect(world(scene, 'door_mesh').z).toBeCloseTo(-0.6, 5);   // made at +z, now on the street side (-z)
  });
  it('turns about its hinge and comes back shut; the other sign swings it the other way', async () => {
    const run = async (turn: number) => { const { scene, p, load } = setup(), d = mountStoreDoor(scene, p, { ...spec, turn }, load); await d.ready; const shut = world(scene, 'door_mesh').clone(), hinge = scene.getTransformNodeByName('Door_Main')!; hinge.computeWorldMatrix(true); const at = hinge.getAbsolutePosition().clone(); d.setOpen(1); const open = world(scene, 'door_mesh').clone(); hinge.computeWorldMatrix(true); expect(Vector3.Distance(hinge.getAbsolutePosition(), at)).toBeLessThan(1e-6); expect(Vector3.Distance(open, at)).toBeCloseTo(0.5, 5); d.setOpen(0); expect(Vector3.Distance(world(scene, 'door_mesh'), shut)).toBeLessThan(1e-6); return open.z - shut.z; };
    const a = await run(1.45), b = await run(-1.45); expect(Math.abs(a)).toBeGreaterThan(0.4); expect(a).toBeCloseTo(-b, 5);
  });
  it('a name that is not in the file leaves the stand-in up', async () => { const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}), { scene, p, load } = setup(), d = mountStoreDoor(scene, p, { ...spec, leaves: ['Door_Mian'] }, load); await d.ready; expect(d.kind).toBe('stand-in'); expect(scene.getMeshByName('Shop_Wall')).toBeNull(); warn.mockRestore(); });
});
