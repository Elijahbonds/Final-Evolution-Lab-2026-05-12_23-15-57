/**
 * THE STATE OF A CHANGED PLACE (lane/world-change; docs/WORLD-CHANGE-PLAN.md §3): a short list of stamps, found by 8 m cell, that the
 * simulation's ground and the drawn ground both read. Nothing else in the world is edited.
 *
 *   land(x, z, base)   the ground with its craters (the drawn ground patch reads the same function)
 *   over(x, z, y)      what stands on it: raised stone and ice (drawn as pieces)
 *   clear / stoneOver  raised stone against a sight line or a bolt
 *
 * Overlaps take the deepest bowl and the highest stone, never a sum: ten blows in one spot are as deep as the deepest, order does not
 * matter, and two players with the same stamps stand on the same ground. Stone sides are straight up (a sloped side can be crept up a
 * centimetre a tick, the sim's step rule is per tick) and stone comes up over RISE_SEC, so a body over it rides it up. Ice with a body
 * on it stays (zoneWorld WaterEdge puts a body back where it LAST STOOD, which would be deep water once the ice had gone), and so does a
 * stepping stone in deep water. Every
 * stamp ends; what stays for good is a story flag of a named place, not a stamp.
 *
 * Pure: the caller gives the time (seconds). No allocation in the height questions. Every number is a first cut [TUNE].
 */
import type { Source, StampKind } from './table';

export interface Stamp {
  /** `<who>:<n>`: the same change on every player's page. */
  id: string;
  k: StampKind;
  x: number; z: number;
  /** The land's height there when made (m): stone stands on it. */
  y: number;
  /** Radius; half a wall's thickness; half a ramp's or a frozen path's width (m). */
  r: number;
  /** Length (m) and heading (radians, 0 = +z): a wall runs ACROSS its heading, a ramp and a path along it. */
  len: number; yaw: number;
  /** Depth of a bowl, height of stone (m). */
  h: number;
  src: Source;
  /** Made at, gone at (s). */
  t0: number; until: number;
  /** Shared ground only (shared/): when it was made by its maker's clock (ms), so every page drops the same one when there are too many. */
  ord?: number;
}

/** Ground no change may touch. homes-cities fills it with homes and placed things, travel with roads, strips and docks. */
export interface KeepOut { id: string; minX: number; maxX: number; minZ: number; maxZ: number; why: 'home' | 'placed' | 'people' | 'road' | 'spot' }

export const CELL_M = 8;
export const RISE_SEC = 0.35;
/** The last share of a stamp's life is spent mending. */
export const MEND_SHARE = 0.3;
/** Just over the water's face, so what is drawn is what is stood on; a wader or a swimming mount walks up the sloped edge. */
export const ICE_Y = 0.05;
export const ICE_EDGE_M = 0.7;
export const ICE_EDGE_DROP = 0.77;
/** Stone whose foot is lower than this stands in water. */
export const STEPPING_Y = -0.4;
/** How far from a stone's face a body is stopped where a place asks for it (the story): its middle would go in to the shoulders. */
export const BODY_PAD_M = 0.3;
export const RIM_OUT = 1.5;
export const RIM_UP = 0.18;
/** A bowl in dry land is never lower than this (it fills to the ankle; wading stops at -0.85). */
export const BOWL_FLOOR_Y = -0.35;

/** Seconds each kind lasts: wild, soft (0 = never made there). */
export const LIFE: Readonly<Record<StampKind, readonly [wild: number, soft: number]>> = {
  crater: [180, 0], wall: [20, 0], ramp: [20, 0], pillar: [20, 0], floe: [30, 12], scorch: [120, 0], bare: [300, 0], glaze: [25, 10],
  puddle: [45, 15], bloom: [240, 60], sway: [4, 3], charge: [6, 2], dim: [12, 0], chalk: [60, 45],
};
export type Family = 'land' | 'stone' | 'ice' | 'mark';
export const familyOf = (k: StampKind): Family =>
  (k === 'crater' ? 'land' : k === 'floe' ? 'ice' : k === 'wall' || k === 'ramp' || k === 'pillar' ? 'stone' : 'mark');
