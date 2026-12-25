// THE FINISHED BODIES' HAIR PICTURE, PAINTED (lane/builder-bar, 2026-12-25). Works out, from numbers alone, the one sheet every built style, beard and head share: sixteen
// bands side by side (lib/babylon/creator/hair/fine.ts names them), the way the finished man's coils and the finished woman's braids were painted (../hero-one/locks.py).
// Colour is brightness only (the hair's colour is the vertex colour's); alpha is a soft slope, not a stencil, so a vertex's coverage thins hair out strand by strand.
//   npx tsx scripts/avatar/hair/atlas.ts        writes public/models/hair/{hair,hair_n,hair.phone}.webp
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { FB, FINE_BANDS, FINE_MARGIN } from '../../../lib/babylon/creator/hair/fine';
/** Coils across a band and down the sheet. */
const CU = 7, CV = 28;

export interface FineAtlas { w: number; h: number; rgba: Uint8Array; normal: Uint8Array | null }

const fr = (x: number): number => x - Math.floor(x), sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const h1 = (x: number, y = 0, s = 0): number => fr(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);
const mod = (a: number, n: number): number => ((a % n) + n) % n;
/** smooth noise that repeats every `nx`, `ny` cells */
function tnoise(x: number, y: number, nx: number, ny: number, s: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = sm(0, 1, x - i), v = sm(0, 1, y - j), g = (a: number, b: number): number => h1(mod(i + a, nx), mod(j + b, ny), s);
  return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v;
}

