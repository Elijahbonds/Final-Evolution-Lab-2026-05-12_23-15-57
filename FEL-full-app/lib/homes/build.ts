/**
 * HOMES AND BUILDINGS: a document turned into the few meshes that are drawn (lane/homes-cities). Everything a home is made of, merged:
 *   solid   every wall, floor, roof and thing, painted by vertex colour over the one trim sheet          1 draw
 *   glow    lamps, window panes, mirrors: they carry their own light                                       1 draw
 *   shade   the soft dark patch under what stands on the floor (contact, without a shadow map)             1 draw
 * Two looks of the same document:
 *   'yard'   from the street: outer walls (their inner faces left out: nobody sees them), roofs, fences, paths, the yard's things.
 *   'inside' one storey: walls facing in only (a camera outside a wall sees through it, as every city room), walls you built inside cut
 *            low so they never hide you, the storey's things, and light from its lamps and windows baked into the paint.
 * Pure: plain arrays, no Babylon. Winding is Babylon's (left-handed), as cityView's.
 */
import { CELL, LEVEL_H, TURN_DX, TURN_DZ, WALL_H, cellKey, cellX, cellZ, edgeKey, edgePoint, floorCells, frontDoor, insideAt, levelOf, type BuildDoc, type BuildRoof, type Level } from './doc';
import { DOOR_LEAF, PARTS, THINGS, isDoor } from './catalog';
import { FINISHES, FLOORS, PAINTS, ROOFS, toneRgb } from './lists';
import { SHEET_M, SHEET_ROWS, SLOT, sheetV, type Kit } from './kitFile';
import { itemBox, turnXZ } from './plan';
import { stairsOf, storeys } from './upstairs';
import { trophySlot, type Trophy } from './trophies';

type RGB = [number, number, number];
export class Layer {
  pos: number[] = []; nrm: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = [];
  get tris(): number { return this.idx.length / 3; }
  /** Another layer, turned by quarter turns and put at (x, z). */
  add(o: Layer, x: number, z: number, t: number): void {
    const b = this.pos.length / 3;
    for (let i = 0; i < o.pos.length; i += 3) { const [px, pz] = turnXZ(o.pos[i], o.pos[i + 2], t), [nx, nz] = turnXZ(o.nrm[i], o.nrm[i + 2], t); this.pos.push(px + x, o.pos[i + 1], pz + z); this.nrm.push(nx, o.nrm[i + 1], nz); }
    for (const v of o.uv) this.uv.push(v);
    for (const v of o.col) this.col.push(v);
    for (const v of o.idx) this.idx.push(v + b);
  }
  /** Another layer at any place, turn (radians) and size: how Nexus stands a building in a venue. */
  place(o: Layer, at: readonly [number, number, number], yaw: number, s: number): void {
    const b = this.pos.length / 3, c = Math.cos(yaw), q = Math.sin(yaw);
    for (let i = 0; i < o.pos.length; i += 3) { const x = o.pos[i] * s, z = o.pos[i + 2] * s; this.pos.push(at[0] + x * c + z * q, at[1] + o.pos[i + 1] * s, at[2] + z * c - x * q); this.nrm.push(o.nrm[i] * c + o.nrm[i + 2] * q, o.nrm[i + 1], o.nrm[i + 2] * c - o.nrm[i] * q); }
    for (const v of o.uv) this.uv.push(v);
    for (const v of o.col) this.col.push(v);
    for (const v of o.idx) this.idx.push(v + b);
  }
}
export interface HomeGeometry { solid: Layer; glow: Layer; shade: Layer }
export interface BuildLook { mode: 'yard' | 'inside'; level?: Level; trophies?: readonly Trophy[]; /** 0 day .. 1 night: the windows' light. */ night?: number; /** Left out (it is being moved). */ skip?: ReadonlySet<string>; /** Which part of the house and its ground (absent: all of it): the house's own shell, or everything but it. A yard look only. */ part?: 'shell' | 'rest';
  /** A yard look: only these floors of the house (from, to), its roofs with them: walkIn.ts lets the floors above you go and keeps the rest. */ floors?: readonly [number, number];
  /** Doors whose leaf is left out (it swings by itself: walkIn.ts). */ open?: ReadonlySet<string>;
  /** An inside look that stands in its real place: its windows are clear and no lawn is laid (the city is there). */ inPlace?: boolean;
  /** An inside look: only the wall the door is in (true), or all but it (false): walkIn.ts lets it go when the camera is behind you. */ doorWall?: boolean;
  /** Things you used this visit (live.ts): a lamp put out, a stove lit, a fridge opened. */ live?: ReadonlySet<string> }

const CUT = 1.15;   // how high a wall you built inside is drawn (m)
interface Put { x: number; y: number; z: number; t: number; paint?: number; trim: number; row?: number; hex?: string; wallHex?: string; shadeTop?: boolean; keep?: (nx: number, nz: number, z: number) => boolean; cut?: number; /** clear glass: the pane left out */ clear?: boolean; /** its lamp is out */ dark?: boolean }

function paneRgb(kind: number, y: number, night: number): RGB {
  const k = Math.min(1, Math.max(0, (y - 0.5) / 2));   // the sky stands in the top of a pane
  const day: RGB = kind === 2 ? [0.34 + 0.3 * k, 0.52 + 0.27 * k, 0.62 + 0.27 * k] : [0.82 + 0.12 * k, 0.92 + 0.05 * k, 0.97];
  const dark: RGB = kind === 2 ? [1, 0.83 - 0.1 * k, 0.5 - 0.1 * k] : [0.16, 0.22, 0.36];
  return [day[0] + (dark[0] - day[0]) * night, day[1] + (dark[1] - day[1]) * night, day[2] + (dark[2] - day[2]) * night];
}

