/**
 * HOMES AND BUILDINGS: the build tool (lane/homes-cities), with no screen in it. One finger, a pad and a keyboard all come down to the
 * same few acts here (aim, press, turn, paint, take, undo), so a rule can never hold on one and not on another, and a test can play it.
 *
 *   nothing held   aiming moves the marker; pressing on a thing picks it up
 *   holding        the thing follows the aim; the marker is green where it fits, red with the reason where it does not; pressing sets it down
 *   a brush        (a floor square, a wall, a window, a fence): pressing puts it at the marker
 * What you set down stays chosen, so its colour, its turn and its bin are one press away. Letting go of a thing you carried puts it
 * back where it was. Pure.
 */
import { CELL, LEVEL_H, TURN_DX, TURN_DZ, cellAt, cellKey, cellX, cellZ, edgePoint, floorCells, inPlot, insideAt, levelOf, type BuildDoc, type BuildItem, type Level, type Turn } from './doc';
import { PARTS, THINGS, isDoor, type PartKind, type ThingKind } from './catalog';
import { History, freshId, type Edit } from './edit';
import { edgeBoxes, itemBox, roomUsed, settle, whyNot } from './plan';

export type Brush = { kind: 'edge'; p: PartKind } | { kind: 'floor'; on: boolean } | { kind: 'path'; on: boolean };
export type Place = 'in' | 'yard';
export interface Mark { x: number; z: number; w: number; d: number; y: number; ok: boolean; why: string | null }

export class BuildTool {
  readonly h: History;
  aimX = 0; aimZ = 0;
  held: BuildItem | null = null;
  /** The held thing is from the shelf (not in the home yet). */
  fresh = false;
  chosen: string | null = null;
  brush: Brush | null = null;
  /** The last thing said, in plain words (a refusal, or what a press did). */
  said: string | null = null;
  constructor(doc: BuildDoc, public place: Place, public level: Level = 0) { this.h = new History(doc); }

  get doc(): BuildDoc { return this.h.doc; }
  get used(): number { return roomUsed(this.doc); }
  /** What the scene leaves out while it is in your hand. */
  get hidden(): ReadonlySet<string> { return this.held && !this.fresh ? new Set([this.held.id, ...this.doc.items.filter((i) => i.on === this.held!.id).map((i) => i.id)]) : new Set(); }

  private edit(e: Edit): boolean { const r = this.h.do(e); this.said = r.ok ? null : r.why; return r.ok; }

  /** Aim at a point of the plot (m). */
  aim(x: number, z: number): void {
    const hw = (this.doc.size[0] * CELL) / 2 - 0.1, hd = (this.doc.size[1] * CELL) / 2 - 0.1;
    this.aimX = Math.min(hw, Math.max(-hw, x)); this.aimZ = Math.min(hd, Math.max(-hd, z));
    if (this.held) this.held = settle(this.doc, this.held, this.aimX, this.aimZ, this.level);
  }

  /** Take a new thing from the shelf: it is in your hand at once, turned as the last one was. */
  hold(k: ThingKind, col = THINGS[k].col): void {
    this.drop(); this.brush = null; this.chosen = null; this.said = null;
    this.held = settle(this.doc, { id: freshId(this.doc, 'i'), k, at: [this.aimX, this.level * LEVEL_H, this.aimZ], t: this.lastTurn, col }, this.aimX, this.aimZ, this.level);
    this.fresh = true;
  }
  private lastTurn: Turn = 0;
  /** To another floor of the house (`homes.upstairs`): what you held is put back first. */
  goTo(level: Level): boolean { if (level === this.level || !this.doc.parts.some((p) => p.p === 'floor' && p.c[1] === level)) return false; this.drop(); this.brush = null; this.chosen = null; this.said = null; this.level = level; return true; }
  useBrush(b: Brush | null): void { this.drop(); this.brush = b; this.chosen = null; this.said = null; }

