import { describe, expect, it } from 'vitest';
import { cityPieces } from '@/lib/adventure/city/cityBlocks';
import { DOORS_ALL, type DoorsOn } from '@/lib/adventure/city/cityDoors';
import { DRESS, dressBuilding, plainBlock } from './blockDress';
import { Layer } from './build';

const on = { ...DOORS_ALL, stormside: true, home: true, street: true } as DoorsOn, pieces = cityPieces(on).filter((p) => p.district === 'stormside');
const made = (id: string) => { const b = pieces.flatMap((p) => p.buildings).find((q) => q.id === id)!, s = new Layer(), g = new Layer(); dressBuilding(s, g, b); return { b, s, g }; };

describe('the plain blocks round the street', () => {
  it('each is dressed inside a hand of its own box, the same every time, and light enough for a phone', () => {
    let n = 0;
    for (const p of pieces) {
      let tris = 0;
      for (const b of p.buildings.filter(plainBlock)) {
        n++; const { s, g } = made(b.id); tris += s.tris + g.tris; expect(s.tris + g.tris, b.id).toBeLessThan(3200);
        for (const L of [s, g]) for (let i = 0; i < L.pos.length; i += 3) { expect(L.pos[i]).toBeGreaterThan(b.minX - 0.6); expect(L.pos[i]).toBeLessThan(b.maxX + 0.6); expect(L.pos[i + 2]).toBeGreaterThan(b.minZ - 0.6); expect(L.pos[i + 2]).toBeLessThan(b.maxZ + 0.6); expect(L.pos[i + 1]).toBeGreaterThanOrEqual(0); expect(L.pos[i + 1]).toBeLessThan(b.h + 0.5); }
        expect(made(b.id).s.col).toEqual(s.col);
      }
      expect(tris, `${p.k}.${p.r}`).toBeLessThan(9000);
    }
    expect(n).toBeGreaterThan(20);
  });
  it('its faces look out, and stand off the city\'s own box so neither flickers through the other', () => {
    const b = pieces.flatMap((p) => p.buildings).find(plainBlock)!, { s } = made(b.id), mid = [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
    for (let i = 0; i < s.idx.length; i += 3) { const v = s.idx[i], n = [s.nrm[v * 3], s.nrm[v * 3 + 2]]; if (Math.abs(n[0]) + Math.abs(n[1]) < 0.5) continue; expect((s.pos[v * 3] - mid[0]) * n[0] + (s.pos[v * 3 + 2] - mid[1]) * n[1]).toBeGreaterThan(0); }
    const x = Math.max(...s.pos.filter((_, i) => i % 3 === 0)); expect(x).toBeGreaterThan(b.maxX + DRESS.off - 0.001);
  });
  it('trees, masts and landmarks are left alone', () => { const b = pieces.flatMap((p) => p.buildings).find(plainBlock)!; for (const x of [{ open: true }, { landmark: true }, { windows: false }, { y0: 4 }]) expect(plainBlock({ ...b, ...x })).toBe(false); });
});
