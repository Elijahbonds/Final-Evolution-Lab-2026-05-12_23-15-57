import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cityPieces } from '../adventure/city/cityBlocks';
import { DOORS_ALL, GARDEN } from '../adventure/city/cityDoors';
import { PLANT, PLANTED, gardenDress } from './gardenDress';
import { THINGS } from './catalog';
import { readKit } from './kitFile';

const kit = () => { const b = readFileSync('public/models/homes/kit-phone.glb'); return readKit(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
const garden = (street: boolean) => cityPieces({ ...DOORS_ALL, stormside: true, home: true, street }).find((p) => p.k === 8 && p.r === 11)!;

describe('the garden opposite your gate', () => {
  it('is planted inside its own hedges, light enough for a phone, and the path and the gate stay clear', () => {
    const g = gardenDress(kit()), S = g.solid; expect(S.tris + g.glow.tris + g.shade.tris).toBeLessThan(9000); expect(S.tris).toBeGreaterThan(1500);
    for (let i = 0; i < S.pos.length; i += 3) { expect(S.pos[i]).toBeGreaterThan(GARDEN.minX - 1.5); expect(S.pos[i]).toBeLessThan(GARDEN.maxX + 0.1); expect(S.pos[i + 2]).toBeGreaterThan(GARDEN.minZ - 0.1); expect(S.pos[i + 2]).toBeLessThan(GARDEN.maxZ + 0.1); expect(S.pos[i + 1]).toBeGreaterThan(-2.1); }
    for (const [k, x, z] of PLANTED) { const r = Math.max(THINGS[k].w, THINGS[k].d) / 2, d = Math.hypot(x - GARDEN.tree[0], z - GARDEN.tree[1]); expect(d - r > PLANT.outer || d + r < PLANT.inner, `${k} ${x},${z} on the round`).toBe(true); if (x < GARDEN.tree[0] - PLANT.outer) expect(Math.abs(z - GARDEN.gateZ) - r, `${k} ${x},${z} on the path`).toBeGreaterThan(PLANT.half); }
  });
  it('its hedges, gate and ground are the city\'s own as they were; only the green heap is a tree from afar', () => {
    const a = garden(false), b = garden(true), old = (id: string) => /canopy\.old|trunk\.old/.test(id);
    expect(b.ground).toEqual(a.ground); expect(b.props).toEqual(a.props); expect(b.buildings.filter((q) => !old(q.id))).toEqual(a.buildings.filter((q) => !old(q.id)));
    expect(b.buildings.filter((q) => old(q.id)).every((q) => q.open)).toBe(true); expect(b.buildings.filter((q) => old(q.id)).length).toBe(2);
  });
});
