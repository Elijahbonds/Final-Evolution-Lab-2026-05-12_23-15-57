// AERO SCENERY, SEATED (lane/scenery-seat, 2026-12-24; Feel panel `art.scenerySeat`). The rocks, pines, palms, lamps and gate pylons along an
// Aero Aces circuit were put at a distance from the line, whatever was there: on the canyon's and the glacier's walls that is a slope of up to
// 77 degrees, so pines hung by their trunks and rocks floated. Here every piece is stood on ground it could stand on:
//   · the ground is the TERRAIN MESH, not `floorAt`: its 5 m cells cut the corners of the walls by up to 2 m, and the mesh is what is seen;
//   · a piece whose spot is gentle enough stays there; one whose spot is too steep slides to the nearest spot that is (the foot of the wall, a
//     ledge, the rim), clear of the corridor, of the chase camera when it is tall, of the ice cave and of the other pieces;
//   · rocks, grass and bushes lie to their slope, trees, lamps and pylons stand upright, and each is let in until no part of its foot is off the ground;
//   · a piece with no such spot within REACH_M is left out.
// Pure and without a random draw: every player sees the same course.
import type { PropPlacement } from '../visual/venuePropSets';
import { PLANT_VARY, isPlant } from '../visual/kitSurfaces';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { pointAlong, type AeroCircuit } from './aeroCircuits';

/** art.scenerySeat: 1 = every piece of Aero Aces scenery stands on ground it could stand on; 0 = as before. */
export const SCENERY_SEAT = 1;

/** The steepest ground a piece stands on, as rise over run: a tree or a lamp 30 degrees, a rock 36, a tall spire 18, and a gate
 *  pylon 48: it has to stand at the edge of the corridor it marks, where the wall starts, and it is a built tower whose uphill legs go in deeper. */
export const SEAT_SLOPE = { plant: 0.58, rock: 0.73, spire: 0.33, post: 0.58, pylon: 1.1 } as const;
/** How far a piece may slide (m); past it the piece is left out. */
export const REACH_M = 90;
/** A slid piece taller than TALL_M keeps this far off the corridor's edge: the chase camera swings 13.5 m behind the plane. */
const TALL_M = 6, CAMERA_CLEAR = 14;
/** The ice cave and the lava tube are 8 m wider than the corridor each side; nothing slides into their skin. */
const CAVE_CLEAR = 11;
/** A rock that does not fit between the corridor and the wall may come down to this much of its size (the foot of the canyon is 3 m wide). */
const SMALLER = [1, 0.8, 0.6] as const;
/** Let in this much past level (of the piece's scale), so an edge never shows a line of daylight. */
const BITE = 0.02;

/** Each kit model's foot (the reach of its lowest vertices from its middle), its whole reach and its height, at scale 1. Measured from the
 *  files; aeroScenery.test.ts holds them to the files. */
export const KIT_SIZE: Readonly<Record<string, readonly [foot: number, reach: number, height: number]>> = {
  rock_largeA: [0.46, 0.59, 0.26], rock_largeB: [0.47, 0.6, 0.43], rock_largeC: [0.49, 0.61, 0.33], rock_largeD: [0.49, 0.59, 0.57],
  rock_tallA: [0.53, 0.53, 1], rock_tallB: [0.48, 0.48, 0.89],
  bannerTowerRed: [0.55, 0.55, 1.25], bannerTowerGreen: [0.55, 0.55, 1.25],
  tree_palm: [0.08, 0.52, 1.52], tree_palmTall: [0.13, 0.53, 1.36], tree_palmDetailedTall: [0.13, 0.53, 1.43], tree_palmBend: [0.08, 0.52, 1.39],
  tree_palmShort: [0.13, 0.53, 1.06], tree_palmDetailedShort: [0.13, 0.53, 1.13],
  plant_bushLarge: [0.11, 0.19, 0.2], plant_bush: [0.08, 0.2, 0.2], grass_large: [0.25, 0.26, 0.21],
  tree_pineTallA: [0.07, 0.25, 1.53], tree_pineTallB: [0.07, 0.25, 1.94], tree_pineRoundA: [0.1, 0.36, 1.37], tree_pineRoundB: [0.14, 0.32, 1.2],
  lightPostModern: [0.03, 0.16, 0.79], lightPostLarge: [0.03, 0.2, 0.8],
};
/** Half a banner tower's width across the track, and how far its legs stand from its middle: it stands square to the gate. */
const PYLON_HALF = 0.39;

