import { describe, expect, it } from 'vitest';
import { STRAIT, straitGeometry } from './straitSea';
import { CITY_RECT } from '@/lib/adventure/city/cityLayout';
import { PLACES } from './crossings';

/** How whole the water is at (x, z): -1 where there is none. */
function waterAt(x: number, z: number): number {
  const g = straitGeometry(); let a = -1;
  for (let n = 0; n < g.positions.length / 3; n += 4) {
    const x0 = g.positions[n * 3], z0 = g.positions[n * 3 + 2], x1 = g.positions[(n + 2) * 3], z1 = g.positions[(n + 2) * 3 + 2];
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) a = Math.max(a, g.colors[n * 4 + 3] + (g.colors[(n + 1) * 4 + 3] - g.colors[n * 4 + 3]) * ((x - x0) / (x1 - x0)));
  }
  return a;
}
describe('the water between the shores', () => {
  it('whole wherever you fly out to the Coast, thin at the surf, none on the beach or in the streets', () => {
    for (const z of [-400, -128, 0, 200, 600]) for (const x of [-195, -400, -1500]) expect(waterAt(x, z)).toBe(1);
    expect(waterAt(STRAIT.surfX, 0)).toBeCloseTo(0, 5);
    expect(waterAt(-120, 0)).toBe(-1); expect(waterAt(300, -128)).toBe(-1);
    expect(PLACES.city.rect.minX).toBe(CITY_RECT.minX);
  });
  it('the harbour has it up to the quay', () => { expect(waterAt(0, 300)).toBe(1); expect(waterAt(-100, 500)).toBe(1); expect(waterAt(100, 500)).toBe(-1); });
});
