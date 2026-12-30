/**
 * HOMES AND BUILDINGS: what a document means on the ground (lane/homes-cities): the boxes that stand, whether a thing fits and why not,
 * the way from the gate to the front door, the walls and the roof a floor plan needs, and how much room is left. Pure.
 */
import {
  CELL, LEVELS, LEVEL_H, LIMITS, STEP, TURN_DX, TURN_DZ, WALL_H, cellAt, cellKey, cellX, cellZ, edgeKey, edgePoint, floorCells, frontDoor, inPlot, insideAt, levelOf,
  type BuildDoc, type BuildItem, type BuildPart, type BuildRoof, type Level, type Turn,
} from './doc';
import { DOOR_LEAF, PARTS, THINGS, isDoor, type ThingDef } from './catalog';
import { KIT_COST } from './kitCost';
import { blocksStairs, stairsWhy } from './upstairs';

export interface Box { id: string; minX: number; maxX: number; minZ: number; maxZ: number; y0: number; y1: number }

/** Turn a point by quarter turns (turn 0 faces +z, 1 faces +x, 2 faces -z, 3 faces -x). */
export function turnXZ(x: number, z: number, t: number): [number, number] {
  switch (((t % 4) + 4) % 4) { case 1: return [z, -x]; case 2: return [-x, -z]; case 3: return [-z, x]; default: return [x, z]; }
}

/** The ground a thing takes (`body`: only the part that stands in the way). */
export function itemBox(i: Pick<BuildItem, 'id' | 'k' | 'at' | 't'>, body = false): Box {
  const def: ThingDef = THINGS[i.k], b = (body && def.body) || { x0: -def.w / 2, x1: def.w / 2, z0: -def.d / 2, z1: def.d / 2 };
  const [ax, az] = turnXZ(b.x0, b.z0, i.t), [bx, bz] = turnXZ(b.x1, b.z1, i.t);
  return { id: i.id, minX: i.at[0] + Math.min(ax, bx), maxX: i.at[0] + Math.max(ax, bx), minZ: i.at[2] + Math.min(az, bz), maxZ: i.at[2] + Math.max(az, bz), y0: i.at[1], y1: i.at[1] + def.h };
}
const meet = (a: Box, b: Box, e = 0.03): boolean => a.minX < b.maxX - e && a.maxX > b.minX + e && a.minZ < b.maxZ - e && a.maxZ > b.minZ + e;

/** An edge part as a thin box (0.2 m; `open` parts leave their middle free). */
export function edgeBoxes(d: BuildDoc, p: BuildPart, half = 0.1): Box[] {
  const def = PARTS[p.p], [x, z] = edgePoint(d, p.c, p.t), alongX = p.t === 0 || p.t === 2, y0 = p.c[1] * LEVEL_H, y1 = y0 + def.h;
  const seg = (a: number, b: number): Box => (alongX ? { id: p.id, minX: x + a, maxX: x + b, minZ: z - half, maxZ: z + half, y0, y1 } : { id: p.id, minX: x - half, maxX: x + half, minZ: z + a, maxZ: z + b, y0, y1 });
  return def.group !== 'floor' && 'open' in def && def.open ? [seg(-1, -0.75), seg(0.75, 1)] : [seg(-1, 1)];
}

