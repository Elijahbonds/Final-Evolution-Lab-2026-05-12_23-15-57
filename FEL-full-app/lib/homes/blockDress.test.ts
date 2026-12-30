import { describe, expect, it } from 'vitest';
import { cityPieces } from '@/lib/adventure/city/cityBlocks';
import { DOORS_ALL, type DoorsOn } from '@/lib/adventure/city/cityDoors';
import { DRESS, dressBuilding, markedSides, plainBlock, roofThings } from './blockDress';
import { dressedPieces } from './cityStreetView';
import { DRESS_DISTRICTS } from './dressLooks';
import { wallMarks } from './wallMarks';
import { Layer } from './build';

const on = { ...DOORS_ALL, services: true, cards: true, nexus: true, arts: true, sports: true, edges: true, life: true, stormside: true, home: true, street: true } as DoorsOn, pieces = dressedPieces(cityPieces(on)), marks = wallMarks(on);
const made = (id: string) => { const b = pieces.flatMap((p) => p.buildings).find((q) => q.id === id)!, s = new Layer(), g = new Layer(); dressBuilding(s, g, b, marks); return { b, s, g }; };
const OUT = DRESS.off + DRESS.awning + 0.05, UP = 3.5;   // an awning over the pavement, a tank on the roof

describe('the plain blocks round the street', () => {
  it('each is dressed close to its own box, the same every time, and light enough for a phone', () => {
    let n = 0;
    for (const p of pieces) {
      let tris = 0;
      for (const b of p.buildings.filter(plainBlock)) {
        n++; const { s, g } = made(b.id); tris += s.tris + g.tris; expect(s.tris + g.tris, b.id).toBeLessThan(3200);
        for (const L of [s, g]) for (let i = 0; i < L.pos.length; i += 3) { expect(L.pos[i]).toBeGreaterThan(b.minX - OUT); expect(L.pos[i]).toBeLessThan(b.maxX + OUT); expect(L.pos[i + 2]).toBeGreaterThan(b.minZ - OUT); expect(L.pos[i + 2]).toBeLessThan(b.maxZ + OUT); expect(L.pos[i + 1]).toBeGreaterThanOrEqual(0); expect(L.pos[i + 1]).toBeLessThan(b.h + UP); }
        expect(made(b.id).s.col).toEqual(s.col);
      }
      expect(tris, `${p.k}.${p.r}`).toBeLessThan(9500);
    }
    expect(n).toBeGreaterThan(20);
  });
  it('its faces look out, and stand off the city\'s own box so neither flickers through the other', () => {
    const b = pieces.flatMap((p) => p.buildings).find(plainBlock)!, { s } = made(b.id), mid = [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
    for (let i = 0; i < s.idx.length; i += 3) { const v = s.idx[i], n = [s.nrm[v * 3], s.nrm[v * 3 + 2]]; if (Math.abs(n[0]) + Math.abs(n[1]) < 0.5 || s.pos[v * 3 + 1] >= b.h) continue; expect((s.pos[v * 3] - mid[0]) * n[0] + (s.pos[v * 3 + 2] - mid[1]) * n[1]).toBeGreaterThan(0); }
    const x = Math.max(...s.pos.filter((_, i) => i % 3 === 0)); expect(x).toBeGreaterThan(b.maxX + DRESS.off - 0.001);
  });
  it('trees, masts and landmarks are left alone', () => { const b = pieces.flatMap((p) => p.buildings).find(plainBlock)!; for (const x of [{ open: true }, { landmark: true }, { windows: false }, { y0: 4 }]) expect(plainBlock({ ...b, ...x })).toBe(false); });
  it('an awning hangs over your head, and nothing under it stands off the wall', () => {
    for (const b of pieces.flatMap((p) => p.buildings).filter(plainBlock)) { const { s } = made(b.id); for (let i = 0; i < s.pos.length; i += 3) if (s.pos[i + 1] < 2.05) for (const over of [b.minX - s.pos[i], s.pos[i] - b.maxX, b.minZ - s.pos[i + 2], s.pos[i + 2] - b.maxZ]) expect(over, b.id).toBeLessThan(0.45); }
  });
  it('a wall with a door, a stand or a sign of the city on it keeps its lower part as it is', () => {
    let n = 0; expect([...DRESS_DISTRICTS]).toEqual(['stormside', 'market']);
    for (const b of pieces.flatMap((p) => p.buildings).filter(plainBlock)) { const m = markedSides(b, marks); if (!m.size) continue; n++; const { s, g } = made(b.id);
      for (const L of [s, g]) for (let i = 0; i < L.pos.length; i += 3) if (L.pos[i + 1] < DRESS.bare - 0.5) { const x = L.pos[i], z = L.pos[i + 2]; if (m.has(1) && x > b.minX + 0.6 && x < b.maxX - 0.6) expect(z, `${b.id} north`).toBeGreaterThan(b.minZ - 0.01); if (m.has(0) && x > b.minX + 0.6 && x < b.maxX - 0.6) expect(z, `${b.id} south`).toBeLessThan(b.maxZ + 0.01); } }
    expect(n).toBeGreaterThan(5);
  });
  it('what stands on a roof is on that roof, and is solid in the city\'s world', () => {
    let n = 0; for (const b of pieces.flatMap((p) => p.buildings).filter(plainBlock)) for (const r of roofThings(b)) { n++; expect(r.minX).toBeGreaterThan(b.minX + 0.5); expect(r.maxX).toBeLessThan(b.maxX - 0.5); expect(r.minZ).toBeGreaterThan(b.minZ + 0.5); expect(r.maxZ).toBeLessThan(b.maxZ - 0.5); expect(r.y0).toBe(b.h); }
    expect(n).toBeGreaterThan(100);
  });
  it('from far away a block already has the colour it wears near; with neither your home nor the street no colour is touched, and your home alone gives the same ones', () => {
    const off = cityPieces({ ...on, home: false, street: false }), all = cityPieces(on).flatMap((p) => p.buildings), old = new Map(off.flatMap((p) => p.buildings.map((b) => [b.id, b] as const)));
    let n = 0; for (const p of cityPieces(on)) for (const b of p.buildings) { const w = old.get(b.id); if (!w || b.id === 'sts.garden.canopy.old') continue; if (DRESS_DISTRICTS.has(p.district) && plainBlock(b)) { if (w.wall !== b.wall) n++; expect({ ...b, wall: 0, roof: 0 }).toEqual({ ...w, wall: 0, roof: 0 }); } else expect(b).toEqual(w); }
    expect(n).toBeGreaterThan(80); expect(all.length).toBeGreaterThan(0);
    const home = new Map(cityPieces({ ...on, street: false }).flatMap((p) => p.buildings.map((b) => [b.id, b] as const))); for (const b of all) if (plainBlock(b)) expect(home.get(b.id), b.id).toEqual(b);   // lane/world-on
  });
});
