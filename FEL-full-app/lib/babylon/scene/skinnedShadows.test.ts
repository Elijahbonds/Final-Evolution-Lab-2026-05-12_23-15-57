// lane/skinned-shadows: the light rig tells a floor by its name; a part of a body named after one is still a part of a body.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));   // a float cube map NullEngine cannot build

import { FreeCamera, MeshBuilder, NullEngine, Scene, Skeleton, Vector3, type Mesh, type ShadowGenerator } from '@babylonjs/core';
import { mountLightRig } from './LightRig';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const SHORTS = 'Kit_shorts_shorts_court_c140';
/** A phone scene with a floor, a top and the shorts; `late` = the shorts' skeleton arrives that many frames after the mesh, as a file's does. */
async function up(knob: number | null, late: number) {
  if (knob !== null) { setFeelUser(true); setFeelSession(null); setFeelOverride('look.skinnedShadows', knob); }
  const scene = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 2, -6), scene);
  const rig = mountLightRig(scene, 'dojoWarm', 'mobile'), sk = new Skeleton('sk', 'sk', scene);
  const box = (n: string): Mesh => MeshBuilder.CreateBox(n, { size: 0.4 }, scene), court = box('venice_court'), top = box('Kit_tops_top_lab_c1'), shorts = box(SHORTS);
  top.skeleton = sk; if (!late) shorts.skeleton = sk; await new Promise((ok) => setTimeout(ok, 5));   // (the engine tells of a new mesh a tick later)
  for (let i = 0; i < late; i++) scene.render(); shorts.skeleton = sk; for (let i = 0; i < 3; i++) scene.render();
  const list = (scene.lights.map((l) => l.getShadowGenerator()).find(Boolean) as ShadowGenerator).getShadowMap()!.renderList!;
  return { rig, casts: (m: Mesh) => list.includes(m), court, top, shorts };
}
afterEach(() => resetFeelForTests());

describe('the default shorts are a body part (look.skinnedShadows)', () => {
  it.each([0, 5, 60])('cast like the top and no longer read as a floor, with the skin %i frames late; a court is still a court', async (late) => {
    const { rig, casts, court, top, shorts } = await up(1, late);
    expect([casts(top), casts(shorts), shorts.receiveShadows]).toEqual([true, true, top.receiveShadows]);
    expect([casts(court), court.receiveShadows]).toEqual([false, true]); rig.dispose();
  });
  it('0, as it ships = by the name alone, as before', async () => {
    const { rig, casts, top, shorts } = await up(null, 5); expect([casts(top), casts(shorts), shorts.receiveShadows]).toEqual([true, false, true]); rig.dispose();
  });
});