/** Build the sheet, `px` texels a band. */
export function fineAtlas(px: number, h: number, normals: boolean): FineAtlas {
  const w = px * FINE_BANDS, L = new Float32Array(w * h).fill(1), A = new Float32Array(w * h), H = new Float32Array(w * h);   // brightness, coverage, height
  const at = (band: number, f: (u: number, v: number, x: number, y: number) => [number, number, number]): void => {
    for (let y = 0; y < h; y++) for (let x = 0; x < px; x++) { const u = ((x + 0.5) / px - FINE_MARGIN) / (1 - 2 * FINE_MARGIN), r = f(u, (y + 0.5) / h, x, y), i = y * w + band * px + x; L[i] = r[0]; A[i] = r[1]; H[i] = r[2]; }
  };
  // ── the coils ──
  const near = (cu: number, cv: number, lean: number): [number, number, number] => {
    let best = 9, own = 0, ring = 0; const i = Math.floor(cu), j = Math.floor(cv);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const gi = mod(i + a, CU), gj = mod(j + b, CV), dx = i + a + 0.15 + 0.7 * h1(gi, gj, 1) + lean * (h1(gi, gj, 3) - 0.5) - cu, dy = j + b + 0.15 + 0.7 * h1(gi, gj, 2) + lean * (h1(gi, gj, 4) - 0.5) - cv, d = Math.hypot(dx, dy);
      if (d < best) { best = d; own = h1(gi, gj, 5); ring = Math.atan2(dy, dx); }
    }
    return [best, own, ring];
  };
  const coilAt = (u: number, v: number, t: number): [number, number, number] => {
    const cu = u * CU, cv = v * CV, wob = tnoise(cu * 4, cv * 4, CU * 4, CV * 4, 7) - 0.5, [d, own, ring] = near(cu + 0.25 * wob, cv - 0.25 * wob, 0.9 * t);
    const strand = 0.5 + 0.5 * Math.cos(Math.PI * 2 * (d * 2.3 + 0.5 * wob + t * 1.7) + ring), r = 0.78 * (1 - 0.55 * t ** 1.4) - 0.3 * sm(0.45, 1, t) * own;
    return [(0.5 + 0.5 * t) * (0.5 + 0.5 * strand) * (0.68 + 0.5 * own), (() => { const x = Math.max(0, r + 0.12 * wob), k = x > 0 ? 1 - 0.58 * (d / x) : 0; return k > 0.42 ? 0.42 + (k - 0.42) * (0.3 + 0.7 * h1(own * 97, 3)) : Math.max(0, k); })(), Math.max(0, r - d) + 0.12 * strand];
  };
  for (let k = 0; k < FB.cuts; k++) at(FB.cut + k, (u, v) => coilAt(u, v, (k + 0.35) / FB.cuts));
  at(FB.coils, (u, v) => { const a = coilAt(u, v, 0.05), b = coilAt(u, v, 0.55), up = b[1] > 0.42; return [up ? b[0] : a[0] * 0.62, 0.5 + 0.5 * Math.max(b[1], 0.25 + 0.5 * a[1]), up ? 0.5 + b[2] : a[2]]; });
  // ── combed hair, a plait, plain ──
  at(FB.comb, (u, v) => {
    const x = u + 0.012 * Math.sin(v * Math.PI * 2 + u * 7), n = 0.5 * tnoise(x * 14, v * 2, 14, 2, 11) + 0.32 * tnoise(x * 41, v * 3, 41, 3, 12) + 0.18 * tnoise(x * 90, v * 4, 90, 4, 13);
    const m = tnoise(x * 60, v * 26, 60, 26, 15); return [0.42 + 0.72 * n, Math.min(1, 0.46 + 0.35 * n + 0.6 * m), n];
  });
  at(FB.plait, (u, v) => {
    // two chevrons a repeat, a groove between, single hairs along them
    const m = Math.abs(u - 0.5) * 2, c = fr(v * 16 + m * 0.9 + (u < 0.5 ? 0 : 0.5)), g = Math.pow(Math.sin(c * Math.PI), 0.55), hair = tnoise((c + m) * 9, v * 64 + u * 20, 1 << 20, 1 << 20, 14);
    return [(0.3 + 0.7 * g) * (0.72 + 0.42 * hair) * (1 - 0.35 * m * m), 1, g + 0.15 * hair];
  });
  at(FB.plain, () => [1, 1, 0]);
  // ── locks: single strands drawn along the band ──
  const lock = (band: number, n: number, wide: number, spread: number, wave: number, seed: number, body: number): void => {
    const a = new Float32Array(px * h), l = new Float32Array(px * h).fill(0.5), z = new Float32Array(px * h);
    for (let s = 0; s < n; s++) {
      const r = (k: number): number => h1(s, k, seed), q = (s + 0.5 + 0.7 * (r(1) - 0.5)) / n, x0 = 0.5 + (q - 0.5) * 0.86, from = r(2) ** 2 * 0.1, to = 0.6 + 0.38 * Math.pow(r(3), 0.7), lit = 0.42 + 0.68 * r(4), ph = r(5) * 6.28, top = r(6);
      for (let y = 0; y < h; y++) {
        const v = (y + 0.5) / h; if (v < from || v > to) continue;
        // the strands gather a little half way and part at the tip
        const e = (v - from) / (to - from), gather = 1 - 0.22 * Math.sin(Math.min(1, v * 1.25) * Math.PI), xc = 0.5 + (x0 - 0.5) * gather + spread * (r(7) - 0.5) * v * v + wave * Math.sin(v * 9 + 1.2 * q) + 0.012 * Math.sin(v * 13 + ph);
        const half = wide * (0.7 + 0.6 * r(8)) * (1 - 0.75 * e ** 3) * sm(0, 0.04, e), c = xc * px, hw = half * px, lo = Math.max(0, Math.floor(c - hw - 1.5)), hi = Math.min(px - 1, Math.ceil(c + hw + 1.5));
        for (let x = lo; x <= hi; x++) {
          const d = Math.abs(x + 0.5 - c), k = Math.min(1, Math.max(0, (hw - d) / 1.4 + 0.55)), i = y * px + x; if (k <= 0) continue;
          const zz = top + 0.25 * (1 - d / (hw + 1)); if (k > 0.35 && zz >= z[i]) { z[i] = zz; l[i] = lit * (0.7 + 0.3 * (1 - (d / (hw + 0.5)) ** 2)) * (0.72 + 0.28 * sm(0, 0.25, v)); }
          a[i] = Math.max(a[i], k * (0.62 + 0.38 * r(9)) * (1 - 0.35 * sm(0.75, 1, e)));
        }
      }
    }
    if (body) for (let y = 0; y < h; y++) for (let x = 0; x < px; x++) { const v = y / h, i = y * px + x, m = Math.abs(x / px - 0.5) * 2, k = (1 - sm(0.55, 0.85, m)) * (1 - sm(body * 0.7, body, v)) * sm(0, 0.03, v); if (k > a[i]) { a[i] = k; if (z[i] === 0) l[i] = 0.34; } }
    at(band, (_u, _v, x, y) => { const i = y * px + x; return [l[i], a[i], z[i]]; });
  };
  lock(FB.lock, 46, 0.018, 0.30, 0, 21, 0.72); lock(FB.lock + 1, 40, 0.017, 0.42, 0, 22, 0.6); lock(FB.lock + 2, 52, 0.016, 0.22, 0, 23, 0.78);
  lock(FB.wisp, 9, 0.011, 0.55, 0.02, 24, 0); lock(FB.curl, 15, 0.02, 0.2, 0.17, 25, 0);
  const rgba = new Uint8Array(w * h * 4), normal = normals ? new Uint8Array(w * h * 4) : null;
  for (let i = 0; i < w * h; i++) { const l = Math.round(255 * Math.min(1, Math.max(0, L[i])) ** (1 / 2.2)); rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = l; rgba[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, A[i]))); }
  if (normal) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const b0 = Math.floor(x / px) * px, xa = Math.max(b0, x - 1), xb = Math.min(b0 + px - 1, x + 1), ya = mod(y - 1, h), yb = mod(y + 1, h), dx = (H[y * w + xb] - H[y * w + xa]) * 1.1, dy = (H[yb * w + x] - H[ya * w + x]) * 0.8, n = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    normal[i] = Math.round((-dx / n * 0.5 + 0.5) * 255); normal[i + 1] = Math.round((-dy / n * 0.5 + 0.5) * 255); normal[i + 2] = Math.round((1 / n * 0.5 + 0.5) * 255); normal[i + 3] = 255;
  }
  return { w, h, rgba, normal };
}

