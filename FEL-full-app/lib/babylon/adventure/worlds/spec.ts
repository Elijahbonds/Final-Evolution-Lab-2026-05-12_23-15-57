/**
 * QUALITY PASS 26: A WORLD AS DATA (docs/WORLDS-AND-PLANETS.md). One `WorldSpec` holds everything a new world needs, written
 * in the world's OWN coordinates (its centre is 0, 0), and `compileWorld` turns it into what the game already runs:
 *
 *   a StoryWorldSpec        the shape the hub, Stonerise and Stormside Courts already have (world/story/spec.ts): ground pieces,
 *                           named spawns, gates. The story map lays it on the one ground plane at `place`.
 *   a hub gate              a StoryGateSpec for the hub that leads to the world's arrival spawn. The free-roam gate warp that
 *                           exists (world/story/runtime.ts) does the travelling; nothing new moves the party.
 *   roaming zones           pass 18's RoamZone, with the world's id on them (roam/data.ts).
 *   anchors                 named spawns a side story may start at or place foes round (pass 24's `start.spawnId` and an
 *                           encounter's `at`: story/sideStories.ts, story/extraEncounters.ts). An anchor IS a spawn of the world.
 *   walk lines              the paths a scripted player walks to prove the ground (worlds.test.ts).
 *
 * WHAT A SPEC DOES NOT HOLD: art, words, foes or a story. `art.state` says how far the art is; a world whose art is a stand-in
 * says so in its name. The owner writes names (owner decision 2026-12-22), so a name is `[PLACEHOLDER] …` until the owner gives one.
 * Pure: plain data and arithmetic, no Babylon, no DOM.
 */

import type { Vec3 } from '../contracts';
import type { RoamZone } from '../roam/data';
import { HUB_ID } from '../world/hub/hub';
import { block, flat, type GroundPiece } from '../world/pieces';
import type { StoryGateSpec, StorySpawn, StoryWorldSpec } from '../world/story/spec';
import { WORLD_LINT } from './switches';

/** How far a world's art is. Only 'final' is art the owner has approved; everything else must say what it is. */
export const WORLD_ART_STATES = ['stand-in', 'blockout', 'art-in-progress', 'final'] as const;
export type WorldArtState = (typeof WORLD_ART_STATES)[number];

/** What sort of place it is, in the plan's own words (docs/WORLD-LOCATIONS-SPEC.md §2.5; 'proving' is this pass's test world). */
export const WORLD_KINDS = ['proving', 'continent', 'planet', 'arena'] as const;
export type WorldKind = (typeof WORLD_KINDS)[number];

/**
 * The ground. The sim reads ground as pieces (world/pieces.ts), so both kinds end as pieces:
 *   pieces   the pieces themselves, in the world's own coordinates.
 *   grid     a heightfield: `heights[row][col]` metres, each cell `cellM` square, row 0 at the world's −z edge and col 0 at its
 *            −x edge. A cell at `baseY` is a flat; a higher one is a block standing on `baseY`.
 */
export type WorldGround =
  | { kind: 'pieces'; pieces: GroundPiece[] }
  | { kind: 'grid'; cellM: number; baseY: number; heights: number[][] };

export interface WorldAnchor {
  /** A spawn id of this world (`<worldId>.<name>`). */
  id: string;
  pos: Vec3;
  yaw: number;
  /** How near the player stands to count as "at" it (a side story's `start.radiusM`). */
  radiusM: number;
  /** What it is for. */
  use: 'side-story' | 'story';
}

export interface WorldWalkLine { id: string; points: Vec3[] }

/** The colours a world is drawn in. Both sets are flat colours over what exists; neither is a texture or a model. */
export interface WorldMood {
  /** Plain words for what the mood is meant to be, or that it is a stand-in. */
  note: string;
  /** world/story/view.ts: the undressed look (ground, raised blocks, run-walls). */
  bare: { ground: string; block: string; wall: string };
  /** world/dress.ts: the dressed look over the EXISTING ground textures and trims (story.worldDressed). */
  dressed: { top: 'grass' | 'concrete'; topTint: string; side: string; block: string; wall: string; lip: string; cap: string };
}

/** What the world adds to a phone's frame, and where that is recorded. */
export interface WorldBudget {
  /** The row of lib/babylon/config/mobileBudget.json the world is drawn inside (a story world: 'adventure-story'). */
  row: string;
  /** Counted from the code that draws it (worlds/budget.ts countWorldView): the undressed view only. Not a measurement. */
  counted: { meshes: number; draws: number; triangles: number };
  /** null until a phone rig has measured the row with the world in it; then the date and the probe. */
  phoneMeasured: { date: string; probe: string } | null;
}

export interface WorldSpec {
  /** Lower-case letters and digits. A save key (a checkpoint names a world): never renamed once shipped. */
  id: string;
  /** `[PLACEHOLDER] …` until the owner names it (story/names.ts). */
  name: string;
  kind: WorldKind;
  mood: WorldMood;
  /** Half the footprint, metres: the world is x −halfX..halfX, z −halfZ..halfZ in its own coordinates. */
  size: { halfX: number; halfZ: number };
  /** Where its centre sits on the story map's ground plane. */
  place: { x: number; z: number };
  ground: WorldGround;
  /** Raised boxes on the ground (cover, terraces), own coordinates. */
  solids: GroundPiece[];
  /** The wall round the footprint: `thickM` in from the edge, `heightM` above `baseY`. 0 thick = the spec closes itself. */
  rim: { thickM: number; heightM: number; baseY: number };
  /** A fall below this is a fall out of the world. */
  killY: number;
  /** Named spawns, own coordinates. */
  spawns: Record<string, StorySpawn>;
  /** The spawn the hub gate lands on. */
  arrive: string;
  /** The gates back to the hub. */
  gates: { id: string; label: string; pos: Vec3; radius: number; toHubSpawn: string }[];
  /** The gate that stands IN THE HUB and leads here (hub coordinates). */
  hubGate: { id: string; label: string; pos: Vec3; radius: number; requires?: 'flight'; opensWith?: string };
  /** Roaming zones (own coordinates; the world's id is added on compile). */
  zones: Omit<RoamZone, 'worldId'>[];
  anchors: WorldAnchor[];
  walkLines: WorldWalkLine[];
  art: { state: WorldArtState; note: string; needs: string[] };
  budget: WorldBudget;
}

