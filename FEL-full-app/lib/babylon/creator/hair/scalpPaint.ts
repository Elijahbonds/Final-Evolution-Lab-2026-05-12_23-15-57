// THE HAIR PAINTED ON THE SCALP (lane/builder-bar, 2026-12-25). Pure. The finished pair's own cuts have it in their skin: a soft edge of fine hair at the hairline, the shade between
// the coils, a fade that thins to skin. Any other cut had cards alone, and a card ends in a hard, sawn edge. Each style says how much hair is on the skin at a place (GeoBuilder.skin);
// this draws that into a small picture on the face's own layout, which the skin's shader lays over the clean face in the hair's colour (heroOnePaint.ts).

import { angOf } from './headField';
import { hash, type V3 } from './geo';

export interface ScalpSkin {
  /** head frame points, three to a vertex */
  P: ArrayLike<number>;
  /** on the face's own picture, 0..1 */
  UV: ArrayLike<number>;
  I: ArrayLike<number>;
}
export const SCALP_PX = { desktop: 384, mobile: 256 } as const;
/** Nothing is painted under this height (head frame, metres): the neck and the jaw. */
const LOW = -0.13;

/** Its small copies, seen from afar, mix what lies further out: at two texels a hijab showed a spot of skin at the crown's seam (phone, 2026-12-26). */
const GROW = 7;

/** One byte a texel, how much hair: laid out as `s.UV`, grown GROW texels past every edge so no seam shows a light line. */
export function scalpPicture(skin: (a: number, b: number, p: V3) => number, s: ScalpSkin, size: number, low = LOW): Uint8Array {
  const out = new Uint8Array(size * size), has = new Uint8Array(size * size), { P, UV, I } = s;
  for (let t = 0; t + 2 < I.length; t += 3) {
    const id = [I[t], I[t + 1], I[t + 2]]; if (id.every((v) => P[v * 3 + 1] < low)) continue;
    const x = id.map((v) => UV[v * 2] * size - 0.5), y = id.map((v) => UV[v * 2 + 1] * size - 0.5), A = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(A) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(...x) - 0.01)), x1 = Math.min(size - 1, Math.floor(Math.max(...x) + 0.01)), y0 = Math.max(0, Math.ceil(Math.min(...y) - 0.01)), y1 = Math.min(size - 1, Math.floor(Math.max(...y) + 0.01));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const o = j * size + i; if (out[o] === 255) continue;
      const b1 = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / A, b2 = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / A, b0 = 1 - b1 - b2; if (b0 < -0.001 || b1 < -0.001 || b2 < -0.001) continue;
      const p = [0, 1, 2].map((k) => P[id[0] * 3 + k] * b0 + P[id[1] * 3 + k] * b1 + P[id[2] * 3 + k] * b2) as V3, [a, b] = angOf(p[0], p[1], p[2]), k = skin(a, b, p);
      has[o] = 1; out[o] = Math.max(out[o], Math.round(255 * Math.min(1, k <= 0 ? 0 : k * (1 - 0.3 * (1 - k) * hash(o, 7)))));   // (where two pieces of skin share a place on the picture, the one with hair or cloth on it has it)
    }
  }
  for (let g = 0; g < GROW; g++) { const was = has.slice(); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const o = j * size + i; if (was[o]) continue; for (const q of [i ? o - 1 : -1, i < size - 1 ? o + 1 : -1, o - size, o + size]) if (q >= 0 && q < was.length && was[q]) { out[o] = out[q]; has[o] = 1; break; } } }
  return out;
}
