/**
 * HOMES AND BUILDINGS: more than one floor (lane/homes-cities; `homes.upstairs`, on since 2026-12-29). The stairs are a thing of the home like a sofa
 * (`stairs`, THINGS), so they are saved, moved, turned and painted as one; this file is what they mean: the slope you walk, the opening in
 * the floor over them, which floor you are on, what is solid there, and that nobody can wall them off. Pure.
 *
 * The world asks one height a point (WorldSource.groundY), so a floor over a floor cannot both answer: the home answers for the floor YOU
 * are on (`nextStorey`, once a frame from where your feet are), and for its roof while you are over it.
 */
import {
  CELL, LEVEL_H, WALL_H, cellAt, cellKey, cellX, cellZ, edgePoint, floorCells, frontDoor, insideAt, levelOf,
  type BuildDoc, type BuildItem, type BuildRoof, type Level, type Turn,
} from './doc';
import { PARTS, THINGS } from './catalog';
import { edgeBoxes, insideBoxes, itemBox, turnXZ, walkBoxes, type Box } from './plan';

/** The stairs' own metres: foot at +z, top at -z. `side`: the handrail's strip along each edge; `rail`: its height over the step. */
export const STAIRS = { w: 1.5, d: 4, side: 0.1, rail: 0.95, foot: 0.65, room: 0.5 } as const;
/** You are on the roof. */
export const ON_ROOF = 9;
/** Where your floor changes: this far short of the next floor going up, this far under yours going down (m). [TUNE] */
export const STOREY = { up: 0.5, down: 0.8, roof: 2.4 } as const;

export const stairsOf = (d: Pick<BuildDoc, 'items'>, level?: number): BuildItem[] => d.items.filter((i) => i.k === 'stairs' && (level === undefined || levelOf(i.at[1]) === level));
/** How many floors a home has. */
export const storeys = (d: BuildDoc): number => 1 + Math.max(0, ...d.parts.filter((p) => p.p === 'floor').map((p) => p.c[1]));

/** A point in the stairs' own metres. */
const ownOf = (s: Pick<BuildItem, 'at' | 't'>, x: number, z: number): [number, number] => turnXZ(x - s.at[0], z - s.at[2], -s.t);
const outOf = (s: Pick<BuildItem, 'at' | 't'>, x: number, z: number): [number, number] => { const [a, b] = turnXZ(x, z, s.t); return [s.at[0] + a, s.at[2] + b]; };
export const onStairs = (s: Pick<BuildItem, 'at' | 't'>, x: number, z: number): boolean => { const [a, b] = ownOf(s, x, z); return Math.abs(a) <= STAIRS.w / 2 && Math.abs(b) <= STAIRS.d / 2; };
/** The height of the stairs at a point (null: not on them). Its two edges are the handrail, so you go on at the foot and off at the top. */
export function stairsY(s: Pick<BuildItem, 'at' | 't'>, x: number, z: number): number | null {
  const [a, b] = ownOf(s, x, z);
  if (Math.abs(a) > STAIRS.w / 2 || Math.abs(b) > STAIRS.d / 2) return null;
  const y = s.at[1] + LEVEL_H * (0.5 - b / STAIRS.d);
  return Math.abs(a) > STAIRS.w / 2 - STAIRS.side ? y + STAIRS.rail : y;
}
const boxAt = (s: BuildItem, id: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): Box => { const [a, b] = outOf(s, x0, z0), [c, e] = outOf(s, x1, z1); return { id, minX: Math.min(a, c), maxX: Math.max(a, c), minZ: Math.min(b, e), maxZ: Math.max(b, e), y0, y1 }; };
/** Where you step on (level of the stairs) and off (the floor above): these stay free. */
export const stairsFoot = (s: BuildItem): Box => boxAt(s, 'foot', -STAIRS.room, STAIRS.room, STAIRS.d / 2 + 0.05, STAIRS.d / 2 + 2 * STAIRS.foot, s.at[1], s.at[1] + 2);
export const stairsTop = (s: BuildItem): Box => boxAt(s, 'top', -STAIRS.room, STAIRS.room, -STAIRS.d / 2 - 2 * STAIRS.foot, -STAIRS.d / 2 - 0.05, s.at[1] + LEVEL_H, s.at[1] + LEVEL_H + 2);
/** The rail round the opening upstairs: its two sides and the end over the foot. */
export const wellRails = (s: BuildItem): Box[] => { const w = STAIRS.w / 2, e = STAIRS.d / 2, y = s.at[1] + LEVEL_H, h = y + 1, t = STAIRS.side; return [boxAt(s, `${s.id}.rl`, -w, -w + t, -e, e, y, h), boxAt(s, `${s.id}.rr`, w - t, w, -e, e, y, h), boxAt(s, `${s.id}.rf`, -w, w, e - t, e, y, h)]; };
const meet = (a: Box, b: Box, e = 0.03): boolean => a.minX < b.maxX - e && a.maxX > b.minX + e && a.minZ < b.maxZ - e && a.maxZ > b.minZ + e;

