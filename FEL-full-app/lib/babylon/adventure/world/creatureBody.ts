/**
 * ONE BODY PER CREATURE, EVERYWHERE (lane/models-c, models pass phase 2; docs/MODELS-PASS-AUDIT.md §5 phase 2, F1).
 *
 * The partner the player raises wears the Sanctuary's body (lib/sanctuary/body.ts) in the garden and, until now, the A2 capsule
 * (view.ts buildCreatureBody) in the story, the Coast and the Battle Royale. With `art.creatureBodyV1` on it wears the garden's body on
 * the road too: the same species shape, stage, line, tint and accessory the save gives it in the garden, baked into ONE mesh
 * (lib/sanctuary/bodyBake.ts) so a phone pays one draw for it, not fifteen. The Coast's four creatures wear their garden visitor body
 * (roster.ts VISITOR_LOOK) where they are met, as they do when they visit.
 *
 * It is a PlaceholderBody (root, pose, meshes, dispose), so every caller, the movement view's tilt of `pose`, the phone merge and the
 * budget's culling keep working unchanged. It moves itself: each frame it reads the actor (its velocity and whether it is on the ground;
 * a Coast wanderer, which has no actor, by its root's own motion) and poses the garden body with animateBody: idle, walk and run by the
 * ground speed, a tucked pose in the air, a squash on landing. No clip, no animator: the movement view still plays nothing on it.
 *
 * 0 (the default until lane/creature-size, 2026-12-23) = buildCreatureBody exactly, the A2 capsule as before. A body that fails to build falls back to the capsule: a
 * creature never bricks a mode (§4 item 5).
 */

import { TransformNode, VertexBuffer, type AbstractMesh, type Observer, type Scene } from '@babylonjs/core';
import type { AdventureActor, AdventureSave, Element, PartnerDef } from '../contracts';
import { feel } from '@/lib/feel-panel/feel';
import { animateBody, buildGardenBody, type Branch, type BodySpec, type GardenBody } from '@/lib/sanctuary/body';
import { bakeGardenBody, type BakedBody } from '@/lib/sanctuary/bodyBake';
import { SPECIES_SHAPE, VISITOR_LOOK } from '@/lib/sanctuary/roster';
import { SANCTUARY_GROWTH_LOOK_ON, branchOf } from '@/lib/sanctuary/growth';
import { ACCESSORIES, SANCTUARY_ACCESSORIES_ON, SANCTUARY_TINT_ON, TINTS, readLook } from '@/lib/sanctuary/custom';
import { buildCreatureBody, type PlaceholderBody } from './view';
import { kaelorFor } from '@/lib/sanctuary/kaelorLine';   // lane/models-k (models pass phase 8)

/** art.creatureBodyV1: 1 = the garden's body, baked, on the road; 0 = the A2 capsule exactly as before. */
export const ART_CREATURE_BODY_V1 = 1;   // lane/creature-size: 0 -> 1 (owner 2026-12-22, "Scale up, then on")

export function creatureBodyV1On(): boolean { return feel('art.creatureBodyV1', ART_CREATURE_BODY_V1) >= 0.5; }

type RoadSpec = Omit<BodySpec, 'id' | 'stage' | 'trim' | 'ownMaterial'>;

/** The partner's garden look, as the Sanctuary builds it (SanctuaryMode: the species' shape, the care line, the save's tint and
 *  accessory, each only with its own switch on). A partner with no species reads as the pup. Pure. */
export function partnerRoadSpec(def: Pick<PartnerDef, 'element' | 'creature'>, save?: Pick<AdventureSave, 'story'> | null): RoadSpec {
  const shape = (def.creature ? SPECIES_SHAPE[def.creature.speciesId] : undefined) ?? 'quad';
  let line: Branch | null = null;
  if (def.creature && feel('sanctuary.growthLookOn', SANCTUARY_GROWTH_LOOK_ON) >= 0.5) { try { line = branchOf(def as PartnerDef); } catch { line = null; } }   // a def without its training reads as no line
  let tint: string | null = null, accessory: string | null = null;
  if (save) {
    const l = readLook(save);
    if (feel('sanctuary.tintOn', SANCTUARY_TINT_ON) >= 0.5) tint = TINTS.find((t) => t.id === l.tint)?.hex ?? null;
    if (feel('sanctuary.accessoriesOn', SANCTUARY_ACCESSORIES_ON) >= 0.5 && l.accessory !== 'none' && ACCESSORIES.some((a) => a.id === l.accessory)) accessory = l.accessory;
  }
  // lane/models-k (models pass phase 8, art.kaelorLine): the grown partner wears Kaelor's frame on the road too (null at 0; a bot's
  // partner, with no save, shows the finishes open from the start)
  const kaelor = def.creature ? kaelorFor(save?.story ?? null) : null;
  return { shape: shape === 'person' ? 'quad' : shape, element: def.element, branch: line, tint, accessory, ...(kaelor ? { kaelor } : {}) };
}

