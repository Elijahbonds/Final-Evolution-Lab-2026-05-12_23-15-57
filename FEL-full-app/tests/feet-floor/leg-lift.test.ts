import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, type TransformNode, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { sinkHipsKeepFeet, sinkRig } from '@/lib/babylon/anim/legSink';
import { bendLegsUnder, plainLeg } from '@/lib/babylon/core/legLift';

/** The short way (the hips' own space) against the long one (the world, anim/legSink.ts): the same body, bent, turned, its hips down by 1 to 15 cm. */
describe('the floor check bends the legs in the hips\' own space (core/legLift.ts)', () => {
  it.each(['/models/candidates/fel-kit-male.mobile.glb', '/models/candidates/fel-kit-female.mobile.glb', '/models/players/hero-one/hero-one.mobile.glb', '/models/players/cast-one/cast-one.mobile.glb'])('%s', async (url) => {
    const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene);
    const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
    c.addAllToScene(); c.animationGroups.forEach((g) => g.stop()); const root = c.rootNodes[0] as TransformNode, rig = sinkRig(c.skeletons[0], root)!, hips = rig.hips;
    for (const l of rig.legs) expect(plainLeg(hips, l)).toBe(true);
    const joints = [hips, ...rig.legs.flatMap((l) => [l.hip, l.knee, l.ankle])], bind = joints.map((n) => ({ n, p: n.position.clone(), q: n.rotationQuaternion!.clone() }));
    let seed = 7; const rnd = (a: number): number => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 * 2 - 1) * a; };
    let foot = 0, knee = 0, turn = 0, moved = 0;
    for (let k = 0; k < 60; k++) {
      root.rotationQuaternion = Quaternion.RotationYawPitchRoll(rnd(3), 0, 0); root.position.set(rnd(4), 0, rnd(4)); const down = 0.01 + (k / 59) * 0.14;
      const pose = bind.map(({ n, q }) => q.multiply(Quaternion.RotationAxis(new Vector3(1, 0, 0), n === hips ? rnd(0.3) : /Leg$/.test(n.name) && !/UpLeg/.test(n.name) ? 0.5 + rnd(0.35) : rnd(0.5))));
      const set = (): void => { bind.forEach(({ n, p }, i) => { n.position.copyFrom(p); n.rotationQuaternion = pose[i].clone(); }); root.computeWorldMatrix(true); for (const n of joints) n.computeWorldMatrix(true); for (const l of rig.legs) l.pole = null; };
      const read = () => rig.legs.map((l) => ({ a: l.ankle.getAbsolutePosition().clone(), k: l.knee.getAbsolutePosition().clone(), m: l.ankle.getWorldMatrix().clone() }));
      set(); const was = read(), y = hips.getAbsolutePosition().y - down; sinkHipsKeepFeet({ ...rig, arms: [] }, y - root.getAbsolutePosition().y, 0, -10); const long = read();
      set(); const p = hips.getAbsolutePosition().clone(); p.y = y; hips.setAbsolutePosition(p); hips.computeWorldMatrix(true);
      const m = root.getWorldMatrix().m; bendLegsUnder(hips, rig.legs, down, new Vector3(m[8], 0, m[10])); const short = read();
      short.forEach((s, i) => { foot = Math.max(foot, Vector3.Distance(s.a, long[i].a)); knee = Math.max(knee, Vector3.Distance(s.k, long[i].k)); moved = Math.max(moved, Vector3.Distance(s.a, was[i].a));
        for (const e of [0, 1, 2, 4, 5, 6, 8, 9, 10]) turn = Math.max(turn, Math.abs(s.m.m[e] - long[i].m.m[e])); });
    }
    expect({ foot: foot < 0.001, moved: moved < 0.002, knee: knee < 0.012, turn: turn < 0.01 }, `foot ${foot} moved ${moved} knee ${knee} turn ${turn}`).toEqual({ foot: true, moved: true, knee: true, turn: true });
    scene.dispose(); engine.dispose();
  }, 60_000);
});
