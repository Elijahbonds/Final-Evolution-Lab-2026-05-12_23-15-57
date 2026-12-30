/** STREET SET: the furniture stood in a scene, batched as the nature set is (one draw per kind per distance). */
import type { RawTexture, Scene, TransformNode } from '@babylonjs/core';
import { mountBatches, type BatchCounts, type BatchPlacement } from '../nature/batches';
import { LATE_SUN, natureTierOf, type NatureLook, type NatureTier } from '../nature/natureOne';
import type { ShadeCaster } from '../nature/naturePixels';
import { STREET_KINDS, STREET_SMALL, streetGeo, type StreetKind } from './streetGeo';
import { streetMaterialFor } from './streetMaterial';
import { STREET_BUDGET, streetOneOn } from './streetOne';

export type StreetPlacement = BatchPlacement<StreetKind>;
export interface StreetFieldOptions { tier?: NatureTier; look?: NatureLook; /** Build even while art.streetOne is 0 (the test scene and the picture rig). */ force?: boolean }
export interface StreetField {
  root: TransformNode; tier: NatureTier;
  update(eye: { x: number; y: number; z: number }, force?: boolean): void;
  stats(): BatchCounts<StreetKind>;
  /** The shade the furniture throws, for the ground's picture (natureGround.ts `casters`). */
  casters(): ShadeCaster[];
  takeShade(shade: { texture: RawTexture; rect: readonly [number, number, number, number] } | null): void;
  setGlow(k: number): void;
  dispose(): void;
}

/** What each piece throws on the ground: a round shade of its own width at its own height. */
export function streetCasters(placements: readonly StreetPlacement[]): ShadeCaster[] {
  return placements.filter((p) => p.kind !== 'fence' && p.kind !== 'bikeRack').map((p) => {
    const g = streetGeo(p.kind, 'near'), sc = p.scale ?? 1, tall = p.tall ?? 1;
    return { x: p.x, z: p.z, crownY: g.crownY * sc * tall, crownR: g.crownR * sc, trunkR: g.trunkR * sc, fronds: false };
  });
}

/** Stand the furniture in the scene. Null while art.streetOne is 0 (unless forced), so a caller keeps what it draws today. */
export function mountStreet(scene: Scene, placements: readonly StreetPlacement[], opts: StreetFieldOptions = {}): StreetField | null {
  if (!opts.force && !streetOneOn()) return null;
  const tier = opts.tier ?? natureTierOf(scene), budget = STREET_BUDGET[tier], mat = streetMaterialFor(scene, tier, opts.look ?? LATE_SUN);
  const b = mountBatches<StreetKind>(scene, {
    name: 'felStreet', kinds: STREET_KINDS, material: mat.material, geo: streetGeo, hasFar: () => true, nearM: () => budget.nearM,
    cullM: (k) => (STREET_SMALL.includes(k) ? budget.smallCullM : Infinity),
  }, placements);
  const field: StreetField = {
    root: b.root, tier, update: b.update, stats: b.counts, casters: () => streetCasters(placements), takeShade: (sh) => mat.setShade(sh), setGlow: (k) => mat.setGlow(k),
    dispose() { b.dispose(); mat.release(); },
  };
  const cam = scene.activeCamera; field.update(cam ? cam.globalPosition : { x: 0, y: 0, z: 0 }, true);
  return field;
}
