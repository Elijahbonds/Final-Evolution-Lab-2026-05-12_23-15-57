/**
 * QUALITY PASS 26: THE PROVING WORLD. A STAND-IN, and nothing more: the smallest world that takes the framework from end to end
 * (worlds/spec.ts → validate.ts → registry.ts → the story map → the hub gate → the free-roam warp that exists). It is plain boxes
 * drawn by the story view that already draws the hub and Stonerise; it adds no model, no texture, no sound, no foe, no words and
 * no story. It is NOT one of the worlds the plan promises (docs/WORLDS-AND-PLANETS.md §5 lists those; none is built).
 *
 * Switch: `worlds.proving`, ships 0 (worlds/switches.ts). Nobody has seen it.
 *
 * THE LAYOUT (metres, the world's own coordinates; +x east, +z north; it sits 150 m east of the hub across a void):
 *   the floor     x −48..48, z −32..32, flat at y 0, a 4 m wall 2 m thick round it.
 *   the arrival   x −38, z 0, facing east. The gate home is 20 m south of it.
 *   the cover     two 2.2 m blocks north and south of the lane (Stonerise's cover blocks, the same size).
 *   the terrace   a 15 % ramp (the test yard's slope) from x −14 up to a 1.5 m terrace x −4..8, with a side-story anchor on it.
 *   the field     the east end, x 28..44: level ground for a roaming zone, 66 m from the arrival.
 * assumption: every number here is a starting value chosen so the lint passes with room; none was looked at.
 */

import { block, flat, ramp } from '../world/pieces';
import { v3 } from '../world/story/spec';
import type { WorldSpec } from './spec';

export const PROVING_ID = 'pw';
/** The owner writes names: this is a label for a test fixture, and it says so. */
export const PROVING_NAME = '[PLACEHOLDER] Proving world (stand-in)';

export const PROVING_WORLD: WorldSpec = {
  id: PROVING_ID,
  name: PROVING_NAME,
  kind: 'proving',
  mood: {
    note: 'Stand-in. Flat greys so it cannot be mistaken for a finished place; no mood has been chosen.',
    bare: { ground: '#3f3f46', block: '#52525b', wall: '#a1a1aa' },
    dressed: { top: 'concrete', topTint: '#c9c6cf', side: '#7c766e', block: '#a8a29e', wall: '#d6d3d1', lip: '#57534e', cap: '#e7e5e4' },
  },
  size: { halfX: 48, halfZ: 32 },
  place: { x: 150, z: 0 },
  ground: { kind: 'pieces', pieces: [flat('pw.floor', -48, 48, -32, 32, 0), ramp('pw.ramp', -14, -4, -8, 8, 'x', 0, 1.5)] },
  solids: [
    block('pw.terrace', -4, 8, -8, 8, 1.5),
    block('pw.cover.a', -26, -23, 14, 18, 2.2), block('pw.cover.b', -26, -23, -18, -14, 2.2),
  ],
  rim: { thickM: 2, heightM: 4, baseY: 0 },
  killY: -30,
  spawns: { 'pw.arrive': { pos: v3(-38, 0, 0), yaw: Math.PI / 2 } },
  arrive: 'pw.arrive',
  gates: [{ id: 'gate.pw.home', label: '[PLACEHOLDER] Back to the hub', pos: v3(-38, 0, -20), radius: 2.6, toHubSpawn: 'hub.landing' }],
  hubGate: { id: 'gate.pw', label: PROVING_NAME, pos: v3(-22, 0, -20), radius: 2.6 },
  zones: [
    { id: 'pw.zone.east', minX: 28, maxX: 44, minZ: -26, maxZ: 26, y: 0, encounters: ['roam.swarmlings', 'roam.skitters'] },
  ],
  anchors: [
    { id: 'pw.anchor.terrace', pos: v3(2, 1.5, 0), yaw: Math.PI / 2, radiusM: 3, use: 'side-story' },
    { id: 'pw.anchor.field', pos: v3(-10, 0, 22), yaw: 0, radiusM: 3, use: 'side-story' },
  ],
  walkLines: [
    // in through the lane, up the ramp, over the terrace and off its east edge, round the field, back along the north side, home
    { id: 'pw.walk.loop', points: [
      v3(-38, 0, 0), v3(-20, 0, 0), v3(-14, 0, 0), v3(-4, 1.5, 0), v3(2, 1.5, 0), v3(8, 1.5, 0), v3(14, 0, 0),
      v3(36, 0, 0), v3(36, 0, 20), v3(-10, 0, 22), v3(-30, 0, 24), v3(-38, 0, 0), v3(-38, 0, -20),
    ] },
  ],
  art: {
    state: 'stand-in',
    note: 'Plain boxes from the story view. No model, no texture and no sound was added for it.',
    needs: ['It is a test fixture: it needs nothing, and it should never be shown to players as a place.'],
  },
  budget: {
    row: 'adventure-story',
    // counted by worlds/budget.ts countWorldView (the lint holds these equal to the code): 1 ground mesh (2 boxes), 1 block mesh
    // (7 boxes), 2 gate rings. NOT a phone measurement, and the dressing's trims and props are not in it.
    counted: { meshes: 4, draws: 4, triangles: 2412 },
    phoneMeasured: null,
  },
};