/** What stands on the plot seen from the street: the house (nobody walks into it: its door leads in), the fences, the yard's things. */
export function yardBoxes(d: BuildDoc): Box[] {
  const cells = floorCells(d), out: Box[] = [], W = CELL / 2 + 0.1, topOf = Math.max(0, ...d.parts.filter((p) => p.p === 'floor').map((p) => p.c[1]));
  for (let z = 0; z < d.size[1]; z++) for (let x = 0; x < d.size[0]; x++) {
    const has = (q: number) => LEVELS.some((l) => cells.has(cellKey(q, l, z)));
    if (!has(x) || has(x - 1)) continue;   // one box a run of squares
    let e = x; while (has(e + 1)) e++;
    out.push({ id: `house.${x}.${z}`, minX: cellX(d, x) - W, maxX: cellX(d, e) + W, minZ: cellZ(d, z) - W, maxZ: cellZ(d, z) + W, y0: 0, y1: WALL_H + 2 + topOf * LEVEL_H });
    x = e;
  }
  for (const p of d.parts) if (PARTS[p.p].group === 'yard' && PARTS[p.p].edge) out.push(...edgeBoxes(d, p));
  for (const i of d.items) if (!THINGS[i.k].flat && !insideAt(d, cells, i.at[0], i.at[2], 0)) out.push(itemBox(i, true));
  return out;
}
/** What stands inside on a storey: its walls and its things. */
export function insideBoxes(d: BuildDoc, level: Level = 0): Box[] {
  const cells = floorCells(d), out: Box[] = [];
  for (const p of d.parts) if (PARTS[p.p].group === 'wall' && p.c[1] === level) out.push(...(isDoor(p.p) ? edgeBoxes(d, { ...p, p: 'wall' }) : edgeBoxes(d, p)));
  for (const i of d.items) if (!THINGS[i.k].flat && !i.on && levelOf(i.at[1]) === level && insideAt(d, cells, i.at[0], i.at[2], level)) out.push(itemBox(i, true));
  return out;
}

/** The house as it really stands, for walking in and out of it: every outer and inner wall a wall (its doorways left open), its things, and
 *  the yard's. A stool gives way: a row of them at a counter would pen you in. `WAY` is half the free width of a doorway: a little more than the frame shows, so a thumb finds it. [TUNE] */
export const WAY = 0.88;
export function walkBoxes(d: BuildDoc, level: Level = 0): Box[] {
  const out: Box[] = [], y0 = level * LEVEL_H;
  for (const p of d.parts) if ((PARTS[p.p].group === 'wall' && p.c[1] === level) || (level === 0 && PARTS[p.p].group === 'yard' && PARTS[p.p].edge)) {
    const def = PARTS[p.p];
    if (!isDoor(p.p) && !('open' in def && def.open)) { out.push(...edgeBoxes(d, p)); continue; }
    const [x, z] = edgePoint(d, p.c, p.t), alongX = p.t % 2 === 0, y1 = y0 + PARTS[p.p].h;
    for (const [a, b] of [[-1, -WAY], [WAY, 1]]) out.push(alongX ? { id: `${p.id}.${a < 0 ? 'l' : 'r'}`, minX: x + a, maxX: x + b, minZ: z - 0.1, maxZ: z + 0.1, y0, y1 } : { id: `${p.id}.${a < 0 ? 'l' : 'r'}`, minX: x - 0.1, maxX: x + 0.1, minZ: z + a, maxZ: z + b, y0, y1 });
  }
  for (const i of d.items) if (!THINGS[i.k].flat && !i.on && i.k !== 'stool' && levelOf(i.at[1]) === level) out.push(itemBox(i, true));
  return out;
}

// ── the way to the door ────────────────────────────────────────────────────────────────────────────────────────────────

