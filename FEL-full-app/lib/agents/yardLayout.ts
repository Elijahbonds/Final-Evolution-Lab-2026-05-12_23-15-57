/**
 * THE AGENT YARD: where each agent stands in the Venice hub (docs/AGENT-YARD.md).
 *
 * Pure: hub metres and world pieces (lib/babylon/adventure/world/pieces.ts), no Babylon, no scene.
 *
 * WHERE IT IS, AND WHY THERE. The yard sits in the hub's Town district (layout.ts, cells (4, 1..3)), east of the
 * courts, and a path joins it to the courts' east edge. It is CLEAR OF `v1Area()` — the walkable rectangle the shipped
 * Venice hub prototype builds — by construction, and `yardLayout.test.ts` holds it there. That is the point: the yard
 * adds ground to the east, so nothing of V1's own park moves, and no shipped number changes to make room for it.
 *
 * You arrive from the south-west, from the courts, and look north up five ranks: the Hub's agents, the posts, the role
 * stack in two ranks, and the lane workers along the back. Every body faces you.
 */

import { block, flat, type GroundPiece } from '@/lib/babylon/adventure/world/pieces';
import { type Rect } from '@/lib/adventure/venice/layout';
import type { AgentPost } from './fleet';

/**
 * The yard's own walkable rectangle, in hub metres: EAST OF THE HUB GRID, past the town.
 *
 * Why outside the grid rather than in a district. The hub's five columns are fully spoken for — every cell belongs to
 * a district with planned content (layout.ts DISTRICTS), and `protoScene.ts` stands a placeholder block in each. Two
 * earlier drafts of this rectangle squatted on that content: the first (x 60..152) stood ranks of desks inside the
 * town's nine-metre blocks, and the second (x 52..96) stood them inside the stage, screen and arcade blocks of column
 * i=3, which spans x 32..96. The yard is new ground the game has no plans for, so it goes where the game has nothing:
 * past the grid's east edge (HUB_MAX_X = 160), joined to the town by a path. Nothing shipped moves to make room for
 * it, and no district loses a cell it was going to use. [TUNE]
 */
export const YARD: Rect = { minX: 172, maxX: 204, minZ: -112, maxZ: -12 };
/** The hub grid's east edge: HUB_MIN_X + HUB_COLS * PIECE_M. The yard begins past it. */
export const HUB_MAX_X = 160;
/**
 * How far the path reaches back INTO the hub, west of the grid's east edge. A path that began flush with the edge
 * read as a slab set down beside the town rather than a way out of it, and left the gate you walk in from standing
 * next to the path instead of on it. [TUNE]
 */
export const PATH_JOIN_M = 12;
/**
 * The deepest rank the yard must hold. The full roster plus a full set of lane workers lays seven ranks
 * (posts, the Hub's four, the role stack over two, the lane workers over two, and the wrap between them), so
 * `minZ` must reach RANK_Z0 - 6 * RANK_STEP_Z = -148 with room to stand behind it. `yardLayout.test.ts` holds
 * every station inside the yard with a full fleet, which is how the first draft's short yard was caught.
 */
export const DEEPEST_RANK = 7;
/** The rim that holds the walker in, as V1's does (above the movement sim's step-up). */
export const YARD_RIM_H = 1;
/** The path from the courts' east edge to the yard's west edge: its half-width in z. [TUNE] */
export const PATH_HALF_W = 5;
/** The z the path runs along: the yard's south end, so you arrive at the front and look up the ranks. [TUNE] */
export const PATH_Z = -30;

/**
 * Metres between two stations in a rank, and between the ranks.
 *
 * Tight on purpose. A desk is 1.5 m wide and a body half a metre, so these leave room to walk between stations while
 * keeping the whole yard in one frame: at the first spacing tried (9 m and 13 m) the back rank was 91 m from the
 * front and no nameplate was legible in an overview shot. [TUNE]
 */
export const STATION_STEP_X = 6.5;
export const RANK_STEP_Z = 8.5;
/** The westmost station's x, and the frontmost rank's z. [TUNE] */
export const RANK_X0 = 178;
export const RANK_Z0 = -40;
/** How many stations fit in one rank before it wraps to the next. */
export const RANK_WIDTH = 4;

/** Which rank a group of agents stands in. Front (0) is nearest the path you arrive on. */
export const RANK_OF: Readonly<Record<AgentPost, number>> = Object.freeze({
  builder: 0,
  review: 0,
  hub: 1,
  role: 2,
  lane: 4,
});

/** One station: a desk, a lamp and a body, at a place in the yard. */
export interface Station {
  readonly id: string;
  readonly name: string;
  readonly post: AgentPost;
  /** Hub metres. */
  readonly at: readonly [number, number];
  /** The body's facing (rad). Every body faces the way you walk in from. */
  readonly yaw: number;
  readonly rank: number;
  /** Place in its rank, west to east. */
  readonly slot: number;
}

/** What the layout is given: one entry per body the yard will stand. */
export interface StationWanted { readonly id: string; readonly name: string; readonly post: AgentPost }

