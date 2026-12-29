/**
 * HOMES AND BUILDINGS: the camera while you sit or lie (lane/homes-cities; review of sheet 6: the card lay over the face and heads were cut
 * off). It begins in front of you, LOOK turns it round you, and it stands as near as it can with all of you, head and feet, in
 * the part of the picture no button or card covers. Pure.
 */
export type P3 = readonly [number, number, number];
/** The free part of the picture (0..1 from the left and the top): under the page's own buttons, over the card. [TUNE] */
export const FREE = { tall: { x0: 0.08, x1: 0.92, y0: 0.1, y1: 0.63 }, wide: { x0: 0.24, x1: 0.76, y0: 0.17, y1: 0.8 } } as const;
/** Where it starts from (rad off the way you face), how steep, how near at least (m), how fast it comes and goes (s), how fast LOOK turns it (rad/s). [TUNE] */
export const SEAT_CAM = { sit: { off: 0.6, pitch: 0.2 }, lie: { tall: { off: 0.12, pitch: 0.95 }, wide: { off: 1.25, pitch: 0.6 } }, near: 1.7, far: 7, ease: 0.5, look: 1.9 } as const;

/** Head, feet and sides of whoever is on a seat, in the city. `yaw`: the way the seat faces; y: the cushion's top. */
export function seatedPoints(s: { x: number; y: number; z: number; yaw: number; pose: 'sit' | 'lie' }): P3[] {
  const c = Math.cos(s.yaw), q = Math.sin(s.yaw), at = (r: number, u: number, f: number): P3 => [s.x + r * c + f * q, s.y + u, s.z - r * q + f * c];
  return s.pose === 'sit' ? [at(0, 0.95, -0.05), at(0, 0.6, 0.12), at(-0.32, 0.2, 0), at(0.32, 0.2, 0), at(-0.2, -0.5, 0.62), at(0.2, -0.5, 0.62), at(0, -0.5, 0.3)]
    : [at(-0.15, 0.1, -0.95), at(0.15, 0.3, -0.95), at(-0.35, 0, 0), at(0.35, 0.3, 0), at(-0.25, 0, 1.12), at(0.25, 0.4, 1.12)];
}
export interface SeatShot { pos: P3; look: P3 }
/** A direction (yaw: the way the camera looks; pitch: down) into a place: every point inside the free part, as near as that allows. */
export function frameAll(pts: readonly P3[], yaw: number, pitch: number, fov: number, aspect: number, free: { x0: number; x1: number; y0: number; y1: number } = aspect < 1 ? FREE.tall : FREE.wide): SeatShot {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), F: P3 = [sy * cp, -sp, cy * cp], R: P3 = [cy, 0, -sy], U: P3 = [sy * sp, cp, cy * sp], T = Math.tan(fov / 2), dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const L = pts.map((p) => [dot(p, R), dot(p, U), dot(p, F)] as const), mid = (k: 0 | 1 | 2): number => (Math.min(...L.map((q) => q[k])) + Math.max(...L.map((q) => q[k]))) / 2, W = [free.x0, free.x1].map((v) => (v * 2 - 1) * T * aspect), H = [free.y1, free.y0].map((v) => (1 - v * 2) * T);
  const m2 = mid(2); let D: number = SEAT_CAM.near, ox = 0, oy = 0;
  for (; D <= SEAT_CAM.far; D += 0.05) {
    // the camera's own right and up offsets that keep every point inside: an interval each; the first distance where both exist
    let a0 = -Infinity, a1 = Infinity, b0 = -Infinity, b1 = Infinity;
    for (const [x, y, z] of L) { const d = z - m2 + D; if (d < 0.3) { a0 = Infinity; break; } a0 = Math.max(a0, x - W[1] * d); a1 = Math.min(a1, x - W[0] * d); b0 = Math.max(b0, y - H[1] * d); b1 = Math.min(b1, y - H[0] * d); }
    if (a0 <= a1 && b0 <= b1) { ox = (a0 + a1) / 2; oy = (b0 + b1) / 2; break; }
    ox = mid(0); oy = mid(1);
  }
  D = Math.min(D, SEAT_CAM.far); const f = m2 - D, pos: P3 = [R[0] * ox + U[0] * oy + F[0] * f, R[1] * ox + U[1] * oy + F[1] * f, R[2] * ox + U[2] * oy + F[2] * f];
  return { pos, look: [pos[0] + F[0] * D, pos[1] + F[1] * D, pos[2] + F[2] * D] };
}
/** Where a point is in a shot's picture, 0..1 from the left and the top (the test's eye, and the film's). */
export function onPicture(s: SeatShot, p: P3, fov: number, aspect: number): [number, number] {
  const f = [s.look[0] - s.pos[0], s.look[1] - s.pos[1], s.look[2] - s.pos[2]], l = Math.hypot(...f), F = f.map((v) => v / l), h = Math.hypot(F[0], F[2]), R = [F[2] / h, 0, -F[0] / h], U = [-F[1] * (F[0] / h), h, -F[1] * (F[2] / h)], d = [p[0] - s.pos[0], p[1] - s.pos[1], p[2] - s.pos[2]], dot = (a: number[], b: number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], z = dot(d, F), T = Math.tan(fov / 2);
  return [(dot(d, R) / z / T / aspect + 1) / 2, (1 - dot(d, U) / z / T) / 2];
}
/** The direction to begin with: in front of you, off to the side; of a few, the one with the least in the way (`hides`: how much of you a
 *  wall or a table covers from there). Yaw is the way the camera looks. */
export function seatView(pose: 'sit' | 'lie', yaw: number, tall: boolean, hides: (yaw: number, pitch: number) => number): { yaw: number; pitch: number } {
  const v = pose === 'sit' ? SEAT_CAM.sit : tall ? SEAT_CAM.lie.tall : SEAT_CAM.lie.wide; let best: { yaw: number; pitch: number } = { yaw: yaw + Math.PI + v.off, pitch: v.pitch }, least = Infinity;
  for (const k of [1, -1, 0.4, -0.4, 1.7, -1.7]) for (const p of [v.pitch, v.pitch + 0.35]) { const y = yaw + Math.PI + k * v.off, n = hides(y, p); if (n < least) { least = n; best = { yaw: y, pitch: p }; } }
  return best;
}