function stamp(g: HomeGeometry, kit: Kit, name: string, o: Put, night: number): void {
  const p = kit.get(name);
  if (!p) return;
  const paint = o.hex ?? PAINTS[o.paint ?? 0]?.hex ?? PAINTS[0].hex, trim = PAINTS[o.trim]?.hex ?? PAINTS[1].hex;
  const tone: RGB[] = [[1, 1, 1], toneRgb(paint), toneRgb(trim), toneRgb(paint, 0.2), toneRgb(paint, -0.28), toneRgb(o.wallHex ?? paint)];
  const map = new Map<number, number>();
  const put = (v: number, layer: Layer): number => {
    const seen = map.get(v);
    if (seen !== undefined) return seen;
    const y0 = p.pos[v * 3 + 1], y = o.cut !== undefined ? Math.min(y0, o.cut) : y0, [x, z] = turnXZ(p.pos[v * 3], p.pos[v * 3 + 2], o.t), [nx, nz] = turnXZ(p.nrm[v * 3], p.nrm[v * 3 + 2], o.t);
    const slot = p.fel[v * 4], glow = p.fel[v * 4 + 2], ao = p.fel[v * 4 + 3] / 255, row = slot === SLOT.finish ? o.row ?? 0 : p.fel[v * 4 + 1], c = tone[slot] ?? tone[0];
    const n = layer.pos.length / 3;
    layer.pos.push(x + o.x, y + o.y, z + o.z); layer.nrm.push(nx, p.nrm[v * 3 + 1], nz);
    layer.uv.push(p.uv[v * 2] + (slot === SLOT.finish ? (o.x * (o.t % 2 ? 0 : 1) + o.z * (o.t % 2 ? 1 : 0)) / SHEET_M : 0), sheetV(row, p.uv[v * 2 + 1]));
    if (glow >= 2) layer.col.push(...paneRgb(glow, y, night), 1);
    else if (glow === 1) { const k = o.dark ? 0.34 : 1; layer.col.push(p.rgb[v * 3] * k, p.rgb[v * 3 + 1] * k, p.rgb[v * 3 + 2] * k, 1); }
    else if (slot === SLOT.own) layer.col.push(p.rgb[v * 3], p.rgb[v * 3 + 1], p.rgb[v * 3 + 2], 1);
    else { const k = slot === SLOT.finish ? (1 - (1 - ao) * 0.4) * (o.shadeTop && y0 > 2.9 ? 0.66 : 1) : ao; layer.col.push(c[0] * k, c[1] * k, c[2] * k, 1); }   // a wall's big faces take little corner shade; under the eaves they darken
    map.set(v, n);
    return n;
  };
  for (let i = 0; i < p.idx.length; i += 3) {
    const a = p.idx[i], b = p.idx[i + 1], c = p.idx[i + 2];
    if (o.keep) { if (!o.keep((p.nrm[a * 3] + p.nrm[b * 3] + p.nrm[c * 3]) / 3, (p.nrm[a * 3 + 2] + p.nrm[b * 3 + 2] + p.nrm[c * 3 + 2]) / 3, (p.pos[a * 3 + 2] + p.pos[b * 3 + 2] + p.pos[c * 3 + 2]) / 3)) continue; }
    if (o.cut !== undefined && Math.min(p.pos[a * 3 + 1], p.pos[b * 3 + 1], p.pos[c * 3 + 1]) >= o.cut && p.nrm[a * 3 + 1] < 0.9) continue;
    if (o.clear && p.fel[a * 4 + 2] === 3) continue;
    const L = p.fel[a * 4 + 2] ? g.glow : g.solid;
    L.idx.push(put(a, L), put(c, L), put(b, L));   // the kit is right-handed reckoning: turned round for Babylon
  }
}

