// LIBRARY (2026-12-27) — A LEG WHOSE KNEE IS ON THE FLOOR IS NOT STOOD ON (FootPlanting, setPlantingFloorAware / PLANT_DOWN_OFF_ON /
// feel `anim.plantDownOff`, ships 0). A two-legged rig on a NullEngine: kneeling (knee and ankle 4 cm over the root) or standing
// (knee 0.44 m up), with the clip sliding the pelvis and legs 0.3 m/s across the floor under a still root, as a floor flow does.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Bone, Matrix, MeshBuilder, NullEngine, Quaternion, Scene, Skeleton, TransformNode, Vector3 } from '@babylonjs/core';

const knob = vi.hoisted(() => ({ v: new Map<string, number>() }));
vi.mock('../../feel-panel/feel', () => ({ feel: (id: string, def: number) => knob.v.get(id) ?? def }));
import { legIsDown, mountFootPlanting, setPlantingFloorAware, PLANT_DOWN_KNEE_AT, PLANT_DOWN_OFF_ON, DEFAULT_CONTACT } from './FootPlanting';

afterEach(() => knob.v.clear());
const ang = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180 / Math.PI;

function slide(opts: { pose: 'kneel' | 'stand' | 'lunge'; marked: boolean }) {
  const engine = new NullEngine();
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  const scene = new Scene(engine);
  const root = new TransformNode('root', scene); root.rotationQuaternion = Quaternion.Identity();
  const sk = new Skeleton('sk', 'sk', scene);
  const nodes: Record<string, TransformNode> = {};
  const add = (name: string, parent: TransformNode, pos: [number, number, number], q: Quaternion) => {
    const n = new TransformNode(name, scene); n.parent = parent; n.position.set(...pos); n.rotationQuaternion = q.clone(); nodes[name] = n; return n;
  };
  const kneelShin = Quaternion.RotationAxis(Vector3.Right(), Math.PI / 2), I = Quaternion.Identity();
  const hips = add('Hips', root, [0, opts.pose === 'stand' ? 0.90 : 0.50, 0], I);
  const shin: Record<string, Quaternion> = {};
  for (const [sd, x] of [['Left', 0.1], ['Right', -0.1]] as const) {
    // the lunge: the left leg kneels, the right stands on a block of the same height (its knee 0.44 m up is what the rule reads)
    const kneels = opts.pose === 'kneel' || (opts.pose === 'lunge' && sd === 'Left');
    shin[sd] = kneels ? kneelShin : I;
    const up = add(`${sd}UpLeg`, hips, [x, kneels || opts.pose === 'stand' ? -0.02 : 0.38, 0], I);
    const kn = add(`${sd}Leg`, up, [0, -0.44, 0], shin[sd]);
    add(`${sd}Foot`, kn, [0, -0.42, 0], I);
  }
  let parentBone: Record<string, Bone | null> = {};
  for (const n of Object.values(nodes)) {
    const pb = parentBone[(n.parent as TransformNode).name] ?? null;
    const b = new Bone(n.name, sk, pb, Matrix.Identity()); b.linkTransformNode(n); parentBone = { ...parentBone, [n.name]: b };
  }
  const mesh = MeshBuilder.CreateBox('body', { size: 0.1 }, scene); mesh.parent = root;
  const planting = mountFootPlanting(scene, mesh, sk, { root });
  if (opts.marked) setPlantingFloorAware(sk, true);
  const trace: string[] = [];
  let off = 0, plantedL = 0, plantedR = 0;
  for (let i = 0; i < 240; i++) {
    if (i >= 30) hips.position.z += 0.3 / 60;   // the first half second it rests, then the flow slides it
    for (const sd of ['Left', 'Right']) { nodes[`${sd}UpLeg`].rotationQuaternion!.copyFrom(I); nodes[`${sd}Leg`].rotationQuaternion!.copyFrom(shin[sd]); }   // the clip
    for (const n of [root, ...Object.values(nodes)]) n.computeWorldMatrix(true);
    scene.onAfterAnimationsObservable.notifyObservers(scene);
    if (planting.debug.left.planted) plantedL++;
    if (planting.debug.right.planted) plantedR++;
    for (const sd of ['Left', 'Right']) off = Math.max(off, ang(nodes[`${sd}UpLeg`].rotationQuaternion!, I), ang(nodes[`${sd}Leg`].rotationQuaternion!, shin[sd]));
    trace.push([+planting.debug.left.planted, +planting.debug.right.planted, ...['LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'].flatMap((n) => nodes[n].rotationQuaternion!.asArray().map((v) => v.toFixed(6)))].join(' '));
  }
  planting.dispose(); scene.dispose(); engine.dispose();
  return { off, plantedL, plantedR, trace: trace.join('\n') };
}

describe('FootPlanting: a leg whose knee is on the floor is not stood on', () => {
  it('ships off, and the rule is the knee joint under 0.16 m (above the contact band, far under any standing knee)', () => {
    expect(PLANT_DOWN_OFF_ON).toBe(0);
    expect(PLANT_DOWN_KNEE_AT).toBe(0.16);
    expect(PLANT_DOWN_KNEE_AT).toBeGreaterThan(DEFAULT_CONTACT.downAt);
    expect(legIsDown(0.04)).toBe(true); expect(legIsDown(0.11)).toBe(true);
    expect(legIsDown(0.318)).toBe(false);   // the lowest planted knee of a deep squat rock or a reverse lunge
    expect(legIsDown(0.16)).toBe(false);
  });

  it('control (the fault): knob off, a kneeling body slid across the floor is planted and its legs are pulled off the clip', () => {
    const r = slide({ pose: 'kneel', marked: true });
    expect(r.plantedL).toBeGreaterThan(30); expect(r.off).toBeGreaterThan(10);
  });

  it('knob on, body marked: the kneeling legs take no pin and are the clip\'s, every frame', () => {
    knob.v.set('anim.plantDownOff', 1);
    const r = slide({ pose: 'kneel', marked: true });
    expect([r.plantedL, r.plantedR]).toEqual([0, 0]); expect(r.off).toBeLessThan(0.01);
  });

  it('knob on, body NOT marked (every game body): bit-identical to the knob off', () => {
    const base = { kneel: slide({ pose: 'kneel', marked: false }).trace, stand: slide({ pose: 'stand', marked: false }).trace };
    knob.v.set('anim.plantDownOff', 1);
    expect(slide({ pose: 'kneel', marked: false }).trace).toBe(base.kneel);
    expect(slide({ pose: 'stand', marked: false }).trace).toBe(base.stand);
  });

  it('knob off, body marked: bit-identical to an unmarked body', () => {
    expect(slide({ pose: 'kneel', marked: true }).trace).toBe(slide({ pose: 'kneel', marked: false }).trace);
  });

  it('knob on, body marked, STANDING: bit-identical to the knob off (a standing knee is never down)', () => {
    const base = slide({ pose: 'stand', marked: true });
    expect(base.plantedL).toBeGreaterThan(30);
    knob.v.set('anim.plantDownOff', 1);
    expect(slide({ pose: 'stand', marked: true }).trace).toBe(base.trace);
  });

  it('per leg: in a half kneel the kneeling leg takes no pin and the standing leg plants as before', () => {
    const base = slide({ pose: 'lunge', marked: true });
    knob.v.set('anim.plantDownOff', 1);
    const r = slide({ pose: 'lunge', marked: true });
    expect(base.plantedL).toBeGreaterThan(30);
    expect(r.plantedL).toBe(0);
    expect(r.plantedR).toBe(base.plantedR); expect(r.plantedR).toBeGreaterThan(30);
  });
});
