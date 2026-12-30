/**
 * ONLY WHAT YOU CAN SEE OF IT (lane/world-integrate, homes.city). A row of buildings is one mesh, one draw. The graphics card throws away whatever faces from you, but
 * only after it has worked out every corner of it; on a phone that was most of what the street cost. So a row is given only the triangles that can be seen:
 *   facing you      a triangle is left out when the eye is behind its plane from anywhere in the EYE_M cell of space it is in now, so the picture is the same to
 *                   the last pixel, and it is asked again only when the eye moves into another cell
 *   in the picture  a building wholly outside the phone's narrow picture is not sent (`Gaze`)
 *   from far off    a building may have a lighter look of itself (lighter.ts)
 * Pure: plain arrays, no Babylon.
 */
import { Layer } from './build';

/** The eye is known to this cell of space (m), and a face counts as facing you this far behind its plane: half a cell's diagonal and a little. */
export const EYE_M = 3, SLACK_M = (EYE_M * Math.sqrt(3)) / 2 + 0.4;
export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }
/** A layer with each triangle's plane beside it: its direction, and how far along it the triangle lies. */
export interface Sided { L: Layer; plane: Float32Array }

export function sided(L: Layer): Sided {
  const n = L.idx.length / 3, plane = new Float32Array(n * 4), P = L.pos, N = L.nrm; let turn = 0;
  for (let t = 0; t < n; t++) {
    const a = L.idx[t * 3] * 3, b = L.idx[t * 3 + 1] * 3, c = L.idx[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, w = Math.hypot(x, y, z) || 1;
    plane.set([x / w, y / w, z / w, (x * P[a] + y * P[a + 1] + z * P[a + 2]) / w], t * 4);
    turn += Math.sign(x * N[a] + y * N[a + 1] + z * N[a + 2]);
  }
  if (turn < 0) for (let i = 0; i < plane.length; i++) plane[i] = -plane[i];   // which way round the drawn side is wound: the painted normals say
  return { L, plane };
}
/** Could a triangle be seen from somewhere in the cell round (x, y, z)? */
export const facing = (q: Sided, t: number, x: number, y: number, z: number): boolean => { const p = q.plane, i = t * 4; return p[i] * x + p[i + 1] * y + p[i + 2] * z - p[i + 3] > -SLACK_M; };

/** `looks`: itself, then lighter and lighter looks of itself for further and further off (as many as have been made). */
export interface Standing { looks: readonly Sided[]; at: Bounds }
/** How far (x, z) is from a building's outside (m). */
export const awayFrom = (b: Bounds, x: number, z: number): number => Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
/** The box a layer stands in. */
export function boundsOf(L: Layer): Bounds { const b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity }; for (let i = 0; i < L.pos.length; i += 3) { b.minX = Math.min(b.minX, L.pos[i]); b.maxX = Math.max(b.maxX, L.pos[i]); b.minZ = Math.min(b.minZ, L.pos[i + 2]); b.maxZ = Math.max(b.maxZ, L.pos[i + 2]); } return b; }

/** A layer cut into patches of `m` metres by where each triangle's middle lies, so a yard can be drawn a patch at a time. `into`: only these patches (what lies in none goes to the first). */
export function patches(L: Layer, m: number, into?: readonly string[]): Map<string, Layer> {
  const out = new Map<string, Layer>((into ?? []).map((k) => [k, new Layer()])), had = new Map<string, Map<number, number>>();
  for (let t = 0; t < L.idx.length; t += 3) {
    const v = [L.idx[t], L.idx[t + 1], L.idx[t + 2]]; let k = `${Math.floor((L.pos[v[0] * 3] + L.pos[v[1] * 3] + L.pos[v[2] * 3]) / 3 / m)},${Math.floor((L.pos[v[0] * 3 + 2] + L.pos[v[1] * 3 + 2] + L.pos[v[2] * 3 + 2]) / 3 / m)}`;
    if (into && !out.has(k)) k = into[0];
    let q = out.get(k); if (!q) out.set(k, (q = new Layer())); let map = had.get(k); if (!map) had.set(k, (map = new Map()));
    for (const i of v) { let j = map.get(i); if (j === undefined) { j = q.pos.length / 3; map.set(i, j); q.pos.push(L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]); q.nrm.push(L.nrm[i * 3], L.nrm[i * 3 + 1], L.nrm[i * 3 + 2]); q.uv.push(L.uv[i * 2], L.uv[i * 2 + 1]); q.col.push(L.col[i * 4], L.col[i * 4 + 1], L.col[i * 4 + 2], L.col[i * 4 + 3]); } q.idx.push(j); }
  }
  return out;
}