/** A flat face with its front along `n`. `uv` in metres across and 0..1 up its row. */
export function quad(L: Layer, p: ReadonlyArray<readonly [number, number, number]>, n: readonly [number, number, number], row: number, uv: ReadonlyArray<readonly [number, number]>, rgb: RGB | readonly RGB[]): void {
  const b = L.pos.length / 3, many = Array.isArray(rgb[0]), [q0, q1, q2] = p, u = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]], w = [q2[0] - q0[0], q2[1] - q0[1], q2[2] - q0[2]];
  // Babylon draws the side its corners run clockwise on: which way these run is read from the face, so a mirrored roof is never inside out
  const away = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] > 0;
  for (let i = 0; i < p.length; i++) { const c = (many ? (rgb as RGB[])[i] : rgb) as RGB; L.pos.push(...p[i]); L.nrm.push(...n); L.uv.push(uv[i][0] / SHEET_M, sheetV(row, uv[i][1])); L.col.push(c[0], c[1], c[2], 1); }
  for (let i = 1; i < p.length - 1; i++) { if (away) L.idx.push(b, b + i + 1, b + i); else L.idx.push(b, b + i, b + i + 1); }
}
export const box = (L: Layer, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, row: number, c: RGB): void => {
  const dk: RGB = [c[0] * 0.86, c[1] * 0.86, c[2] * 0.86], q = (p: Array<[number, number, number]>, n: [number, number, number], w: number, col: RGB) => quad(L, p, n, row, [[0, 0], [w, 0], [w, 1], [0, 1]], col);
  q([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], x1 - x0, c); q([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], [0, -1, 0], x1 - x0, dk);
  q([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], x1 - x0, c); q([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], z1 - z0, c);
  q([[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], [0, 0, 1], x1 - x0, c); q([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [-1, 0, 0], z1 - z0, c);
};

/** A roof slope: from its eave a→b up to its ridge d→c (anticlockwise seen from outside), in rows of tiles 1.2 m deep. */
function slope(L: Layer, a: number[], b: number[], c: number[], d: number[], rgb: RGB): void {
  const mix = (p: number[], q: number[], k: number): [number, number, number] => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
  const mid = (p: number[], q: number[]) => mix(p, q, 0.5), M = mid(a, b), N = mid(d, c), run = Math.hypot(N[0] - M[0], N[1] - M[1], N[2] - M[2]);
  const ex = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], up = [N[0] - M[0], N[1] - M[1], N[2] - M[2]];
  let n: [number, number, number] = [ex[1] * up[2] - ex[2] * up[1], ex[2] * up[0] - ex[0] * up[2], ex[0] * up[1] - ex[1] * up[0]];
  const l = Math.hypot(...n) * (n[1] < 0 ? -1 : 1) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
  const e = Math.hypot(ex[0], ex[1], ex[2]) || 1, u = (p: readonly number[]) => ((p[0] - a[0]) * ex[0] + (p[1] - a[1]) * ex[1] + (p[2] - a[2]) * ex[2]) / e;
  const rows = Math.max(1, Math.ceil(run / 1.2));
  for (let i = 0; i < rows; i++) {
    const k0 = (i * 1.2) / run, k1 = Math.min(1, ((i + 1) * 1.2) / run), P = [mix(a, d, k0), mix(b, c, k0), mix(b, c, k1), mix(a, d, k1)], top = ((k1 - k0) * run) / 1.2, s = 0.9 + 0.12 * k0, t = 0.9 + 0.12 * k1;
    quad(L, P, n, 6, [[u(P[0]), 0], [u(P[1]), 0], [u(P[2]), top], [u(P[3]), top]], [[rgb[0] * s, rgb[1] * s, rgb[2] * s], [rgb[0] * s, rgb[1] * s, rgb[2] * s], [rgb[0] * t, rgb[1] * t, rgb[2] * t], [rgb[0] * t, rgb[1] * t, rgb[2] * t]]);
  }
}

/** One roof: its slopes with their eaves, the boards under them, the gables' walls, or a flat roof with its wall round it. */
function roof(L: Layer, d: BuildDoc, r: BuildRoof, wall: { row: number; rgb: RGB }): void {
  const x0 = cellX(d, r.c[0]) - 1, z0 = cellZ(d, r.c[2]) - 1, W = r.w * CELL, D = r.d * CELL, y = r.c[1] * LEVEL_H + WALL_H, col = toneRgb(ROOFS[r.col]?.hex ?? ROOFS[0].hex), trim = toneRgb(PAINTS[d.trim]?.hex ?? PAINTS[1].hex);
  if (r.kind === 'flat') {
    const h = 0.55, t = 0.2, o = 0.12;
    quad(L, [[x0, y + 0.06, z0], [x0 + W, y + 0.06, z0], [x0 + W, y + 0.06, z0 + D], [x0, y + 0.06, z0 + D]], [0, 1, 0], 3, [[0, 0], [W, 0], [W, 1], [0, 1]], [col[0] * 0.85, col[1] * 0.85, col[2] * 0.85]);
    for (const [a, b, c, e] of [[x0 - o, x0 + W + o, z0 - o, z0 - o + t], [x0 - o, x0 + W + o, z0 + D + o - t, z0 + D + o], [x0 - o, x0 - o + t, z0 - o + t, z0 + D + o - t], [x0 + W + o - t, x0 + W + o, z0 - o + t, z0 + D + o - t]] as const) {
      box(L, a, b, y - 0.02, y + h, c, e, wall.row === 0 ? 0 : 3, wall.rgb); box(L, a - 0.05, b + 0.05, y + h, y + h + 0.09, c - 0.05, e + 0.05, 7, col);
    }
    return;
  }
  // built along x, then turned if the ridge runs along z
  const across = r.ax === 0 ? D : W, along = r.ax === 0 ? W : D, cx = x0 + W / 2, cz = z0 + D / 2, eave = 0.5, side = 0.42, pitch = 0.62, hw = along / 2, hd = across / 2;
  const rise = hd * pitch, drop = eave * pitch, P = (x: number, h: number, z: number): [number, number, number] => (r.ax === 0 ? [cx + x, y + h, cz + z] : [cx + z, y + h, cz - x]);
  const face = (a: number[], b: number[], c: number[], e: number[], rgb: RGB) => slope(L, a, b, c, e, rgb);
  const flat = (p: Array<[number, number, number]>, n: [number, number, number], row: number, uv: Array<[number, number]>, rgb: RGB) => quad(L, p, r.ax === 0 ? n : [n[2], n[1], -n[0]], row, uv, rgb);
  const T = 0.16;   // the roof's thickness
  if (r.kind === 'gable') {
    const X = hw + side;
    for (const s of [1, -1] as const) {
      const lo = (x: number, h = 0) => P(x, -drop + T + h, s * (hd + eave)), hi = (x: number, h = 0) => P(x, rise + T + h, 0);
      if (s === 1) face(lo(X), lo(-X), hi(-X), hi(X), col); else face(lo(-X), lo(X), hi(X), hi(-X), col);
      const a = lo(-X), b = lo(X), a2 = lo(-X, -T), b2 = lo(X, -T);   // the eave's board
      flat(s === 1 ? [b2, a2, a, b] : [a2, b2, b, a], [0, 0, s], 7, [[0, 0], [2 * X, 0], [2 * X, 1], [0, 1]], trim);
      const h1 = hi(-X, -T), h2 = hi(X, -T), dk: RGB = [trim[0] * 0.7, trim[1] * 0.7, trim[2] * 0.7];   // seen from below
      flat(s === 1 ? [a2, b2, h2, h1] : [b2, a2, h1, h2], [0, -1, 0], 1, [[0, 0], [2 * X, 0], [2 * X, 1], [0, 1]], dk);
      for (const e of [1, -1] as const) {   // the gable ends' boards, and the wall under them
        const A = lo(e * X), B = hi(e * X), A2 = lo(e * X, -T - 0.12), B2 = hi(e * X, -T - 0.12);
        flat(e * s === 1 ? [A2, B2, B, A] : [B2, A2, A, B], [e, 0, 0], 7, [[0, 0], [across / 2, 0], [across / 2, 1], [0, 1]], trim);
        const w0 = P(e * (hw + 0.1), 0, s * (hd + 0.1)), w1 = P(e * (hw + 0.1), rise + 0.02, 0), w2 = P(e * (hw + 0.1), 0, 0), k = Math.min(1, rise / 3);
        flat(e * s === 1 ? [w0, w2, w1] : [w2, w0, w1], [e, 0, 0], wall.row, e * s === 1 ? [[0, 0], [hd, 0], [hd, k]] : [[0, 0], [hd, 0], [0, k]], wall.rgb);
      }
    }
    const a = P(-X - 0.03, rise + T - 0.03, -0.13), b = P(X + 0.03, rise + T + 0.1, 0.13);
    box(L, Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[2], b[2]), 7, [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8]);
  } else {
    const X = hw + eave, Z = hd + eave, R = Math.max(0, hw - hd), h0 = -drop + T, h1 = rise + T, e = [P(-X, h0, -Z), P(X, h0, -Z), P(X, h0, Z), P(-X, h0, Z)], r0 = P(-R, h1, 0), r1 = P(R, h1, 0);
    face(e[2], e[3], r0, r1, col); face(e[0], e[1], r1, r0, col); face(e[1], e[2], r1, r1, col); face(e[3], e[0], r0, r0, col);
    const dn = (p: number[]): [number, number, number] => [p[0], p[1] - T, p[2]], len = [2 * X, 2 * Z, 2 * X, 2 * Z], ns: Array<[number, number, number]> = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
    for (let i = 0; i < 4; i++) { const a = e[i], b = e[(i + 1) % 4]; flat([dn(a), dn(b), b, a], ns[i], 7, [[0, 0], [len[i], 0], [len[i], 1], [0, 1]], trim); }
    flat([dn(e[3]), dn(e[2]), dn(e[1]), dn(e[0])], [0, -1, 0], 1, [[0, 0], [2 * X, 0], [2 * X, 1], [0, 1]], [trim[0] * 0.7, trim[1] * 0.7, trim[2] * 0.7]);
    const p = P(-R - 0.1, h1 - 0.04, -0.12), q = P(R + 0.1, h1 + 0.09, 0.12);
    box(L, Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1]), Math.min(p[2], q[2]), Math.max(p[2], q[2]), 7, [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8]);
  }
}

