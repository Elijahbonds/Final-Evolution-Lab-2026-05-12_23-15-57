/**
 * THE SANCTUARY'S LOOK PASS — where everything goes (lane/env-sanctuary, 2026-12-05; docs/PLAN-ART-10PHASE.md "The Sanctuary").
 *
 * Pure: no Babylon, no clock, no Math.random (lib/sanctuary/layout.ts's hash01 only), so every placement is the same on every load and
 * the tests can hold it. The garden's ground, solids and walk rules (layout.ts) are READ here, never changed: nothing placed by this
 * file stands in a body's way. Inside the fence only ground cover goes on open walkable grass (tufts and flowers, knee-high or lower,
 * nothing on a path, the plaza, the court, the sand, the deck or the gate); anything taller stands in the pond (not walkable) or
 * past the fence (out of bounds).
 */

import { CLIMB, COURT, CRYSTALS, FRUIT_TREES, GARDEN_HALF, PLAZA, POND, SAND, SHELTER, hash01 } from '../layout';

export interface P2 { x: number; z: number }
export interface Placed { x: number; z: number; yaw: number; scale: number }

// ── the paths ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A path: its centre line (gently curved through these points) and its width (m). */
export interface PathDef { id: string; pts: readonly P2[]; w: number }

/** Worn garden paths: the gate to the deck, the deck to the plaza, and the plaza out to the pond, the court, the sand and the climb. */
export const PATHS: readonly PathDef[] = [
  { id: 'gate', pts: [{ x: 0, z: -29.6 }, { x: 0.3, z: -28.2 }, { x: 0, z: -27.2 }], w: 2.8 },
  { id: 'south', pts: [{ x: 0, z: -19.8 }, { x: 0.6, z: -15 }, { x: -0.4, z: -10.5 }, { x: 0, z: -6.6 }], w: 2.6 },
  { id: 'pond', pts: [{ x: 4.6, z: 5.2 }, { x: 7.6, z: 7.4 }, { x: 9.4, z: 10.6 }, { x: 11.6, z: 12.2 }], w: 2.2 },
  { id: 'court', pts: [{ x: -4.6, z: 5.2 }, { x: -7.2, z: 7.2 }, { x: -9.2, z: 9.8 }, { x: -10.6, z: 11.2 }], w: 2.2 },
  { id: 'sand', pts: [{ x: -6.8, z: -1.2 }, { x: -9.4, z: -0.8 }, { x: -11.7, z: -1.6 }], w: 2 },
  { id: 'climb', pts: [{ x: 6.8, z: -1.4 }, { x: 11, z: -0.4 }, { x: 15.5, z: -1.8 }, { x: 20.8, z: -1.2 }], w: 2.2 },
];

/** Pure: a Catmull-Rom curve through `pts`, sampled about every `step` m (the ends kept). */
export function smoothLine(pts: readonly P2[], step = 0.6): P2[] {
  if (pts.length < 2) return pts.map((p) => ({ ...p }));
  const out: P2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: cr(p0.x, p1.x, p2.x, p3.x), z: cr(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  out.push({ ...pts[pts.length - 1] });
  return out;
}

/** Pure: the distance from (x, z) to a polyline. */
export function distToLine(line: readonly P2[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz;
    const t = L > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L)) : 0;
    best = Math.min(best, Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)));
  }
  return best;
}

const LINES = PATHS.map((p) => ({ line: smoothLine(p.pts), half: p.w / 2 }));

/** Is (x, z) on a path (with `pad` m to spare)? */
export function onPath(x: number, z: number, pad = 0): boolean {
  return LINES.some((l) => distToLine(l.line, x, z) <= l.half + pad);
}

/**
 * Pure: a path's ribbon as a flat strip at height `y`: two vertices per sample (left, right), a UV that tiles every `tileM` m along it
 * and across it (u, v), and the 0–1 across coordinate (for the soft edges). The edges wander a little (fixed by hash01) so the path
 * reads worn, not ruled.
 */
