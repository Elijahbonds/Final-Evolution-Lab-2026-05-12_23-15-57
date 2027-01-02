/**
 * THE RICH CITY: the Map Stone's dress. Pure. Today's stone is a plain solid box (cityBlocks `xr.mapstone`, 2.8 x 1.8 m, 1 m high): it stays,
 * and stays the only solid. This lays a foot, a cap and a map round it, in the street set's concrete and steel: the city's own cells
 * in their districts' own colours, on the top, and the middle of the city on the side that faces an arrival. No words, no new picture.
 */
import { STREET_TILES, type StreetTile } from '@/lib/babylon/visual/street/streetPixels';
import type { GeoData } from '@/lib/babylon/visual/nature/natureGeo';
import { CITY_COLS, CITY_ROWS, FOUNTAIN, CITY_RECT, MAP_STONE, districtOfCell } from './cityLayout';

type V = readonly [number, number, number];
/** Half the box (m) and the cap's top: a centimetre or so over the solid's, so feet stand on it. */
const HX = 1.4, HZ = 0.9, CAP = 0.985;

export function mapStoneGeo(near: boolean): GeoData {
  const P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], G: number[] = [], I: number[] = [];
  const quad = (o: V, du: V, dv: V, n: V, tile: StreetTile, tone: V): void => {
    const b = P.length / 3, [x, y, w, h] = STREET_TILES[tile], lu = Math.min(0.9, Math.hypot(...du) / 2.8), lv = Math.min(0.9, Math.hypot(...dv) / 2.8);
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(o[0] + du[0] * s + dv[0] * t, o[1] + du[1] * s + dv[1] * t, o[2] + du[2] * s + dv[2] * t); N.push(...n); U.push(x + w * (0.05 + lu * s), y + h * (0.05 + lv * t)); C.push(...tone, 0); G.push(0, 0); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const slab = (hx: number, hz: number, y0: number, y1: number, tone: V): void => {
    const d = y1 - y0, side = tone.map((c) => c * 0.9) as unknown as V;
    quad([-hx, y1, -hz], [2 * hx, 0, 0], [0, 0, 2 * hz], [0, 1, 0], 'concrete', tone);
    quad([-hx, y0, hz], [2 * hx, 0, 0], [0, d, 0], [0, 0, 1], 'concrete', side); quad([-hx, y0, -hz], [2 * hx, 0, 0], [0, d, 0], [0, 0, -1], 'concrete', side);
    quad([hx, y0, -hz], [0, 0, 2 * hz], [0, d, 0], [1, 0, 0], 'concrete', side); quad([-hx, y0, -hz], [0, 0, 2 * hz], [0, d, 0], [-1, 0, 0], 'concrete', side);
  };
  slab(HX + 0.12, HZ + 0.12, 0, 0.12, [0.72, 0.7, 0.66]); slab(HX + 0.015, HZ + 0.015, 0.12, 0.86, [0.9, 0.86, 0.79]); slab(HX + 0.09, HZ + 0.09, 0.86, CAP, [1.05, 1, 0.92]);
  /** A map: rows r0..r1, its middle at `m`, `ex` and `ez` the way a cell's width and the next row go, `n` out of the stone. */
  const map = (m: V, ex: V, ez: V, n: V, r0: number, r1: number): void => {
    const rows = r1 - r0 + 1, at = (k: number, r: number, up: number): V => [0, 1, 2].map((i) => m[i] + ex[i] * (k - CITY_COLS / 2) + ez[i] * (r - rows / 2) + n[i] * up) as unknown as V, by = (v: V, s: number): V => v.map((c) => c * s) as unknown as V;
    quad(at(-0.7, -0.7, 0.004), by(ex, CITY_COLS + 1.4), by(ez, rows + 1.4), n, 'steel', [0.45, 0.42, 0.38]); quad(at(-0.3, -0.3, 0.008), by(ex, CITY_COLS + 0.6), by(ez, rows + 0.6), n, 'concrete', [0.62, 0.86, 1.02]);
    for (let r = r0; r <= r1; r++) for (let k = 0; k < CITY_COLS; k++) {
      const d = districtOfCell(k, r); if (!d) continue; if (!near && (k + r) % 2) continue;   // from afar every other cell, twice as wide
      const hex = d.color, c = [1, 3, 5].map((i) => 0.18 + parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as V; quad(at(k + 0.05, r - r0 + 0.05, 0.012), by(ex, near ? 0.9 : 1.9), by(ez, 0.9), n, 'concrete', c);
    }
    const fk = (FOUNTAIN.x - CITY_RECT.minX) / 64, fr = (FOUNTAIN.z - CITY_RECT.minZ) / 64 - r0; quad(at(fk - 0.55, fr, 0.016), by(ex.map((c, i) => c + ez[i]) as unknown as V, 0.55), by(ex.map((c, i) => c - ez[i]) as unknown as V, 0.55), n, 'enamel', [1.25, 0.9, 0.9]);   // you are here
  };
  map([0, CAP, 0], [0.098, 0, 0], [0, 0, 0.09], [0, 1, 0], 0, CITY_ROWS - 1);
  map([0, 0.49, HZ + 0.015], [0.115, 0, 0], [0, -0.08, 0], [0, 0, 1], 4, 10);
  return { positions: new Float32Array(P), normals: new Float32Array(N), uvs: new Float32Array(U), colors: new Float32Array(C), uvs2: new Float32Array(G), indices: new Uint32Array(I), tris: I.length / 3, height: CAP, halfWidth: HX, crownY: 0, crownR: 0, trunkR: 0, fronds: false };
}
export const MAP_STONE_AT = { x: MAP_STONE.x, z: MAP_STONE.z } as const;