/** Which way the picture looks (radians, 0 = +z, a quarter turn = +x) and how far round it reaches to either side. */
export interface Gaze { yaw: number; half: number }
/** A building comes in this much outside the picture's edge, and goes this much further out, so a slow turn does not flick it (radians). */
export const GAZE_IN = 0.1, GAZE_OUT = 0.2;
/** How far round a picture reaches: its corners, when it looks up or down (`pitch`), reach further than its middle. `up`, `side`: the tangents of half its height and width. */
export function gazeHalf(pitch: number, up: number, side: number): number { const ahead = Math.cos(pitch) - up * Math.abs(Math.sin(pitch)); return ahead <= 0.05 ? Math.PI : Math.atan2(side, ahead); }
/** Is any of a building in the picture, `more` radians past its edge? */
export function inGaze(b: Bounds, x: number, z: number, g: Gaze, more: number): boolean {
  const cx = (b.minX + b.maxX) / 2 - x, cz = (b.minZ + b.maxZ) / 2 - z, d = Math.hypot(cx, cz), R = Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) / 2;
  if (d <= R + 2) return true;
  const a = Math.atan2(cx, cz) - g.yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - Math.asin(R / d) < g.half + more;
}

/** A row of buildings: all their corners once, and the triangles to draw from where you are. */
export class Row {
  readonly all = new Layer();
  private readonly base: number[][] = [];
  private readonly step: number[];
  private readonly seen: boolean[];
  private key = '';
  /** `sides` false: every triangle is always drawn (a row that throws a shadow needs them). `past`: from each of these distances on (m) a building is the next lighter look of itself. */
  constructor(readonly list: readonly Standing[], private readonly o: { sides: boolean; past: readonly number[] }) {
    this.step = list.map(() => 0); this.seen = list.map(() => false);
    for (const b of list) this.base.push(b.looks.map((q) => { const at = this.all.pos.length / 3; this.put(q.L); return at; }));
  }
  private put(L: Layer): void { const a = this.all; for (const v of L.pos) a.pos.push(v); for (const v of L.nrm) a.nrm.push(v); for (const v of L.uv) a.uv.push(v); for (const v of L.col) a.col.push(v); }
  /** The triangles for an eye at (x, y, z); null when they are the ones already given. */
  look(x: number, y: number, z: number, gaze: Gaze | null = null): Uint32Array | null {
    const { sides, past } = this.o, cell = (v: number): number => Math.round(v / EYE_M), ex = cell(x) * EYE_M, ey = cell(y) * EYE_M, ez = cell(z) * EYE_M;
    let key = '', most = 0;
    this.list.forEach((b, i) => {
      const d = awayFrom(b.at, x, z), was = this.step[i]; let k = 0; while (k < past.length && k < b.looks.length - 1 && d > past[k] + (was > k ? 0 : 4)) k++; this.step[i] = k;   // 4 m between going lighter and coming back
      const on = !gaze || !sides || (this.seen[i] = inGaze(b.at, x, z, gaze, this.seen[i] ? GAZE_OUT : GAZE_IN));
      key += on ? k : '-'; if (on) most += b.looks[k].L.idx.length;
    });
    const want = key; if (sides && most) key += `${ex},${ey},${ez}`;
    if (key === this.key) return null;
    this.key = key;
    const out = new Uint32Array(most); let w = 0;
    this.list.forEach((b, i) => {
      if (want[i] === '-') return;
      const q = b.looks[this.step[i]], at = this.base[i][this.step[i]], I = q.L.idx;
      for (let t = 0; t < I.length / 3; t++) if (!sides || facing(q, t, ex, ey, ez)) { out[w++] = I[t * 3] + at; out[w++] = I[t * 3 + 1] + at; out[w++] = I[t * 3 + 2] + at; }
    });
    return out.subarray(0, w);
  }
}