/** A Coast creature's garden visitor body (roster.ts VISITOR_LOOK). Pure. */
export function zoneCreatureRoadSpec(id: string, element: Element): RoadSpec {
  const s = VISITOR_LOOK[id]?.shape ?? 'quad';
  return { shape: s === 'person' ? 'quad' : s, element };
}

// ── the motion read each frame ────────────────────────────────────────────────────────────────────────────────────────

/** Above this the root jumped (a respawn, a teleport), not ran: the speed reads 0 for that frame. m/s */
const TELEPORT_MPS = 30;
/** How quickly the read ground speed follows the real one (1/s). */
const SPEED_EASE = 8;
/** The landing squash: how long (s) and how deep (the body's height × (1 − this) at its lowest). */
const LAND_SEC = 0.2, LAND_SQUASH = 0.22;
/** Off the ground for longer than this (s) before the body tucks (a step off a kerb is not a jump). */
const AIR_AFTER = 0.08;

export interface RoadMotion { speed: number; air: boolean; airSec: number; landSec: number; t: number; lastX: number; lastY: number; lastZ: number; seeded: boolean }
export function roadMotion(): RoadMotion { return { speed: 0, air: false, airSec: 0, landSec: Infinity, t: 0, lastX: 0, lastY: 0, lastZ: 0, seeded: false }; }

/**
 * One frame of the motion: the ground speed (from the actor's velocity when it has one, else the root's own motion), whether it is in
 * the air (the actor's `grounded` when it has one, else a vertical speed), and the time since it landed. Pure; allocation-free.
 */
export function stepRoadMotion(m: RoadMotion, dt: number, x: number, y: number, z: number, actor?: Pick<AdventureActor, 'vel' | 'grounded'> | null): void {
  m.t += dt;
  let speed = 0, vy = 0;
  if (m.seeded && dt > 0) {
    const dx = x - m.lastX, dz = z - m.lastZ;
    speed = Math.hypot(dx, dz) / dt; vy = (y - m.lastY) / dt;
    if (speed > TELEPORT_MPS) { speed = 0; vy = 0; }
  }
  if (actor?.vel && Number.isFinite(actor.vel.x)) speed = Math.min(TELEPORT_MPS, Math.hypot(actor.vel.x, actor.vel.z));
  m.lastX = x; m.lastY = y; m.lastZ = z; m.seeded = true;
  m.speed += (speed - m.speed) * (1 - Math.exp(-SPEED_EASE * Math.max(0, dt)));
  const off = typeof actor?.grounded === 'boolean' ? !actor.grounded : Math.abs(vy) > 1.2;
  m.airSec = off ? m.airSec + dt : 0;
  const air = m.airSec > AIR_AFTER;
  if (m.air && !air) m.landSec = 0; else m.landSec += dt;
  m.air = air;
}

/** The landing squash at `landSec` (1 = none). Pure. */
export function landingPop(landSec: number): number {
  if (!(landSec < LAND_SEC)) return 1;
  return 1 - LAND_SQUASH * Math.sin((landSec / LAND_SEC) * Math.PI);
}

// ── the size on the road (lane/creature-size; owner 2026-12-22, "Scale up, then on") ─────────────────────────────────────

/**
 * How much bigger than in the garden each shape is drawn on the road, so it reads as big at play distance as the capsule it replaces
 * (scripts/probes/creature-size/measure.ts, the phone's story camera; stage 2 heights: the capsule 162 px; the pup 131 -> 161, the
 * sprout 107 -> 161). `y` its height, `xz` its girth and length. The strider was already as tall (170 px) and only read thin, so it
 * gains girth alone. The garden keeps its own size (body.ts STAGE_SCALE). [new, this lane; the garden's size was 1]
 */
