// lane/homes-cities: the rest of the kinds of building, the open places, and the ways to travel by
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MORE_TEMPLATES, RAMP_M, waysOf } from './moreTemplates';
import { ALL_TEMPLATES } from './allTemplates';
import { THINGS } from './catalog';
import { BUILD_USES, CELL, frontDoor, levelOf, readBuild } from './doc';
import { insideReach } from './upstairs';
import { buildHome } from './build';
import { doorwayFree, homeCost, itemBox, whyNot } from './plan';
import { readKit } from './kitFile';
import { rampGround, rampRun } from '@/lib/adventure/travel/templates';
import { cityPageOpen } from '@/lib/adventure/city/cityClosedRooms';
import { HOMES_NEXUS } from './knobs';

const file = (n: string) => { const b = readFileSync(`public/models/homes/${n}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const kit = new Map([...readKit(file('kit-phone.glb')), ...readKit(file('city-phone.glb'))]);
const OPEN = new Set(['market', 'court', 'road', 'strip', 'ramp', 'dock']);

describe('the rest of the templates', () => {
  it('every use a building can have has a template now, and all of it waits behind the Nexus switch', () => {
    expect(HOMES_NEXUS).toBe(0); const uses = new Set(ALL_TEMPLATES.map((t) => t.make().use)); for (const u of BUILD_USES) expect(uses.has(u), u).toBe(true);
    expect(new Set(MORE_TEMPLATES.map((t) => t.id)).size).toBe(MORE_TEMPLATES.length);
  });
  for (const t of MORE_TEMPLATES) it(`${t.name}: reads back whole, everything on its own ground, light enough for a phone`, () => {
    const d = t.make(), r = readBuild(JSON.parse(JSON.stringify(d))); expect(r.ok && r.dropped).toBe(0); expect(r.ok && r.doc).toEqual(d);
    const hw = d.size[0] * CELL / 2, hd = d.size[1] * CELL / 2;
    for (const i of d.items) { const b = itemBox(i); expect(b.minX >= -hw - 0.2 && b.maxX <= hw + 0.2 && b.minZ >= -hd - 0.2 && b.maxZ <= hd + 0.2, `${i.k} ${i.at}`).toBe(true); if (i.at[1] < 3) expect(whyNot(d, i), `${i.k} ${i.at}`).toBeNull(); }
    for (const [n, a] of d.items.entries()) for (const b of d.items.slice(n + 1)) { if (THINGS[a.k].flat || THINGS[b.k].flat || Math.abs(a.at[1] - b.at[1]) > 1) continue; const p = itemBox(a, true), q = itemBox(b, true); expect(p.minX < q.maxX - 0.03 && p.maxX > q.minX + 0.03 && p.minZ < q.maxZ - 0.03 && p.maxZ > q.minZ + 0.03, `${a.k} in ${b.k}`).toBe(false); }
    for (const mode of ['yard', 'inside'] as const) { const g = buildHome(d, kit, { mode }); expect(g.solid.tris + g.glow.tris + g.shade.tris, mode).toBeLessThan(26_000); expect(g.solid.pos.every(Number.isFinite)).toBe(true); }
    expect(homeCost(d)).toBeLessThan(45_000);
    for (const o of t.opens) { expect(cityPageOpen(o.href), o.href).toBe(true); expect(existsSync(`app${o.href}/page.tsx`), o.href).toBe(true); }
  });
  it('the places with an inside: a door with a free step, and the counter can be walked to', () => {
    for (const t of MORE_TEMPLATES.filter((q) => !OPEN.has(q.id))) { const d = t.make(); expect(frontDoor(d), t.id).not.toBeNull(); expect(doorwayFree(d), t.id).toBe(true); const f = t.folk[0]!; expect(f.who).toBe('keeper'); expect(insideReach(d, [0, 1.75]), `${t.id} middle`).toBe(true); expect(whyNot(d, { id: 'folk', k: 'cushion', at: [Math.round(f.at[0] * 4) / 4, 0, Math.round(f.at[1] * 4) / 4], t: 0, col: 0 })?.includes('wall') ?? false, `${t.id} keeper in a wall`).toBe(false); }
  });
  it('no name of a person, a brand or a real place in what a player reads', () => { for (const t of MORE_TEMPLATES) expect(`${t.name} ${t.line}`).toMatch(/^[A-Z][A-Za-z ,.’-]+$/); });
});
describe('what travel reads', () => {
  const ways = (id: string, at: [number, number, number] = [0, 0, 0], yaw = 0, s = 1) => waysOf(MORE_TEMPLATES.find((t) => t.id === id)!.make(), at, yaw, s);
  it('a road, a strip, a ramp and a dock each give one piece of their own kind, the size they are drawn', () => {
    for (const k of ['road', 'strip', 'ramp', 'dock'] as const) { const w = ways(k); expect(w).toHaveLength(1); expect(w[0].kind).toBe(k); const d = MORE_TEMPLATES.find((t) => t.id === k)!.make(); expect(w[0].width).toBeLessThanOrEqual(d.size[0] * CELL); expect(w[0].length).toBeLessThanOrEqual(d.size[1] * CELL); }
    expect(ways('rooftop')).toEqual([]);   // a place to come down on foot, not a runway
  });
  it('they move, turn and grow with the building', () => {
    const [w] = ways('strip', [100, 2, 50], Math.PI / 2, 2); expect(w).toMatchObject({ at: [100, 2, 50], length: 80, width: 28 }); expect(w.yaw).toBeCloseTo(Math.PI / 2);
    const [r] = ways('ramp', [10, 0, 10], Math.PI / 2); expect(r.at[0]).toBeCloseTo(9); expect(r.at[2]).toBeCloseTo(10);
  });
  it('the ground of the ramp is the ramp you see: up toward its lip, for every quarter turn', () => {
    const p = kit.get('ramp')!; let hi = 0, hiZ = 0; for (let i = 0; i < p.pos.length; i += 3) if (p.pos[i + 1] > hi) { hi = p.pos[i + 1]; hiZ = p.pos[i + 2]; } expect(hiZ).toBeLessThan(-2.3);
    for (let q = 0; q < 4; q++) { const [w] = ways('ramp', [0, 0, 0], q * Math.PI / 2), g = rampGround(w), run = rampRun(w), lip = [Math.sin(q * Math.PI / 2) * -1, Math.cos(q * Math.PI / 2) * -1]; expect(run.axis === 'z' ? run.up === Math.sign(Math.round(lip[1])) : run.up === Math.sign(Math.round(lip[0])), `turn ${q}`).toBe(true); expect(w.rise).toBe(RAMP_M.h); expect(g.maxX - g.minX).toBeCloseTo(run.axis === 'z' ? 3 : 5); }
  });
});
