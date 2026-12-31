/**
 * lib/mirror-loop/brainLayout3d.ts — quality pass 30 (wave 8), item #62: WHERE EACH POINT OF THE ATHLETE BRAIN SITS IN 3D. Pure.
 * Behind mirrorLoop.athleteBrain (off by default), read only by the 3D view (components/mirror-loop/athlete-brain-3d.tsx).
 *
 * A small force layout, computed in plain code so it can be tested without a screen:
 *   - every point starts on a sphere (an even spiral), in the order of its id, nudged by a SEEDED random number;
 *   - points push each other apart, a link pulls its two ends towards one length, everything leans gently to the middle;
 *   - then a hard pass: no two points end closer than BRAIN3D_MIN_DISTANCE, whatever the forces did.
 *
 * THE SAME RECORDS GIVE THE SAME MAP, every run and in any input order: the points are sorted by id first, the random numbers
 * come from a seed made of the ids, and nothing reads a clock or Math.random. It reads the graph the list already shows
 * (lib/mirror-loop/athleteBrain.ts BrainGraph) and nothing else.
 *
 * Pure: no DOM, no Babylon, no network, no storage.
 */
import type { BrainGraph, BrainKind } from './athleteBrain';

/** assumption: (new) no two points sit closer than this (scene units, centre to centre). */
export const BRAIN3D_MIN_DISTANCE = 1;
/** assumption: (new) a point's drawn radius. Under half the minimum distance, so two spheres never touch. */
export const BRAIN3D_NODE_RADIUS = 0.3;
/** assumption: (new) the length a link pulls its two ends towards. */
export const BRAIN3D_LINK_LENGTH = 1.8;
/** assumption: (new) the most passes of the forces (fewer for a very large graph, so a phone never stalls on it). */
export const BRAIN3D_ITERATIONS = 120;
/** assumption: (new) the pair checks one layout may spend on the forces (points squared times passes). */
export const BRAIN3D_WORK_BUDGET = 4_000_000;
/** The seed every layout starts from, mixed with the ids. Changing it moves every map. */
export const BRAIN3D_SEED = 0x46454c;
/** assumption: (new) how close to a point (in CSS pixels on the canvas) a tap still opens it: half of a 44 px touch target. */
export const BRAIN3D_TAP_PX = 22;

export interface Brain3dNode { id: string; kind: BrainKind; x: number; y: number; z: number }
export interface Brain3dLayout {
  nodes: Brain3dNode[];
  /** Links whose two ends are both in `nodes`, as indexes into it. */
  links: { a: number; b: number }[];
  /** The distance from the middle to the outside of the farthest point's sphere: what a camera has to fit. */
  radius: number;
}

function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
/** mulberry32: a small seeded generator, the same numbers for the same seed everywhere. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round4 = (v: number): number => Math.round(v * 10000) / 10000;

/** The smallest centre-to-centre distance in a layout (Infinity for fewer than two points). */
export function minPairDistance(nodes: readonly { x: number; y: number; z: number }[]): number {
  let min = Infinity;
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y, nodes[i].z - nodes[j].z);
    if (d < min) min = d;
  }
  return min;
}

