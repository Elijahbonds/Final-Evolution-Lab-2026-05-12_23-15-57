/**
 * QUALITY PASS 26: what a world adds to the frame, COUNTED FROM THE CODE THAT DRAWS IT. This is arithmetic over
 * world/story/view.ts's rules, not a measurement: nothing here ran on a phone or on any GPU.
 *
 * view.ts draws a story world as: ONE merged mesh for its flats and ramps, ONE for its blocks, ONE for its run-walls (a block
 * whose id ends `.wall`), one box per decor entry, and one torus per gate. Every piece is a box (12 triangles); a gate's torus
 * has tessellation 24 (24 × 24 × 2 = 1152 triangles). Each of those meshes has one material, so one draw in the colour pass.
 *
 * NOT COUNTED, and said so wherever these numbers are shown:
 *   - the dressing (world/dress.ts, `story.worldDressed`, which ships 1): a lip mesh and a cap mesh per world, and the nature
 *     kit's props along a flat's edges, one thin-instance draw per model part per world. worlds.test.ts counts the trims and the
 *     props from the same pure plan the dressing uses (dress.ts dressPlan); how many parts a kit model has is inside its file
 *     and is not read. (Not imported here: dress.ts is a Babylon file and this one is pure.)
 *   - any shadow or depth pass, the party, foes, particles, the HUD.
 */

import type { StoryGateSpec, StoryWorldSpec } from '../world/story/spec';

export const BOX_TRIANGLES = 12;
/** A gate ring: MeshBuilder.CreateTorus with tessellation 24 (world/story/view.ts). */
export const GATE_TRIANGLES = 24 * 24 * 2;
const WALL_ID = /(^|\.)wall$/;

export interface ViewCount { meshes: number; draws: number; triangles: number }

/** The undressed view of one world and the hub gate that leads to it. */
export function countWorldView(world: StoryWorldSpec, hubGate: StoryGateSpec | null): ViewCount {
  const ground = world.pieces.filter((p) => p.kind === 'flat' || p.kind === 'ramp').length;
  const walls = world.pieces.filter((p) => p.kind === 'block' && WALL_ID.test(p.id)).length;
  const blocks = world.pieces.filter((p) => p.kind === 'block').length - walls;
  const decor = world.decor?.length ?? 0;
  const gates = world.gates.length + (hubGate ? 1 : 0);
  const meshes = (ground ? 1 : 0) + (blocks ? 1 : 0) + (walls ? 1 : 0) + decor + gates + (world.rails.length ? 1 : 0);
  return { meshes, draws: meshes, triangles: (ground + blocks + walls + decor) * BOX_TRIANGLES + gates * GATE_TRIANGLES };
}

export interface BudgetRow { measured: { drawCalls: number; activeMeshes: number }; budget: { drawCalls: number; activeMeshes: number } }

/**
 * The worst case against a row of mobileBudget.json: the row's measured worst frame PLUS everything counted, as if all of the new
 * world were in view on that same frame. Empty = it fits on paper. It is still not a measurement.
 */
export function rowHeadroom(row: BudgetRow, add: ViewCount): { draws: number; meshes: number; problems: string[] } {
  const draws = row.budget.drawCalls - row.measured.drawCalls - add.draws, meshes = row.budget.activeMeshes - row.measured.activeMeshes - add.meshes;
  const problems: string[] = [];
  if (draws < 0) problems.push(`draws: ${row.measured.drawCalls} measured + ${add.draws} counted is over the row's ${row.budget.drawCalls}`);
  if (meshes < 0) problems.push(`active meshes: ${row.measured.activeMeshes} measured + ${add.meshes} counted is over the row's ${row.budget.activeMeshes}`);
  return { draws, meshes, problems };
}
