// lib/babylon/core/headLoop.ts: THE HEADBAND ROUND THE HEAD THAT WEARS IT (lane/story-people; the owner's picture of the story's people, 2026-12-30: a band that floats like a ring).
//
// The band was a stiff ellipse as wide as the widest skin near the brow. A head is no ellipse: the ring stood off the forehead and the temples and ran out into the air beside the hair.
// A real band is stretched, so it takes the shape of what it is pulled over: at each height the hull of the head there, pushed out by the hair under it (a band presses hair flat, so only by
// HAIR_MAX of it), smoothed along its length. Three heights make one short tube of cloth. The maths is pure: points in, rings out; accessories.ts builds the mesh and hangs it on the head.
import { feel } from '../../feel-panel/feel';
import { looksLocked } from './cleanRiggingSwitch';

/** art.bandFit: 1 = the band takes the shape of the head and the hair under it; 0 = the stiff ellipse. Karate Endless, the Physics Arena and the two dunk contests keep the ellipse (the owner's locks). */
export const BAND_FIT = 1;
const CONTESTS: ReadonlySet<string> = new Set(['dunk', 'dunkduel']);
export function bandFitOn(scene: { metadata?: unknown }): boolean {
  let v = BAND_FIT; try { v = feel('art.bandFit', BAND_FIT); } catch { /* the default */ }
  return v >= 0.5 && !looksLocked(scene) && !CONTESTS.has(String((scene.metadata as { felModeId?: unknown } | null)?.felModeId ?? ''));
}

type P2 = { a: number; b: number };
type Flat = { x: number; z: number };

export const LOOP_SECTORS = 36;
/** The band: the middle of it below the crown, its height, its cloth, and the most the hair under it lifts it (m). assumption: by eye. [TUNE] */
export const LOOP_BELOW_CROWN = 0.068, LOOP_HEIGHT = 0.032, LOOP_CLOTH = 0.0045, HAIR_MAX = 0.012;
/** Hair that stands further out than this all round falls over the band: it lies on the head, under it. Half in and half out it would show as torn cloth. assumption: by eye. [TUNE] */
export const HAIR_OVER = 0.013;
/** How far it rises to the back of the head (rad). */
export const LOOP_TILT = 0.12;
/** Skin this near a ring's height belongs to it; the rows of the skull's back are about 3 cm apart. */
const SLAB = 0.017, HEAD_FAR = 0.16;