  /** The thing under a point: small ones first (they stand on the others). */
  thingAt(x: number, z: number): BuildItem | null {
    const cells = floorCells(this.doc);
    let best: BuildItem | null = null, size = Infinity;
    for (const i of this.doc.items) {
      if (this.place === 'in' && levelOf(i.at[1]) !== this.level) continue;
      const def = THINGS[i.k], inside = def.wall ? def.where !== 'yard' : insideAt(this.doc, cells, i.at[0], i.at[2], this.level);
      if (inside !== (this.place === 'in')) continue;
      const b = itemBox(i), pad = Math.max(0, 0.35 - Math.min(b.maxX - b.minX, b.maxZ - b.minZ) / 2), a = (b.maxX - b.minX) * (b.maxZ - b.minZ) + (def.flat ? 50 : 0);
      if (x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad && a < size) { best = i; size = a; }
    }
    return best;
  }
  choose(id: string | null): void { this.drop(); this.brush = null; this.chosen = id && [...this.doc.items, ...this.doc.parts].some((q) => q.id === id) ? id : null; this.said = null; }
  /** Pick a thing of the home up. */
  lift(id: string): boolean {
    const i = this.doc.items.find((q) => q.id === id);
    if (!i) return false;
    this.drop(); this.brush = null; this.held = { ...i, at: [...i.at] }; this.fresh = false; this.chosen = id; this.aimX = i.at[0]; this.aimZ = i.at[2]; this.said = null;
    return true;
  }
  /** Let go without setting down: a carried thing is back where it was, a new one is gone. */
  drop(): void { this.held = null; this.fresh = false; }

  /** The one big button (a tap, the pad's A, Enter). True: the home changed. */
  press(): boolean {
    if (this.held) {
      const item = this.held, ok = this.edit(this.fresh ? { do: 'put', item } : { do: 'move', item });
      if (ok) { this.lastTurn = item.t; this.chosen = item.id; this.held = null; this.fresh = false; }
      return ok;
    }
    if (this.brush) return this.paintWithBrush();
    const i = this.thingAt(this.aimX, this.aimZ);
    if (i) this.lift(i.id); else this.chosen = null;
    return false;
  }
  private paintWithBrush(): boolean {
    const b = this.brush!, [x, z] = cellAt(this.doc, this.aimX, this.aimZ);
    if (b.kind === 'floor') return this.edit({ do: 'floor', c: [x, this.level, z], on: b.on });
    if (b.kind === 'path') return this.edit({ do: 'path', c: [x, 0, z], on: b.on });
    const e = this.nearEdge(b.p);
    if (!e) { this.said = PARTS[b.p].group === 'wall' ? 'Aim at the edge of a floor.' : 'Aim at an edge in the yard.'; return false; }
    const ok = this.edit({ do: 'edge', p: b.p, c: e.c, t: e.t });
    if (ok) this.chosen = this.doc.parts.find((p) => PARTS[p.p].edge && edgePoint(this.doc, p.c, p.t).join() === edgePoint(this.doc, e.c, e.t).join())?.id ?? null;
    return ok;
  }
  /** The edge you mean: the nearest one this piece can stand on, from up to a square and a half away. */
  nearEdge(p: PartKind): { c: [number, Level, number]; t: Turn } | null {
    const d = this.doc, cells = floorCells(d), wall = PARTS[p].group === 'wall', open = 'open' in PARTS[p] && !!(PARTS[p] as { open?: boolean }).open, [cx, cz] = cellAt(d, this.aimX, this.aimZ);
    let best: { c: [number, Level, number]; t: Turn } | null = null, bd = 3;
    for (let z = cz - 2; z <= cz + 2; z++) for (let x = cx - 2; x <= cx + 2; x++) {
      if (!inPlot(d, x, z)) continue;
      for (const t of [0, 1, 2, 3] as const) {
        const a = cells.has(cellKey(x, this.level, z)), b = cells.has(cellKey(x + TURN_DX[t], this.level, z + TURN_DZ[t]));
        if (wall ? !a || (open ? !b : p !== 'wall' && !isDoor(p) && b) : a || b) continue;
        const [ex, ez] = edgePoint(d, [x, this.level, z], t), dist = Math.hypot(ex - this.aimX, ez - this.aimZ);
        if (dist < bd - 1e-6) { bd = dist; best = { c: [x, this.level, z], t }; }
      }
    }
    return best;
  }
  /** Choose the wall nearest the aim, to paint or change it. */
  chooseWall(): boolean {
    let id: string | null = null, bd = 2;
    for (const p of this.doc.parts) if (PARTS[p.p].edge && (PARTS[p.p].group === 'wall' ? p.c[1] === this.level : this.place === 'yard')) { const [x, z] = edgePoint(this.doc, p.c, p.t), q = Math.hypot(x - this.aimX, z - this.aimZ); if (q < bd) { bd = q; id = p.id; } }
    this.choose(id);
    return !!id;
  }