/** Why stairs cannot stand here, past what holds for any thing (plan.ts whyNot asks). */
export function stairsWhy(d: BuildDoc, s: BuildItem, cells: ReadonlySet<string>): string | null {
  const l = levelOf(s.at[1]), up = (l + 1) as Level, b = itemBox(s), foot = stairsFoot(s), top = stairsTop(s);
  if (![...cells].some((c) => c.startsWith(`${up}:`))) return 'There is no floor above yet.';
  const all = (q: Box, level: number): boolean => { for (let x = q.minX + 0.06; ; x = Math.min(q.maxX - 0.06, x + 0.5)) { for (let z = q.minZ + 0.06; ; z = Math.min(q.maxZ - 0.06, z + 0.5)) { if (!insideAt(d, cells, x, z, level)) return false; if (z >= q.maxZ - 0.061) break; } if (x >= q.maxX - 0.061) break; } return true; };
  if (!all(b, up) || !all(top, up)) return 'The stairs need floor above them, and a step to land on.';
  if (!all(foot, l)) return 'You need room to step on at the foot.';
  for (const p of d.parts) if (PARTS[p.p].group === 'wall') {
    const w = p.c[1] === l ? [b, foot] : p.c[1] === up ? [b, top] : [];
    if (w.length && edgeBoxes(d, p, 0.08).some((e) => w.some((q) => meet(e, q)))) return p.c[1] === l ? 'A wall is in the way of the stairs.' : 'A wall upstairs is in the way.';
  }
  for (const o of d.items) {
    if (o.id === s.id || o.on || THINGS[o.k].wall) continue;
    const at = levelOf(o.at[1]), flat = !!THINGS[o.k].flat, q = itemBox(o, true);
    if ((at === l && !flat && meet(q, foot)) || (at === up && (meet(q, b) || (!flat && meet(q, top))))) return `The ${THINGS[o.k].name.toLowerCase()} is in the way of the stairs.`;
  }
  return null;
}
/** Would this thing stand in the stairs' way, or over their opening? */
export function blocksStairs(d: BuildDoc, i: BuildItem): string | null {
  if (THINGS[i.k].wall || i.on || i.k === 'stairs') return null;
  const at = levelOf(i.at[1]), b = itemBox(i, true), flat = !!THINGS[i.k].flat;
  for (const s of stairsOf(d)) {
    const l = levelOf(s.at[1]);
    if (at === l + 1 && meet(b, itemBox(s))) return 'That is over the stairs.';
    if (!flat && ((at === l && meet(b, stairsFoot(s))) || (at === l + 1 && meet(b, stairsTop(s))))) return 'Leave a step free at the stairs.';
  }
  return null;
}

