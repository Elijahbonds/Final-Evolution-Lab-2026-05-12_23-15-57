import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Bone,
  Matrix,
  NullEngine,
  Scene,
  Skeleton,
  TransformNode,
} from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import {
  ANATOMICAL_SCULPT,
  anatomicalSculptCopyOf,
  anatomicalSculptLoadUrl,
  anatomicalSculptOn,
  SCULPT_AVAILABLE_SOURCES,
  withoutAnatomicalSculpt,
} from '@/lib/babylon/core/anatomicalSculptSwitch';
import { CLEAN_RIGGING } from '@/lib/babylon/core/cleanRiggingSwitch';
import { computeFloorDipLift, mountCleanRigging } from '@/lib/babylon/core/cleanRigging';
import { STYLIZED_SHADING } from '@/lib/babylon/core/stylizedShadingSwitch';
import { CLOTHING_FABRIC } from '@/lib/babylon/core/clothingFabricSwitch';
import { HEIGHT_SILHOUETTE, isBuilderBodyUrl, isCoachBodyUrl } from '@/lib/babylon/core/heightSilhouetteSwitch';
import { CLOSET_FACE_MORPHS } from '@/lib/babylon/core/faceMorphSwitch';
import { CROWD_BODY_URLS } from '@/lib/babylon/visual/crowd/crowdBake';

const PUBLIC_DIR = join(__dirname, '..', '..', 'public');

function readGlbJson(relPath: string): { materials?: Array<Record<string, unknown>>; images?: unknown[]; meshes?: unknown[] } {
  const buf = readFileSync(join(PUBLIC_DIR, relPath));
  expect(buf.toString('ascii', 0, 4)).toBe('glTF');
  expect(buf.readUInt32LE(4)).toBe(2);
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.toString('ascii', 16, 20);
  expect(jsonType).toBe('JSON');
  return JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
}

