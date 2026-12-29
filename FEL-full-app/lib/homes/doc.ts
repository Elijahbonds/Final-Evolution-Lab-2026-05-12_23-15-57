/**
 * HOMES AND BUILDINGS: the one document (lane/homes-cities; docs/HOMES-CITIES-PLAN.md section 4). A home, a shop, a road, a landing
 * strip: each is a BuildDoc, and the same document is what is drawn, what is solid, what is saved and what the Nexus editor opens.
 *
 * THE FRAME. A plot is `size` squares of 2 m. x runs across it, z from the back (minus) to the street (plus): the gate is in the middle
 * of the +z side. Metres are from the plot's middle. A part stands on a square (or on one of its four edges, `t`: 0 = +z, 1 = +x,
 * 2 = -z, 3 = -x); a thing stands anywhere on a 0.25 m step, in quarter turns (every solid in the world is a box along the axes).
 *
 * SAFE BY SHAPE. No typed word, no address, no drawing and no code can be stored: names are two picks from word lists, colours and
 * materials are list numbers, a use is a key of our own table (uses.ts). So nothing in a home needs screening, a teen's included.
 * Reading never throws and never guesses: an unknown part or thing is dropped, a number is clamped, a list is capped.
 * Pure: no Babylon, no storage.
 */
import { PARTS, THINGS, isDoor, type PartKind, type ThingKind } from './catalog';
import { FINISHES, FLOORS, NAME_ONE, NAME_TWO, PAINTS, ROOFS } from './lists';

export const BUILD_KIND = 'fel-build' as const;
export const BUILD_V = 1 as const;
/** A square's side, a storey's walls and a storey's floor above (m). */
export const CELL = 2, WALL_H = 3, LEVEL_H = 3.2;
/** What a home may hold ([TUNE], first values; the phone's budget is the reason: docs/HOMES-CITIES-PLAN.md section 6). */
export const LIMITS = { cells: 20, parts: 480, homeParts: 300, items: 160, roofs: 8 } as const;
/** Things stand on this step (m). */
export const STEP = 0.25;

export type Turn = 0 | 1 | 2 | 3;
/** A storey, the street's first. The build tool builds the first; the city's buildings use all four. */
export type Level = 0 | 1 | 2 | 3;
export const LEVELS: readonly Level[] = [0, 1, 2, 3];
export type BuildUse = 'home' | 'shop' | 'barber' | 'cafe' | 'gym' | 'courthouse' | 'arcade' | 'studio' | 'clinic' | 'garage' | 'market'
  | 'school' | 'community' | 'apartment' | 'rooftop' | 'road' | 'strip' | 'ramp' | 'dock';
export const BUILD_USES: readonly BuildUse[] = ['home', 'shop', 'barber', 'cafe', 'gym', 'courthouse', 'arcade', 'studio', 'clinic', 'garage',
  'market', 'school', 'community', 'apartment', 'rooftop', 'road', 'strip', 'ramp', 'dock'];

/** One wall, floor or fence. `m`: its material (FINISHES for a wall, FLOORS for a floor); `col`: PAINTS. */
export interface BuildPart { id: string; p: PartKind; c: [x: number, level: Level, z: number]; t: Turn; m: number; col: number }
/** One thing. `on`: the id of the thing it stands on. */
export interface BuildItem { id: string; k: ThingKind; at: [x: number, y: number, z: number]; t: Turn; col: number; on?: string }
/** One roof over a rectangle of squares. `ax` 0: its ridge runs along x. */
export interface BuildRoof { id: string; kind: 'gable' | 'hip' | 'flat'; c: [x: number, level: Level, z: number]; w: number; d: number; ax: 0 | 1; col: number }
/** A place the travel lane reads (a strip, a ramp, a dock, a landing pad): where, which way, how long. */
export interface BuildSocket { id: string; kind: 'land' | 'moor' | 'ride' | 'keeper' | 'partner'; at: [number, number, number]; t: Turn; r: number; len?: number }

export interface BuildDoc {
  kind: typeof BUILD_KIND; v: typeof BUILD_V; id: string;
  template: string;
  use: BuildUse;
  name: [number, number];
  size: [w: number, d: number];
  /** The colour of the frames, the corner posts and the shelves' edges. */
  trim: number;
  parts: BuildPart[]; roofs: BuildRoof[]; items: BuildItem[]; sockets: BuildSocket[];
}

export const emptyBuild = (id: string, use: BuildUse = 'home', size: [number, number] = [16, 14]): BuildDoc =>
  ({ kind: BUILD_KIND, v: BUILD_V, id, template: 'blank', use, name: [0, 0], size, trim: 1, parts: [], roofs: [], items: [], sockets: [] });

