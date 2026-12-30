/**
 * HOMES AND BUILDINGS: every change to a home (lane/homes-cities). One function, `applyEdit`: a new document, or the reason in plain
 * words why not. The game's build tool, the Nexus editor and the tests all change a home through here, so they obey the same rules.
 * The document is never changed in place, so undo is keeping the old one (`History`). Pure.
 */
import { LIMITS, TURN_DX, TURN_DZ, cellKey, cloneBuild, edgeKey, floorCells, inPlot, insideAt, levelOf, type BuildDoc, type BuildItem, type BuildPart, type Level, type Turn } from './doc';
import { PARTS, THINGS, isDoor, type PartKind } from './catalog';
import { placeStairs, stairsProblem, storeys } from './upstairs';
import { homeProblems, rimEdges, roofsFor, roomUsed, turnXZ, whyNot } from './plan';

export type Edit =
  | { do: 'put'; item: BuildItem }
  | { do: 'move'; item: BuildItem }
  | { do: 'paint'; id: string; col?: number; m?: number }
  | { do: 'take'; id: string }
  | { do: 'floor'; c: [number, Level, number]; on: boolean }
  | { do: 'edge'; p: PartKind; c: [number, Level, number]; t: Turn; col?: number; m?: number }
  | { do: 'path'; c: [number, 0, number]; on: boolean }
  | { do: 'walls'; col?: number; m?: number }
  | { do: 'floors'; col?: number; m?: number }
  | { do: 'roof'; kind?: 'gable' | 'hip' | 'flat'; col?: number }
  | { do: 'trim'; col: number }
  | { do: 'name'; name: [number, number] }
  /** A second floor over the whole house, with stairs where they fit; or without it again, and all that stood there. */
  | { do: 'storey'; on: boolean }
  | { do: 'all'; doc: BuildDoc };

export type EditResult = { ok: true; doc: BuildDoc } | { ok: false; why: string };
const no = (why: string): EditResult => ({ ok: false, why });
export const FULL = 'Your home is full. Take something out first.';

/** The next free id: short, the same for the same document (no clock, no dice). */
export function freshId(d: BuildDoc, base: string): string {
  const used = new Set([...d.parts, ...d.items, ...d.roofs, ...d.sockets].map((x) => x.id));
  let n = d.items.length + d.parts.length + 1;
  while (used.has(`${base}.${n}`)) n++;
  return `${base}.${n}`;
}

const wallLike = (d: BuildDoc, c: readonly number[]): Pick<BuildPart, 'm' | 'col'> => {
  let best: BuildPart | null = null, bd = Infinity;
  for (const p of d.parts) if (PARTS[p.p].group === 'wall' && !isDoor(p.p)) { const q = Math.abs(p.c[0] - c[0]) + Math.abs(p.c[2] - c[2]) + 4 * Math.abs(p.c[1] - c[1]); if (q < bd) { bd = q; best = p; } }
  return best ? { m: best.m, col: best.col } : { m: 0, col: 0 };
};

/** Put walls on every open side of a storey's floor, and take away the ones that no longer look outside (a door moves out with them). */
function fitWalls(d: BuildDoc, level: Level, before: ReadonlySet<string>): void {
  const cells = floorCells(d), rim = rimEdges(d, level, cells), rimKeys = new Set(rim.map((r) => r.key));
  const wasRim = new Set(rimEdges({ ...d, parts: d.parts }, level, before).map((r) => r.key));
  let homeless: BuildPart | null = null;
  d.parts = d.parts.filter((p) => {
    if (PARTS[p.p].group !== 'wall' || p.c[1] !== level) return true;
    const key = edgeKey(p.c, p.t);
    const near = [p.c, [p.c[0] + TURN_DX[p.t], level, p.c[2] + TURN_DZ[p.t]]].some((c) => cells.has(cellKey(c[0], level, c[2])));
    if (rimKeys.has(key) || (near && !wasRim.has(key))) return true;   // an outside wall, or a wall you built inside
    if (isDoor(p.p)) homeless = p;
    return false;
  });
  const have = new Set(d.parts.filter((p) => PARTS[p.p].edge).map((p) => edgeKey(p.c, p.t)));
  for (const r of rim) if (!have.has(r.key)) d.parts.push({ id: freshId(d, 'w'), p: 'wall', c: r.c, t: r.t, ...wallLike(d, r.c) });
  if (homeless) {   // the door keeps its side of the house: the nearest outside wall that looks the same way
    const h = homeless as BuildPart, seat = d.parts.filter((p) => PARTS[p.p].group === 'wall' && p.c[1] === level && p.t === h.t && rimKeys.has(edgeKey(p.c, p.t))).sort((a, b) => Math.abs(a.c[0] - h.c[0]) + Math.abs(a.c[2] - h.c[2]) - Math.abs(b.c[0] - h.c[0]) - Math.abs(b.c[2] - h.c[2]))[0];
    if (seat) { seat.p = h.p; seat.col = h.col; }
  }
}