/** Every body faces south (+z), toward the path you arrive on. */
export const FACING = 0;

/**
 * Lays the stations out: grouped by post into ranks, west to east, wrapping to the rank behind when a rank fills.
 *
 * Deterministic: the same input always gives the same places, so a screenshot is comparable between runs and a body
 * does not jump about the yard when an agent's state changes. Order inside a group is the order given.
 */
export function layOutStations(wanted: readonly StationWanted[]): Station[] {
  const byRank = new Map<number, StationWanted[]>();
  for (const w of wanted) {
    const base = RANK_OF[w.post] ?? 3;
    const list = byRank.get(base) ?? [];
    list.push(w);
    byRank.set(base, list);
  }
  const out: Station[] = [];
  // ranks in order, each group wrapping into the rows behind it before the next group starts
  let offset = 0;
  for (const base of [...byRank.keys()].sort((a, b) => a - b)) {
    const list = byRank.get(base)!;
    const rows = Math.ceil(list.length / RANK_WIDTH);
    list.forEach((w, i) => {
      const row = Math.floor(i / RANK_WIDTH);
      const slot = i % RANK_WIDTH;
      const rank = base + offset + row;
      out.push({
        id: w.id, name: w.name, post: w.post, rank, slot,
        at: [RANK_X0 + slot * STATION_STEP_X, RANK_Z0 - rank * RANK_STEP_Z],
        yaw: FACING,
      });
    });
    offset += Math.max(0, rows - 1);
  }
  return out;
}

/** True when a point is inside the yard's walkable rectangle. */
export function inYard(x: number, z: number, r: Rect = YARD): boolean {
  return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
}

/** True when two rectangles overlap at all. */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
}

/**
 * The yard's ground, as world pieces: its floor, a rim round it, and the path west to the courts.
 * Additive only — it adds ground east of V1 and never edits a piece V1 made.
 */
export function yardPieces(): GroundPiece[] {
  const a = YARD;
  return [
    flat('yard.floor', a.minX, a.maxX, a.minZ, a.maxZ, 0),
    // The apron: plain ground filling the gap between the hub grid's east edge and the yard. Without it the yard is
    // a slab floating in the sky with one narrow path to it — walking in, you saw a band of background between the
    // town and the ranks. The path stays on top of it as the marked way in.
    flat('yard.apron', HUB_MAX_X, a.minX, a.minZ, a.maxZ, 0),
    // the path, from inside the hub out to the yard's west edge, at the yard's front
    flat('yard.path', HUB_MAX_X - PATH_JOIN_M, a.minX, PATH_Z - PATH_HALF_W, PATH_Z + PATH_HALF_W, 0),
    // the rim, broken where the path comes in
    block('yard.rim.n', a.minX, a.maxX, a.minZ - 1, a.minZ, YARD_RIM_H),
    block('yard.rim.s', a.minX, a.maxX, a.maxZ, a.maxZ + 1, YARD_RIM_H),
    block('yard.rim.e', a.maxX, a.maxX + 1, a.minZ - 1, a.maxZ + 1, YARD_RIM_H),
    block('yard.rim.w.n', a.minX - 1, a.minX, a.minZ - 1, PATH_Z - PATH_HALF_W, YARD_RIM_H),
    block('yard.rim.w.s', a.minX - 1, a.minX, PATH_Z + PATH_HALF_W, a.maxZ + 1, YARD_RIM_H),
  ];
}

/** Where the walker is put when the yard is opened on its own: the path's west end, looking up the ranks. */
export function yardEntry(): { pos: { x: number; y: number; z: number }; yaw: number } {
  return { pos: { x: YARD.minX + 6, y: 0, z: PATH_Z }, yaw: Math.PI / 2 };
}

/**
 * THE GATE: where the path leaves the hub, on the hub's side of it. Standing here you are still in the town, with
 * the yard ahead of you down the path — so walking in is a walk, not a teleport. The owner asked to walk into the
 * yard from the hub (2026-12-28), and this is the spot that makes that a real journey rather than a camera cut.
 */
export function yardGate(): { pos: { x: number; y: number; z: number }; lookAt: { x: number; z: number } } {
  return { pos: { x: HUB_MAX_X - 10, y: 0, z: PATH_Z }, lookAt: yardHeart() };
}

/**
 * The middle of the standing ranks — not the middle of the yard's rectangle, which includes the empty ground the
 * path arrives on. Measured from the rank constants, so it follows if the ranks are ever respaced.
 *
 * The gate looks HERE rather than straight down the path. The path runs at the yard's southern end and the ranks
 * recede north of it, so a camera aimed along the path put every body about 46 degrees off to one side: you walked
 * in facing empty ground with the yard in the corner of your eye. Aiming at the ranks means the first thing you see
 * when you arrive is what you came for.
 */
export function yardHeart(): { x: number; z: number } {
  return {
    x: RANK_X0 + ((RANK_WIDTH - 1) * STATION_STEP_X) / 2,
    z: RANK_Z0 - (DEEPEST_RANK * RANK_STEP_Z) / 2,
  };
}