/** The most of each family alive at once; the oldest goes first (ice with a body on it last). */
export const CAPS: Readonly<Record<Family, number>> = { land: 4, stone: 4, ice: 8, mark: 16 };

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** How much of a stamp is there at `t`: it rises, holds, mends. Ice comes up from under the water, holds, and goes at once. */
export function amountOf(s: Stamp, t: number): number {
  if (t >= s.until) return 0;
  if (s.k === 'floe') return clamp01((t - s.t0) / RISE_SEC);
  const m = clamp01((s.until - t) / Math.max(1e-6, (s.until - s.t0) * MEND_SHARE));
  return Math.min(clamp01((t - s.t0) / RISE_SEC), m * m * (3 - 2 * m));
}

export function reachOf(s: Pick<Stamp, 'k' | 'r' | 'len'>): number {
  if (s.k === 'crater') return s.r * RIM_OUT;
  if (s.k === 'wall' || s.k === 'ramp') return Math.hypot(s.r, s.len / 2);
  return s.k === 'floe' ? s.r + s.len / 2 : s.r;
}

const along = (s: Stamp, x: number, z: number): number => (x - s.x) * Math.sin(s.yaw) + (z - s.z) * Math.cos(s.yaw);
const across = (s: Stamp, x: number, z: number): number => (x - s.x) * Math.cos(s.yaw) - (z - s.z) * Math.sin(s.yaw);

/** Is (x, z) in a stone stamp's footprint (grown by `pad`)? */
export function inStone(s: Stamp, x: number, z: number, pad = 0): boolean {
  if (s.k === 'pillar') return Math.hypot(x - s.x, z - s.z) <= s.r + pad;
  const u = Math.abs(along(s, x, z)), v = Math.abs(across(s, x, z));
  return s.k === 'wall' ? u <= s.r + pad && v <= s.len / 2 + pad : v <= s.r + pad && u <= s.len / 2 + pad;
}
function stoneTop(s: Stamp, x: number, z: number, a: number): number {
  return s.y + s.h * a * (s.k === 'ramp' ? clamp01(along(s, x, z) / s.len + 0.5) : 1);
}
/** Metres from (x, z) to a frozen path's middle line. */
const floeDist = (s: Stamp, x: number, z: number): number => Math.hypot(across(s, x, z), Math.max(0, Math.abs(along(s, x, z)) - s.len / 2));

export type NewStamp = Omit<Stamp, 'id' | 't0' | 'until' | 'ord'>;
export type AddResult = { ok: true; stamp: Stamp; renewed: boolean } | { ok: false; why: 'keep-out' | 'no-life' };
export interface Body { x: number; z: number }

const cellKey = (i: number, j: number): number => (i + 4096) * 8192 + (j + 4096);
const cellAt = (x: number, z: number): number => cellKey(Math.floor(x / CELL_M), Math.floor(z / CELL_M));

export class ChangeField {
  /** Bumped when the list changes (not while a stamp only mends). */
  rev = 0;
  /** The time the height questions are asked at (s). */
  t = 0;
  private stamps: Stamp[] = [];
  private readonly cells = new Map<number, Stamp[]>();
  private readonly held = new Set<string>();
  private n = 0;
  /** Shared ground only: gives each change its `ord`; and is told what a blow melted. */
  order: (() => number) | null = null;
  onMelt: ((s: Stamp) => void) | null = null;

  constructor(private readonly keepOuts: readonly KeepOut[] = [], private readonly by = 'me') {}

  get list(): readonly Stamp[] { return this.stamps; }

  /** Nothing touches a home or a placed thing. Flat marks may lie on roads and game grounds; ice may lie by a dock. */
  keptBy(d: Pick<Stamp, 'k' | 'x' | 'z' | 'r' | 'len' | 'yaw'>): KeepOut | null {
    const fam = familyOf(d.k), long = d.k === 'wall' || d.k === 'ramp' || d.k === 'floe';
    // a long shape is asked about along its line, so a path may pass beside a moored boat
    const n = long ? Math.max(1, Math.ceil(d.len)) : 0, r = d.k === 'crater' ? d.r * RIM_OUT : d.r;
    const ux = d.k === 'wall' ? Math.cos(d.yaw) : Math.sin(d.yaw), uz = d.k === 'wall' ? -Math.sin(d.yaw) : Math.cos(d.yaw);
    for (const o of this.keepOuts) {
      if (!(o.why === 'home' || o.why === 'placed' || (fam !== 'mark' && !(fam === 'ice' && o.why === 'road')))) continue;
      for (let i = 0; i <= n; i++) {
        const q = n ? (i / n - 0.5) * d.len : 0, x = d.x + ux * q, z = d.z + uz * q;
        if (Math.hypot(x - Math.min(o.maxX, Math.max(o.minX, x)), z - Math.min(o.maxZ, Math.max(o.minZ, z))) < r) return o;
      }
    }
    return null;
  }