/** The convex hull of points, counter-clockwise. */
export function hull2(p: readonly P2[]): P2[] {
  const s = [...p].sort((u, v) => u.a - v.a || u.b - v.b); if (s.length < 3) return s;
  const x = (o: P2, u: P2, v: P2): number => (u.a - o.a) * (v.b - o.b) - (u.b - o.b) * (v.a - o.a), half = (l: readonly P2[]): P2[] => { const h: P2[] = []; for (const q of l) { while (h.length > 1 && x(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(s), ...half([...s].reverse())];
}
/** How far the hull's edge is from the origin in the direction `t`; 0 when the origin is outside. */
export function reach(h: readonly P2[], t: number): number {
  const dx = Math.sin(t), dz = Math.cos(t); let far = 0;
  for (let i = 0; i < h.length; i++) { const p = h[i], q = h[(i + 1) % h.length], ex = q.a - p.a, ez = q.b - p.b, d = dx * ez - dz * ex; if (Math.abs(d) < 1e-12) continue; const r = (p.a * ez - p.b * ex) / d, k = (p.a * dz - p.b * dx) / d; if (r > 0 && k >= -1e-6 && k <= 1 + 1e-6) far = Math.max(far, r); }
  return far;
}
export interface HeadLoop { /** the ring's middle in the world */ c: { x: number; y: number; z: number }; /** bottom, middle, top: metres to the band's inside at each sector, 0 = the front, on toward `right` */ rings: number[][] }
/** The loop off the skin and the hair (both world points, y up), in the body's frame. Null when the head cannot be read. */
export function headLoop(skin: ArrayLike<number>, hair: ArrayLike<number> | null, right: Flat, fwd: Flat): HeadLoop | null {
  let crown = -Infinity; for (let i = 1; i < skin.length; i += 3) if (skin[i] > crown) crown = skin[i]; if (!Number.isFinite(crown)) return null;
  const y = crown - LOOP_BELOW_CROWN; let hx = 0, hz = 0, n = 0;
  for (let i = 0; i < skin.length; i += 3) if (skin[i + 1] > crown - 0.12) { hx += skin[i]; hz += skin[i + 2]; n++; } if (n < 12) return null; hx /= n; hz /= n;
  const flat = (P: ArrayLike<number>, i: number): P2 & { up: number } => { const x = P[i] - hx, z = P[i + 2] - hz, b = x * fwd.x + z * fwd.z; return { a: x * right.x + z * right.z, b, up: P[i + 1] - y + b * Math.tan(LOOP_TILT) }; };   // (height measured in the tipped plane)
  const near = (P: ArrayLike<number>, at: number, half: number): P2[] => { const o: P2[] = []; for (let i = 0; i + 2 < P.length; i += 3) { const q = flat(P, i); if (Math.abs(q.up - at) <= half && Math.hypot(q.a, q.b) < HEAD_FAR) o.push(q); } return o; };
  // the middle of the head at the band's height, so that the sectors look out from inside it
  const mid = near(skin, 0, SLAB * 1.5); if (mid.length < 8) return null; const span = (k: 'a' | 'b'): number => { let lo = Infinity, hi = -Infinity; for (const q of mid) { lo = Math.min(lo, q[k]); hi = Math.max(hi, q[k]); } return (lo + hi) / 2; }, ca = span('a'), cb = span('b');
  const rings: number[][] = [], deep: number[][] = [];
  for (const at of [-LOOP_HEIGHT / 2, 0, LOOP_HEIGHT / 2]) {
    const s = near(skin, at, SLAB), h = hull2((s.length < 8 ? mid : s).map((q) => ({ a: q.a - ca, b: q.b - cb }))), r = Array.from({ length: LOOP_SECTORS }, (_, i) => reach(h, (i / LOOP_SECTORS) * Math.PI * 2)); if (r.some((v) => v < 0.03)) return null;
    // how far the hair stands off the skin in each sector: most of it, not its longest strand
    const by: number[][] = r.map(() => []); if (hair) for (const q of near(hair, at, SLAB)) { const a = q.a - ca, b = q.b - cb, k = Math.round((Math.atan2(a, b) / (Math.PI * 2)) * LOOP_SECTORS); by[(k + LOOP_SECTORS) % LOOP_SECTORS].push(Math.hypot(a, b)); }
    rings.push(r); deep.push(by.map((l, i) => (l.length ? Math.max(0, l.sort((u, v) => u - v)[Math.floor(l.length * 0.6)] - r[i]) : 0)));
  }
  const worn = deep.flat().filter((d) => d > 0), over = worn.length > 0 && worn.reduce((n, d) => n + d, 0) / worn.length > HAIR_OVER;
  if (!over) for (let k = 0; k < 3; k++) { let lift = deep[k].map((d) => Math.min(HAIR_MAX, d)); for (let t = 0; t < 2; t++) lift = lift.map((d, i) => d * 0.5 + (lift[(i + 1) % lift.length] + lift[(i + lift.length - 1) % lift.length]) * 0.25); rings[k] = rings[k].map((v, i) => v + lift[i]); }
  // a band has one length: no ring may stand far inside its neighbour, or an edge would show the gap
  for (let i = 0; i < LOOP_SECTORS; i++) { rings[0][i] = Math.max(rings[0][i], rings[1][i] - 0.004); rings[2][i] = Math.max(rings[2][i], rings[1][i] - 0.006); }
  return { c: { x: hx + right.x * ca + fwd.x * cb, y: y - cb * Math.tan(LOOP_TILT), z: hz + right.z * ca + fwd.z * cb }, rings };
}
/** The front of the tube's middle row, as a vertex. */
export const LOOP_MID = 2 * (LOOP_SECTORS + 1);
/** The tube of cloth: world positions, the outside facing out; five rows, the edges rounded in to the skin. `ease` = metres off what is under it. */
export function loopMesh(l: HeadLoop, right: Flat, fwd: Flat, ease = 0.0015): { positions: number[]; indices: number[]; uvs: number[] } {
  const H = LOOP_HEIGHT / 2, T = Math.tan(LOOP_TILT), rows: [number, number][] = [[-H, 0], [-H * 0.86, LOOP_CLOTH * 0.8], [0, LOOP_CLOTH], [H * 0.86, LOOP_CLOTH * 0.8], [H, 0]], positions: number[] = [], indices: number[] = [], uvs: number[] = [], N = LOOP_SECTORS + 1;
  for (const [up, out] of rows) for (let i = 0; i < N; i++) {
    const k = i % LOOP_SECTORS, t = (i / LOOP_SECTORS) * Math.PI * 2, u = Math.max(-1, Math.min(1, up / H)), r = l.rings[1][k] + (u < 0 ? (l.rings[0][k] - l.rings[1][k]) * -u : (l.rings[2][k] - l.rings[1][k]) * u) + ease + out, a = Math.sin(t) * r, b = Math.cos(t) * r;
    positions.push(l.c.x + right.x * a + fwd.x * b, l.c.y + up - b * T, l.c.z + right.z * a + fwd.z * b); uvs.push((i / LOOP_SECTORS) * 14, (up / H + 1) * 0.5);
  }
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < N; i++) { const p = j * N + i, q = p + 1, s = p + N, w = s + 1; indices.push(p, s, q, q, s, w); }
  return { positions, indices, uvs };
}
/** The first and the last column of the tube are one line of cloth, on the forehead: without this the light breaks there. */
export function closeSeam(n: number[]): void {
  const N = LOOP_SECTORS + 1;
  for (let v = 0; v + N * 3 <= n.length; v += N * 3) { const w = v + LOOP_SECTORS * 3, l = Math.hypot(n[v] + n[w], n[v + 1] + n[w + 1], n[v + 2] + n[w + 2]) || 1; for (let k = 0; k < 3; k++) n[v + k] = n[w + k] = (n[v + k] + n[w + k]) / l; }
}