/** Can you walk from the street in front of the gate to the front door's step? (A flood over half metres; a person is 0.6 m wide.) */
export function doorReachable(d: BuildDoc): boolean {
  const door = frontDoor(d);
  if (!door) return false;
  const G = 0.5, nx = (d.size[0] * CELL) / G, nz = (d.size[1] * CELL) / G + 3, hw = (d.size[0] * CELL) / 2, hd = (d.size[1] * CELL) / 2, R = 0.3;
  const blocked = new Uint8Array(nx * nz);
  for (const b of yardBoxes(d)) {
    if (b.y1 - b.y0 < 0.45) continue;
    for (let j = Math.max(0, Math.floor((b.minZ - R + hd) / G)); j < nz && -hd + (j + 0.5) * G < b.maxZ + R; j++)
      for (let i = Math.max(0, Math.floor((b.minX - R + hw) / G)); i < nx && -hw + (i + 0.5) * G < b.maxX + R; i++) {
        const x = -hw + (i + 0.5) * G, z = -hd + (j + 0.5) * G;
        if (x > b.minX - R && x < b.maxX + R && z > b.minZ - R && z < b.maxZ + R) blocked[j * nx + i] = 1;
      }
  }
  const [gx, gz] = edgePoint(d, door.c, door.t, 0.85), goal = Math.floor((gz + hd) / G) * nx + Math.floor((gx + hw) / G);
  const start = (nz - 1) * nx + Math.floor(nx / 2), seen = new Uint8Array(nx * nz), q = [start];
  seen[start] = 1;
  while (q.length) {
    const c = q.pop()!;
    if (c === goal) return true;
    const x = c % nx, z = (c - x) / nx;
    for (const [a, b] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]] as const) {
      const k = b * nx + a;
      if (a < 0 || b < 0 || a >= nx || b >= nz || seen[k] || blocked[k]) continue;
      seen[k] = 1; q.push(k);
    }
  }
  return false;
}
/** Is the doorstep inside free (you come in there)? */
export function doorwayFree(d: BuildDoc): boolean {
  const door = frontDoor(d);
  if (!door) return false;
  const [x, z] = edgePoint(d, door.c, door.t, -1), me: Box = { id: 'me', minX: x - 0.55, maxX: x + 0.55, minZ: z - 0.55, maxZ: z + 0.55, y0: 0, y1: 2 };
  return !insideBoxes(d).some((b) => meet(me, b) && b.y0 < 2);
}
/** What is wrong with a home as a place to live, in words (none: nothing). An edit may not add one of these. */
export function homeProblems(d: BuildDoc): string[] {
  let p = known.get(d);
  if (!p) known.set(d, (p = findProblems(d)));
  return p;
}
/** A document is never changed once an edit has made it, so its answer is worked out once. */
const known = new WeakMap<BuildDoc, string[]>();
function findProblems(d: BuildDoc): string[] {
  const cells = floorCells(d), out: string[] = [];
  if (!cells.size) return ['It has no floor yet.'];
  if (!frontDoor(d, cells)) out.push('It needs a front door.');
  else {
    if (!doorReachable(d)) out.push('You could not walk from the gate to the door.');
    if (!doorwayFree(d)) out.push('It would block the front door.');
  }
  return out;
}

// ── does it fit? ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** Why this thing cannot stand here (null: it fits). `i` may be in the document already: it is never in its own way. */
export function whyNot(d: BuildDoc, i: BuildItem, cells: ReadonlySet<string> = floorCells(d)): string | null {
  const def: ThingDef = THINGS[i.k], b = itemBox(i), hw = (d.size[0] * CELL) / 2, hd = (d.size[1] * CELL) / 2, level = levelOf(i.at[1]);
  const e = def.wall ? def.d / 2 + 0.02 : 0.01;   // what hangs has its middle on the wall's own line
  if (b.minX < -hw - e || b.maxX > hw + e || b.minZ < -hd - e || b.maxZ > hd + e) return 'That is over your fence.';
  const inside = insideAt(d, cells, i.at[0], i.at[2], level);
  if (def.wall) {
    const w = wallBehind(d, i, cells);
    if (!w) return def.where === 'yard' ? 'It hangs on an outside wall.' : 'It hangs on a wall.';
    const clash = d.items.find((o) => o.id !== i.id && THINGS[o.k].wall && o.t === i.t && levelOf(o.at[1]) === level && meet(itemBox(o), b, 0.05));
    return clash ? `The ${THINGS[clash.k].name.toLowerCase()} hangs there.` : null;
  }
  if (inside && def.where === 'yard') return 'That belongs in the yard.';
  if (!inside && def.where === 'in') return 'That belongs inside.';
  if (inside) {   // all four corners stay on this storey's floor
    for (const [x, z] of [[b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ]] as const) if (!insideAt(d, cells, x + (x < i.at[0] ? 0.06 : -0.06), z + (z < i.at[2] ? 0.06 : -0.06), level)) return 'That goes through a wall.';
    for (const p of d.parts) if (PARTS[p.p].group === 'wall' && p.c[1] === level && edgeBoxes(d, p, 0.08).some((w) => meet(w, b))) return 'That goes through a wall.';
  } else {
    for (const x of [b.minX, i.at[0], b.maxX]) for (const z of [b.minZ, i.at[2], b.maxZ]) if (insideAt(d, cells, x, z, 0)) return 'The house is in the way.';
    for (const p of d.parts) if (PARTS[p.p].group === 'yard' && PARTS[p.p].edge && edgeBoxes(d, p, 0.06).some((w) => meet(w, itemBox(i, true)))) return 'The fence is in the way.';
  }
  const st = i.k === 'stairs' ? stairsWhy(d, i, cells) : blocksStairs(d, i);
  if (st) return st;
  if (def.flat) return null;
  if (i.on) {
    const under = d.items.find((o) => o.id === i.on);
    if (!under || THINGS[under.k].top === undefined) return 'Nothing to stand it on.';
    const u = itemBox(under);
    if (b.minX < u.minX - 0.05 || b.maxX > u.maxX + 0.05 || b.minZ < u.minZ - 0.05 || b.maxZ > u.maxZ + 0.05) return 'It would fall off.';
  }
  const mine = itemBox(i, true);
  for (const o of d.items) {
    if (o.id === i.id || o.id === i.on || o.on === i.id || THINGS[o.k].flat || (o.on ?? '') !== (i.on ?? '') || levelOf(o.at[1]) !== level) continue;
    if (meet(itemBox(o, true), mine)) return `The ${THINGS[o.k].name.toLowerCase()} is in the way.`;
  }
  return null;
}