function change(d: BuildDoc, e: Edit): EditResult {
  const n = cloneBuild(d);
  switch (e.do) {
    case 'put': {
      if (n.items.length >= LIMITS.items) return no(FULL);
      const why = whyNot(n, e.item);
      if (why) return no(why);
      n.items.push({ ...e.item, at: [...e.item.at] });
      return { ok: true, doc: n };
    }
    case 'move': {
      const i = n.items.findIndex((q) => q.id === e.item.id);
      if (i < 0) return no('It is gone.');
      const was = n.items[i], riders = n.items.filter((q) => q.on === was.id);
      n.items[i] = { ...e.item, at: [...e.item.at] };
      for (const r of riders) {   // what stands on it goes with it, turned about its middle
        const [ox, oz] = turnXZ(r.at[0] - was.at[0], r.at[2] - was.at[2], e.item.t - was.t);
        r.at = [e.item.at[0] + ox, e.item.at[1] + (r.at[1] - was.at[1]), e.item.at[2] + oz]; r.t = ((((r.t + e.item.t - was.t) % 4) + 4) % 4) as Turn;
      }
      const why = whyNot(n, n.items[i]);
      return why ? no(why) : { ok: true, doc: n };
    }
    case 'paint': {
      const q = n.items.find((x) => x.id === e.id) ?? n.parts.find((x) => x.id === e.id);
      if (!q) return no('It is gone.');
      if (e.col !== undefined) q.col = e.col;
      if (e.m !== undefined && 'm' in q) q.m = e.m;
      return { ok: true, doc: n };
    }
    case 'take': {
      if (n.items.some((x) => x.id === e.id && x.k === 'stairs')) return no('The stairs are the only way up.');
      if (n.items.some((x) => x.id === e.id)) { n.items = n.items.filter((x) => x.id !== e.id && x.on !== e.id); return { ok: true, doc: n }; }
      const p = n.parts.find((x) => x.id === e.id);
      if (!p) return no('It is gone.');
      const rim = rimEdges(n, p.c[1]).some((r) => r.key === edgeKey(p.c, p.t));
      if (PARTS[p.p].group === 'wall' && rim) {   // an outside wall is never a hole: a window or a door becomes plain wall
        if (p.p === 'wall') return no('An outside wall holds the roof. Take the floor square away to make the house smaller.');
        p.p = 'wall'; Object.assign(p, wallLike(d, p.c));
        return { ok: true, doc: n };
      }
      n.parts = n.parts.filter((x) => x.id !== e.id);
      return { ok: true, doc: n };
    }
    case 'floor': {
      const [x, level, z] = e.c, before = floorCells(n), key = cellKey(x, level, z);
      if (!inPlot(n, x, z)) return no('That is over your fence.');
      if (e.on === before.has(key)) return no(e.on ? 'There is floor already.' : 'There is no floor there.');
      if (e.on) {
        if (x === 0 || z === 0 || x === n.size[0] - 1 || z >= n.size[1] - 2) return no('Leave a little yard round the house.');
        if (level > 0 && storeys(d) <= level && before.has(cellKey(x, level - 1, z)) && d.use === 'home') return no('Add the second floor first.');
        if (level > 0 && !before.has(cellKey(x, level - 1, z))) return no('A second floor needs a room under it.');
        if (before.size && level === 0 && ![0, 1, 2, 3].some((t) => before.has(cellKey(x + TURN_DX[t], 0, z + TURN_DZ[t])))) return no('Start next to the house.');
        const like = n.parts.find((p) => p.p === 'floor' && p.c[1] === level) ?? n.parts.find((p) => p.p === 'floor');
        n.parts = n.parts.filter((p) => !(p.p === 'path' && p.c[0] === x && p.c[2] === z));
        n.parts.push({ id: freshId(n, 'f'), p: 'floor', c: [x, level, z], t: 0, m: like?.m ?? 0, col: like?.col ?? 18 });
        const cells = floorCells(n), bad = n.items.find((i) => levelOf(i.at[1]) === level && !insideAt(d, before, i.at[0], i.at[2], level) && whyNot(n, i, cells));
        if (bad && !THINGS[bad.k].wall) return no(`Move the ${THINGS[bad.k].name.toLowerCase()} first.`);
      } else {
        if (before.has(cellKey(x, level + 1, z))) return no('Take the floor above away first.');
        n.parts = n.parts.filter((p) => !(p.p === 'floor' && p.c[0] === x && p.c[1] === level && p.c[2] === z));
      }
      fitWalls(n, level, before);
      const cells = floorCells(n), left = n.items.find((i) => !THINGS[i.k].wall && whyNot(n, i, cells) && !whyNot(d, i, before));
      if (left) return no(`Move the ${THINGS[left.k].name.toLowerCase()} first.`);
      n.items = n.items.filter((i) => !THINGS[i.k].wall || !whyNot(n, i, cells));   // a picture whose wall is gone goes with it
      n.roofs = roofsFor(n);
      return { ok: true, doc: n };
    }
    case 'edge': {
      const def = PARTS[e.p], key = edgeKey(e.c, e.t), cells = floorCells(n);
      if (!def.edge) return no('That is not a wall.');
      const [x, level, z] = e.c, ax = x + TURN_DX[e.t], az = z + TURN_DZ[e.t], a = cells.has(cellKey(x, level, z)), b = cells.has(cellKey(ax, level, az));
      if (!inPlot(n, x, z)) return no('That is over your fence.');
      const here = n.parts.find((p) => PARTS[p.p].edge && edgeKey(p.c, p.t) === key);
      if (def.group === 'wall') {
        if (isDoor(e.p) && level > 0 && a !== b) return no('A door up here would open on the air.');
        if (!a && !b) return no('A wall stands on the edge of a floor.');
        const out = a !== b;
        if (out && 'open' in def && def.open) return no('That goes between two rooms.');
        if (!out && e.p !== 'wall' && e.p !== 'wall_arch' && e.p !== 'rail' && !isDoor(e.p)) return no('A window looks outside.');
        const side: { c: [number, Level, number]; t: Turn } = a ? { c: [x, level, z], t: e.t } : { c: [ax, level, az], t: ((e.t + 2) % 4) as Turn };
        const look = { m: e.m ?? here?.m ?? wallLike(n, e.c).m, col: e.col ?? here?.col ?? wallLike(n, e.c).col };
        if (isDoor(e.p) && level === 0 && out) for (const p of n.parts) if (isDoor(p.p) && p.c[1] === 0 && edgeKey(p.c, p.t) !== key && !cells.has(cellKey(p.c[0] + TURN_DX[p.t], 0, p.c[2] + TURN_DZ[p.t]))) { p.p = 'wall'; Object.assign(p, look); }   // one front door: it moves
        if (here) Object.assign(here, side, { p: e.p }, look); else n.parts.push({ id: freshId(n, 'w'), p: e.p, ...side, ...look });
      } else {
        if (level !== 0) return no('That stands in the yard.');
        if (a && b) return no('That stands in the yard.');
        if (here && PARTS[here.p].group === 'wall') return no('The house is in the way.');
        const col = e.col ?? here?.col ?? n.parts.find((p) => p.p === e.p || p.p === 'fence')?.col ?? 1;
        if (here) Object.assign(here, { p: e.p, col }); else n.parts.push({ id: freshId(n, 'y'), p: e.p, c: [x, level, z], t: e.t, m: 0, col });
      }
      const now = floorCells(n), hit = n.items.find((i) => !whyNot(d, i) && whyNot(n, i, now));
      if (hit) return no(`The ${THINGS[hit.k].name.toLowerCase()} is in the way.`);
      return { ok: true, doc: n };
    }
    case 'path': {
      const [x, , z] = e.c, at = n.parts.findIndex((p) => p.p === 'path' && p.c[0] === x && p.c[2] === z);
      if (!inPlot(n, x, z)) return no('That is over your fence.');
      if (e.on === at >= 0) return no(e.on ? 'There is a path already.' : 'There is no path there.');
      if (e.on && floorCells(n).has(cellKey(x, 0, z))) return no('The house is in the way.');
      if (e.on) n.parts.push({ id: freshId(n, 'p'), p: 'path', c: [x, 0, z], t: 0, m: 3, col: 20 }); else n.parts.splice(at, 1);
      return { ok: true, doc: n };
    }
    case 'walls': for (const p of n.parts) if (PARTS[p.p].group === 'wall') { if (e.col !== undefined && !isDoor(p.p)) p.col = e.col; if (e.m !== undefined) p.m = e.m; } return { ok: true, doc: n };
    case 'floors': for (const p of n.parts) if (p.p === 'floor') { if (e.col !== undefined) p.col = e.col; if (e.m !== undefined) p.m = e.m; } return { ok: true, doc: n };
    case 'roof': for (const r of n.roofs) { if (e.kind) r.kind = e.kind; if (e.col !== undefined) r.col = e.col; } return { ok: true, doc: n };
    case 'storey': {
      if (!e.on) {
        if (storeys(n) < 2) return no('There is no second floor.');
        n.parts = n.parts.filter((p) => p.c[1] === 0); n.items = n.items.filter((i) => levelOf(i.at[1]) === 0 && i.k !== 'stairs'); n.roofs = roofsFor(n);
        return { ok: true, doc: n };
      }
      if (storeys(n) > 1) return no('There is a second floor already.');
      const ground = n.parts.filter((p) => p.p === 'floor'), rim = new Map(n.parts.filter((p) => PARTS[p.p].group === 'wall').map((p) => [edgeKey(p.c, p.t), p]));
      if (!ground.length) return no('It has no floor yet.');
      for (const p of ground) n.parts.push({ ...p, id: freshId(n, 'f'), c: [p.c[0], 1, p.c[2]] });
      for (const r of rimEdges(n, 1)) {   // its windows stand over yours; over a door, a window
        const u = rim.get(edgeKey([r.c[0], 0, r.c[2]], r.t)), k: PartKind = !u ? 'wall' : isDoor(u.p) ? 'wall_window' : u.p;
        n.parts.push({ id: freshId(n, 'w'), p: k, c: r.c, t: r.t, ...(u && !isDoor(u.p) ? { m: u.m, col: u.col } : wallLike(n, r.c)) });
      }
      const s = placeStairs(n, 0, freshId(n, 'i'), (i) => whyNot(n, i) ?? stairsProblem({ ...n, items: [...n.items, i] }));
      if (!s) return no('The stairs need a clear strip about 2 by 6 metres. Move something, then try again.');
      n.items.push(s); n.roofs = roofsFor(n);
      return { ok: true, doc: n };
    }
    case 'trim': n.trim = e.col; return { ok: true, doc: n };
    case 'name': n.name = [...e.name]; return { ok: true, doc: n };
    case 'all': return { ok: true, doc: cloneBuild(e.doc) };
  }
}