type Kind = keyof typeof SEAT_SLOPE;
export const kindOf = (model: string): Kind =>
  model.startsWith('bannerTower') ? 'pylon' : model.startsWith('lightPost') ? 'post' : model.startsWith('rock_tall') ? 'spire' : model.startsWith('rock_') ? 'rock' : 'plant';

export interface TerrainGrid { minX: number; minZ: number; cell: number; nx: number; nz: number; heights: Float32Array }
const grids = new WeakMap<AeroCircuit, TerrainGrid>();
/** The terrain mesh's own heights (aeroWorlds buildTerrain draws exactly this grid). */
export function terrainGrid(c: AeroCircuit): TerrainGrid {
  const had = grids.get(c);
  if (had) return had;
  const xs = c.line.pts.map((p) => p.x), zs = c.line.pts.map((p) => p.z);
  const margin = 300, cell = 5;
  const minX = Math.min(...xs) - margin, maxX = Math.max(...xs) + margin;
  const minZ = Math.min(...zs) - margin, maxZ = Math.max(...zs) + margin;
  const nx = Math.ceil((maxX - minX) / cell), nz = Math.ceil((maxZ - minZ) / cell);
  const seabed = c.theme === 'island' ? -6 : c.theme === 'city' ? -6 : c.theme === 'volcano' ? -4 : 0;
  const heights = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    let h = c.floorAt(minX + i * cell, minZ + j * cell);
    if (c.theme === 'island' && h <= 0.01) h = seabed;          // open water: the seabed sits under the sea
    if (c.theme === 'city' && h <= -5.9) h = seabed;
    heights[j * (nx + 1) + i] = h;
  }
  const g = { minX, minZ, cell, nx, nz, heights };
  grids.set(c, g);
  return g;
}

/** The height of the drawn ground at (x, z): the mesh's own two triangles a cell, split from +x to +z. */
export function groundAt(g: TerrainGrid, x: number, z: number): number {
  const u = Math.min(g.nx - 1e-6, Math.max(0, (x - g.minX) / g.cell)), v = Math.min(g.nz - 1e-6, Math.max(0, (z - g.minZ) / g.cell));
  const i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, w = g.nx + 1, k = j * w + i;
  const a = g.heights[k], b = g.heights[k + 1], d = g.heights[k + w], e = g.heights[k + w + 1];
  return fx + fz <= 1 ? a + (b - a) * fx + (d - a) * fz : e + (d - e) * (1 - fx) + (b - e) * (1 - fz);
}

/** The ground's own slope at (x, z), over one cell of the mesh. */
const groundSlope = (g: TerrainGrid, x: number, z: number): number => {
  const o = g.cell / 2;
  return Math.hypot(groundAt(g, x + o, z) - groundAt(g, x - o, z), groundAt(g, x, z + o) - groundAt(g, x, z - o)) / (2 * o);
};

const RING = Array.from({ length: 12 }, (_, i) => [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)] as const);
export interface Seat { y: number; slope: number; sink: number; up: [number, number, number] }
/**
 * How a piece with a foot of `r` metres stands at (x, z): the slope under it (the plane through the ground under its rim, and never less than
 * the ground's own at its middle), which way is up for it, and the height of its base once the whole foot is in the ground.
 */
export function seatAt(g: TerrainGrid, x: number, z: number, r: number, lie: boolean, bite: number): Seat {
  const here = groundAt(g, x, z), mid = groundSlope(g, x, z);
  let mean = 0, gx = 0, gz = 0;
  const rim = RING.map(([cx, cz]) => { const h = groundAt(g, x + cx * r, z + cz * r); mean += h / 12; gx += (h * cx) / (6 * r); gz += (h * cz) / (6 * r); return h; });
  const slope = Math.max(Math.hypot(gx, gz), mid);
  const sx = lie ? gx : 0, sz = lie ? gz : 0;
  let y = Math.min(here, mean);
  RING.forEach(([cx, cz], i) => {
    y = Math.min(y, rim[i] - (sx * cx + sz * cz) * r);
    y = Math.min(y, groundAt(g, x + cx * r * 0.5, z + cz * r * 0.5) - (sx * cx + sz * cz) * r * 0.5);
  });
  y -= bite;
  const n = Math.hypot(sx, 1, sz);
  return { y, slope, sink: here - y, up: [-sx / n, 1 / n, -sz / n] };
}

/** How far (x, z) is from the racing line, and where along it, asked thousands of times a load: only the pieces of the line near it are looked
 *  at. Farther than NEAR_M reads as Infinity. */