export function pathRibbon(def: PathDef, y: number, tileM: number, seed: number): { positions: number[]; uvs: number[]; across: number[]; indices: number[] } {
  const line = smoothLine(def.pts, 0.5);
  const positions: number[] = [], uvs: number[] = [], across: number[] = [], indices: number[] = [];
  let along = 0;
  for (let i = 0; i < line.length; i++) {
    const p = line[i], q = line[Math.min(line.length - 1, i + 1)], o = line[Math.max(0, i - 1)];
    const tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1;
    const nx = -tz / tl, nz = tx / tl;
    if (i > 0) along += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z);
    for (const side of [-1, 1]) {
      const wob = 1 + (hash01(i, side + 2, seed) - 0.5) * 0.24;
      const h = (def.w / 2) * wob;
      const x = p.x + nx * h * side, z = p.z + nz * h * side;
      positions.push(x, y, z);
      uvs.push(x / tileM, z / tileM);   // world-space tiling: paths meet without a seam
      across.push(side < 0 ? 0 : 1);
    }
    if (i > 0) { const a = (i - 1) * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  void along;
  return { positions, uvs, across, indices };
}

// ── what is busy (ground cover never goes there) ────────────────────────────────────────────────────────────────────────────────────

/** The deck under the rest shelter (drawn 3 cm high; the walk rules treat it as grass, as before). */
export const DECK = { minX: SHELTER.minX + 0.1, maxX: SHELTER.maxX - 0.1, minZ: SHELTER.minZ + 0.1, maxZ: SHELTER.maxZ - 0.1 } as const;

/** Is (x, z) somewhere ground cover must not go: a path, the plaza, the pond's edge, the sand, the court, the climb wall, the deck,
 *  the gate, a tree's trunk, a crystal? */
export function busy(x: number, z: number): boolean {
  if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 0.6) return true;
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.7) return true;
  if (Math.hypot(x - SAND.x, z - SAND.z) < SAND.r + 0.5) return true;
  if (x > COURT.minX - 0.6 && x < COURT.maxX + 0.6 && z > COURT.minZ - 0.6 && z < COURT.maxZ + 0.6) return true;
  if (x > CLIMB.minX - 1 && z > CLIMB.minZ - 1 && z < CLIMB.maxZ + 1) return true;
  if (x > DECK.minX - 0.6 && x < DECK.maxX + 0.6 && z > DECK.minZ - 0.6 && z < DECK.maxZ + 0.6) return true;
  if (Math.abs(x) < 3.5 && z < -26) return true;
  for (const t of FRUIT_TREES) if (Math.hypot(x - t.x, z - t.z) < 1.2) return true;
  for (const c of CRYSTALS) if (Math.hypot(x - c.x, z - c.z) < 1.1) return true;
  return onPath(x, z, 0.25);
}

/** The ground cover's open band inside the fence (the bushes stand at GARDEN_HALF − 2.2). */
const COVER_HALF = GARDEN_HALF - 3.2;

/** Pure: `n` spots on open grass inside the fence (fixed by `seed`), none busy, each with a yaw and a scale in [s0, s1]. */
export function coverSpots(n: number, seed: number, s0: number, s1: number, tries = n * 6): Placed[] {
  const out: Placed[] = [];
  for (let k = 0; k < tries && out.length < n; k++) {
    const x = (hash01(k, seed, 31) * 2 - 1) * COVER_HALF, z = (hash01(k, seed, 32) * 2 - 1) * COVER_HALF;
    if (busy(x, z)) continue;
    out.push({ x, z, yaw: hash01(k, seed, 33) * Math.PI * 2, scale: s0 + hash01(k, seed, 34) * (s1 - s0) });
  }
  return out;
}