/** Can you walk from the front door to a point of the ground floor? (Half-metre squares are too coarse for a doorway; quarter metres are not.) */
export function insideReach(d: BuildDoc, to: readonly [number, number]): boolean {
  const door = frontDoor(d);
  if (!door) return false;
  const G = 0.25, R = 0.22, nx = (d.size[0] * CELL) / G, nz = (d.size[1] * CELL) / G, hw = d.size[0] * CELL / 2, hd = d.size[1] * CELL / 2, cells = floorCells(d), shut = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (!insideAt(d, cells, -hw + (i + 0.5) * G, -hd + (j + 0.5) * G, 0)) shut[j * nx + i] = 1;
  for (const b of insideBoxes(d)) {
    if (b.y1 - b.y0 < 0.45) continue;
    for (let j = Math.max(0, Math.floor((b.minZ - R + hd) / G)); j < nz && -hd + (j + 0.5) * G < b.maxZ + R; j++) for (let i = Math.max(0, Math.floor((b.minX - R + hw) / G)); i < nx && -hw + (i + 0.5) * G < b.maxX + R; i++) if (-hd + (j + 0.5) * G > b.minZ - R && -hw + (i + 0.5) * G > b.minX - R) shut[j * nx + i] = 1;
  }
  const at = (x: number, z: number): number => Math.floor((z + hd) / G) * nx + Math.floor((x + hw) / G), [sx, sz] = edgePoint(d, door.c, door.t, -0.6), start = at(sx, sz), goal = at(to[0], to[1]), seen = new Uint8Array(nx * nz), q = [start];
  seen[start] = 1;
  while (q.length) {
    const c = q.pop()!, x = c % nx, z = (c - x) / nx;
    if (c === goal) return true;
    for (const [a, b] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]] as const) { const k = b * nx + a; if (a < 0 || b < 0 || a >= nx || b >= nz || seen[k] || shut[k]) continue; seen[k] = 1; q.push(k); }
  }
  return false;
}
/** Every upper floor has stairs you can get to from the door. (The city's flats are fronts: they are not asked.) */
export function stairsProblem(d: BuildDoc): string | null {
  const n = storeys(d);
  if (n < 2) return null;
  for (let l = 0; l < n - 1; l++) if (!stairsOf(d, l).length) return 'The stairs are the only way up.';
  const f = stairsFoot(stairsOf(d, 0)[0]);
  return insideReach(d, [(f.minX + f.maxX) / 2, (f.minZ + f.maxZ) / 2]) ? null : 'You could not get to the stairs.';
}

/** A place for the stairs on a floor, if there is one: against a wall first, and far from the door. `d` has its floor above already. */
export function placeStairs(d: BuildDoc, level: Level, id: string, why: (i: BuildItem) => string | null): BuildItem | null {
  const door = frontDoor(d), [dx, dz] = door ? edgePoint(d, door.c, door.t) : [0, 0], cells = floorCells(d), try_: Array<{ i: BuildItem; k: number }> = [];
  let x0 = 99, x1 = -99, z0 = 99, z1 = -99;
  for (const p of d.parts) if (p.p === 'floor' && p.c[1] === level) { x0 = Math.min(x0, cellX(d, p.c[0]) - 1); x1 = Math.max(x1, cellX(d, p.c[0]) + 1); z0 = Math.min(z0, cellZ(d, p.c[2]) - 1); z1 = Math.max(z1, cellZ(d, p.c[2]) + 1); }
  for (const t of [0, 1, 2, 3] as Turn[]) for (let x = x0 + 0.75; x <= x1 - 0.75; x += 0.25) for (let z = z0 + 0.75; z <= z1 - 0.75; z += 0.25) {
    if (!insideAt(d, cells, x, z, level)) continue;
    const i: BuildItem = { id, k: 'stairs', at: [x, level * LEVEL_H, z], t, col: THINGS.stairs.col }, beside = (s: number): boolean => { const [a, b] = outOf(i, s * (STAIRS.w / 2 + 0.3), 0); return !insideAt(d, cells, a, b, level); };
    try_.push({ i, k: (beside(1) || beside(-1) ? 100 : 0) + Math.hypot(x - dx, z - dz) });
  }
  try_.sort((a, b) => b.k - a.k);
  return try_.find((q) => !why(q.i))?.i ?? null;
}