/** A rectangle on the map's ground plane. */
export interface WorldRect { minX: number; maxX: number; minZ: number; maxZ: number }

export interface CompiledWorld {
  spec: WorldSpec;
  /** The ground the keeper holds the party on (worlds/keeper.ts): the footprint less the rim and `keepBodyM`. */
  keep: WorldRect & { worldId: string };
  /** The world in the story map's coordinates. */
  world: StoryWorldSpec;
  /** The gate to add to the hub. */
  hubGate: StoryGateSpec;
  zones: RoamZone[];
  anchors: WorldAnchor[];
  walkLines: WorldWalkLine[];
}

const shiftP = (p: Vec3, dx: number, dz: number): Vec3 => ({ x: p.x + dx, y: p.y, z: p.z + dz });
const shiftPiece = <T extends GroundPiece>(p: T, dx: number, dz: number): T => ({ ...p, minX: p.minX + dx, maxX: p.maxX + dx, minZ: p.minZ + dz, maxZ: p.maxZ + dz });

/** The ground of a spec as pieces, in the world's own coordinates. */
export function groundPieces(spec: Pick<WorldSpec, 'id' | 'ground' | 'size'>): GroundPiece[] {
  const g = spec.ground;
  if (g.kind === 'pieces') return g.pieces.map((p) => ({ ...p }));
  const out: GroundPiece[] = [];
  const { halfX, halfZ } = spec.size;
  g.heights.forEach((row, r) => row.forEach((h, c) => {
    const x0 = -halfX + c * g.cellM, z0 = -halfZ + r * g.cellM, id = `${spec.id}.cell.${r}.${c}`;
    out.push(h > g.baseY ? block(id, x0, x0 + g.cellM, z0, z0 + g.cellM, h, g.baseY) : flat(id, x0, x0 + g.cellM, z0, z0 + g.cellM, h));
  }));
  return out;
}

/** The rim as four blocks (own coordinates); none when the rim has no thickness. */
export function rimPieces(spec: Pick<WorldSpec, 'id' | 'rim' | 'size'>): GroundPiece[] {
  const { thickM: t, heightM: h, baseY: y } = spec.rim, { halfX: X, halfZ: Z } = spec.size;
  if (!(t > 0)) return [];
  return [
    block(`${spec.id}.rim.w`, -X, -X + t, -Z, Z, y + h, y), block(`${spec.id}.rim.e`, X - t, X, -Z, Z, y + h, y),
    block(`${spec.id}.rim.s`, -X, X, -Z, -Z + t, y + h, y), block(`${spec.id}.rim.n`, -X, X, Z - t, Z, y + h, y),
  ];
}

/** A spec as the game runs it. No checks here: worlds/validate.ts is the lint, and the registry lists only what passes it. */
export function compileWorld(spec: WorldSpec): CompiledWorld {
  const dx = spec.place.x, dz = spec.place.z, { halfX, halfZ } = spec.size;
  const spawns: Record<string, StorySpawn> = {};
  for (const [id, s] of Object.entries(spec.spawns)) spawns[id] = { pos: shiftP(s.pos, dx, dz), yaw: s.yaw };
  const anchors = spec.anchors.map((a) => ({ ...a, pos: shiftP(a.pos, dx, dz) }));
  for (const a of anchors) spawns[a.id] = { pos: { ...a.pos }, yaw: a.yaw };
  const world: StoryWorldSpec = {
    id: spec.id,
    title: spec.name,
    area: { minX: dx - halfX, maxX: dx + halfX, minZ: dz - halfZ, maxZ: dz + halfZ },
    killY: spec.killY,
    pieces: [...groundPieces(spec), ...spec.solids.map((p) => ({ ...p })), ...rimPieces(spec)].map((p) => shiftPiece(p, dx, dz)),
    rails: [],
    walls: [],
    spawns,
    encounters: [],
    gates: spec.gates.map((g) => ({ id: g.id, label: g.label, pos: shiftP(g.pos, dx, dz), radius: g.radius, to: { worldId: HUB_ID, spawnId: g.toHubSpawn } })),
  };
  const h = spec.hubGate;
  const hubGate: StoryGateSpec = {
    id: h.id, label: h.label, pos: { ...h.pos }, radius: h.radius, to: { worldId: spec.id, spawnId: spec.arrive },
    ...(h.requires ? { requires: h.requires } : {}), ...(h.opensWith ? { opensWith: h.opensWith } : {}),
  };
  const inset = Math.max(0, spec.rim.thickM) + WORLD_LINT.keepBodyM;
  return {
    spec, world, hubGate, anchors,
    keep: { worldId: spec.id, minX: world.area.minX + inset, maxX: world.area.maxX - inset, minZ: world.area.minZ + inset, maxZ: world.area.maxZ - inset },
    zones: spec.zones.map((z) => ({ ...z, worldId: spec.id, minX: z.minX + dx, maxX: z.maxX + dx, minZ: z.minZ + dz, maxZ: z.maxZ + dz, encounters: [...z.encounters] })),
    walkLines: spec.walkLines.map((l) => ({ id: l.id, points: l.points.map((p) => shiftP(p, dx, dz)) })),
  };
}