/** A soft dark patch on the ground: `a` under the middle, nothing `soft` metres outside the box, its corners cut round. */
function patch(L: Layer, x0: number, x1: number, z0: number, z1: number, y: number, a: number, soft: number): void {
  const b = L.pos.length / 3, i = Math.min(0.12, (x1 - x0) / 4, (z1 - z0) / 4), A = x0 + i, B = x1 - i, C = z0 + i, D = z1 - i, s = soft + i;
  const put = (x: number, z: number, al: number): void => { L.pos.push(x, y, z); L.nrm.push(0, 1, 0); L.uv.push(0, 0); L.col.push(0.06, 0.05, 0.08, al); };
  put(A, C, a); put(B, C, a); put(B, D, a); put(A, D, a);
  for (const [x, z] of [[A, C - s], [B, C - s], [B + s, C], [B + s, D], [B, D + s], [A, D + s], [A - s, D], [A - s, C]] as const) put(x, z, 0);
  L.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  for (let k = 0; k < 4; k++) { const n = (k + 1) % 4, o = b + 4 + k * 2; L.idx.push(b + k, o, o + 1, b + k, o + 1, b + n, b + n, o + 1, b + 4 + ((k * 2 + 2) % 8)); }
}
/** The same, round (a tree's). */
function disc(L: Layer, x: number, z: number, y: number, r: number, a: number): void {
  const b = L.pos.length / 3, N = 14;
  L.pos.push(x, y, z); L.nrm.push(0, 1, 0); L.uv.push(0, 0); L.col.push(0.06, 0.05, 0.08, a);
  for (const [k, al] of [[0.55, a * 0.8], [1, 0]] as const) for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2; L.pos.push(x + Math.cos(t) * r * k, y, z + Math.sin(t) * r * k); L.nrm.push(0, 1, 0); L.uv.push(0, 0); L.col.push(0.06, 0.05, 0.08, al); }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; L.idx.push(b, b + 1 + i, b + 1 + j, b + 1 + i, b + 1 + N + i, b + 1 + N + j, b + 1 + i, b + 1 + N + j, b + 1 + j); }
}

