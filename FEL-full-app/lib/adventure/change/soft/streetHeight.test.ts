// lane/world-change: soft marks lie OVER everything a city street is painted with, and under the rings you walk up to. The first pictures showed
// only flowers in the city: the marks were under the paving. The heights are read from the city's own source, so a new higher layer fails here.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OVER_M, PEN_MARKS } from '../marksPen';

const DIR = join(__dirname, '../../city');
describe('the height of a soft mark', () => {
  it('is over every flat street layer and under the 8 cm walk-up rings', () => {
    const ys: number[] = [];
    for (const f of readdirSync(DIR).filter((n) => /^city(View|Dress.*)\.ts$/.test(n) && !n.includes('.test.'))) for (const line of readFileSync(join(DIR, f), 'utf8').split('\n')) {
      if (!/ground\(|'paving'|'rays'|'laneDash'|'crosswalk'|mat: \{/.test(line)) continue;
      for (const m of line.matchAll(/\by: (0\.0\d+)/g)) ys.push(Number(m[1]));
    }
    expect(ys.length).toBeGreaterThan(30); expect(Math.max(...ys)).toBeLessThan(OVER_M.street); expect(OVER_M.street + PEN_MARKS.desk * 3 * 0.0004).toBeLessThan(0.0815);
  });
});