describe('Quality Phase 2 #63 + #65 — anatomical body sculpt, crowd scope & Cyber N-3/N-4', () => {
  beforeEach(() => {
    resetFeelForTests();
    setFeelUser(true);
    setFeelSession(null);
  });

  afterEach(() => {
    resetFeelForTests();
  });

  it('keeps ui.anatomicalSculpt and ALL prior Phase 2 switches & knob defaults OFF (0) with plain player copy (Cyber N-3)', () => {
    expect(ANATOMICAL_SCULPT).toBe(0);
    expect(anatomicalSculptOn()).toBe(false);
    expect(CLEAN_RIGGING).toBe(0);
    expect(STYLIZED_SHADING).toBe(0);
    expect(CLOTHING_FABRIC).toBe(0);
    expect(HEIGHT_SILHOUETTE).toBe(0);
    expect(CLOSET_FACE_MORPHS).toBe(0);

    for (const id of [
      'ui.anatomicalSculpt',
      'ui.cleanRigging',
      'ui.stylizedShading',
      'ui.clothingFabric',
      'ui.heightSilhouette',
      'ui.closetFaceMorphs',
      'ui.closetBuilderTabs',
    ]) {
      const k = FEEL_KNOB_BY_ID.get(id);
      expect(k, `knob ${id}`).toBeDefined();
      expect(k?.def, `knob ${id} def`).toBe(0);
    }

    const knob = FEEL_KNOB_BY_ID.get('ui.anatomicalSculpt')!;
    const copy = `${knob.label} ${knob.hint}`;
    expect(copy).not.toMatch(/\b(inch|inches|nike|adidas|nba|2k|blender|mixamo|meshy|higgsfield|babylon)\b/i);
  });

  it('routes builder, coach, and all 5 crowd/NPC bodies (#65) to verified .sculpt.glb files on disk only when ON', () => {
    // OFF: byte-identical pass-through
    for (const src of SCULPT_AVAILABLE_SOURCES) {
      expect(anatomicalSculptLoadUrl(src)).toBe(src);
    }

    // ON: every whitelisted source maps to an existing .sculpt.glb on disk
    setFeelOverride('ui.anatomicalSculpt', 1);
    expect(anatomicalSculptOn()).toBe(true);
    expect(SCULPT_AVAILABLE_SOURCES.size).toBe(15);

    for (const src of SCULPT_AVAILABLE_SOURCES) {
      const mapped = anatomicalSculptLoadUrl(src);
      expect(mapped).toBe(anatomicalSculptCopyOf(src));
      expect(mapped).toMatch(/\.sculpt\.glb$/);
      expect(withoutAnatomicalSculpt(mapped)).toBe(src);
      const diskPath = join(PUBLIC_DIR, mapped.replace(/^\//, ''));
      expect(existsSync(diskPath), `missing ${mapped}`).toBe(true);
      expect(statSync(diskPath).size).toBeGreaterThan(100_000);
    }

    // Crowd #65: every CROWD_BODY_URLS entry gets a .sculpt.glb
    for (const crowdUrl of CROWD_BODY_URLS) {
      expect(anatomicalSculptLoadUrl(crowdUrl)).toMatch(/\/models\/crowd\/\w+\.sculpt\.glb$/);
    }

    // Unlisted variant falls back cleanly (zero 404 risk)
    const unlisted = '/models/candidates/fel-kit-male.lod3.glb';
    expect(anatomicalSculptLoadUrl(unlisted)).toBe(unlisted);

    // Body detectors recognize .sculpt.glb copies
    expect(isBuilderBodyUrl('/models/candidates/fel-kit-male.sculpt.glb')).toBe(true);
    expect(isBuilderBodyUrl('/models/candidates/fel-kit-female.face.silhouette.fabric.sculpt.glb')).toBe(true);
    expect(isCoachBodyUrl('/models/coach/fel-elijah-coach.prep2.sculpt.glb')).toBe(true);
  });

  it('embeds 1024 baked normal and cavity/AO maps on builder male, builder female, coach, and crowd .sculpt.glb bodies within phone-safe budgets', () => {
    const samples: Array<[string, number]> = [
      ['models/candidates/fel-kit-male.sculpt.glb', 6_000_000],
      ['models/candidates/fel-kit-female.sculpt.glb', 6_000_000],
      ['models/coach/fel-elijah-coach.prep2.sculpt.glb', 7_000_000],
      ['models/crowd/scout.sculpt.glb', 2_500_000],
    ];
    for (const [rel, maxBytes] of samples) {
      const sz = statSync(join(PUBLIC_DIR, rel)).size;
      expect(sz, `${rel} size`).toBeLessThanOrEqual(maxBytes);
      const gltf = readGlbJson(rel);
      const bodyMat = (gltf.materials ?? []).find((m) => m.normalTexture && m.occlusionTexture);
      expect(bodyMat, `${rel} should have normalTexture + occlusionTexture`).toBeDefined();
      expect((gltf.images ?? []).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('Cyber N-4: guards non-finite root scale and maxLiftM in cleanRigging and restores observer count on dispose', () => {
    expect(computeFloorDipLift(0.0, 0.045, 0, Number.NaN)).toBe(0);
    expect(computeFloorDipLift(0.0, 0.045, 0, Number.POSITIVE_INFINITY)).toBe(0);
    expect(computeFloorDipLift(0.0, 0.045, 0, 0)).toBe(0);

    const engine = new NullEngine();
    const scene = new Scene(engine);
    const baselineObservers = scene.onAfterAnimationsObservable.observers.length;

    const root = new TransformNode('r', scene);
    const skeleton = new Skeleton('s', 's', scene);
    const hipsNode = new TransformNode('Hips', scene);
    hipsNode.parent = root;
    hipsNode.position.set(0, 0.90, 0);
    const hb = new Bone('Hips', skeleton, null, Matrix.Identity());
    hb.linkTransformNode(hipsNode);
    const footNode = new TransformNode('LeftFoot', scene);
    footNode.parent = hipsNode;
    footNode.position.set(0, -0.90, 0);
    const fb = new Bone('LeftFoot', skeleton, hb, Matrix.Identity());
    fb.linkTransformNode(footNode);

    setFeelOverride('ui.cleanRigging', 1);
    const handle = mountCleanRigging(scene, root, [], skeleton, 0)!;
    expect(scene.onAfterAnimationsObservable.observers.length).toBe(baselineObservers + 1);

    // Non-finite root scale: must not write NaN into hipsNode.position.y
    root.scaling.y = Number.NaN;
    handle.step();
    expect(Number.isFinite(hipsNode.position.y)).toBe(true);

    handle.dispose();
    expect(scene.onAfterAnimationsObservable.hasObservers()).toBe(false);

    scene.dispose();
    engine.dispose();
  });
});