/** The light a lamp or a window gives, baked into the paint of one storey (the fixed light of a room at home). */
function light(L: Layer, lamps: ReadonlyArray<readonly [number, number, number, number]>, panes: ReadonlyArray<readonly [number, number, number, number, number]>, night: number): void {
  for (let i = 0; i < L.pos.length / 3; i++) {
    const x = L.pos[i * 3], y = L.pos[i * 3 + 1], z = L.pos[i * 3 + 2], nx = L.nrm[i * 3], ny = L.nrm[i * 3 + 1], nz = L.nrm[i * 3 + 2];
    const sky = 0.80 + 0.1 * ny; let r = sky * (1 - 0.35 * night), g = sky * (1 - 0.36 * night), b = sky * (1 - 0.26 * night);
    for (const [lx, ly, lz, k] of lamps) {
      const dx = lx - x, dy = ly - y, dz = lz - z, d2 = dx * dx + dy * dy + dz * dz, c = Math.max(0.2, (dx * nx + dy * ny + dz * nz) / Math.sqrt(d2 + 0.01)), e = ((0.62 + 0.5 * night) * k * c) / (1 + d2 / 2.2);
      r += e; g += e * 0.78; b += e * 0.42;
    }
    for (const [px, pz, fx, fz, k] of panes) {
      const dx = x - px, dz = z - pz, into = dx * fx + dz * fz, off = Math.abs(dx * fz) + Math.abs(dz * fx);
      if (into < 0.05) continue;
      const e = (k * (1 - night) * 0.42 * Math.max(0, 1 - off / (0.9 + into * 0.5)) * Math.max(0.25, 0.75 * ny + 0.5 * -(nx * fx + nz * fz))) / (1 + into * 0.28);
      r += e; g += e * 0.95; b += e * 0.82;
    }
    const R = L.col[i * 4] * r, G = L.col[i * 4 + 1] * g, B = L.col[i * 4 + 2] * b, over = Math.max(1, R, G, B);   // too bright fades evenly, so warm light stays warm
    L.col[i * 4] = R / over; L.col[i * 4 + 1] = G / over; L.col[i * 4 + 2] = B / over;
  }
}

/** The stove's ring under the pan, lit: a blue flame with a warm heart (the thing's own metres). */
function stoveLit(g: Layer): void {
  const N = 12, cx = 0.18, cz = 0.14, y = 0.945;
  for (let i = 0; i < N; i++) {   // small tongues round the pan, both sides drawn
    const a = (i / N) * Math.PI * 2, b = a + 0.3, m = (a + b) / 2, r = 0.118, h = 0.055 + 0.02 * (i % 2), n = g.pos.length / 3;
    for (const [q, R, dy, c] of [[a, r, 0, [0.2, 0.45, 1]], [b, r, 0, [0.2, 0.45, 1]], [m, r + 0.02, h, [1, 0.72, 0.3]]] as Array<[number, number, number, RGB]>) { g.pos.push(cx + Math.cos(q) * R, y + dy, cz + Math.sin(q) * R); g.nrm.push(Math.cos(q), 0, Math.sin(q)); g.uv.push(0, 0); g.col.push(...c, 1); }
    g.idx.push(n, n + 1, n + 2, n, n + 2, n + 1);
  }
}
/** The fridge's big door open and its shelves lit (the thing's own metres). */
function fridgeOpen(w: Layer, g: Layer, paint: RGB): void {
  const lit = (x0: number, x1: number, y0: number, y1: number, z: number, c: RGB) => quad(g, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], 0, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], c);
  lit(-0.33, 0.33, 0.12, 1.16, 0.378, [0.93, 0.97, 1]);
  for (const y of [0.44, 0.78]) lit(-0.33, 0.33, y, y + 0.018, 0.381, [0.62, 0.7, 0.76]);
  for (const [x, y, wd, h, c] of [[-0.28, 0.12, 0.2, 0.2, [0.45, 0.72, 0.32]], [-0.02, 0.12, 0.28, 0.16, [0.93, 0.5, 0.25]], [-0.27, 0.46, 0.1, 0.24, [0.98, 0.98, 0.95]], [-0.13, 0.46, 0.1, 0.24, [0.95, 0.7, 0.2]], [0.06, 0.46, 0.2, 0.12, [0.83, 0.28, 0.26]], [-0.24, 0.8, 0.24, 0.12, [0.99, 0.86, 0.45]], [0.08, 0.8, 0.16, 0.2, [0.4, 0.62, 0.85]]] as Array<[number, number, number, number, RGB]>) lit(x, x + wd, y, y + h, 0.384, c);
  box(w, 0.35, 0.4, 0.1, 1.18, 0.33, 1.0, 0, paint); box(w, 0.31, 0.35, 0.3, 0.36, 0.42, 0.92, 0, [0.9, 0.92, 0.94]); box(w, 0.31, 0.35, 0.72, 0.78, 0.42, 0.92, 0, [0.9, 0.92, 0.94]);
}

