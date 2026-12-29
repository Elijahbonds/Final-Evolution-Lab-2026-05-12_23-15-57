// lane/motion-dunks — GATE 0 and the 360 family with the owner's body, on the REAL bodies (NullEngine). Same length as today's clips, no pops, the ball hand up at the ring.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, NullEngine, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from './rigNormalize';
import { CharacterAnimator } from './CharacterAnimator';
import { registerAuthoredClips } from './authored';
import { readyOwnMoves } from './ownMoves';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { clipChecks, LIMITS, type JointTrack } from '../../../scripts/mocap/clip-checks.mts';

const FAMILY = ['dunk_360_spin', 'dunk_720_spin', 'dunk_360_windmill'];
const BODIES = ['fel-hero.glb', 'players/hero-one/hero-one.glb'];
afterEach(() => { resetFeelOverride('anim.captureMovesOn'); resetFeelOverride('anim.spinBodyOn'); });

describe.each(BODIES)('the 360 family with his body on %s', (file) => {
  let scene: Scene, sk: Skeleton, roots: TransformNode[], gate = false; const bind: [TransformNode, Quaternion, Vector3][] = [];
  beforeAll(async () => {
    await readyOwnMoves(true);
    scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1.5, -4), scene); scene.metadata = { felModeId: 'onevone' };
    const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(process.cwd(), 'public', 'models', file)).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
    gate = gateContainerRig(c, file); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
    sk = c.skeletons[0]; roots = c.rootNodes as TransformNode[];
    for (const b of sk.bones) { const n = b.getTransformNode()!; bind.push([n, (n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation)).clone(), n.position.clone()]); }
  }, 120_000);
  const clips = (level: number): Map<string, AnimationGroup> => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.captureMovesOn', 0); setFeelOverride('anim.spinBodyOn', level);
    const an = new CharacterAnimator(scene, []); registerAuthoredClips(an, scene, sk, undefined, (n) => FAMILY.includes(n)); return new Map((an as unknown as { groups: Map<string, AnimationGroup> }).groups);
  };
  const secs = (g: AnimationGroup) => (g.to - g.from) / g.targetedAnimations[0].animation.framePerSecond;
  const track = (g: AnimationGroup): JointTrack => {
    const t: JointTrack = { fps: 60, names: bind.map(([n]) => n.name), p: [], q: [] };
    for (let f = 0; f <= Math.round(secs(g) * 60); f++) {
      for (const [n, q, p] of bind) { n.rotationQuaternion = q.clone(); n.position.copyFrom(p); }
      for (const ta of g.targetedAnimations) (ta.target as Record<string, unknown>)[ta.animation.targetProperty] = (ta.animation.evaluate(Math.min(secs(g), f / 60) * ta.animation.framePerSecond) as Quaternion).clone();
      for (const r of roots) { r.computeWorldMatrix(true); for (const d of r.getDescendants(false)) (d as TransformNode).computeWorldMatrix?.(true); }
      t.p.push(bind.map(([n]) => { const v = n.getAbsolutePosition(); return [v.x, v.y, v.z]; })); t.q.push(bind.map(([n]) => { const q = n.rotationQuaternion!; return [q.x, q.y, q.z, q.w]; }));
    }
    return t;
  };

  it('is a rig it fits', () => { expect(gate).toBe(true); });
  it.each(FAMILY)('%s: as long as today, no joint jumps, the ball hand over the head at the ring and low past the hip on the way', (name) => {
    const was = clips(0).get(name)!, now = clips(2).get(name)!; expect(secs(now)).toBeCloseTo(secs(was), 5); expect(now).not.toBe(was);
    const t = track(now), old = track(was), ix = (n: string): number => t.names.findIndex((x) => x.endsWith(n)), y = (d: JointTrack, f: number, n: string): number => d.p[f][ix(n)][1];
    const c = clipChecks(t, false, '-'); expect([c.pops, c.severe]).toEqual([0, 0]); expect(c.backDeg).toBeLessThanOrEqual(LIMITS.backDeg.max!);
    const n = t.p.length - 1; expect(y(t, n, 'RightHand')).toBeGreaterThan(y(t, n, 'Head') + 0.2);
    if (name === 'dunk_360_windmill') { for (const b of ['RightHand', 'LeftHand', 'Head']) for (let f = 0; f <= n; f += 6) expect(y(t, f, b)).toBeCloseTo(y(old, f, b), 5); return; }   // its own arms
    expect(Math.min(...t.p.map((_p, f) => y(t, f, 'RightHand') - y(t, f, 'Hips')))).toBeLessThan(0.15);
  });
});
