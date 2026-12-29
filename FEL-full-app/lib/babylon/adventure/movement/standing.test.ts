// lane/homes-cities (2026-12-28): a player who stopped at a door stood with folded legs in the air. The standing clip keyed no leg, so the knees
// were whatever the last clip left. These fail with `idle_stand` as the view's standing pose.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '@/lib/babylon/anim/boneLookup';
import { scopeAllows, scopeForMode } from '@/lib/babylon/anim/clipScope';
import { buildIdleStandHoops } from '@/lib/babylon/anim/authored/basketball';
import { STAND_CLIP, moveClip, movementClipFor } from './look';

let scene: Scene, sk: Skeleton;
beforeAll(async () => {
  scene = new Scene(new NullEngine()); scene.metadata = { felModeId: 'city' }; new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync('public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop();
  sk = r.skeletons[0];
});
const foot = (side: 'Left' | 'Right'): number => { const n = boneNode(sk, `${side}Foot`)!; n.computeWorldMatrix(true); return n.getAbsolutePosition().y; };
const fold = (): void => { for (const s of ['Left', 'Right']) boneNode(sk, `${s}Leg`)!.rotationQuaternion = Quaternion.RotationAxis(Vector3.Right(), 1.6); scene.render(); };
const stand = (g: AnimationGroup): void => { g.start(true, 1, g.from, g.to, false); g.goToFrame(0); scene.render(); };

describe('standing still', () => {
  it('puts both feet back on the floor, whatever the clip before it left', () => {
    const flat = Math.max(foot('Left'), foot('Right')), g = buildIdleStandHoops(scene, sk)!;
    expect(g.name).toBe(STAND_CLIP);
    fold(); expect(Math.min(foot('Left'), foot('Right'))).toBeGreaterThan(flat + 0.2);   // the fault, made by hand
    stand(g); for (const s of ['Left', 'Right'] as const) expect(foot(s)).toBeLessThan(flat + 0.05);
    const keyed = g.targetedAnimations.filter((t) => /rotation/i.test(t.animation.targetProperty)).map((t) => t.target);
    for (const b of ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']) expect(keyed, b).toContain(boneNode(sk, b));
  });
  it('is what the view asks for at rest, and every world that walks on the view may play it', () => {
    expect(moveClip().clip).toBe(STAND_CLIP);
    expect(movementClipFor({ state: 'ground', stateSec: 1 }, { speed: 0, landedAt: -9, landedMps: 0 } as never, 5).clip).toBe(STAND_CLIP);
    for (const m of ['adventure', 'adventure_br', 'coast_zone', 'sanctuary', 'venice_hub', 'city']) expect(scopeAllows(scopeForMode(m), STAND_CLIP), m).toBe(true);
  });
});