  /** A quarter turn (one way or the other) of what you hold, or of what you chose. */
  turn(by: 1 | -1 = 1): boolean {
    const spin = (i: BuildItem): BuildItem => ({ ...i, at: [...i.at], t: ((((i.t + by) % 4) + 4) % 4) as Turn });
    if (this.held) { this.held = THINGS[this.held.k].wall ? this.held : settle(this.doc, spin(this.held), this.aimX, this.aimZ, this.level); this.lastTurn = this.held.t; return false; }
    const i = this.doc.items.find((q) => q.id === this.chosen);
    if (!i || THINGS[i.k].wall) return false;
    return this.edit({ do: 'move', item: spin(i) });
  }
  paint(col: number): boolean {
    if (this.held) { this.held = { ...this.held, col }; return false; }
    return this.chosen ? this.edit({ do: 'paint', id: this.chosen, col }) : false;
  }
  /** Away with it: what you hold, or what you chose. */
  take(): boolean {
    const id = this.held && !this.fresh ? this.held.id : this.held ? null : this.chosen;
    this.drop();
    if (!id) return false;
    const ok = this.edit({ do: 'take', id });
    if (ok && !this.doc.parts.some((p) => p.id === id)) this.chosen = null;
    return ok;
  }
  /** Any whole-home change (all walls, the roof, a template). */
  apply(e: Edit): boolean { this.drop(); const ok = this.edit(e); this.tidy(); return ok; }
  undo(): boolean { this.drop(); this.said = null; const ok = this.h.undo(); this.tidy(); return ok; }
  redo(): boolean { this.drop(); this.said = null; const ok = this.h.redo(); this.tidy(); return ok; }
  private tidy(): void { if (this.level > 0 && !this.doc.parts.some((p) => p.p === 'floor' && p.c[1] === this.level)) this.level = 0; if (this.chosen && ![...this.doc.items, ...this.doc.parts].some((q) => q.id === this.chosen)) this.chosen = null; }

  /** Where the marker is drawn, and whether a press would do it. */
  mark(): Mark {
    const y = this.level * LEVEL_H, d = this.doc;
    if (this.held) { const b = itemBox(this.held), why = whyNot(d, this.held); return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ, y: this.held.at[1], ok: !why, why }; }
    if (this.brush && this.brush.kind !== 'edge') { const [x, z] = cellAt(d, this.aimX, this.aimZ); return { x: cellX(d, x), z: cellZ(d, z), w: CELL, d: CELL, y, ok: inPlot(d, x, z), why: null }; }
    if (this.brush?.kind === 'edge') { const e = this.nearEdge(this.brush.p); if (e) { const [x, z] = edgePoint(d, e.c, e.t), a = e.t % 2 === 0; return { x, z, w: a ? CELL : 0.5, d: a ? 0.5 : CELL, y, ok: true, why: null }; } }
    const c = d.items.find((i) => i.id === this.chosen);
    if (c) { const b = itemBox(c); return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ, y: c.at[1], ok: true, why: null }; }
    const p = d.parts.find((q) => q.id === this.chosen);
    if (p) { const b = edgeBoxes(d, { ...p, p: 'wall' }, 0.25)[0]; return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ, y, ok: true, why: null }; }
    return { x: this.aimX, z: this.aimZ, w: 0.5, d: 0.5, y, ok: !this.brush, why: this.brush ? 'Aim nearer the house.' : null };
  }
}
