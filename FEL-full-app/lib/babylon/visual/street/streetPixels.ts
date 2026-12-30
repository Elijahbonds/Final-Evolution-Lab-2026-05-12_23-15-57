/** STREET SET: the sheet of materials and sign faces, as plain pixels. Pure, as the nature set's. No text, no marks of anybody's. */
import { clamp01, fbm, hash2, lerp, rngOf, smooth } from '../nature/natureMath';
import { TilePaint, emboss, mixC, scaleC, type C3, type Pixels, type Tile } from '../nature/naturePixels';

export const STREET_TILES = {
  metalDark: [0, 0.75, 0.25, 0.25], steel: [0.25, 0.75, 0.25, 0.25], wood: [0.5, 0.75, 0.25, 0.25], concrete: [0.75, 0.75, 0.25, 0.25],
  lens: [0, 0.5, 0.25, 0.25], plastic: [0.25, 0.5, 0.25, 0.25], soil: [0.5, 0.5, 0.25, 0.25], poster: [0.75, 0.5, 0.25, 0.25],
  signs: [0, 0.25, 0.25, 0.25], mesh: [0.25, 0.25, 0.25, 0.25], enamel: [0.5, 0.25, 0.25, 0.25], band: [0.75, 0.25, 0.25, 0.25],
} as const satisfies Record<string, Tile>;
export type StreetTile = keyof typeof STREET_TILES;
export const STREET_CUTOUT: readonly StreetTile[] = ['signs', 'mesh'];
/** The four sign faces on the `signs` tile, each a quarter of it: [u, v] of its lower-left corner within the tile. */
export const SIGN_FACES = { ahead: [0, 0.5], bus: [0.5, 0.5], cycle: [0, 0], noEntry: [0.5, 0] } as const;

