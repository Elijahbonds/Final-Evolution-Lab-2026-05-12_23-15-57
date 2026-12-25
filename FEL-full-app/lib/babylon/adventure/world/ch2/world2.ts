/**
 * World 2, Chapter 2's world: Stormside Courts (lane/story-ch2; the owner's name, card v14). Built from world pieces only
 * (world/pieces.ts), the way World 1 is, with the Ch. 2 District greybox as the layout reference (docs/world-concepts/
 * ch2-district-greybox-*.jpg: the red event-court volumes, the buildings with yellow doors, the purple pickups, the blue edge;
 * STORY-PROPOSALS §3.4). It lies NORTH of the hub across a void (World 1 is south), reached through the hub's upper gate.
 *
 *   the park       z 150..230: the childhood court (SET-01: a small cracked park court, a bent rim, a bench, a chain-link fence;
 *                  the fence and the bench are the Venice court dressing in the view), the handball wall beside it, a fence-top rail,
 *                  and the ring of storm-wall sections round it (world/ch2/storm.ts raises them while you are idle). Beats 3–8.
 *   the wall       z 220..304: World 1's wall run and chain, moved here whole (the same pieces 650 m north, so the same jumps carry):
 *                  the run-wall over a 16 m void, a ledge, a 26 m chasm with three storm skitters hanging over it (homing anchors, the
 *                  outline's "a skitter, for beat 9's debris"). Beat 9.
 *   the district   z 304..440: the school yard, the corner store's lot and the bus stop (blocks with yellow doors), and the event court
 *                  in the middle with its own storm-wall ring: the Downpour, the mentor, the two callers, the shadow, the friend.
 *                  Beats 10–17.
 * Two gates lead home to the hub in free roam (after the chapter): one at the park, one at the district.
 *
 * Names: World 2 is the owner's Stormside Courts, and its foes' names are the owner's too (bestiary.ts; 2026-12-25). The callers' words
 * were not given (the owner kept the slots fictional and wrote no line for them), so they stay open (`[REAL-LIFE SLOT: …]`, shown as a pause). Every number [TUNE]; nothing from a feel reference (the IP line).
 */

import { block, flat } from '../pieces';
import { v3, type StoryCallerSpec, type StoryWorldSpec } from '../story/spec';
import { STORY_NAMES } from '../../story/names';
import { W1_WALL } from '../ch1/world1';
import { RIM_HEIGHT_M } from '../../../core/courtDims';

export const W2_ID = 'w2';
/** Where World 1's wall run and chain sit in World 2: the same pieces, this far north (so the same jumps carry). */
export const W2_FROM_W1_DZ = 650;
/** The run-wall, as World 1's (its face x = 6, facing the lane). */
export const W2_WALL = { x0: W1_WALL.x0, x1: W1_WALL.x1, z0: W1_WALL.z0 + W2_FROM_W1_DZ, z1: W1_WALL.z1 + W2_FROM_W1_DZ, h: W1_WALL.h } as const;
export const W2_GAPS = { wall: { z0: 230, z1: 246 }, chain: { z0: 278, z1: 304 } } as const;

/** The two courts: the childhood court in the park, the event court in the district. Painted 16 × 28, the rims 1.2 m in. */
export interface CourtSpec { id: 'park' | 'event'; x: number; z: number; halfW: number; halfL: number; rimY: number; ring: { halfX: number; halfZ: number; gap: number } }
export const W2_COURTS: Readonly<Record<'park' | 'event', CourtSpec>> = {
  park: { id: 'park', x: 0, z: 188, halfW: 8, halfL: 14, rimY: RIM_HEIGHT_M, ring: { halfX: 14, halfZ: 22, gap: 3 } },
  event: { id: 'event', x: 0, z: 372, halfW: 8, halfL: 14, rimY: RIM_HEIGHT_M, ring: { halfX: 14, halfZ: 22, gap: 3 } },
};
/** The storm-wall sections' thickness, metres. */
export const RING_THICK = 0.6;