export const ROAD_SIZE: Readonly<Record<GardenBody['shape'], { y: number; xz: number }>> = {
  quad: { y: 1.23, xz: 1.23 }, strider: { y: 1, xz: 1.15 }, round: { y: 1.5, xz: 1.5 },
};
/** How far the capsule stand-in reached from its own axis at a stage (m; view.ts buildCreatureBody: k = 0.6 + 0.2 x stage, the head's
 *  front at 1.0 k, the wings' corners at 1.03 k from stage 2). The road body never reaches past it. Pure. */
export function standInReach(stage: number): number { const st = Math.max(0, stage), k = 0.6 + 0.2 * st; return k * (st >= 2 ? Math.hypot(1, 0.25) : 1); }
/** Kaelor's frame keeps the reach it was built to (1.05 m, sanctuary/kaelorLine.ts and its test; 2 cm past the capsule, wing tips only),
 *  less 1 cm for its breath and wing beat. */
const KAELOR_REACH = 1.04;
/** The tail is drawn in to no less than this share of its size to keep that reach; past it the whole body gives. */
const TAIL_MIN = 0.6;
/** The room above a body with no actor (a Coast creature): the partner's own solid (AdventureHost: 1.8 m). */
const ROAD_HEIGHT = 1.8;

/**
 * Size a baked road body: ROAD_SIZE, held inside `reach` and `height`. The wings are never drawn smaller than in the garden (the owner's
 * wings, lane/kaelor-wings) unless the height forces the whole body under its garden size; the tail is drawn in first, then the body.
 * Measured on its own vertices at rest, so any species, line, accessory or Kaelor frame fits. Returns the wings' and the tail's share
 * of the body's size. Build time only.
 */
export function fitRoadBody(g: GardenBody, baked: Pick<BakedBody, 'mesh' | 'update'>, reach: number, height: number): { wings: number; tail: number } {
  const size = ROAD_SIZE[g.shape];
  /** Inside the room with the body at `s` of its road size, the wings at `w` and the tail at `t` of the body's? */
  const fits = (s: number, w: number, t: number): boolean => {
    for (const n of g.wings) n.scaling.setAll(w);
    g.tail?.scaling.setAll(t);
    baked.update();
    const p = baked.mesh.getVerticesData(VertexBuffer.PositionKind)!;
    let r = 0, top = 0;
    for (let i = 0; i < p.length; i += 3) { r = Math.max(r, Math.hypot(p[i], p[i + 2])); top = Math.max(top, p[i + 1]); }
    return r * size.xz * s <= reach + 1e-6 && top * size.y * s <= height + 1e-6;
  };
  /** The largest share in lo..1 that fits (lo when none does). */
  const largest = (lo: number, ok: (c: number) => boolean): number => {
    if (ok(1)) return 1;
    let hi = 1;
    for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
    return lo;
  };
  const wingFloor = (s: number): number => Math.min(1, 1 / (size.xz * s));   // the garden's own wing, in the scaled body's units
  const body = largest(0.3, (s) => fits(s, wingFloor(s), TAIL_MIN));
  const tail = largest(TAIL_MIN, (t) => fits(body, wingFloor(body), t));
  const wings = largest(wingFloor(body), (w) => fits(body, w, tail));
  fits(body, wings, tail);   // leave the nodes at the answer
  g.root.scaling.set(size.xz * body, size.y * body, size.xz * body);
  return { wings, tail };
}

// ── the body ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A road creature: the PlaceholderBody every caller takes, with the garden body inside it (for the probes and tests). */
export interface RoadCreatureBody extends PlaceholderBody { garden: GardenBody; motion: RoadMotion }

/**
 * The garden's body as a road PlaceholderBody: root (the caller places and yaws it) → pose (the movement view tilts it) → the garden
 * body, baked. `actor` is read each frame when it is a live actor (vel, grounded); a stand-in id is fine (the root's motion is read).
 */
