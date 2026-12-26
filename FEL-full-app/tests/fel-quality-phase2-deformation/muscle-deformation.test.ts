import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { CLOSET_BUILDER_TABS } from '@/lib/ui/closetBuilderTabs';
import { CLOSET_FACE_MORPHS, faceFarLodUrl } from '@/lib/babylon/core/faceMorphSwitch';
import { HEIGHT_SILHOUETTE } from '@/lib/babylon/core/heightSilhouetteSwitch';
import { CLOTHING_FABRIC, withoutFabric } from '@/lib/babylon/core/clothingFabricSwitch';
import { STYLIZED_SHADING } from '@/lib/babylon/core/stylizedShadingSwitch';
import { CLEAN_RIGGING } from '@/lib/babylon/core/cleanRiggingSwitch';
import { ANATOMICAL_SCULPT, withoutAnatomicalSculpt } from '@/lib/babylon/core/anatomicalSculptSwitch';
import { MUSCLE_DEFORMATION, muscleDeformationOn } from '@/lib/babylon/core/muscleDeformationSwitch';
import {
  MAX_VOLUME_SCALE,
  MIN_CHILD_COMP_SCALE,
  compensatedCrossScale,
  computeJointActivations,
  createMuscleDeformationDriver,
  crossSectionScale,
  detectLongAxis,
  mountMuscleDeformation,
  relativeAngleRad,
  smoothstep,
} from '@/lib/babylon/core/muscleDeformation';

function makeFakeRig() {
  const makeNode = (name: string, pos: Vector3) => ({
    name,
    position: pos.clone(),
    rotation: Vector3.Zero(),
    rotationQuaternion: Quaternion.Identity(),
    scaling: new Vector3(1, 1, 1),
  } as unknown as TransformNode);

  const nodes = new Map<string, TransformNode>([
    ['LeftShoulder', makeNode('LeftShoulder', new Vector3(0.08, 1.42, 0))],
    ['LeftArm', makeNode('LeftArm', new Vector3(0.18, 0, 0))],
    ['LeftForeArm', makeNode('LeftForeArm', new Vector3(0.28, 0, 0))],
    ['LeftHand', makeNode('LeftHand', new Vector3(0.25, 0, 0))],
    ['RightShoulder', makeNode('RightShoulder', new Vector3(-0.08, 1.42, 0))],
    ['RightArm', makeNode('RightArm', new Vector3(-0.18, 0, 0))],
    ['RightForeArm', makeNode('RightForeArm', new Vector3(-0.28, 0, 0))],
    ['RightHand', makeNode('RightHand', new Vector3(-0.25, 0, 0))],
    ['LeftUpLeg', makeNode('LeftUpLeg', new Vector3(0.1, 0.92, 0))],
    ['LeftLeg', makeNode('LeftLeg', new Vector3(0, -0.44, 0))],
    ['LeftFoot', makeNode('LeftFoot', new Vector3(0, -0.42, 0))],
    ['RightUpLeg', makeNode('RightUpLeg', new Vector3(-0.1, 0.92, 0))],
    ['RightLeg', makeNode('RightLeg', new Vector3(0, -0.44, 0))],
    ['RightFoot', makeNode('RightFoot', new Vector3(0, -0.42, 0))],
  ]);

  const bones = Array.from(nodes.entries()).map(([name, node]) => ({
    name,
    getTransformNode: () => node,
  }));

  const skeleton = { bones } as unknown as Skeleton;

  const morphTargets = [
    { name: 'deltoidFlexL', influence: 0 },
    { name: 'bicepFlexL', influence: 0 },
    { name: 'quadFlexL', influence: 0 },
    { name: 'calfFlexL', influence: 0 },
  ];
  const mesh = {
    morphTargetManager: {
      numTargets: morphTargets.length,
      getTarget: (i: number) => morphTargets[i],
    },
  } as unknown as AbstractMesh;

  const listeners = new Set<() => void>();
  const scene = {
    onAfterAnimationsObservable: {
      add: (fn: () => void) => { listeners.add(fn); return fn; },
      remove: (obs: () => void) => { listeners.delete(obs); },
    },
  } as unknown as Scene;

  return { nodes, skeleton, mesh, morphTargets, scene, listeners };
}

