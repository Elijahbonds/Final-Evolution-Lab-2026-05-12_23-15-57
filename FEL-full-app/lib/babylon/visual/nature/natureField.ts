/**
 * NATURE SET: the batches. Everything of one kind at one distance is ONE draw (thin instances of one shape), whatever
 * the count: five kinds of tree are at most ten draws for a whole district, bushes and stones six, grass two.
 *
 *   near / far   a tree nearer than the tier's line is the near shape; beyond it, the far one. Leaving the near ring
 *                takes 12 % further than entering it, so a tree on the line does not flicker
 *   grass        drawn inside its own ring only; a phone keeps under half of what was placed
 *   cost         placements are sorted into their batches only when the eye has moved 1.5 m, never per frame
 *
 * A field is one box for culling. A world wider than a few hundred metres mounts one field per district.
 */
import type { Scene, TransformNode } from '@babylonjs/core';
import { mountBatches } from './batches';
import { hash2 } from './natureMath';
import { KIND_CLASS, NATURE_KINDS, natureGeo, type NatureKind } from './natureGeo';
import { natureMaterialFor, type NatureMaterial } from './natureMaterial';
import { LATE_SUN, NATURE_BUDGET, natureOneOn, natureTierOf, type NatureLook, type NatureTier } from './natureOne';
import type { ShadeCaster } from './naturePixels';

export interface NaturePlacement {
  kind: NatureKind; x: number; z: number;
  /** The ground's height there (m); 0 if not given. */
  y?: number;
  /** Turn about the upright (radians), overall size, and extra height on top of the size (1 = as built). */
  yaw?: number; scale?: number; tall?: number;
}
export interface NatureStats {
  /** Draw calls this field costs right now, and the triangles in them. */
  draws: number; triangles: number;
  near: number; far: number; grass: number;
  /** Per kind: how many stand near, how many far. */
  kinds: Partial<Record<NatureKind, { near: number; far: number }>>;
}
export interface NatureField {
  root: TransformNode; tier: NatureTier;
  /** Sort the placements for where the eye is. Cheap to call every frame: it works only when the eye has moved. */
  update(eye: { x: number; y: number; z: number }, force?: boolean): void;
  stats(): NatureStats;
  /** What throws shade, for the ground (natureGround.ts). */
  casters(): ShadeCaster[];
  /** Give what stands low the shade that lies on the ground: pass the ground's `shade`. Every field in the scene shares it. */
  takeShade(shade: Parameters<NatureMaterial['setShade']>[0]): void;
  dispose(): void;
}
export interface NatureFieldOptions { tier?: NatureTier; look?: NatureLook; /** Build it whatever the switch says (tests and the picture sheet). */ force?: boolean }

/** What throws shade among these placements (everything but grass), for the ground's control picture. Pure. */
export function castersOf(placements: readonly NaturePlacement[]): ShadeCaster[] {
  return placements.filter((p) => KIND_CLASS[p.kind] !== 'grass').map((p) => {
    const g = natureGeo(p.kind, 'near'), sc = p.scale ?? 1;
    return { x: p.x, z: p.z, crownY: g.crownY * sc * (p.tall ?? 1), crownR: g.crownR * sc, trunkR: g.trunkR * sc, fronds: g.fronds };
  });
}

export { RESORT_M, geoMesh } from './batches';

/** Is this grass placement one a tier keeps? The same ones every time. */
export function keepsGrass(p: NaturePlacement, keep: number): boolean { return keep >= 1 || hash2(Math.round(p.x * 8), Math.round(p.z * 8), 3) < keep; }

/**
 * Stand the placements in the scene. Null while art.natureOne is 0 (unless forced), so a caller keeps what it draws today.
 * Call `update(camera.globalPosition)` each frame, or once for a still.
 */
export function mountNature(scene: Scene, placements: readonly NaturePlacement[], opts: NatureFieldOptions = {}): NatureField | null {
  if (!opts.force && !natureOneOn()) return null;
  const tier = opts.tier ?? natureTierOf(scene), budget = NATURE_BUDGET[tier], look = opts.look ?? LATE_SUN, mat: NatureMaterial = natureMaterialFor(scene, tier, look);
  const kept = placements.filter((p) => KIND_CLASS[p.kind] !== 'grass' || keepsGrass(p, budget.grassKeep));
  const b = mountBatches<NatureKind>(scene, {
    name: 'felNature', kinds: NATURE_KINDS, material: mat.material, geo: natureGeo, hasFar: (k) => KIND_CLASS[k] !== 'grass',
    nearM: (k) => (KIND_CLASS[k] === 'tree' ? budget.treeNearM : KIND_CLASS[k] === 'small' ? budget.smallNearM : budget.grassM),
  }, kept);
  const field: NatureField = {
    root: b.root, tier, update: b.update,
    stats() {
      const c = b.counts(), out: NatureStats = { draws: c.draws, triangles: c.triangles, near: 0, far: 0, grass: 0, kinds: c.kinds };
      for (const k of NATURE_KINDS) { const n = c.kinds[k]; if (!n) continue; if (KIND_CLASS[k] === 'grass') out.grass += n.near; else { out.near += n.near; out.far += n.far; } }
      return out;
    },
    takeShade: (sh) => mat.setShade(sh),
    casters: () => castersOf(kept),
    dispose() { b.dispose(); mat.release(); },
  };
  const cam = scene.activeCamera; field.update(cam ? cam.globalPosition : { x: 0, y: 0, z: 0 }, true);
  return field;
}