/** A court's ring of storm-wall sections: three on each long side, two on each end either side of its entrance gap. `top` starts at 0
 *  (switched off): the storm raises them (world/ch2/storm.ts). Ids `w2.<court>.ring.<n>`. */
export function ringPieces(c: CourtSpec) {
  const { halfX: hx, halfZ: hz, gap } = c.ring, t = RING_THICK / 2;
  const out = [];
  const zs = [c.z - hz, c.z - hz / 3, c.z + hz / 3, c.z + hz];
  for (let i = 0; i < 3; i++) {
    out.push(block(`w2.${c.id}.ring.w${i}`, c.x - hx - t, c.x - hx + t, zs[i], zs[i + 1], 0));
    out.push(block(`w2.${c.id}.ring.e${i}`, c.x + hx - t, c.x + hx + t, zs[i], zs[i + 1], 0));
  }
  for (const [side, z] of [['s', c.z - hz], ['n', c.z + hz]] as const) {
    out.push(block(`w2.${c.id}.ring.${side}0`, c.x - hx, c.x - gap, z - t, z + t, 0));
    out.push(block(`w2.${c.id}.ring.${side}1`, c.x + gap, c.x + hx, z - t, z + t, 0));
  }
  for (const p of out) p.off = true;
  return out;
}
export const RING_ID = /^w2\.(park|event)\.ring\./;

/** The callers (STORY-PROPOSALS §3.1: spirits of responsibilities, never enemies). Each calls from its door; its short task is to
 *  carry something to its drop and come back to the court. Their words are the owner's real-life slots. */
export const W2_CALLERS: StoryCallerSpec[] = [
  { id: 'caller.first', court: 'park', label: '[REAL-LIFE SLOT: the first thing that pulled you away]', pos: v3(-22, 0, 158), drop: v3(-24, 0, 214) },
  { id: 'caller.home', court: 'event', label: '[REAL-LIFE SLOT: homework, a shift, a little brother to pick up]', pos: v3(-24, 0, 366), drop: v3(-24, 0, 404) },
  { id: 'caller.store', court: 'event', label: '[REAL-LIFE SLOT: homework, a shift, a little brother to pick up]', pos: v3(24, 0, 378), drop: v3(24, 0, 342) },
];