/** Half the size, averaged (brightness by coverage, so a strand's edge never picks up the empty texel's grey). */
function half(a: FineAtlas): FineAtlas {
  const w = a.w / 2, h = a.h / 2, rgba = new Uint8Array(w * h * 4), normal = a.normal ? new Uint8Array(w * h * 4) : null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let l = 0, al = 0, k = 0; const o = (y * w + x) * 4, n = [0, 0, 0];
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = ((y * 2 + dy) * a.w + x * 2 + dx) * 4, c = a.rgba[i + 3] / 255; l += a.rgba[i] * (c + 0.001); k += c + 0.001; al += c; if (a.normal) for (let q = 0; q < 3; q++) n[q] += a.normal[i + q] / 4; }
    rgba[o] = rgba[o + 1] = rgba[o + 2] = Math.round(l / k); rgba[o + 3] = Math.round((al / 4) * 255);
    if (normal) { normal[o] = n[0]; normal[o + 1] = n[1]; normal[o + 2] = n[2]; normal[o + 3] = 255; }
  }
  return { w, h, rgba, normal };
}

async function main(): Promise<void> {
  const out = 'public/models/hair'; mkdirSync(out, { recursive: true });
  const big = half(fineAtlas(256, 1024, true)), small = half(fineAtlas(128, 512, false));
  const save = (d: Uint8Array, a: FineAtlas, f: string, o: object) => sharp(d, { raw: { width: a.w, height: a.h, channels: 4 } }).webp({ effort: 6, alphaQuality: 90, exact: true, ...o }).toFile(`${out}/${f}`).then((i) => console.log(f, a.w, a.h, i.size));
  await save(big.rgba, big, 'hair.webp', { quality: 88 }); await save(big.normal!, big, 'hair_n.webp', { quality: 88 }); await save(small.rgba, small, 'hair.phone.webp', { quality: 84 });
}
void main();
