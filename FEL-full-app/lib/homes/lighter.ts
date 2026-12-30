/**
 * THE KIT, SEEN FROM ACROSS THE STREET (lane/world-integrate, homes.city). The kit's edges are rounded and its rails turned: from 26 m off nobody sees that, and
 * a phone paid for every bit of it. This makes the same piece with fewer triangles: inside each part, corners closer together than `cell` become one corner, and
 * what has no width left goes. Parts are never joined to each other, so a frame stays in front of its wall. The grid is never coarser than the part is thick:
 * a round rail becomes a square one and nothing vanishes. A part smaller than `drop`, or a strip narrower than `thin`, is left out. Made once a piece, when it is first asked for. Pure.
 */
import type { Kit, KitPiece } from './kitFile';

export interface Lighter { /** m */ cell: number; /** m, corner to corner */ drop: number; /** m: a strip narrower than this is left out as well (a pixel or two from where it is used) */ thin?: number }

export function lighterPiece(P: KitPiece, o: Lighter): KitPiece {
  const n = P.pos.length / 3, up = new Int32Array(n), p = (i: number, a: number): number => P.pos[i * 3 + a];
  for (let i = 0; i < n; i++) up[i] = i;
  const top = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  // a part: triangles that share a corner, or a corner's place
  const at = new Map<string, number>();
  for (let i = 0; i < n; i++) { const k = `${Math.round(p(i, 0) * 1000)},${Math.round(p(i, 1) * 1000)},${Math.round(p(i, 2) * 1000)}`, j = at.get(k); if (j === undefined) at.set(k, i); else up[top(i)] = top(j); }
  for (let i = 0; i < P.idx.length; i += 3) { up[top(P.idx[i])] = top(P.idx[i + 1]); up[top(P.idx[i + 1])] = top(P.idx[i + 2]); }
  const box = new Map<number, number[]>();
  for (let i = 0; i < n; i++) { const r = top(i); let b = box.get(r); if (!b) box.set(r, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])); for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], p(i, a)); b[a + 3] = Math.max(b[a + 3], p(i, a)); } }
  // whole steps across a part, so both its sides are on the grid
  const cells = new Map<string, number>(), cellOf = new Int32Array(n).fill(-1), sum: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = top(i), b = box.get(r)!; const e = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((q, w) => w - q); if (Math.hypot(...e) < o.drop || e[1] < (o.thin ?? 0)) continue;
    let k = `${r}`; for (let a = 0; a < 3; a++) { const w = b[a + 3] - b[a], step = Math.max(1e-4, w / Math.max(1, Math.round(w / o.cell))); k += `,${Math.round((p(i, a) - b[a]) / step)}`; }
    let c = cells.get(k); if (c === undefined) { c = cells.size; cells.set(k, c); sum.push(0, 0, 0, 0); } cellOf[i] = c;
  }
  // a cell's one corner stands at the mean of its corners, each by how much surface hangs on it: a wall's own corner wins over a rounding's
  for (let i = 0; i < P.idx.length; i += 3) {
    const [a, b, c] = [P.idx[i], P.idx[i + 1], P.idx[i + 2]]; if (cellOf[a] < 0) continue;
    const ux = p(b, 0) - p(a, 0), uy = p(b, 1) - p(a, 1), uz = p(b, 2) - p(a, 2), vx = p(c, 0) - p(a, 0), vy = p(c, 1) - p(a, 1), vz = p(c, 2) - p(a, 2), w = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) + 1e-9;
    for (const q of [a, b, c]) { const s = cellOf[q] * 4; for (let d = 0; d < 3; d++) sum[s + d] += p(q, d) * w; sum[s + 3] += w; }
  }
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], rgb: number[] = [], fel: number[] = [], idx: number[] = [], made = new Map<string, number>(), had = new Set<string>();
  const q = (v: number, m: number): number => Math.round(v * m);
  const corner = (i: number): number => {
    const c = cellOf[i], f = P.fel.subarray(i * 4, i * 4 + 4), k = `${c}:${q(P.nrm[i * 3], 2)},${q(P.nrm[i * 3 + 1], 2)},${q(P.nrm[i * 3 + 2], 2)}:${q(P.uv[i * 2], 16)},${q(P.uv[i * 2 + 1], 16)}:${f.join()}:${q(P.rgb[i * 3], 16)},${q(P.rgb[i * 3 + 1], 16)},${q(P.rgb[i * 3 + 2], 16)}`;
    let j = made.get(k);
    if (j === undefined) { j = made.size; made.set(k, j); const s = c * 4, w = sum[s + 3]; pos.push(sum[s] / w, sum[s + 1] / w, sum[s + 2] / w); nrm.push(P.nrm[i * 3], P.nrm[i * 3 + 1], P.nrm[i * 3 + 2]); uv.push(P.uv[i * 2], P.uv[i * 2 + 1]); rgb.push(P.rgb[i * 3], P.rgb[i * 3 + 1], P.rgb[i * 3 + 2]); fel.push(...f); }
    return j;
  };
  for (let i = 0; i < P.idx.length; i += 3) {
    const t = [P.idx[i], P.idx[i + 1], P.idx[i + 2]], c = t.map((v) => cellOf[v]);
    if (c[0] < 0 || c[0] === c[1] || c[1] === c[2] || c[0] === c[2]) continue;
    const lo = c.indexOf(Math.min(...c)), k = `${c[lo]},${c[(lo + 1) % 3]},${c[(lo + 2) % 3]}`;
    if (had.has(k)) continue;   // the same triangle twice, once flattened
    had.add(k); idx.push(corner(t[0]), corner(t[1]), corner(t[2]));
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), rgb: Float32Array.from(rgb), fel: Uint8Array.from(fel), idx: Uint16Array.from(idx) };
}

/** The whole kit made lighter, a piece when it is asked for. `next()` makes one more ahead of time; false when all are made. */
export function lighterKit(kit: Kit, o: Lighter): Kit & { next(): boolean } {
  const m = new Map<string, KitPiece>(), names = [...kit.keys()]; let at = 0;
  const get = (k: string): KitPiece | undefined => { let p = m.get(k); if (!p) { const own = kit.get(k); if (!own) return undefined; m.set(k, (p = lighterPiece(own, o))); } return p; };
  return Object.assign(Object.create(null) as object, {
    get, has: (k: string) => kit.has(k), size: kit.size, keys: () => kit.keys(), values: () => names.map((k) => get(k)!)[Symbol.iterator](), entries: () => names.map((k): [string, KitPiece] => [k, get(k)!])[Symbol.iterator](),
    forEach: (fn: (v: KitPiece, k: string, x: Kit) => void) => { for (const k of names) fn(get(k)!, k, kit); }, [Symbol.iterator]: () => names.map((k): [string, KitPiece] => [k, get(k)!])[Symbol.iterator](),
    next: () => { while (at < names.length && m.has(names[at])) at++; if (at >= names.length) return false; get(names[at++]); return true; },
  }) as unknown as Kit & { next(): boolean };
}