export function buildRoadCreatureBody(scene: Scene, a: Pick<AdventureActor, 'id'> & Partial<AdventureActor>, spec: RoadSpec, stage: number): RoadCreatureBody {
  const root = new TransformNode(`adv_${a.id}`, scene);
  const pose = new TransformNode(`adv_${a.id}_pose`, scene);
  pose.parent = root;
  let g: GardenBody | null = null;
  let drawIn = { wings: 1, tail: 1 };
  try {
    g = buildGardenBody(scene, { id: `road_${String(a.id).replace(/\W/g, '_')}`, ...spec, stage: Math.max(0, Math.round(stage)), trim: false, bake: false });   // lane/models-c: the road bakes its own (below)
    g.root.parent = pose;
    drawIn = fitRoadBody(g, bakeGardenBody(scene, g), spec.kaelor && stage >= 2 ? KAELOR_REACH : standInReach(stage), a.height ?? ROAD_HEIGHT);   // lane/creature-size
  } catch (e) {
    g?.dispose(); pose.dispose(); root.dispose();
    throw e;
  }
  const body = g;
  const meshes: AbstractMesh[] = body.meshes;
  const motion = roadMotion();
  const live = typeof a.vel === 'object' && a.vel !== null ? (a as AdventureActor) : null;
  const phase = (String(a.id).length % 7) * 0.37;
  const obs: Observer<Scene> | null = scene.onBeforeRenderObservable.add(() => {
    const raw = scene.getEngine().getDeltaTime();   // 0 without a render loop (a frame rendered by hand): read as one 60 Hz frame
    const dt = raw > 0 ? Math.min(0.1, raw / 1000) : 1 / 60;
    stepRoadMotion(motion, dt, root.position.x, root.position.y, root.position.z, live);
    if (!root.isEnabled()) return;
    const pop = motion.air ? 1.06 : landingPop(motion.landSec);
    animateBody(body, motion.air ? 'idle' : motion.speed > 0.15 ? 'wander' : 'idle', motion.t, motion.t, motion.air ? 0 : motion.speed, phase, { pop });
    // lane/creature-size: a squash widens the body by 1 / sqrt(pop); its wings and tail give that back, so it lands inside the same reach
    const give = pop < 1 ? 1.5 * Math.sqrt(pop) - 0.5 : 1;   // their roots move out with the body, so they give a little more than it widens
    for (let i = 0; i < body.wings.length; i++) body.wings[i].scaling.setAll(drawIn.wings * give);
    if (body.tail) body.tail.scaling.setAll(drawIn.tail * give);
    if (motion.air) {
      // a tucked pose in the air: the legs folded under, the wings out
      for (let i = 0; i < body.legs.length; i++) body.legs[i].rotation.x = body.shape === 'quad' ? (i < 2 ? -0.7 : 0.7) : 0.5;
      for (let i = 0; i < body.wings.length; i++) body.wings[i].rotation.z = (i === 0 ? -1 : 1) * 0.5;
    }
  }, undefined, true);   // first: the bake places the vertices from these nodes later in the same frame
  return {
    root, pose, meshes, garden: body, motion,
    dispose() { if (obs) scene.onBeforeRenderObservable.remove(obs); body.dispose(); pose.dispose(); root.dispose(); },
  };
}

/**
 * The hook the modes call in place of buildCreatureBody for a creature PARTNER (the story, the yard, the Coast, the Battle Royale):
 * the knob at 0 → buildCreatureBody exactly; on → the garden body, baked, or the capsule if it will not build.
 */
export function partnerCreatureBody(scene: Scene, a: AdventureActor, def: Pick<PartnerDef, 'element' | 'creature'>, stage: number, save?: Pick<AdventureSave, 'story'> | null): PlaceholderBody {
  if (!creatureBodyV1On()) return buildCreatureBody(scene, a, def.element, stage);
  try { return buildRoadCreatureBody(scene, a, partnerRoadSpec(def, save), stage); } catch (e) {
    console.warn('[FEL-MODELS] creature body: the capsule instead', e);
    return buildCreatureBody(scene, a, def.element, stage);
  }
}

/** The same hook for a Coast creature met in the world (zoneCreatures.ts): its visitor body, or the capsule. */
export function zoneCreatureBody(scene: Scene, a: AdventureActor, zoneId: string, element: Element, stage: number): PlaceholderBody {
  if (!creatureBodyV1On()) return buildCreatureBody(scene, a, element, stage);
  try { return buildRoadCreatureBody(scene, a, zoneCreatureRoadSpec(zoneId, element), stage); } catch (e) {
    console.warn('[FEL-MODELS] creature body: the capsule instead', e);
    return buildCreatureBody(scene, a, element, stage);
  }
}