export function layoutBrain3d(graph: BrainGraph, seed: number = BRAIN3D_SEED): Brain3dLayout {
  const pts = [...graph.points].sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
  const n = pts.length;
  if (!n) return { nodes: [], links: [], radius: 0 };
  const index = new Map(pts.map((p, i) => [p.id, i]));
  const links = graph.links
    .map((l) => ({ a: index.get(l.a), b: index.get(l.b) }))
    .filter((l): l is { a: number; b: number } => l.a !== undefined && l.b !== undefined && l.a !== l.b)
    .map((l) => (l.a < l.b ? l : { a: l.b, b: l.a }))
    .sort((p, q) => p.a - q.a || p.b - q.b);
  const rand = seeded((seed ^ fnv1a(pts.map((p) => p.id).join('\u0000'))) >>> 0);
  const target = BRAIN3D_MIN_DISTANCE * 1.01;      // a hair over, so rounding to 4 places never dips under the minimum
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n);
  // the start: an even spiral on a sphere big enough to hold n points, each nudged by the seeded generator
  const r0 = n === 1 ? 0 : Math.max(BRAIN3D_LINK_LENGTH / 2, target * Math.cbrt(n) * 0.8);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const h = n === 1 ? 0 : 1 - (2 * (i + 0.5)) / n, ring = Math.sqrt(Math.max(0, 1 - h * h)), turn = golden * i;
    x[i] = r0 * ring * Math.cos(turn) + (rand() - 0.5) * 0.1;
    y[i] = r0 * h + (rand() - 0.5) * 0.1;
    z[i] = r0 * ring * Math.sin(turn) + (rand() - 0.5) * 0.1;
  }
  if (n === 1) { x[0] = 0; y[0] = 0; z[0] = 0; }
  const passes = Math.max(10, Math.min(BRAIN3D_ITERATIONS, Math.floor(BRAIN3D_WORK_BUDGET / (n * n))));
  const fx = new Float64Array(n), fy = new Float64Array(n), fz = new Float64Array(n);
  const push = target * target;
  for (let pass = 0; pass < passes && n > 1; pass++) {
    fx.fill(0); fy.fill(0); fz.fill(0);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = x[i] - x[j], dy = y[i] - y[j], dz = z[i] - z[j];
      const d2 = Math.max(1e-6, dx * dx + dy * dy + dz * dz), d = Math.sqrt(d2), f = push / d2 / d;
      fx[i] += dx * f; fy[i] += dy * f; fz[i] += dz * f;
      fx[j] -= dx * f; fy[j] -= dy * f; fz[j] -= dz * f;
    }
    for (const l of links) {
      const dx = x[l.b] - x[l.a], dy = y[l.b] - y[l.a], dz = z[l.b] - z[l.a];
      const d = Math.max(1e-3, Math.sqrt(dx * dx + dy * dy + dz * dz)), f = (0.5 * (d - BRAIN3D_LINK_LENGTH)) / d;
      fx[l.a] += dx * f; fy[l.a] += dy * f; fz[l.a] += dz * f;
      fx[l.b] -= dx * f; fy[l.b] -= dy * f; fz[l.b] -= dz * f;
    }
    const cap = 0.4 * (1 - pass / passes) + 0.01;     // cools: big steps first, small ones last
    for (let i = 0; i < n; i++) {
      const gx = fx[i] - 0.05 * x[i], gy = fy[i] - 0.05 * y[i], gz = fz[i] - 0.05 * z[i];
      const g = Math.sqrt(gx * gx + gy * gy + gz * gz), k = g > cap ? cap / g : 1;
      x[i] += gx * k; y[i] += gy * k; z[i] += gz * k;
    }
  }
  // the hard pass: push any pair that is too close straight apart
  for (let pass = 0; pass < 60 && n > 1; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let dx = x[i] - x[j], dy = y[i] - y[j], dz = z[i] - z[j];
      let d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= target) continue;
      if (d < 1e-6) { dx = 1; dy = (i % 3) - 1; dz = (j % 3) - 1; d = Math.sqrt(dx * dx + dy * dy + dz * dz); }
      const half = (target - Math.min(d, target)) / 2 / d;
      x[i] += dx * half; y[i] += dy * half; z[i] += dz * half;
      x[j] -= dx * half; y[j] -= dy * half; z[j] -= dz * half;
      moved = true;
    }
    if (!moved) break;
  }
  // centre it, then the guarantee: if any pair is still too close, the whole map grows until none is
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i]; cz += z[i]; }
  cx /= n; cy /= n; cz /= n;
  let nodes = pts.map((p, i) => ({ id: p.id, kind: p.kind, x: x[i] - cx, y: y[i] - cy, z: z[i] - cz }));
  const closest = minPairDistance(nodes);
  const grow = closest < target && closest > 0 ? target / closest : 1;
  nodes = nodes.map((p) => ({ id: p.id, kind: p.kind, x: round4(p.x * grow), y: round4(p.y * grow), z: round4(p.z * grow) }));
  const radius = round4(nodes.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.y, p.z)), 0) + BRAIN3D_NODE_RADIUS);
  return { nodes, links, radius };
}

/** How far back a camera with vertical field of view `fovRad` sits to fit the whole map in a square canvas, with a margin. */
export function cameraDistanceFor(radius: number, fovRad: number): number {
  const r = Math.max(BRAIN3D_NODE_RADIUS * 2, radius);
  return round4((r / Math.sin(Math.max(0.1, fovRad) / 2)) * 1.1);
}

/** A point as it lands on the canvas: `x`, `y` in CSS pixels from the canvas's top left, `depth` smaller = nearer the viewer. */
export interface ScreenPoint { id: string; x: number; y: number; depth: number }

/**
 * The point a tap opens: the nearest one within `tolerancePx` of the tap; of two about as near (within 2 px), the one in front.
 * Null when the tap is not near any point (so a drag's release in empty space opens nothing).
 */
export function nearestPoint(points: readonly ScreenPoint[], tapX: number, tapY: number, tolerancePx: number = BRAIN3D_TAP_PX): string | null {
  let best: { id: string; d: number; depth: number } | null = null;
  for (const p of points) {
    if (![p.x, p.y, p.depth].every(Number.isFinite)) continue;
    const d = Math.hypot(p.x - tapX, p.y - tapY);
    if (d > tolerancePx) continue;
    if (!best || d < best.d - 2 || (Math.abs(d - best.d) <= 2 && p.depth < best.depth)) best = { id: p.id, d, depth: p.depth };
  }
  return best ? best.id : null;
}