/** The wall a hanging thing is on: its origin on the wall's line, its front away from the wall. */
export function wallBehind(d: BuildDoc, i: Pick<BuildItem, 'k' | 'at' | 't'>, cells: ReadonlySet<string> = floorCells(d)): BuildPart | null {
  const level = levelOf(i.at[1]), outside = THINGS[i.k].where === 'yard';
  for (const p of d.parts) {
    if (PARTS[p.p].group !== 'wall' || p.c[1] !== level || p.p === 'rail' || p.p === 'wall_arch') continue;
    const [x, z] = edgePoint(d, p.c, p.t), alongX = p.t === 0 || p.t === 2;
    if (Math.abs(alongX ? i.at[2] - z : i.at[0] - x) > 0.02 || Math.abs(alongX ? i.at[0] - x : i.at[2] - z) > 1.01) continue;
    if ((i.t % 2 === 0) !== alongX) continue;
    if (insideAt(d, cells, i.at[0] + TURN_DX[i.t] * 0.6, i.at[2] + TURN_DZ[i.t] * 0.6, level) === outside) continue;
    if (!outside && p.p !== 'wall') continue;   // a picture hangs on a plain wall, never over a window
    return p;
  }
  return null;
}

const st = (v: number): number => Math.round(v / STEP) * STEP;
/** Where a thing lands when you aim at (x, z): on the step, on the nearest wall if it hangs, on a table if it is small. */
export function settle(d: BuildDoc, i: BuildItem, x: number, z: number, level: Level = 0): BuildItem {
  const def: ThingDef = THINGS[i.k], cells = floorCells(d), out: BuildItem = { ...i, at: [st(x), level * LEVEL_H, st(z)] };
  delete out.on;
  if (def.wall) {
    let best = 2.6, hit: BuildItem | null = null;
    for (const p of d.parts) {
      if (PARTS[p.p].group !== 'wall' || p.c[1] !== level) continue;
      const [wx, wz] = edgePoint(d, p.c, p.t), alongX = p.t === 0 || p.t === 2, dist = Math.hypot(x - wx, z - wz);
      if (dist >= best) continue;
      for (const t of (alongX ? [0, 2] : [1, 3]) as Turn[]) {
        const c: BuildItem = { ...out, t, at: alongX ? [def.w >= 2 ? wx : st(Math.min(wx + 0.5, Math.max(wx - 0.5, x))), level * LEVEL_H, wz] : [wx, level * LEVEL_H, def.w >= 2 ? wz : st(Math.min(wz + 0.5, Math.max(wz - 0.5, z)))] };
        if (wallBehind(d, c, cells)) { best = dist; hit = c; }
      }
    }
    return hit ?? out;
  }
  if (def.small) for (const o of d.items) {
    const top = THINGS[o.k].top;
    if (top === undefined || o.id === i.id || levelOf(o.at[1]) !== level) continue;
    const b = itemBox(o);
    if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) {
      const r = Math.max(def.w, def.d) / 2, k = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
      out.at = [st(k(out.at[0], b.minX + r, b.maxX - r)), o.at[1] + top, st(k(out.at[2], b.minZ + r, b.maxZ - r))]; out.on = o.id;
      return out;
    }
  }
  return out;
}

