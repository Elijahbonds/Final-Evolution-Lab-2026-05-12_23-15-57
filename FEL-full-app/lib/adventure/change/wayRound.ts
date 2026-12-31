/**
 * ROUND A RAISED STONE (lane/world-change; docs/WORLD-CHANGE-PLAN.md §8b). A foe walks straight at you and stops dead at a wall, so a raised
 * stone would hold it for as long as it stands. This finds the short way round: over the corners of the stones that are up (four at
 * most, so eighteen points), by the nearest point first. A body is stopped BODY_PAD_M from a stone's face, so the corners stand off by a little more.
 *
 * Pure. Every number is a first cut [TUNE].
 */
import { BODY_PAD_M, amountOf, familyOf, inStone, type ChangeField, type Stamp } from './state';

export const WAY = {
  /** How far outside a stone's corner a body walks (m). */
  cornerM: BODY_PAD_M + 0.35,
  /** Stone lower than this is walked over (m). */
  lowM: 0.4,
  /** No way round, and pressed this near a stone for this long: the stone cracks. */
  pressM: 1.6, pressSec: 2,
} as const;

interface P { x: number; z: number }
const halves = (s: Stamp): [along: number, across: number] => (s.k === 'wall' ? [s.r, s.len / 2] : s.k === 'ramp' ? [s.len / 2, s.r] : [s.r, s.r]);

/** The stones that stand in a body's way now. */
export function stonesUp(field: ChangeField): Stamp[] {
  return field.list.filter((s) => familyOf(s.k) === 'stone' && s.h * amountOf(s, field.t) > WAY.lowM);
}

/** Does the line a-b run into this stone (grown by `pad`)? */
export function lineHits(s: Stamp, a: P, b: P, pad = 0): boolean {
  const [hu, hv] = halves(s), n = Math.sin(s.yaw), c = Math.cos(s.yaw);
  const u0 = (a.x - s.x) * n + (a.z - s.z) * c, v0 = (a.x - s.x) * c - (a.z - s.z) * n;
  const du = (b.x - a.x) * n + (b.z - a.z) * c, dv = (b.x - a.x) * c - (b.z - a.z) * n;
  let t0 = 0, t1 = 1;
  for (const [p, d, h] of [[u0, du, hu + pad], [v0, dv, hv + pad]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) return false; continue; }
    const q = (-h - p) / d, r = (h - p) / d;
    t0 = Math.max(t0, Math.min(q, r)); t1 = Math.min(t1, Math.max(q, r));
    if (t0 > t1) return false;
  }
  return true;
}

/** Raised stone between two bodies. One that either of them stands on is not between them. */
export function walledBy(field: ChangeField, a: P, b: P): boolean {
  for (const s of field.list) if (familyOf(s.k) === 'stone' && s.h * amountOf(s, field.t) > 1 && !inStone(s, a.x, a.z) && !inStone(s, b.x, b.z) && lineHits(s, a, b)) return true;
  return false;
}

/**
 * Where to walk now to get from `from` to `to`: `to` itself when the line is free, the next corner when stone is in the way, or null
 * when there is no way at all. `stand`: may a body stand there (ground, not a void, not another wall)?
 */
export function wayRound(up: readonly Stamp[], from: P, to: P, stand: (x: number, z: number) => boolean): P | null {
  // a stone one of them is on does not stop that one: it walks off it, or up to its foot
  const solid = up.filter((s) => !inStone(s, from.x, from.z, BODY_PAD_M) && !inStone(s, to.x, to.z, BODY_PAD_M));
  const free = (a: P, b: P): boolean => !solid.some((s) => lineHits(s, a, b, BODY_PAD_M + 0.03));
  if (free(from, to)) return to;
  const pts: P[] = [from, to];
  for (const s of solid) {
    const [hu, hv] = halves(s), n = Math.sin(s.yaw), c = Math.cos(s.yaw);
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const u = i * (hu + WAY.cornerM), v = j * (hv + WAY.cornerM), p = { x: s.x + u * n + v * c, z: s.z + u * c - v * n };
      if (stand(p.x, p.z) && !solid.some((o) => inStone(o, p.x, p.z, BODY_PAD_M + 0.05))) pts.push(p);
    }
  }
  const N = pts.length, best = new Array<number>(N).fill(Infinity), via = new Array<number>(N).fill(-1), done = new Array<boolean>(N).fill(false);
  best[0] = 0;
  for (;;) {
    let i = -1;
    for (let k = 0; k < N; k++) if (!done[k] && best[k] < Infinity && (i < 0 || best[k] < best[i])) i = k;
    if (i < 0) return null;
    if (i === 1) break;
    done[i] = true;
    for (let k = 1; k < N; k++) {
      if (done[k]) continue;
      const d = best[i] + Math.hypot(pts[k].x - pts[i].x, pts[k].z - pts[i].z);
      if (d < best[k] - 1e-9 && free(pts[i], pts[k])) { best[k] = d; via[k] = i; }
    }
  }
  let k = 1;
  while (via[k] !== 0) k = via[k];
  // already on that corner: on to the one after it
  if (k !== 1 && Math.hypot(pts[k].x - from.x, pts[k].z - from.z) < 0.12) { let q = 1; while (via[q] !== k) q = via[q]; return pts[q]; }
  return pts[k];
}

export interface StoneBox { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
/** The raised walls and pillars as upright boxes, for the camera. A wall at an angle is a row of small ones, not one big one. */
export function stoneBoxes(field: ChangeField): StoneBox[] {
  const out: StoneBox[] = [];
  for (const s of field.list) {
    if (s.k !== 'wall' && s.k !== 'pillar') continue;
    const n = s.k === 'wall' ? Math.ceil(s.len) : 1, w = s.k === 'wall' ? 0.55 : s.r;
    for (let k = 0; k < n; k++) { const q = n > 1 ? ((k + 0.5) / n - 0.5) * s.len : 0, x = s.x + Math.cos(s.yaw) * q, z = s.z - Math.sin(s.yaw) * q; out.push({ minX: x - w, maxX: x + w, minY: s.y, maxY: s.y + s.h, minZ: z - w, maxZ: z + w }); }
  }
  return out;
}