// ── standing in it ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** What is solid on a floor (0: with the yard, as walkBoxes). The stairs themselves are `floorY`'s; here only the rail round their opening. */
export function storeyBoxes(d: BuildDoc, level: number): Box[] {
  const out = walkBoxes(d, level as Level).filter((b) => !d.items.some((i) => i.id === b.id && i.k === 'stairs'));
  for (const s of stairsOf(d, level - 1)) out.push(...wellRails(s));
  return out;
}
/** The stairs as steps, for a line of sight. */
export function stepBoxes(d: BuildDoc, level: number): Box[] {
  const N = 8;
  return stairsOf(d, level).flatMap((s) => Array.from({ length: N }, (_, i) => boxAt(s, `${s.id}.s${i}`, -STAIRS.w / 2, STAIRS.w / 2, STAIRS.d * (0.5 - (i + 1) / N), STAIRS.d * (0.5 - i / N), s.at[1], s.at[1] + (LEVEL_H * (i + 0.5)) / N)));
}
/** The floor under a point of the home when you are on this storey: its stairs up or down, or its boards (null: not the home's business). */
export function floorY(d: BuildDoc, cells: ReadonlySet<string>, level: number, x: number, z: number): number | null {
  if (level === ON_ROOF) return roofY(d, x, z);
  for (const s of d.items) if (s.k === 'stairs') { const l = levelOf(s.at[1]); if (l === level || l === level - 1) { const y = stairsY(s, x, z); if (y !== null) return l === level ? y : Math.min(y, l * LEVEL_H + LEVEL_H * (0.5 - ownOf(s, x, z)[1] / STAIRS.d)); } }
  return level > 0 && insideAt(d, cells, x, z, level) ? level * LEVEL_H : null;
}
/** The roof over a point (the slopes build.ts draws), null where there is none. */
export function roofY(d: BuildDoc, x: number, z: number): number | null {
  let top: number | null = null;
  for (const r of d.roofs) {
    const x0 = cellX(d, r.c[0]) - 1, z0 = cellZ(d, r.c[2]) - 1, W = r.w * CELL, D = r.d * CELL;
    if (x < x0 - 0.12 || x > x0 + W + 0.12 || z < z0 - 0.12 || z > z0 + D + 0.12) continue;
    const y = r.c[1] * LEVEL_H + WALL_H + over(r, Math.abs(x - x0 - W / 2), Math.abs(z - z0 - D / 2), W / 2, D / 2);
    if (top === null || y > top) top = y;
  }
  return top;
}
function over(r: BuildRoof, ax: number, az: number, hx: number, hz: number): number {
  if (r.kind === 'flat') return ax > hx - 0.08 || az > hz - 0.08 ? 0.64 : 0.06;
  const across = r.ax === 0 ? hz - az : hx - ax, along = r.ax === 0 ? hx - ax : hz - az;
  return 0.16 + 0.62 * (r.kind === 'gable' ? across : Math.min(across, along));
}

/** The floor you are on now, from the one you were on and where your feet are (the document's metres). */
export function nextStorey(d: BuildDoc, cells: ReadonlySet<string>, was: number, x: number, feet: number, z: number): number {
  const [cx, cz] = cellAt(d, x, z), has = (l: number): boolean => cells.has(cellKey(cx, l, cz));
  if (!has(0)) return feet > STOREY.roof ? ON_ROOF : 0;
  if (was === ON_ROOF) { const r = roofY(d, x, z); return r !== null && feet < r - 1.5 ? Math.max(0, ...[1, 2, 3].filter((l) => has(l) && feet > l * LEVEL_H - STOREY.up)) : ON_ROOF; }   // put down inside (a saved place): not on the roof after all
  const up = stairsOf(d, was).some((s) => onStairs(s, x, z)), down = was > 0 && stairsOf(d, was - 1).some((s) => onStairs(s, x, z)), y = was * LEVEL_H;
  if (up && feet >= y + LEVEL_H - STOREY.up) return was + 1;
  if (was > 0 && feet < y - (down ? STOREY.down : 1)) return was - 1;
  if (!up && feet > y + LEVEL_H + 0.05) return has(was + 1) ? was + 1 : ON_ROOF;   // out through the top: a leap or a flight
  if (!has(was)) return Math.max(0, ...[1, 2, 3].filter((l) => l < was && has(l)));
  return was;
}