export function paintStreetAtlas(size: number, seed = 5): Pixels {
  const px: Pixels = { w: size, h: size, data: new Uint8Array(size * size * 4) }, r = rngOf(seed), T = (n: StreetTile): TilePaint => new TilePaint(px, STREET_TILES[n]);
  for (let i = 0; i < size * size; i++) { px.data[i * 4] = 90; px.data[i * 4 + 1] = 92; px.data[i * 4 + 2] = 90; }   // alpha stays 0: a painter only ever raises it, so the cut-out tiles start clear
  const speck = (u: number, v: number, n: number, s: number): number => hash2(Math.floor(u * n), Math.floor(v * n), s);
  { const h = (u: number, v: number): number => fbm(u, v, 10, 4, 1); T('metalDark').each((u, v) => { const wear = smooth(0.66, 0.8, fbm(u, v, 14, 3, 2)); return scaleC(mixC(mixC([34, 46, 42], [52, 66, 60], h(u, v)), [120, 112, 98], 0.35 * wear), emboss(h, u, v, 0.01, 0.9)); }); }
  T('steel').each((u, v) => { const streak = fbm(u * 0.08, v, 48, 3, 3), k = 0.86 + 0.24 * streak + 0.05 * speck(u, v, 256, 4); return scaleC(mixC([150, 156, 160], [186, 190, 192], fbm(u, v, 4, 2, 5)), k); });
  { const h = (u: number, v: number): number => fbm(u * 0.1, v, 36, 4, 6); T('wood').each((u, v) => { const g = h(u, v), knot = 1 - smooth(0, 0.06, Math.abs(fbm(u, v, 5, 2, 7) - 0.72)); return scaleC(mixC([128, 84, 48], [184, 134, 84], g), emboss(h, u, v, 0.006, 0.8) * (1 - 0.3 * knot) * (0.92 + 0.14 * fbm(u, v, 3, 2, 8))); }); }
  { const h = (u: number, v: number): number => fbm(u, v, 9, 5, 9); T('concrete').each((u, v) => { const pore = speck(u, v, 200, 10) > 0.965 ? 0.72 : 1, stain = smooth(0.55, 0.8, fbm(u, v * 0.3, 6, 3, 11)); return scaleC(mixC([150, 146, 138], [190, 186, 176], h(u, v)), emboss(h, u, v, 0.012, 1) * pore * (1 - 0.16 * stain)); }); }
  T('lens').each((u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; return mixC([255, 246, 214], [255, 196, 112], clamp01(d)); });
  T('plastic').each((u, v) => scaleC(mixC([40, 58, 52], [58, 78, 70], fbm(u, v, 6, 3, 12)), 0.92 + 0.12 * speck(u, v, 180, 13)));
  T('soil').each((u, v) => scaleC(mixC([52, 38, 28], [92, 68, 48], fbm(u, v, 12, 4, 14)), 0.8 + 0.4 * speck(u, v, 120, 15)));
  // a blank poster: a low sun over water, no words
  T('poster').each((u, v) => {
    const edge = Math.min(u, 1 - u, v, 1 - v); if (edge < 0.05) return scaleC([120, 124, 126], 0.8 + 0.3 * fbm(u, v, 20, 2, 16));
    const sun = 1 - smooth(0.1, 0.13, Math.hypot(u - 0.5, (v - 0.56) * 1.0)), sky = mixC([250, 150, 70], [60, 120, 170], smooth(0.5, 0.98, v)), sea = mixC([28, 70, 96], [240, 150, 90], smooth(0.2, 0.5, v) * (0.5 + 0.5 * Math.sin(v * 160)) * (1 - smooth(0, 0.3, Math.abs(u - 0.5))));
    return v < 0.5 ? sea : mixC(sky, [255, 236, 170], sun);
  });
  { // four round sign faces, cut out
    const t = T('signs'); t.fill([240, 240, 236], 0);
    const face = (cx: number, cy: number, rim: C3, fill: C3): void => { t.disc(cx, cy, 0.225, rim, rim); t.disc(cx, cy, 0.19, fill, fill); };
    const W: C3 = [246, 246, 240];
    face(0.25, 0.75, [246, 246, 240], [30, 96, 170]); t.blade(0.25, 0.63, 0.25, 0.83, 0.028, 0.028, W, W, false, 0); t.blade(0.17, 0.77, 0.25, 0.87, 0.028, 0.02, W, W, false, 0); t.blade(0.33, 0.77, 0.25, 0.87, 0.028, 0.02, W, W, false, 0);
    face(0.75, 0.75, [246, 246, 240], [30, 96, 170]); t.blade(0.65, 0.76, 0.85, 0.76, 0.085, 0.085, W, W, false, 0); t.blade(0.67, 0.79, 0.83, 0.79, 0.028, 0.028, [30, 96, 170], [30, 96, 170], false, 0); t.disc(0.69, 0.665, 0.028, W, W); t.disc(0.81, 0.665, 0.028, W, W);
    face(0.25, 0.25, [246, 246, 240], [36, 132, 84]); for (const cx of [0.18, 0.32]) { t.disc(cx, 0.22, 0.055, W, W); t.disc(cx, 0.22, 0.036, [36, 132, 84], [36, 132, 84]); }
    t.blade(0.18, 0.22, 0.24, 0.31, 0.011, 0.011, W, W, false, 0); t.blade(0.24, 0.31, 0.32, 0.22, 0.011, 0.011, W, W, false, 0); t.blade(0.24, 0.31, 0.3, 0.33, 0.011, 0.011, W, W, false, 0); t.blade(0.18, 0.22, 0.26, 0.22, 0.011, 0.011, W, W, false, 0);
    face(0.75, 0.25, [246, 246, 240], [200, 44, 40]); t.blade(0.63, 0.25, 0.87, 0.25, 0.04, 0.04, W, W, false, 0);
  }
  { // wire mesh, cut out: two families of diagonals
    const t = T('mesh'); t.fill([150, 156, 160], 0); const c: C3 = [140, 146, 150], hi: C3 = [196, 200, 202];
    for (let i = -12; i <= 24; i++) { const o = i / 12; t.blade(o, 0, o + 1, 1, 0.0075, 0.0075, c, hi, false, 0.3); t.blade(o + 1, 0, o, 1, 0.0075, 0.0075, c, hi, false, 0.3); }
  }
  T('enamel').each((u, v) => { const chip = smooth(0.74, 0.8, fbm(u, v, 16, 3, 17)); return scaleC(mixC(mixC([178, 36, 30], [208, 58, 44], fbm(u, v, 5, 3, 18)), [92, 70, 60], chip), 0.94 + 0.1 * speck(u, v, 200, 19)); });
  T('band').each((u, v) => { const on = Math.floor(v * 4) % 2 === 0; return scaleC(on ? [236, 236, 230] : [196, 44, 40], 0.9 + 0.14 * fbm(u, v, 12, 2, 20)); });
  void r; void lerp; return px;
}