export function buildHome(d: BuildDoc, kit: Kit, look: BuildLook): HomeGeometry {
  const g: HomeGeometry = { solid: new Layer(), glow: new Layer(), shade: new Layer() }, cells = floorCells(d), night = look.night ?? 0, yard = look.mode === 'yard', level = look.level ?? 0;
  const lo = look.floors?.[0] ?? 0, hi = look.floors?.[1] ?? 9, shown = (l: number): boolean => !yard || (l >= lo && l <= hi);
  const has = (x: number, l: number, z: number) => cells.has(cellKey(x, l, z));
  const plain = [0, 1, 2, 3].map((l) => d.parts.find((p) => PARTS[p.p].group === 'wall' && !isDoor(p.p) && p.c[1] === l)?.col ?? 0), wallOf = (l: number): number => plain[l];
  const front = look.doorWall !== undefined ? frontDoor(d) : null, atDoor = (p: { c: readonly [number, number, number]; t: number }): boolean => !!front && p.t === front.t && (p.t % 2 === 0 ? p.c[2] === front.c[2] : p.c[0] === front.c[0]);
  // ── walls, their corner posts, fences
  const ends = new Map<string, { x: number; z: number; l: number; dirs: number; n: number }>();
  for (const p of d.parts) {
    const def = PARTS[p.p];
    if (look.skip?.has(p.id)) continue;
    if (def.edge) {
      const [x, z] = edgePoint(d, p.c, p.t), [l] = [p.c[1]], out = !has(p.c[0] + TURN_DX[p.t], l, p.c[2] + TURN_DZ[p.t]) || !has(p.c[0], l, p.c[2]);
      if (def.group === 'yard') { if (yard && look.part !== 'shell') stamp(g, kit, p.p, { x, y: 0, z, t: p.t, paint: p.col, trim: d.trim }, night); continue; }
      if ((yard ? !out || look.part === 'rest' || !shown(l) : l !== level) || (look.doorWall !== undefined && (out && atDoor(p)) !== look.doorWall)) continue;
      if (yard && out && l > 0) {   // the band between two floors, which was open: you saw through the house
        const a = p.t % 2 === 0, b = 1.12, e = 0.14, y = l * LEVEL_H; box(g.solid, x - (a ? b : e), x + (a ? b : e), y - 0.22, y + 0.02, z - (a ? e : b), z + (a ? e : b), 7, toneRgb(PAINTS[d.trim]?.hex ?? PAINTS[1].hex));
      }
      const put: Put = {
        x, y: l * LEVEL_H, z, t: p.t, paint: p.col, trim: d.trim, row: FINISHES[p.m]?.row ?? 0,
        wallHex: PAINTS[isDoor(p.p) ? wallOf(p.c[1]) : p.col]?.hex, shadeTop: yard && !d.roofs.some((r) => r.kind === 'gable' && r.c[1] === l && (p.t % 2 === 0) === (r.ax === 1)),
        keep: out ? (yard ? (_nx, nz) => nz > -0.3 : (_nx, nz, wz) => nz < -0.25 && wz < 0.06) : undefined, ...(yard || out ? {} : { cut: p.p === 'rail' ? 1 : CUT }), ...(look.inPlace && out ? { clear: true } : {}),
      };
      stamp(g, kit, p.p, put, night);
      const leaf = DOOR_LEAF[p.p]; if (leaf && !look.open?.has(p.id)) stamp(g, kit, leaf, put, night);
      if (yard) for (const s of [-1, 1]) {
        const ex = x + (p.t % 2 === 0 ? s : 0), ez = z + (p.t % 2 === 0 ? 0 : s), k = `${l}:${Math.round(ex)}:${Math.round(ez)}`, e = ends.get(k) ?? { x: ex, z: ez, l, dirs: 0, n: 0 };
        e.dirs |= p.t % 2 === 0 ? 1 : 2; e.n++; ends.set(k, e);
      }
    } else if (p.p !== 'floor' && p.p !== 'path') {
      if (yard && look.part !== 'shell') stamp(g, kit, p.p, { x: cellX(d, p.c[0]), y: 0, z: cellZ(d, p.c[2]), t: p.t, paint: p.col, trim: d.trim }, night);   // a road's square, a dock's
    } else if (p.p === 'path' && yard && look.part !== 'shell') {
      const x = cellX(d, p.c[0]), z = cellZ(d, p.c[2]), c = toneRgb(PAINTS[p.col].hex);
      for (const [ox, oz, w, h, s] of [[-0.42, -0.45, 1.0, 0.95, 1], [0.55, -0.55, 0.75, 0.72, 0.94], [0.48, 0.45, 0.9, 1.0, 1.03], [-0.55, 0.55, 0.72, 0.8, 0.96]] as const) {
        const a = x + ox - w / 2, b = x + ox + w / 2, e = z + oz - h / 2, f = z + oz + h / 2, i = 0.06, y = 0.07, t: RGB = [Math.min(1, c[0] * s), Math.min(1, c[1] * s), Math.min(1, c[2] * s)], dk: RGB = [t[0] * 0.6, t[1] * 0.6, t[2] * 0.6];
        quad(g.solid, [[a + i, y, e + i], [b - i, y, e + i], [b - i, y, f - i], [a + i, y, f - i]], [0, 1, 0], 10, [[0, 0], [w, 0], [w, 1], [0, 1]], t);
        for (const [q0, q1, n] of [[[a, e], [b, e], [0, 0.5, -0.8]], [[b, e], [b, f], [0.8, 0.5, 0]], [[b, f], [a, f], [0, 0.5, 0.8]], [[a, f], [a, e], [-0.8, 0.5, 0]]] as Array<[number[], number[], [number, number, number]]>) {
          const inn = (q: number[]): [number, number, number] => [q[0] + (q[0] === a ? i : -i), y, q[1] + (q[1] === e ? i : -i)];
          quad(g.solid, [[q0[0], 0.03, q0[1]], [q1[0], 0.03, q1[1]], inn(q1), inn(q0)], n, 10, [[0, 0], [1, 0], [1, 1], [0, 1]], [dk, dk, t, t]);
        }
      }
    }
  }
  for (const e of ends.values()) if (e.dirs === 3 || e.n === 1) stamp(g, kit, 'post', { x: e.x, y: e.l * LEVEL_H, z: e.z, t: 0, trim: d.trim }, night);
  // ── floors
  if (!yard && look.doorWall !== true) {
    const lit = 0.5, wells = stairsOf(d).filter((s) => !look.skip?.has(s.id)), well = (l: number): Array<ReturnType<typeof itemBox>> => wells.filter((s) => levelOf(s.at[1]) === l - 1).map((s) => itemBox(s)), above = well(level + 1), under = well(level);   // the stairs' opening in a floor, and in the ceiling below it
    const over = (a: number, b: number, e: number, f: number, w: ReturnType<typeof itemBox>): boolean => a < w.maxX - 0.01 && b > w.minX + 0.01 && e < w.maxZ - 0.01 && f > w.minZ + 0.01;
    for (const p of d.parts) if (p.p === 'floor' && p.c[1] === level) {
      const x0 = cellX(d, p.c[0]) - 1, z0 = cellZ(d, p.c[2]) - 1, y = level * LEVEL_H, row = FLOORS[p.m]?.row ?? 4, c = toneRgb(PAINTS[p.col].hex), m = SHEET_ROWS[row][2], small = m < 1;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const a = x0 + i * lit, b = z0 + j * lit;
        if (under.some((w) => over(a, a + lit, b, b + lit, w))) {   // at the opening's edge, quarter metres
          for (const [p0, q0] of [[a, b], [a + 0.25, b], [a, b + 0.25], [a + 0.25, b + 0.25]]) if (!under.some((w) => over(p0, p0 + 0.25, q0, q0 + 0.25, w))) { const v = small ? 0 : ((q0 - z0) % m) / m, v2 = small ? 0.5 : v + 0.25 / m; quad(g.solid, [[p0, y, q0], [p0 + 0.25, y, q0], [p0 + 0.25, y, q0 + 0.25], [p0, y, q0 + 0.25]], [0, 1, 0], row, [[p0, v], [p0 + 0.25, v], [p0 + 0.25, v2], [p0, v2]], c); }
          continue;
        }
        const v0 = small ? 0 : ((j * lit) % m) / m, v1 = small ? 1 : v0 + lit / m;
        quad(g.solid, [[a, y, b], [a + lit, y, b], [a + lit, y, b + lit], [a, y, b + lit]], [0, 1, 0], row, [[a, v0], [a + lit, v0], [a + lit, v1], [a, v1]], c);
      }
      if (above.some((w) => over(x0, x0 + 2, z0, z0 + 2, w))) { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const a = x0 + i * 0.25, b = z0 + j * 0.25, t = y + WALL_H; if (!above.some((w) => over(a, a + 0.25, b, b + 0.25, w))) quad(g.solid, [[a, t, b + 0.25], [a + 0.25, t, b + 0.25], [a + 0.25, t, b], [a, t, b]], [0, -1, 0], 1, [[0, 0], [0.25, 0], [0.25, 0.08], [0, 0.08]], [0.93, 0.88, 0.8]); } }
      else if (level === 0 || storeys(d) > level + 1) quad(g.solid, [[x0, y + WALL_H, z0 + 2], [x0 + 2, y + WALL_H, z0 + 2], [x0 + 2, y + WALL_H, z0], [x0, y + WALL_H, z0]], [0, -1, 0], 1, [[0, 0], [2, 0], [2, 0.66], [0, 0.66]], [0.93, 0.88, 0.8]);   // the ceiling, seen from below only
    }
  }
  if (!yard && level > 0 && look.doorWall !== true) for (const s of stairsOf(d, level - 1)) if (!look.skip?.has(s.id)) stamp(g, kit, 'stairs_rail', { x: s.at[0], y: level * LEVEL_H, z: s.at[2], t: s.t, trim: d.trim }, night);
  // ── roofs
  if (yard && look.part !== 'rest') for (const r of d.roofs) if (shown(r.c[1])) { const w = d.parts.find((p) => PARTS[p.p].group === 'wall' && !isDoor(p.p) && p.c[1] === r.c[1]); roof(g.solid, d, r, { row: FINISHES[w?.m ?? 0].row, rgb: toneRgb(PAINTS[w?.col ?? 0].hex) }); }
  // ── things
  const lamps: Array<[number, number, number, number]> = [];
  for (const i of d.items) {
    const l = levelOf(i.at[1]), def = THINGS[i.k], hung = 'wall' in def && def.wall, inside = hung ? def.where !== 'yard' : insideAt(d, cells, i.at[0], i.at[2], l);
    if (look.skip?.has(i.id) || (i.on && look.skip?.has(i.on)) || inside === yard || (inside && l !== level) || look.doorWall === true || (yard && look.part && (look.part === 'shell') !== !!hung) || (yard && hung && !shown(l))) continue;
    const at: Put = { x: i.at[0], y: i.at[1], z: i.at[2], t: i.t, paint: i.col, trim: d.trim }, used = !!look.live?.has(i.id);
    if (used && (i.k === 'lamp_floor' || i.k === 'lamp_table')) { stamp(g, kit, i.k, { ...at, dark: true }, night); if (!i.on) { const b = itemBox(i, true); patch(g.shade, b.minX, b.maxX, b.minZ, b.maxZ, i.at[1] + 0.055, inside ? 0.42 : 0.34, 0.28); } continue; }
    stamp(g, kit, i.k, at, night);
    if (used && (i.k === 'stove' || i.k === 'fridge')) { const w = new Layer(), h = new Layer(); if (i.k === 'stove') stoveLit(h); else fridgeOpen(w, h, toneRgb(PAINTS[i.col].hex)); g.solid.add(w, i.at[0], i.at[2], i.t); g.glow.add(h, i.at[0], i.at[2], i.t); const [fx, fz] = turnXZ(0, i.k === 'stove' ? 0.25 : 0.7, i.t); lamps.push([i.at[0] + fx, i.k === 'stove' ? 1.15 : 0.9, i.at[2] + fz, i.k === 'stove' ? 0.35 : 0.6]); }
    if (i.k === 'lamp_floor') lamps.push([i.at[0], i.at[1] + 1.5, i.at[2], 1.15]);
    if (i.k === 'lamp_table') lamps.push([i.at[0], i.at[1] + 0.4, i.at[2], 0.8]);
    if (i.k === 'trophy_wall') { lamps.push([i.at[0] + TURN_DX[i.t] * 0.9, i.at[1] + 1.9, i.at[2] + TURN_DZ[i.t] * 0.9, 0.8]); look.trophies?.forEach((t, n) => { const [sx, sy, sz] = trophySlot(n), [tx, tz] = turnXZ(sx, sz, i.t); stamp(g, kit, t.piece, { x: i.at[0] + tx, y: i.at[1] + sy, z: i.at[2] + tz, t: i.t, hex: t.hex, trim: d.trim }, night); }); }
    if (i.k === 'kitchen') lamps.push([i.at[0] + TURN_DX[i.t] * 0.4, i.at[1] + 1.4, i.at[2] + TURN_DZ[i.t] * 0.4, 0.45]);
    if (i.k === 'hoop') {   // the pad you shoot from, with its key
      const pad = (x0: number, x1: number, z0: number, z1: number, y: number, c: RGB) => { const [ax, az] = turnXZ(x0, z0, i.t), [bx, bz] = turnXZ(x1, z1, i.t), X0 = i.at[0] + Math.min(ax, bx), X1 = i.at[0] + Math.max(ax, bx), Z0 = i.at[2] + Math.min(az, bz), Z1 = i.at[2] + Math.max(az, bz); quad(g.solid, [[X0, y, Z0], [X1, y, Z0], [X1, y, Z1], [X0, y, Z1]], [0, 1, 0], 10, [[0, 0], [2, 0], [2, 1], [0, 1]], c); };
      const c = toneRgb(PAINTS[i.col].hex, 0.1), w: RGB = [0.96, 0.95, 0.92];
      pad(-3.4, 3.4, -1.1, 6.6, 0.034, [0.56, 0.58, 0.6]); pad(-1.8, 1.8, -0.4, 5.2, 0.042, c);
      for (const [a, b, e, f] of [[-1.85, -1.75, -0.4, 5.25], [1.75, 1.85, -0.4, 5.25], [-1.85, 1.85, 5.15, 5.25], [-3.3, 3.3, -0.45, -0.35]] as const) pad(a, b, e, f, 0.05, w);
    }
    if (!hung && !i.on && !('flat' in def && def.flat)) { const b = itemBox(i, true); if (i.k === 'tree') disc(g.shade, i.at[0], i.at[2], i.at[1] + 0.045, 2.3, 0.36); else patch(g.shade, b.minX, b.maxX, b.minZ, b.maxZ, i.at[1] + 0.055, inside ? 0.42 : 0.34, 0.28); }
  }
  if (yard && look.part !== 'rest') {   // the house's own foot on the grass, and the step's
    for (const e of d.parts) if (PARTS[e.p].group === 'wall' && e.c[1] === 0 && !has(e.c[0] + TURN_DX[e.t], 0, e.c[2] + TURN_DZ[e.t])) { const [x, z] = edgePoint(d, e.c, e.t, 0.1), a = e.t % 2 === 0; patch(g.shade, x - (a ? 1 : 0.12), x + (a ? 1 : 0.12), z - (a ? 0.12 : 1), z + (a ? 0.12 : 1), 0.03, 0.3, 0.45); }
  } else if (!yard) {
    const panes: Array<[number, number, number, number, number]> = [];
    for (const e of d.parts) if (PARTS[e.p].group === 'wall' && e.c[1] === level && !has(e.c[0] + TURN_DX[e.t], level, e.c[2] + TURN_DZ[e.t]) && e.p !== 'wall' && e.p !== 'rail') { const [x, z] = edgePoint(d, e.c, e.t); panes.push([x, z, -TURN_DX[e.t], -TURN_DZ[e.t], e.p === 'wall_wide' ? 1.25 : isDoor(e.p) ? 0.6 : 0.95]); }
    light(g.solid, lamps, panes, night);
    if (look.inPlace) return g;
    // the lawn it stands on: what you see past the walls is home, never nothing
    const R = 60, G: RGB = [0.36 * (1 - 0.6 * night), 0.5 * (1 - 0.6 * night), 0.29 * (1 - 0.5 * night)], y = -0.06;
    quad(g.solid, [[-R, y, -R], [R, y, -R], [R, y, R], [-R, y, R]], [0, 1, 0], 10, [[0, 0], [1, 0], [1, 1], [0, 1]], G);
    for (const e of d.parts) if (PARTS[e.p].group === 'wall' && e.c[1] === 0 && !has(e.c[0] + TURN_DX[e.t], 0, e.c[2] + TURN_DZ[e.t])) { const [x, z] = edgePoint(d, e.c, e.t, 0.1), a = e.t % 2 === 0; patch(g.shade, x - (a ? 1 : 0.12), x + (a ? 1 : 0.12), z - (a ? 0.12 : 1), z + (a ? 0.12 : 1), -0.03, 0.3, 0.6); }
  }
  return g;
}
/** A door's leaf alone about the origin of its wall piece, in its paint and lit as the room is. */
export function buildLeaf(kit: Kit, d: BuildDoc, p: { p: keyof typeof DOOR_LEAF | string; col: number }): HomeGeometry {
  const g: HomeGeometry = { solid: new Layer(), glow: new Layer(), shade: new Layer() }, leaf = DOOR_LEAF[p.p as keyof typeof DOOR_LEAF];
  if (leaf) stamp(g, kit, leaf, { x: 0, y: 0, z: 0, t: 0, paint: p.col, trim: d.trim }, 0);
  return g;
}
/** One thing on its own about the origin (what you hold while you place it). */
export function buildThing(kit: Kit, i: { k: keyof typeof THINGS; col: number; t: number }, trim: number, trophies?: readonly Trophy[]): HomeGeometry {
  const g: HomeGeometry = { solid: new Layer(), glow: new Layer(), shade: new Layer() };
  stamp(g, kit, i.k, { x: 0, y: 0, z: 0, t: i.t, paint: i.col, trim, wallHex: PAINTS[0].hex }, 0);
  const leaf = DOOR_LEAF[i.k as unknown as keyof typeof DOOR_LEAF]; if (leaf) stamp(g, kit, leaf, { x: 0, y: 0, z: 0, t: i.t, paint: i.col, trim }, 0);
  if (i.k === 'trophy_wall') trophies?.forEach((t, n) => { const [sx, sy, sz] = trophySlot(n), [tx, tz] = turnXZ(sx, sz, i.t); stamp(g, kit, t.piece, { x: tx, y: sy, z: tz, t: i.t, hex: t.hex, trim }, 0); });
  return g;
}
export { edgeKey };