const NEAR_M = 80;
function lineFinder(c: AeroCircuit): (x: number, z: number) => { side: number; dist: number } {
  const { pts, cum } = c.line, cells = new Map<number, number[]>(), key = (i: number, j: number) => i * 4096 + j, of = (v: number) => Math.floor(v / NEAR_M) + 2048;
  pts.forEach((p, i) => { const k = key(of(p.x), of(p.z)), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); });
  return (x, z) => {
    let best = Infinity, dist = 0;
    for (let i = of(x) - 1; i <= of(x) + 1; i++) for (let j = of(z) - 1; j <= of(z) + 1; j++) for (const n of cells.get(key(i, j)) ?? []) {
      const a = pts[n], b = pts[(n + 1) % pts.length], bx = b.x - a.x, bz = b.z - a.z, l2 = bx * bx + bz * bz;
      const t = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * bx + (z - a.z) * bz) / l2)), d = Math.hypot(a.x + bx * t - x, a.z + bz * t - z);
      if (d < best) { best = d; dist = cum[n]; }
    }
    return { side: best, dist };
  };
}

/** The centre line of a rock / ice arch over the corridor, foot to foot, and the tube's radius along it (aeroWorlds draws it). */
export function archPath(c: AeroCircuit, a: AeroCircuit['arches'][number]): Vector3[] {
  const { pos, tangent } = pointAlong(c.line, a.dist), right = new Vector3(tangent.z, 0, -tangent.x), half = a.span / 2, top = pos.y + a.height;
  const path: Vector3[] = [];
  for (let k = 0; k <= 20; k++) {
    const t = Math.PI * (k / 20), across = -Math.cos(t) * half;
    const base = c.floorAt(pos.x + right.x * across, pos.z + right.z * across);
    path.push(new Vector3(pos.x + right.x * across, base + (top - base) * Math.sin(t) - 2, pos.z + right.z * across));
  }
  return path;
}
export const archRadius = (k: number): number => 6.5 - 2.2 * Math.sin(Math.PI * (k / 20));

/** A steady 0..1 from a place: the same on every machine. */
const steady = (x: number, z: number): number => { const s = Math.sin(Math.round(x * 10) * 12.9898 + Math.round(z * 10) * 78.233) * 43758.5453; return s - Math.floor(s); };

export interface SeatReport { stayed: number; slid: number; leftOut: Record<string, number>; farthest: number }