  /** Make a change. The same kind on nearly the same spot renews what is there (stone never does: it would jump back up). */
  add(d: NewStamp, soft = false, now = this.t): AddResult {
    const life = LIFE[d.k][soft ? 1 : 0];
    if (life <= 0) return { ok: false, why: 'no-life' };
    if (this.keptBy(d)) return { ok: false, why: 'keep-out' };
    if (familyOf(d.k) !== 'stone') {
      const near = this.stamps.find((s) => s.k === d.k && Math.hypot(s.x - d.x, s.z - d.z) < Math.min(s.r, d.r) * 0.5
        && Math.abs(s.len - d.len) < 1.5 && (s.len < 0.5 || Math.abs(Math.sin(s.yaw - d.yaw)) < 0.25));
      if (near) { near.until = Math.max(near.until, now + life); near.h = Math.max(near.h, d.h); near.r = Math.max(near.r, d.r); this.index(); return { ok: true, stamp: near, renewed: true }; }
    }
    const s: Stamp = { ...d, id: `${this.by}:${this.n++}`, t0: now, until: now + life, ...(this.order ? { ord: this.order() } : {}) };
    this.put(s);
    return { ok: true, stamp: s, renewed: false };
  }

  /** Take in a stamp as it is (a save, another player's page). The same id replaces ours. */
  put(s: Stamp): void {
    this.stamps = [...this.stamps.filter((o) => o.id !== s.id), s];
    const fam = familyOf(s.k), kin = this.stamps.filter((o) => familyOf(o.k) === fam);
    if (kin.length > CAPS[fam]) {
      kin.sort((a, b) => (a.ord ?? a.t0) - (b.ord ?? b.t0) || (a.id < b.id ? -1 : 1));
      const drop = kin.find((o) => !this.held.has(o.id)) ?? kin[0];
      this.stamps = this.stamps.filter((o) => o !== drop);
    }
    this.index();
  }

  remove(match: (s: Stamp) => boolean): number {
    const keep = this.stamps.filter((s) => !match(s)), gone = this.stamps.length - keep.length;
    if (gone) { this.stamps = keep; this.index(); }
    return gone;
  }

  /** The ice within `r` of (x, z) goes, unless someone stands on it; frost too. */
  melt(x: number, z: number, r: number): number {
    const hit = (s: Stamp): boolean => (s.k === 'floe' && !this.held.has(s.id) && floeDist(s, x, z) <= s.r + r)
      || (s.k === 'glaze' && Math.hypot(s.x - x, s.z - z) <= s.r + r);
    if (this.onMelt) for (const s of this.stamps) if (hit(s)) this.onMelt(s);
    return this.remove(hit);
  }

  /** Flat marks taken away by a blow (react.ts): never a hole, stone or ice. */
  wipe(match: (s: Stamp) => boolean): number {
    const hit = (s: Stamp): boolean => familyOf(s.k) === 'mark' && match(s);
    if (this.onMelt) for (const s of this.stamps) if (hit(s)) this.onMelt(s);
    return this.remove(hit);
  }

  /** Move the clock; what has ended goes. `bodies`: who stands here now (the ice under them stays). */
  step(t: number, bodies: Iterable<Body> = []): void {
    this.t = t;
    this.held.clear();
    for (const b of bodies) for (const s of this.cells.get(cellAt(b.x, b.z)) ?? []) {
      if (s.k === 'floe' && floeDist(s, b.x, b.z) <= s.r) { this.held.add(s.id); s.until = Math.max(s.until, t + 1); }
      // a stepping stone (its foot under water) stays all the way up: `until` moves so that the mending has not begun
      else if (s.y < STEPPING_Y && familyOf(s.k) === 'stone' && inStone(s, b.x, b.z)) { this.held.add(s.id); s.until = Math.max(s.until, (t + 0.5 - MEND_SHARE * s.t0) / (1 - MEND_SHARE)); }
    }
    if (this.stamps.some((s) => t >= s.until)) this.remove((s) => t >= s.until);
  }