/** The name a home shows: two picks, never typed. */
export const buildName = (d: Pick<BuildDoc, 'name'>): string => `${NAME_ONE[d.name[0]] ?? NAME_ONE[0]} ${NAME_TWO[d.name[1]] ?? NAME_TWO[0]}`;

// ── squares and edges ──────────────────────────────────────────────────────────────────────────────────────────────────

/** The middle of a square, in metres. */
export const cellX = (d: Pick<BuildDoc, 'size'>, x: number): number => (x - d.size[0] / 2 + 0.5) * CELL;
export const cellZ = (d: Pick<BuildDoc, 'size'>, z: number): number => (z - d.size[1] / 2 + 0.5) * CELL;
/** The square under a point (it may be outside the plot). */
export const cellAt = (d: Pick<BuildDoc, 'size'>, x: number, z: number): [number, number] => [Math.floor(x / CELL + d.size[0] / 2), Math.floor(z / CELL + d.size[1] / 2)];
export const inPlot = (d: Pick<BuildDoc, 'size'>, x: number, z: number): boolean => x >= 0 && z >= 0 && x < d.size[0] && z < d.size[1];
export const TURN_DX = [0, 1, 0, -1] as const, TURN_DZ = [1, 0, -1, 0] as const;

/** One name for an edge, whichever of its two squares it was put on. */
export function edgeKey(c: readonly [number, number, number], t: number): string {
  const [x, l, z] = c;
  return t === 0 ? `h${l}:${x}:${z + 1}` : t === 2 ? `h${l}:${x}:${z}` : t === 1 ? `v${l}:${x + 1}:${z}` : `v${l}:${x}:${z}`;
}
export const cellKey = (x: number, level: number, z: number): string => `${level}:${x}:${z}`;

/** Every floored square: these are the inside. */
export function floorCells(d: Pick<BuildDoc, 'parts'>): Set<string> {
  const s = new Set<string>();
  for (const p of d.parts) if (p.p === 'floor') s.add(cellKey(p.c[0], p.c[1], p.c[2]));
  return s;
}
/** Is this point (m, level) inside the home? */
export const insideAt = (d: BuildDoc, cells: ReadonlySet<string>, x: number, z: number, level: number): boolean => { const [cx, cz] = cellAt(d, x, z); return cells.has(cellKey(cx, level, cz)); };
export const levelOf = (y: number): Level => Math.min(3, Math.max(0, Math.floor((y + 0.4) / LEVEL_H))) as Level;

/** The house's front door: the first door part on the ground floor whose outside is open ground (null: it has none). */
export function frontDoor(d: BuildDoc, cells: ReadonlySet<string> = floorCells(d)): BuildPart | null {
  return d.parts.find((p) => isDoor(p.p) && p.c[1] === 0 && cells.has(cellKey(p.c[0], 0, p.c[2])) && !cells.has(cellKey(p.c[0] + TURN_DX[p.t], 0, p.c[2] + TURN_DZ[p.t]))) ?? null;
}
/** A point `out` metres outside (or, negative, inside) the middle of an edge. */
export function edgePoint(d: BuildDoc, c: readonly [number, number, number], t: number, out = 0): [number, number] {
  return [cellX(d, c[0]) + TURN_DX[t] * (CELL / 2 + out), cellZ(d, c[2]) + TURN_DZ[t] * (CELL / 2 + out)];
}

// ── reading ────────────────────────────────────────────────────────────────────────────────────────────────────────────

const num = (x: unknown, lo: number, hi: number, dflt: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : dflt);
const int = (x: unknown, lo: number, hi: number, dflt: number): number => Math.round(num(x, lo, hi, dflt));
const turn = (x: unknown): Turn => (int(x, 0, 3, 0) as Turn);
const ID = /^[a-z0-9_.-]{1,40}$/i;
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const snap = (v: number): number => Math.round(v / STEP) * STEP;

export type BuildRead = { ok: true; doc: BuildDoc; dropped: number } | { ok: false; why: string };