describe('FEL Quality Phase 2 #64 + #65: pose-driven joint & muscle deformation', () => {
  it('keeps all 8 Phase 2 switches and Feel Panel knob defaults strictly OFF (0), including closetBuilderTabs', () => {
    expect(CLOSET_BUILDER_TABS).toBe(0);
    expect(CLOSET_FACE_MORPHS).toBe(0);
    expect(HEIGHT_SILHOUETTE).toBe(0);
    expect(CLOTHING_FABRIC).toBe(0);
    expect(STYLIZED_SHADING).toBe(0);
    expect(CLEAN_RIGGING).toBe(0);
    expect(ANATOMICAL_SCULPT).toBe(0);
    expect(MUSCLE_DEFORMATION).toBe(0);
    expect(muscleDeformationOn()).toBe(false);

    const knobIds = [
      'ui.closetBuilderTabs',
      'ui.closetFaceMorphs',
      'ui.heightSilhouette',
      'ui.clothingFabric',
      'ui.stylizedShading',
      'ui.cleanRigging',
      'ui.anatomicalSculpt',
      'ui.muscleDeformation',
    ];
    for (const id of knobIds) {
      const k = FEEL_KNOB_BY_ID.get(id);
      expect(k, `missing Feel Panel knob ${id}`).toBeDefined();
      expect(k?.def).toBe(0);
    }

    const knob = FEEL_KNOB_BY_ID.get('ui.muscleDeformation')!;
    const copy = `${knob.label} ${knob.hint}`;
    expect(copy).not.toMatch(/\b(nike|adidas|jordan|under armour|meshy|blender|babylon|inches|inch)\b/i);
  });

  it('closes Cyber N-1: non-fabric .sculpt.glb is not treated as fabric and .fabric.sculpt.glb preserves .fabric on far LOD', () => {
    const nonFabricSculpt = '/models/candidates/fel-kit-male.sculpt.glb';
    const strippedNonFabric = withoutAnatomicalSculpt(nonFabricSculpt);
    expect(withoutFabric(strippedNonFabric) !== strippedNonFabric).toBe(false);

    const fabricSculpt = '/models/candidates/fel-kit-male.face.silhouette.fabric.sculpt.glb';
    const strippedFabric = withoutAnatomicalSculpt(fabricSculpt);
    expect(withoutFabric(strippedFabric) !== strippedFabric).toBe(true);
    expect(faceFarLodUrl(fabricSculpt)).toBe('/models/candidates/fel-kit-male.lod3.face.silhouette.fabric.glb');

    const nonFabricFaceSil = '/models/candidates/fel-kit-male.face.silhouette.glb';
    expect(faceFarLodUrl(nonFabricFaceSil)).toBe('/models/candidates/fel-kit-male.lod3.face.silhouette.glb');
  });

  it('closes Cyber N-2: crowdBake preserves crowd bumpTexture only when anatomicalSculptOn() is true', () => {
    const src = readFileSync(resolve(process.cwd(), 'lib/babylon/visual/crowd/crowdBake.ts'), 'utf8');
    expect(src).toContain('anatomicalSculptOn()');
    expect(src).toMatch(/anatomicalSculptOn\(\)\s*\?\s*\(\['emissiveTexture', 'metallicTexture'\]/);
    expect(src).toContain('createMuscleDeformationDriver');
  });

  it('handles non-finite and degenerate quaternions safely with bounded scales', () => {
    expect(smoothstep(0, 1, Number.NaN)).toBe(0);
    expect(relativeAngleRad({ x: Number.NaN, y: 0, z: 0, w: 1 }, { x: 0, y: 0, z: 0, w: 1 })).toBe(0);
    expect(relativeAngleRad({ x: 0, y: 0, z: 0, w: 0 }, { x: 0, y: 0, z: 0, w: 1 })).toBe(0);
    expect(detectLongAxis({ x: 0, y: -0.44, z: 0 })).toBe(1);
    expect(detectLongAxis({ x: 0.28, y: 0, z: 0 })).toBe(0);
    expect(crossSectionScale(1, 5.0)).toEqual([MAX_VOLUME_SCALE, 1, MAX_VOLUME_SCALE]);
    expect(crossSectionScale(1, Number.NaN)).toEqual([1, 1, 1]);
    const comp = compensatedCrossScale(1, 1.0, 2.0);
    expect(comp[0]).toBeGreaterThanOrEqual(MIN_CHILD_COMP_SCALE);
    expect(comp[1]).toBe(1);
  });

  it('activates deltoids, biceps/forearms, and quads/calves smoothly across overhead reach, squat, and combat swing while keeping hands/feet at net 1.0x', () => {
    const deg = Math.PI / 180;
    const act = computeJointActivations({
      leftShoulderRad: 140 * deg,
      rightShoulderRad: 20 * deg,
      leftElbowRad: 115 * deg,
      rightElbowRad: 15 * deg,
      leftHipRad: 105 * deg,
      rightHipRad: 105 * deg,
      leftKneeRad: 115 * deg,
      rightKneeRad: 115 * deg,
    });
    expect(act.deltoidL).toBeGreaterThan(0.9);
    expect(act.deltoidR).toBe(0);
    expect(act.bicepL).toBeGreaterThan(0.85);
    expect(act.forearmL).toBeGreaterThan(0.8);
    expect(act.quadL).toBeGreaterThan(0.9);
    expect(act.calfL).toBeGreaterThan(0.9);

    const { nodes, skeleton, mesh, morphTargets } = makeFakeRig();
    const driver = createMuscleDeformationDriver(skeleton, [mesh]);
    expect(driver.trackedBones).toBe(14);

    // Pose overhead reach + curl + deep squat
    nodes.get('LeftArm')!.rotationQuaternion = Quaternion.RotationAxis(Vector3.Forward(), 135 * deg);
    nodes.get('LeftForeArm')!.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), 115 * deg);
    nodes.get('LeftUpLeg')!.rotationQuaternion = Quaternion.RotationAxis(Vector3.Right(), 105 * deg);
    nodes.get('LeftLeg')!.rotationQuaternion = Quaternion.RotationAxis(Vector3.Right(), 115 * deg);

    driver.step();

    // Longitudinal axis of LeftArm (X) and LeftUpLeg (Y) stays strictly 1.0 (zero limb-length drift)
    expect(nodes.get('LeftArm')!.scaling.x).toBe(1);
    expect(nodes.get('LeftUpLeg')!.scaling.y).toBe(1);
    expect(nodes.get('LeftLeg')!.scaling.y).toBe(1);

    // Transverse volume increases cleanly within MAX_VOLUME_SCALE
    const shY = nodes.get('LeftShoulder')!.scaling.y;
    const armY = nodes.get('LeftArm')!.scaling.y;
    const faY = nodes.get('LeftForeArm')!.scaling.y;
    const handY = nodes.get('LeftHand')!.scaling.y;
    expect(shY * armY).toBeGreaterThan(1.08);
    expect(shY * armY).toBeLessThanOrEqual(MAX_VOLUME_SCALE + 1e-6);
    // Parent-inverse compensation keeps LeftHand net world transverse scale at 1.0
    expect(shY * armY * faY * handY).toBeCloseTo(1.0, 5);

    const thighX = nodes.get('LeftUpLeg')!.scaling.x;
    const shinX = nodes.get('LeftLeg')!.scaling.x;
    const footX = nodes.get('LeftFoot')!.scaling.x;
    expect(thighX).toBeGreaterThan(1.08);
    expect(thighX).toBeLessThanOrEqual(MAX_VOLUME_SCALE + 1e-6);
    // Parent-inverse compensation keeps LeftFoot net world transverse scale at 1.0
    expect(thighX * shinX * footX).toBeCloseTo(1.0, 5);

    // Optional morph targets driven in [0, 1]
    expect(morphTargets[0].influence).toBeGreaterThan(0.8);
    expect(morphTargets[2].influence).toBeGreaterThan(0.8);

    driver.restore();
    expect(nodes.get('LeftUpLeg')!.scaling.x).toBe(1);
    expect(morphTargets[0].influence).toBe(0);
  });

  it('returns null when ui.muscleDeformation is OFF and cleanly restores on dispose when ON', () => {
    const { nodes, skeleton, mesh, scene, listeners } = makeFakeRig();
    expect(mountMuscleDeformation(scene, skeleton, [mesh], false)).toBeNull();
    expect(listeners.size).toBe(0);

    const handle = mountMuscleDeformation(scene, skeleton, [mesh], true);
    expect(handle).not.toBeNull();
    expect(listeners.size).toBe(1);

    nodes.get('RightUpLeg')!.rotationQuaternion = Quaternion.RotationAxis(Vector3.Right(), (100 * Math.PI) / 180);
    for (const fn of listeners) fn();
    expect(nodes.get('RightUpLeg')!.scaling.x).toBeGreaterThan(1.05);

    handle!.dispose();
    handle!.dispose(); // idempotent
    expect(listeners.size).toBe(0);
    expect(nodes.get('RightUpLeg')!.scaling.x).toBe(1);
  });
});