// ── walls and roofs that follow the floor ──────────────────────────────────────────────────────────────────────────────

/** The squares a storey's roof must cover: floored here, nothing above. */
function openTops(cells: ReadonlySet<string>, level: Level, size: readonly [number, number]): boolean[][] {
  return Array.from({ length: size[1] }, (_, z) => Array.from({ length: size[0] }, (_q, x) => cells.has(cellKey(x, level, z)) && !cells.has(cellKey(x, level + 1, z))));
}
/** Roofs for a floor plan: the biggest rectangle first, then what is left. Its kind and colour are the old roof's. */
export function roofsFor(d: BuildDoc, like: Pick<BuildRoof, 'kind' | 'col'> = d.roofs[0] ?? { kind: 'gable', col: 0 }): BuildRoof[] {
  const cells = floorCells(d), out: BuildRoof[] = [];
  for (const level of [...LEVELS].reverse()) {
    const g = openTops(cells, level, d.size);
    while (out.length < LIMITS.roofs) {
      let best = { a: 0, x: 0, z: 0, w: 0, d: 0 };
      for (let z = 0; z < d.size[1]; z++) for (let x = 0; x < d.size[0]; x++) {
        let w = d.size[0] - x;
        for (let h = 1; z + h <= d.size[1] && w > 0; h++) {
          let k = 0; while (k < w && g[z + h - 1][x + k]) k++;
          w = k;
          if (w * h > best.a) best = { a: w * h, x, z, w, d: h };
        }
      }
      if (!best.a) break;
      for (let z = best.z; z < best.z + best.d; z++) for (let x = best.x; x < best.x + best.w; x++) g[z][x] = false;
      out.push({ id: `roof.${level}.${out.length}`, kind: like.kind, col: like.col, c: [best.x, level, best.z], w: best.w, d: best.d, ax: best.w >= best.d ? 0 : 1 });
    }
  }
  return out;
}
/** Every edge of a storey's floor that looks outside. */
export function rimEdges(d: BuildDoc, level: Level, cells: ReadonlySet<string> = floorCells(d)): Array<{ c: [number, Level, number]; t: Turn; key: string }> {
  const out: Array<{ c: [number, Level, number]; t: Turn; key: string }> = [];
  for (let z = 0; z < d.size[1]; z++) for (let x = 0; x < d.size[0]; x++) if (cells.has(cellKey(x, level, z)))
    for (const t of [0, 1, 2, 3] as const) if (!cells.has(cellKey(x + TURN_DX[t], level, z + TURN_DZ[t]))) out.push({ c: [x, level, z], t, key: edgeKey([x, level, z], t) });
  return out;
}

// ── room left ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A whole home may cost a phone this many triangles, inside and out together (each is drawn alone). [TUNE] */
export const HOME_TRIS = 45_000;
export const homeCost = (d: BuildDoc): number => d.parts.reduce((a, p) => a + (KIT_COST[p.p] ?? 34) + (KIT_COST[DOOR_LEAF[p.p] ?? ''] ?? 0), 0) + d.items.reduce((a, i) => a + (KIT_COST[i.k] ?? 0), 0) + d.roofs.length * 200;
/** How full a home is, 0..1: the fullest of its limits. */
export const roomUsed = (d: BuildDoc): number => Math.max(d.parts.length / LIMITS.homeParts, d.items.length / LIMITS.items, homeCost(d) / HOME_TRIS);
export { cellAt, inPlot };