/** Every piece stood where it could stand, in the order given. Pieces with no such place are left out and counted in `report`. */
export function seatScenery(c: AeroCircuit, set: readonly PropPlacement[], report?: SeatReport): PropPlacement[] {
  const g = terrainGrid(c), onLine = lineFinder(c);
  const cave = c.tunnel ? { from: c.tunnel.from - 16, to: c.tunnel.to + 16 } : null;
  const wet = c.theme === 'island' ? 1.5 : c.theme === 'volcano' ? 0 : -Infinity;   // nothing stands in the sea or the lava (sceneryFor's own lines)
  const legs = c.theme === 'city' ? [] : c.arches.flatMap((a) => archPath(c, a).map((p, k) => ({ x: p.x, z: p.z, r: archRadius(k), under: p.y - archRadius(k) })));
  const put: { x: number; z: number; r: number }[] = [];
  const size = (p: PropPlacement) => {
    const [foot, reach, height] = KIT_SIZE[p.model] ?? [0.5, 0.6, 1], s = (p.scale ?? 1) * (isPlant(p.kit, p.model) ? 1 + PLANT_VARY.scale : 1);
    return { foot: (kindOf(p.model) === 'pylon' ? PYLON_HALF : foot) * s, reach: reach * s, height: height * (p.scale ?? 1), s };
  };
  /** The seat at (x, z), or null when the piece cannot stand there. `near`: how close to the corridor's edge it may come. */
  const tryAt = (p: PropPlacement, x: number, z: number, limit: number, near: number, spaced: boolean): Seat | null => {
    const kind = kindOf(p.model), d = size(p);
    if (c.theme === 'city') {   // the only ground is the towers' roofs: a slab 1.6 m over the terrain's flat top, a beacon and a mast in the middle
      for (const [tx, tz, hw, top] of c.towers) {
        const off = Math.max(Math.abs(x - tx), Math.abs(z - tz));
        if (off <= hw - 1.5 && off >= 3 && (!spaced || clear(x, z, d.reach))) return { y: top + 1.6 - 0.02 * d.s, slope: 0, sink: 0.02 * d.s, up: [0, 1, 0] };
      }
      return null;
    }
    if (groundSlope(g, x, z) > limit) return null;
    const seat = seatAt(g, x, z, d.foot, kind === 'rock' || kind === 'spire' || /^(grass|plant)_/.test(p.model), BITE * d.s);
    if (kind === 'pylon') { const low = seatAt(g, x, z, d.reach, false, BITE * d.s).y; if (low < seat.y) { seat.sink += seat.y - low; seat.y = low; } }   // its corners reach farther than its sides
    if (seat.slope > limit || (groundAt(g, x, z) < wet && !(kind === 'pylon' && c.theme === 'island')) || seat.sink > Math.max(0.45 * d.height, 0.6)) return null;
    if (spaced && !clear(x, z, d.foot)) return null;
    if (kind !== 'rock' && d.height > 2 && legs.some((l) => l.under < seat.y + d.height && Math.hypot(l.x - x, l.z - z) < l.r + d.foot)) return null;   // standing up into an arch's foot
    const { side, dist } = onLine(x, z);
    if (kind === 'pylon') {   // square, and as wide as the room there is: its own four corners
      const h = PYLON_HALF * d.s, cos = Math.cos(p.yaw ?? 0) * h, sin = Math.sin(p.yaw ?? 0) * h;
      for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (onLine(x + u * cos + v * sin, z + v * cos - u * sin).side < c.corridor - 0.3) return null;
    } else if (side - d.reach < c.corridor + near) return null;
    if (cave && kind !== 'pylon' && dist > cave.from && dist < cave.to && side - d.reach < c.corridor + CAVE_CLEAR) return null;
    return seat;
  };
  const clear = (x: number, z: number, r: number): boolean => put.every((q) => Math.hypot(q.x - x, q.z - z) > (q.r + r) * 0.9);
  const seated = (p: PropPlacement, x: number, z: number, s: Seat): PropPlacement => {
    put.push({ x, z, r: size(p).foot });
    return { ...p, at: [x, s.y, z], up: s.up };
  };

  // the ones that can stay stay; then the rest find a place round them
  const out: (PropPlacement | null)[] = set.map((p) => { const s = tryAt(p, p.at[0], p.at[2], SEAT_SLOPE[kindOf(p.model)], 0, false); return s ? seated(p, p.at[0], p.at[2], s) : null; });
  const order = set.map((_, i) => i).filter((i) => !out[i]).sort((a, b) => Number(kindOf(set[b].model) === 'pylon') - Number(kindOf(set[a].model) === 'pylon') || a - b);
  const stayed = set.length - order.length;
  let farthest = 0;
  for (const i of order) {
    const p = set[i], [x0, , z0] = p.at, kind = kindOf(p.model), full = SEAT_SLOPE[kind], roll = steady(x0, z0), yaw = p.yaw ?? 0;
    const near = kind !== 'pylon' && size(p).height > TALL_M && c.theme !== 'city' ? CAMERA_CLEAR : 0;
    let done: PropPlacement | null = null;
    // a tree or a spire has a limit of its own first (0.5 to 1 of the kind's), so they do not line up along one height of the wall; a pylon
    // slides straight across the track, so it still marks its gate, and only then up or down the track (the strip it fits is a metre wide)
    if (kind === 'pylon') for (let k = 0; k < 41 && !done; k++) {
      const u = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2, bx = x0 + Math.sin(yaw) * u, bz = z0 + Math.cos(yaw) * u;
      for (let n = 0; n < 121 && !done; n++) {
        const v = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.25, x = bx + Math.cos(yaw) * v, z = bz - Math.sin(yaw) * v, s = tryAt(p, x, z, full, near, true);
        if (s) { done = seated(p, x, z, s); farthest = Math.max(farthest, Math.hypot(u, v)); }
      }
    }
    for (const limit of kind === 'rock' || kind === 'pylon' ? [full] : [full * (0.5 + 0.5 * roll), full]) {
      for (let r = 0.5; r <= REACH_M && !done; r += r < 12 ? 0.5 : 1.5) {
        for (let k = 0; k < 24; k++) {
          const a = (k / 24 + roll) * Math.PI * 2;
          const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
          for (const k2 of kind === 'rock' ? SMALLER : [1]) {
            const q = k2 === 1 ? p : { ...p, scale: (p.scale ?? 1) * k2 }, s = tryAt(q, x, z, limit, near, true);
            if (s) { done = seated(q, x, z, s); farthest = Math.max(farthest, r); break; }
          }
          if (done) break;
        }
      }
      if (done) break;
    }
    out[i] = done;
    if (!done && report) report.leftOut[p.model] = (report.leftOut[p.model] ?? 0) + 1;
  }
  const kept = out.filter((p): p is PropPlacement => !!p);
  if (report) { report.stayed = stayed; report.slid = kept.length - stayed; report.farthest = farthest; }
  return kept;
}