/** Pure: flower beds — small clusters along the paths' edges and round the plaza, where a gardener would plant them. */
export function flowerSpots(n: number, seed: number): Placed[] {
  const out: Placed[] = [];
  const anchors: P2[] = [];
  for (const l of LINES) for (let i = 2; i < l.line.length - 2; i += 3) anchors.push(l.line[i]);
  for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2; anchors.push({ x: PLAZA.x + Math.cos(t) * (PLAZA.r + 1.4), z: PLAZA.z + Math.sin(t) * (PLAZA.r + 1.4) }); }
  for (let k = 0; k < n * 8 && out.length < n; k++) {
    const A = anchors[Math.floor(hash01(k, seed, 41) * anchors.length)];
    const r = 1.2 + hash01(k, seed, 42) * 2.2, t = hash01(k, seed, 43) * Math.PI * 2;
    const x = A.x + Math.cos(t) * r, z = A.z + Math.sin(t) * r;
    if (Math.abs(x) > COVER_HALF || Math.abs(z) > COVER_HALF || busy(x, z)) continue;
    out.push({ x, z, yaw: hash01(k, seed, 44) * Math.PI * 2, scale: 0.8 + hash01(k, seed, 45) * 0.5 });
  }
  return out;
}

/** Pure: reeds in the pond's shallows (inside the water: never walkable), on the north and east, away from the pond path. */
export function reedSpots(n: number, seed: number): Placed[] {
  const out: Placed[] = [];
  for (let k = 0; k < n * 6 && out.length < n; k++) {
    const a = -0.35 + hash01(k, seed, 51) * 2.4;   // north-west round through north and east (radians from +x toward +z)
    const r = POND.r - 0.45 - hash01(k, seed, 52) * 0.9;
    out.push({ x: POND.x + Math.cos(a) * r, z: POND.z + Math.sin(a) * r, yaw: hash01(k, seed, 53) * Math.PI * 2, scale: 0.75 + hash01(k, seed, 54) * 0.55 });
  }
  return out;
}

/** Pure: stones round the pond, set into the water's edge (inside the pond circle: they never stop a body). */
export function pondStones(n: number, seed: number): Placed[] {
  const out: Placed[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + (hash01(k, seed, 61) - 0.5) * 0.18;
    const r = POND.r - 0.25 - hash01(k, seed, 62) * 0.3;
    out.push({ x: POND.x + Math.cos(a) * r, z: POND.z + Math.sin(a) * r, yaw: hash01(k, seed, 63) * Math.PI * 2, scale: 0.55 + hash01(k, seed, 64) * 0.5 });
  }
  return out;
}

/** The spring: a heap of stones in the pond's far (north-east) shallows, the water spilling down its face toward the garden. */
export const SPRING = { x: POND.x + Math.cos(Math.PI / 4) * (POND.r - 1.3), z: POND.z + Math.sin(Math.PI / 4) * (POND.r - 1.3), r: 1.15, h: 1.5 } as const;

// ── past the fence ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Inside this box (|x| and |z|) the ground is the garden's flat lawn at y 0, exactly where the walk rules put it. */
export const FLAT_HALF = GARDEN_HALF + 5;

/** Pure: the land's height at (x, z): flat (0) inside FLAT_HALF, then soft hills rising into a far ring of higher ground. */
export function hillY(x: number, z: number): number {
  const d = Math.max(Math.abs(x), Math.abs(z)) - FLAT_HALF;
  if (d <= 0) return 0;
  const k = Math.min(1, d / 38);
  const ease = k * k * (3 - 2 * k);
  const n = 0.55 + 0.45 * (Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.038 - 0.7) * 0.6 + Math.sin((x + z) * 0.021) * 0.4);
  const far = Math.min(1, Math.max(0, Math.hypot(x, z) - 150) / 90);   // a low far ridge: the sky stays open above it
  return ease * (4 + 13 * n) + far * far * 12;
}

/** The old tree: the garden's landmark, past the north fence, seen from the gate over the plaza. */
export const HEART_TREE = { x: 3, z: 45, trunkR: 1.3, trunkH: 7.5, crownR: 9 } as const;