export function buildWorld2(): StoryWorldSpec {
  const W = W2_WALL, P = W2_COURTS.park, E = W2_COURTS.event;
  const dz = W2_FROM_W1_DZ;
  return {
    id: W2_ID,
    title: STORY_NAMES.world2,
    area: { minX: -50, maxX: 50, minZ: 150, maxZ: 440 },
    killY: -30,
    pieces: [
      flat('w2.park', -30, 30, 150, 230, 0),
      flat('w2.ledge', -10, 10, 246, 278, 0),
      flat('w2.district', -50, 50, 304, 440, 0),
      // World 1's run-wall, moved north whole (deep: a cliff face over the void)
      block('w2.wall', W.x0, W.x1, W.z0, W.z1, W.h, -14),
      // the handball wall beside the childhood court (its face toward the court is a run-wall)
      block('w2.handball', -12.6, -11.6, P.z - 8, P.z + 8, 4),
      // the district's buildings (the greybox's blocks; their yellow doors are decor)
      block('w2.school', -48, -30, 318, 350, 8), block('w2.store', 30, 48, 318, 340, 5),
      block('w2.home', -48, -32, 402, 432, 6), block('w2.busstop', 30, 36, 410, 412, 2.6),
      ...ringPieces(P), ...ringPieces(E),
    ],
    rails: [
      // the fence-top rail along the childhood court's east side ("grind the fence-top rail")
      { id: 'w2.fencerail', points: [v3(10.8, 1.2, P.z - 12), v3(10.8, 1.2, P.z + 12)], speedBias: 1, switches: [] },
    ],
    walls: [
      { a: { x: W.x0, z: W.z0 }, b: { x: W.x0, z: W.z1 }, nx: -1, nz: 0, height: W.h },
      { a: { x: -11.6, z: P.z - 8 }, b: { x: -11.6, z: P.z + 8 }, nx: 1, nz: 0, height: 4 },
    ],
    spawns: {
      'w2.start': { pos: v3(0, 0, 156), yaw: 0 },
      'w2.court': { pos: v3(0, 0, P.z - 4), yaw: 0 },
      'w2.north': { pos: v3(0, 0, -438 + dz), yaw: 0 },
      'w2.ledge': { pos: v3(0, 0, -394 + dz), yaw: 0 },
      'w2.district': { pos: v3(0, 0, -338 + dz), yaw: 0 },
      'w2.event': { pos: v3(0, 0, E.z - 8), yaw: 0 },
      'w2.friend': { pos: v3(0, 0, E.z + E.ring.halfZ + 4), yaw: Math.PI },
    },
    encounters: [
      // the rims: homing anchors you dunk with the homing jump (a make), live while you are near
      { id: 'w2.rims.park', life: 'world', nearM: 60, monsters: [
        { id: 'rim.park.s', def: 'rim', pos: v3(P.x, P.rimY, P.z - P.halfL + 1.2), fly: true },
        { id: 'rim.park.n', def: 'rim', pos: v3(P.x, P.rimY, P.z + P.halfL - 1.2), fly: true },
      ] },
      { id: 'w2.rims.event', life: 'world', nearM: 60, monsters: [
        { id: 'rim.event.s', def: 'rim', pos: v3(E.x, E.rimY, E.z - E.halfL + 1.2), fly: true },
        { id: 'rim.event.n', def: 'rim', pos: v3(E.x, E.rimY, E.z + E.halfL - 1.2), fly: true },
      ] },
      // the glints over the court's east side, to chain across (spawned with the storm: world/ch2/director)
      { id: 'w2.glints', monsters: [
        { id: 'glint.w2.1', def: 'wisp', pos: v3(5.5, 3, P.z - 7), fly: true },
        { id: 'glint.w2.2', def: 'wisp', pos: v3(5.5, 3, P.z), fly: true },
        { id: 'glint.w2.3', def: 'wisp', pos: v3(5.5, 3, P.z + 7), fly: true },
      ] },
      // the storm skitters hanging over the chasm (World 1's glint chain, as debris)
      { id: 'w2.debris', life: 'world', nearM: 70, monsters: [
        { id: 'debris.1', def: 'debris', pos: v3(0, 3, -366 + dz), fly: true },
        { id: 'debris.2', def: 'debris', pos: v3(0, 3, -358 + dz), fly: true },
        { id: 'debris.3', def: 'debris', pos: v3(0, 3, -350 + dz), fly: true },
      ] },
      // beat 8: the storm-born wash in over the fence (drizzle swarms and a gust)
      { id: 'w2.storm1', monsters: [
        { id: 'storm.drizzle.1', def: 'drizzle', pos: v3(-5, 0, P.z + 6) }, { id: 'storm.drizzle.2', def: 'drizzle', pos: v3(5, 0, P.z + 6) },
        { id: 'storm.drizzle.3', def: 'drizzle', pos: v3(0, 0, P.z + 9) },
        { id: 'storm.gust.1', def: 'gust', pos: v3(0, 3, P.z + 4), fly: true },
      ] },
      // beat 10: the Downpour on the event court
      { id: 'w2.downpour', monsters: [{ id: 'mid.downpour', def: 'downpour', pos: v3(E.x, 0, E.z + 6) }] },
      // beat 14: the shadow rival
      { id: 'w2.shadow', monsters: [], boss: { id: 'boss.shadow', def: 'shadow', pos: v3(E.x, 0, E.z + 7) } },
    ],
    gates: [
      { id: 'gate.w2.park', label: STORY_NAMES.hub, pos: v3(20, 0, 154), radius: 2.6, to: { worldId: 'hub', spawnId: 'hub.landing' } },
      { id: 'gate.w2.district', label: STORY_NAMES.hub, pos: v3(20, 0, 424), radius: 2.6, to: { worldId: 'hub', spawnId: 'hub.landing' } },
    ],
    callers: W2_CALLERS,
    // the yellow doors and the bus stop's sign are drawn in world/ch2/view.ts's one merged mesh (no decor boxes: a draw each)
  };
}