  private index(): void {
    this.rev++;
    this.cells.clear();
    for (const s of this.stamps) {
      const R = reachOf(s) + BODY_PAD_M;   // a body's half is asked about too (over's `pad`)
      for (let j = Math.floor((s.z - R) / CELL_M); j <= Math.floor((s.z + R) / CELL_M); j++) for (let i = Math.floor((s.x - R) / CELL_M); i <= Math.floor((s.x + R) / CELL_M); i++) {
        const k = cellKey(i, j), c = this.cells.get(k);
        if (c) c.push(s); else this.cells.set(k, [s]);
      }
    }
  }

  /** The land at (x, z), given the place's own height there. */
  land(x: number, z: number, base: number): number {
    const c = this.cells.get(cellAt(x, z));
    if (!c) return base;
    let bowl = 0, rim = 0;
    for (const s of c) {
      if (s.k !== 'crater') continue;
      const d = Math.hypot(x - s.x, z - s.z) / s.r;
      if (d >= RIM_OUT) continue;
      const h = s.h * amountOf(s, this.t);
      if (d < 1) bowl = Math.max(bowl, h * 0.5 * (1 + Math.cos(Math.PI * d)));
      else { const q = Math.sin((Math.PI * (d - 1)) / (RIM_OUT - 1)); rim = Math.max(rim, h * RIM_UP * q * q); }
    }
    if (bowl === 0 && rim === 0) return base;
    // the rim fades out where another bowl begins, so there is no lip between two craters
    return Math.max(base + rim * (1 - clamp01(bowl / 0.1)) - bowl, Math.min(base, BOWL_FLOOR_Y));
  }

  /** What you stand on at (x, z), given the land there: raised stone (grown by `pad`: a body stops that far from its face), ice, or the land. */
  over(x: number, z: number, y: number, pad = 0): number {
    const c = this.cells.get(cellAt(x, z));
    if (!c) return y;
    let best = y;
    for (const s of c) {
      const f = familyOf(s.k);
      if (f === 'stone') { if (inStone(s, x, z, pad)) best = Math.max(best, stoneTop(s, x, z, amountOf(s, this.t))); }
      else if (f === 'ice' && this.t < s.until) {
        const d = floeDist(s, x, z);
        // it rises too: a body knee-deep on the last path's edge is lifted, not shut in by a sill it cannot step up
        if (d <= s.r) best = Math.max(best, ICE_Y - ICE_EDGE_DROP * Math.max(1 - amountOf(s, this.t), clamp01((d - (s.r - ICE_EDGE_M)) / ICE_EDGE_M)));
      }
    }
    return best;
  }

  /** Is the point inside raised stone? */
  stoneOver(x: number, y: number, z: number): boolean {
    for (const s of this.cells.get(cellAt(x, z)) ?? []) {
      if (familyOf(s.k) === 'stone' && inStone(s, x, z) && y >= s.y - 1 && y <= stoneTop(s, x, z, amountOf(s, this.t))) return true;
    }
    return false;
  }

  /** Is there raised stone or ice at (x, z), grown by `pad`? (animals keep off it; nothing is drawn under it) */
  raisedAt(x: number, z: number, pad = 0): boolean {
    for (const s of this.cells.get(cellAt(x, z)) ?? []) {
      const f = familyOf(s.k);
      if ((f === 'stone' && inStone(s, x, z, pad)) || (f === 'ice' && floeDist(s, x, z) <= s.r + pad)) return true;
    }
    return false;
  }

  /** No raised stone between a and b: sampled every 0.25 m, only when there is stone at all. */
  clear(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
    if (!this.stamps.some((s) => familyOf(s.k) === 'stone')) return true;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
    for (let i = 0; i <= n; i++) { const q = i / n; if (this.stoneOver(a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q, a.z + (b.z - a.z) * q)) return false; }
    return true;
  }
}