/** Pure: trees on the hills past the fence, in a ring (`r0`–`r1` m), denser near; none in front of the old tree. */
export function farTrees(n: number, seed: number, r0 = 37, r1 = 120): Placed[] {
  const out: Placed[] = [];
  for (let k = 0; k < n * 5 && out.length < n; k++) {
    const a = hash01(k, seed, 71) * Math.PI * 2;
    const u = hash01(k, seed, 72);
    const r = r0 + (r1 - r0) * u * u;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.max(Math.abs(x), Math.abs(z)) < GARDEN_HALF + 4) continue;
    if (Math.hypot(x - HEART_TREE.x, z - HEART_TREE.z) < HEART_TREE.crownR + 3) continue;
    if (Math.abs(x) < 7 && z < 0) continue;   // the view back out of the gate stays open
    out.push({ x, z, yaw: hash01(k, seed, 73) * Math.PI * 2, scale: 2.6 + hash01(k, seed, 74) * 2.4 });
  }
  return out;
}

// ── life ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The breeze: its direction (unit, x–z), and how a point's sway is phased by where it stands. The shader (shaders.ts) runs the same
 *  sum; this copy is what the tests hold. */
export const WIND = { x: 0.8, z: 0.6, freq: 1.3 } as const;

/** Pure: the sway (−1..1-ish) at time t of a point at (x, z) — two waves and a slow gust. */
export function swayAt(t: number, x: number, z: number): number {
  const ph = x * 0.37 + z * 0.23;
  const w = Math.sin(t * WIND.freq + ph) * 0.7 + Math.sin(t * WIND.freq * 2.31 + ph * 1.7) * 0.3;
  const g = 0.75 + 0.25 * Math.sin(t * 0.31 + x * 0.05);
  return w * g;
}

/** Pure: butterfly `i`'s position at time t: a lazy loop over flowers (round its home spot), 0.5–2.0 m up, wings beating. */
export function butterflyAt(i: number, t: number, home: P2): { x: number; y: number; z: number; yaw: number; flap: number } {
  const s = 0.35 + hash01(i, 3, 81) * 0.25, r = 1.6 + hash01(i, 4, 81) * 2.4, ph = hash01(i, 5, 81) * 6.28;
  const a = t * s + ph;
  const x = home.x + Math.cos(a) * r + Math.sin(a * 2.3) * 0.6;
  const z = home.z + Math.sin(a * 0.9) * r * 0.8 + Math.cos(a * 1.7) * 0.5;
  const y = 0.9 + Math.sin(a * 3.1) * 0.35 + Math.sin(t * 1.3 + ph) * 0.25;
  const dx = -Math.sin(a) * r * s + Math.cos(a * 2.3) * 0.6 * 2.3 * s, dz = Math.cos(a * 0.9) * r * 0.8 * 0.9 * s - Math.sin(a * 1.7) * 0.5 * 1.7 * s;
  return { x, y, z, yaw: Math.atan2(dx, dz), flap: Math.abs(Math.sin(t * (13 + hash01(i, 6, 81) * 5) + ph)) };
}

/** Pure: a drifting mote's position (light specks in the shafts, fireflies by the pond in the shade): it rises and wanders, and
 *  loops every `period` s. */
export function moteAt(i: number, t: number, box: { x: number; z: number; r: number; y0: number; y1: number }, period = 14): { x: number; y: number; z: number; a: number } {
  const ph = hash01(i, 1, 91) * period, u = ((t + ph) % period) / period;
  const a0 = hash01(i, 2, 91) * 6.28, r = Math.sqrt(hash01(i, 3, 91)) * box.r;
  const x = box.x + Math.cos(a0) * r + Math.sin(t * 0.4 + ph) * 0.5;
  const z = box.z + Math.sin(a0) * r + Math.cos(t * 0.33 + ph) * 0.5;
  const y = box.y0 + (box.y1 - box.y0) * u;
  return { x, y, z, a: Math.sin(Math.PI * u) };
}