/** One change. It is refused, with the reason, if it does not fit, fills the home past a limit, or shuts you out of your own house. */
export function applyEdit(d: BuildDoc, e: Edit): EditResult {
  const r = change(d, e);
  if (!r.ok || e.do === 'all') return r;
  if (roomUsed(r.doc) > 1 && roomUsed(r.doc) > roomUsed(d)) return no(FULL);
  const had = new Set(homeProblems(d)), added = homeProblems(r.doc).find((p) => !had.has(p));
  if (added && !had.has('It has no floor yet.')) return no(added);
  const st = stairsProblem(r.doc);   // you can always get upstairs, once you could
  if (st && storeys(d) > 1 && !stairsProblem(d)) return no(st);
  return r;
}

/** Undo and redo: the documents themselves (small, and shared where nothing changed is not worth the trouble). */
export class History {
  private back: BuildDoc[] = [];
  private fwd: BuildDoc[] = [];
  constructor(public doc: BuildDoc, private readonly max = 60) {}
  do(e: Edit): EditResult {
    const r = applyEdit(this.doc, e);
    if (r.ok) { this.back.push(this.doc); if (this.back.length > this.max) this.back.shift(); this.fwd = []; this.doc = r.doc; }
    return r;
  }
  get canUndo(): boolean { return this.back.length > 0; }
  get canRedo(): boolean { return this.fwd.length > 0; }
  undo(): boolean { const p = this.back.pop(); if (!p) return false; this.fwd.push(this.doc); this.doc = p; return true; }
  redo(): boolean { const p = this.fwd.pop(); if (!p) return false; this.back.push(this.doc); this.doc = p; return true; }
}