/** Read any value as a BuildDoc: junk is dropped and counted, a wrong kind or version is refused. */
export function readBuild(raw: unknown): BuildRead {
  const o = obj(raw);
  if (!o || o.kind !== BUILD_KIND) return { ok: false, why: 'not a building' };
  if (o.v !== BUILD_V) return { ok: false, why: `version ${String(o.v)} is not known here` };
  if (typeof o.id !== 'string' || !ID.test(o.id)) return { ok: false, why: 'no id' };
  let dropped = 0;
  const seen = new Set<string>();
  const id = (x: unknown): string | null => { if (typeof x !== 'string' || !ID.test(x) || seen.has(x)) return null; seen.add(x); return x; };
  const size = list(o.size), w = int(size[0], 1, LIMITS.cells, 16), d = int(size[1], 1, LIMITS.cells, 14);
  const nm = list(o.name);
  const doc: BuildDoc = {
    kind: BUILD_KIND, v: BUILD_V, id: o.id, template: typeof o.template === 'string' && ID.test(o.template) ? o.template : 'blank',
    use: BUILD_USES.includes(o.use as BuildUse) ? (o.use as BuildUse) : 'home',
    name: [int(nm[0], 0, NAME_ONE.length - 1, 0), int(nm[1], 0, NAME_TWO.length - 1, 0)], size: [w, d], trim: int(o.trim, 0, PAINTS.length - 1, 1),
    parts: [], roofs: [], items: [], sockets: [],
  };
  const edges = new Set<string>(), floors = new Set<string>();
  for (const q of list(o.parts)) {
    const p = obj(q), kind = p?.p as PartKind, def = Object.prototype.hasOwnProperty.call(PARTS, kind ?? '') ? PARTS[kind] : null, c = list(p?.c);
    const x = int(c[0], -1, 999, -1), l = int(c[1], 0, 3, 0) as Level, z = int(c[2], -1, 999, -1), t = turn(p?.t);
    const key = def?.edge ? edgeKey([x, l, z], t) : cellKey(x, l, z);
    const taken = def?.edge ? edges : floors;
    if (!p || !def || !inPlot(doc, x, z) || taken.has(key) || doc.parts.length >= LIMITS.parts) { dropped++; continue; }
    const pid = id(p.id);
    if (!pid) { dropped++; continue; }
    taken.add(key);
    doc.parts.push({ id: pid, p: kind, c: [x, l, z], t, m: int(p.m, 0, (def.edge ? FINISHES : FLOORS).length - 1, 0), col: int(p.col, 0, PAINTS.length - 1, 0) });
  }
  for (const q of list(o.roofs)) {
    const r = obj(q), c = list(r?.c), x = int(c[0], 0, w - 1, 0), z = int(c[2], 0, d - 1, 0);
    const rid = r && ['gable', 'hip', 'flat'].includes(r.kind as string) && doc.roofs.length < LIMITS.roofs ? id(r.id) : null;
    if (!r || !rid) { dropped++; continue; }
    doc.roofs.push({ id: rid, kind: r.kind as BuildRoof['kind'], c: [x, int(c[1], 0, 3, 0) as Level, z], w: int(r.w, 1, w - x, 1), d: int(r.d, 1, d - z, 1), ax: int(r.ax, 0, 1, 0) as 0 | 1, col: int(r.col, 0, ROOFS.length - 1, 0) });
  }
  const hw = (w * CELL) / 2, hd = (d * CELL) / 2;
  for (const q of list(o.items)) {
    const i = obj(q), k = i?.k as ThingKind, a = list(i?.at);
    const iid = i && Object.prototype.hasOwnProperty.call(THINGS, k ?? '') && doc.items.length < LIMITS.items ? id(i.id) : null;
    if (!i || !iid) { dropped++; continue; }
    const it: BuildItem = { id: iid, k, at: [snap(num(a[0], -hw, hw, 0)), Math.round(num(a[1], 0, LEVEL_H * 3 + WALL_H, 0) * 1000) / 1000, snap(num(a[2], -hd, hd, 0))], t: turn(i.t), col: int(i.col, 0, PAINTS.length - 1, THINGS[k].col) };
    if (typeof i.on === 'string' && ID.test(i.on)) it.on = i.on;
    doc.items.push(it);
  }
  // a thing that stood on something that is gone comes down to the floor of its storey
  const byId = new Map(doc.items.map((i) => [i.id, i]));
  for (const i of doc.items) if (i.on && (!byId.has(i.on) || i.on === i.id)) { delete i.on; i.at[1] = levelOf(i.at[1]) * LEVEL_H; }
  for (const q of list(o.sockets).slice(0, 12)) {
    const s = obj(q), a = list(s?.at), sid = s && ['land', 'moor', 'ride', 'keeper', 'partner'].includes(s.kind as string) ? id(s.id) : null;
    if (!s || !sid) { dropped++; continue; }
    doc.sockets.push({ id: sid, kind: s.kind as BuildSocket['kind'], at: [num(a[0], -hw, hw, 0), num(a[1], 0, 12, 0), num(a[2], -hd, hd, 0)], t: turn(s.t), r: num(s.r, 0.5, 20, 2), ...(typeof s.len === 'number' ? { len: num(s.len, 1, 400, 10) } : {}) });
  }
  return { ok: true, doc, dropped };
}

export const cloneBuild = (d: BuildDoc): BuildDoc => JSON.parse(JSON.stringify(d)) as BuildDoc;
