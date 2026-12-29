// lane/join-16: clearAt answers from a grid of the city's solids since 2026-12-29 (it held up the city's load). The same answer as reading
// every solid, which is what it did before: asked here at points all over the city and hard against its walls and props.
import { expect, it } from 'vitest';
import { cityPieces } from './cityBlocks';
import { DOORS_ALL, DOORS_OFF, type DoorsOn } from './cityDoors';
import { cityDoorsOn } from './cityUi';
import { clearAt } from './cityServices';

function everySolid(x: number, z: number, o: DoorsOn, m: number): boolean {
  for (const p of cityPieces(o)) {
    for (const b of p.buildings) if (!b.open && x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m) return false;
    for (const q of p.props) if (Math.hypot(q.x - x, q.z - z) < m + 0.4) return false;
  }
  return true;
}

it('clearAt answers as reading every solid does, for every margin anything asks with', () => {
  let t = 7, asked = 0, shut = 0; const rnd = (): number => { t = (t * 16807) % 2147483647; return t / 2147483647; };
  for (const o of [DOORS_OFF, DOORS_ALL, cityDoorsOn()]) {
    const solids = cityPieces(o).flatMap((p) => [...p.buildings.map((b) => [b.minX, b.maxX, b.minZ, b.maxZ]), ...p.props.map((q) => [q.x, q.x, q.z, q.z])]);
    for (const m of [0.6, 1.5, 2.1, 5]) for (let i = 0; i < 700; i++) {
      const s = solids[Math.floor(rnd() * solids.length)], far = i % 3 === 0;   // most of them within a step of a solid's edge, where a grid could go wrong
      const x = far ? -400 + rnd() * 1700 : (rnd() < 0.5 ? s[0] : s[1]) + (rnd() - 0.5) * 6, z = far ? -900 + rnd() * 1500 : (rnd() < 0.5 ? s[2] : s[3]) + (rnd() - 0.5) * 6;
      const want = everySolid(x, z, o, m); asked++; if (!want) shut++;
      expect(clearAt(x, z, o, m), `${x.toFixed(2)}, ${z.toFixed(2)} margin ${m}`).toBe(want);
    }
  }
  expect(asked).toBe(8400); expect(shut).toBeGreaterThan(1500); expect(shut).toBeLessThan(7500);
});
