// lane/homes-cities (homes.upstairs, 1): the second floor: it fits, you can walk up and down, nobody can wall the stairs off, the roof holds you
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVEL_H, cellAt, cellKey, floorCells, levelOf, readBuild, type BuildDoc, type BuildItem } from './doc';
import { applyEdit, History } from './edit';
import { THINGS, THING_KINDS } from './catalog';
import { buildHome } from './build';
import { homeProblems, itemBox, roomUsed, whyNot } from './plan';
import { CITY_PLOT, homeFloor, storeyPieces, toPlot, toWorld, withHomeWorld } from './plot';
import { HOME_TEMPLATES, homeTemplate } from './templates';
import { ON_ROOF, floorY, nextStorey, roofY, stairsFoot, stairsOf, stairsProblem, stairsTop, stairsY, storeys } from './upstairs';
import { BuildTool } from './tool';
import { readKit } from './kitFile';
import { HOMES_UPSTAIRS } from './knobs';

const kit = readKit((() => { const b = fs.readFileSync('public/models/homes/kit-phone.glb'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; })());
const mid = (b: { minX: number; maxX: number; minZ: number; maxZ: number }): [number, number] => [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
const tall = (id: string): BuildDoc => { const r = applyEdit(homeTemplate(id).make(), { do: 'storey', on: true }); if (!r.ok) throw new Error(`${id}: ${r.why}`); return r.doc; };
/** Walk in a straight line by the walker's own rule: a rise past 0.45 m stops you. */
function walker(d: BuildDoc) {
  const flat = { source: { groundY: () => 0, clear: () => true, rails: [], walls: [], bounds: { minX: -1e3, maxX: 1e3, minZ: -1e3, maxZ: 1e3 } } } as never, w = withHomeWorld(flat) as unknown as { source: { groundY(x: number, z: number): number | null }; home: { set(...a: unknown[]): void } }, cells = floorCells(d);
  let s = 0, x = 0, y = 0, z = 0; const load = () => { const q = storeyPieces(d, s); w.home.set(q.feet, homeFloor(d, s), q.sight); };
  load();
  return {
    at: (px: number, pz: number, py = 0, on = 0) => { x = px; z = pz; y = py; s = on; load(); }, get y() { return y; }, get storey() { return s; }, get pos() { return [x, z]; },
    go: (tx: number, tz: number): boolean => { for (let n = 0; n < 4000; n++) { const dx = tx - x, dz = tz - z, l = Math.hypot(dx, dz); if (l < 0.06) return true; const nx = x + (dx / l) * 0.05, nz = z + (dz / l) * 0.05, g = w.source.groundY(...toWorld(nx, nz)) ?? 0; if (g - y > 0.45) return false; x = nx; z = nz; y = g; const m = nextStorey(d, cells, s, x, y, z); if (m !== s) { s = m; load(); } } return false; },
    fall: (px: number, pz: number, from: number): number => { x = px; z = pz; y = from; for (let n = 0; n < 400; n++) { const m = nextStorey(d, cells, s, x, y, z); if (m !== s) { s = m; load(); } const g = w.source.groundY(...toWorld(x, z)) ?? 0; if (y - 0.1 <= g) { y = g; return g; } y -= 0.1; } return y; },
  };
}

describe('a second floor', () => {
  it('ships switched on (the owner\'s yes, 2026-12-29)', () => { expect(HOMES_UPSTAIRS).toBe(1); });
  for (const t of HOME_TEMPLATES.filter((q) => q.id !== 'open')) it(`${t.name}: goes on with its stairs, or says what is in the way, and comes off again`, () => {
    const d = t.make(), r = applyEdit(d, { do: 'storey', on: true });
    if (!r.ok) { expect(r.why).toContain('clear strip'); return; }
    const n = r.doc;
    expect(storeys(n)).toBe(2); expect(stairsOf(n, 0)).toHaveLength(1); expect(stairsProblem(n)).toBeNull(); expect(homeProblems(n)).toEqual([]); expect(roomUsed(n)).toBeLessThan(1);
    expect(n.roofs.every((q) => q.c[1] === 1)).toBe(true); for (const i of n.items) expect(whyNot(n, i), i.k).toBeNull();
    const back = readBuild(JSON.parse(JSON.stringify(n))); expect(back.ok && back.dropped === 0 && back.doc).toEqual(n);
    const off = applyEdit(n, { do: 'storey', on: false }); expect(off.ok && storeys(off.doc)).toBe(1); expect(off.ok && off.doc.items.length).toBe(d.items.length);
  });
  it('at least three of the finished homes take one as they stand', () => { expect(HOME_TEMPLATES.filter((t) => applyEdit(t.make(), { do: 'storey', on: true }).ok).length).toBeGreaterThanOrEqual(3); });
  it('up the stairs, about upstairs, and down again, on foot', () => {
    const d = tall('cottage'), s = stairsOf(d)[0], w = walker(d), foot = mid(stairsFoot(s)), top = mid(stairsTop(s));
    w.at(...foot); expect(w.go(...top)).toBe(true); expect(w.storey).toBe(1); expect(w.y).toBeCloseTo(LEVEL_H, 5);
    expect(w.go(...foot)).toBe(true); expect(w.storey).toBe(0); expect(w.y).toBe(0);
  });
  it('you go on at the foot only: the sides hold, up there the rail does, and no wall lets you off the edge', () => {
    const d = tall('cottage'), s = stairsOf(d)[0], w = walker(d), [hx, hz] = [s.at[0], s.at[2]], b = itemBox(s), alongZ = s.t % 2 === 0;
    for (const k of [-1, 1]) { const from: [number, number] = alongZ ? [k < 0 ? b.minX - 0.3 : b.maxX + 0.3, hz] : [hx, k < 0 ? b.minZ - 0.3 : b.maxZ + 0.3], [cx, cz] = cellAt(d, ...from); if (!floorCells(d).has(cellKey(cx, 0, cz))) continue; w.at(...from); expect(w.go(hx, hz)).toBe(false); w.at(...from, LEVEL_H, 1); expect(w.go(hx, hz)).toBe(false); }
    w.at(...mid(stairsTop(s)), LEVEL_H, 1); for (const [x, z] of [[20, 0], [-20, 0], [0, 20], [0, -20]]) { w.go(x, z); const [cx, cz] = cellAt(d, ...(w.pos as [number, number])); expect(floorCells(d).has(cellKey(cx, 1, cz))).toBe(true); w.at(...mid(stairsTop(s)), LEVEL_H, 1); }
  });
  it('the floor over the stairs is open, everywhere else it is whole, and so is the ceiling under it', () => {
    const d = tall('cottage'), s = stairsOf(d)[0], hole = itemBox(s), area = (level: 0 | 1, y: number, up: number): number => {
      const g = buildHome(d, kit, { mode: 'inside', level, inPlace: true }).solid; let a = 0;
      for (let i = 0; i < g.idx.length; i += 3) { const v = [0, 1, 2].map((k) => g.idx[i + k] * 3); if (v.some((k) => Math.abs(g.pos[k + 1] - y) > 1e-4 || g.nrm[k + 1] !== up)) continue; const [p, q, r] = v, mx = (g.pos[p] + g.pos[q] + g.pos[r]) / 3, mz = (g.pos[p + 2] + g.pos[q + 2] + g.pos[r + 2]) / 3; expect(mx > hole.minX && mx < hole.maxX && mz > hole.minZ && mz < hole.maxZ).toBe(false); a += Math.abs((g.pos[q] - g.pos[p]) * (g.pos[r + 2] - g.pos[p + 2]) - (g.pos[r] - g.pos[p]) * (g.pos[q + 2] - g.pos[p + 2])) / 2; }
      return a;
    }, all = [...floorCells(d)].filter((c) => c.startsWith('1:')).length * 4 - 1.5 * 4;
    expect(area(1, LEVEL_H, 1)).toBeCloseTo(all, 2); expect(area(0, 3, -1)).toBeCloseTo(all, 2);
  });
  it('nobody can take the stairs away, stand something at them, wall them in, or open a door on the air', () => {
    const d = tall('cottage'), s = stairsOf(d)[0], why = (e: Parameters<typeof applyEdit>[1]): string | null => { const r = applyEdit(d, e); return r.ok ? null : r.why; };
    expect(why({ do: 'take', id: s.id })).toBe('The stairs are the only way up.');
    const [fx, fz] = mid(stairsFoot(s)), [tx, tz] = mid(stairsTop(s)), box = (x: number, y: number, z: number): BuildItem => ({ id: 'i.new', k: 'cushion', at: [x, y, z], t: 0, col: 1 }), plant = (x: number, y: number, z: number): BuildItem => ({ ...box(x, y, z), k: 'plant' });
    expect(why({ do: 'put', item: plant(fx, 0, fz) })).toBe('Leave a step free at the stairs.'); expect(why({ do: 'put', item: plant(tx, LEVEL_H, tz) })).toBe('Leave a step free at the stairs.');
    expect(why({ do: 'put', item: box(s.at[0], LEVEL_H, s.at[2]) })).toBe('That is over the stairs.');
    const [cx, cz] = cellAt(d, s.at[0], s.at[2]); expect(why({ do: 'floor', c: [cx, 1, cz], on: false })).toBe('Move the stairs first.');
    const rim = d.parts.find((p) => p.c[1] === 1 && p.p !== 'floor')!; expect(why({ do: 'edge', p: 'wall_door', c: rim.c, t: rim.t })).toBe('A door up here would open on the air.'); expect(why({ do: 'edge', p: 'wall_wide', c: rim.c, t: rim.t })).toBeNull();
    expect(applyEdit(homeTemplate('cottage').make(), { do: 'floor', c: [7, 1, 5], on: true })).toEqual({ ok: false, why: 'Add the second floor first.' });
  });
  it('coming down out of the sky you stand on the roof, not in a room; at the door you are on the ground', () => {
    for (const id of ['cottage', 'courtyard', 'garden']) {
      const d = homeTemplate(id).make(), w = walker(d); w.at(0, 13); expect(w.go(1, 12)).toBe(true);
      for (const p of d.parts) if (p.p === 'floor') { const x = (p.c[0] - 7.5) * 2, z = (p.c[2] - 6.5) * 2, y = w.fall(x, z, 14); expect(y).toBeCloseTo(roofY(d, x, z)!, 5); expect(y).toBeGreaterThanOrEqual(3); expect(w.storey).toBe(ON_ROOF); w.at(14, 13); }
      expect(w.fall(0, 12, 9)).toBeLessThan(1.3); expect(w.storey).toBe(0);
    }
  });
  it('stairs put down where you stand never keep you in them: you are let out at the door', () => {
    const d = tall('cottage'), s = stairsOf(d)[0], at = toWorld(s.at[0], s.at[2]), was = homeTemplate('cottage').make(); expect(CITY_PLOT.shutIn(was, 0, ...at, 0)).toBe(false); expect(CITY_PLOT.shutIn(d, 0, ...at, 0)).toBe(true);
    expect(CITY_PLOT.shutIn(d, 0, ...toWorld(...mid(stairsFoot(s))), 0)).toBe(false); expect(CITY_PLOT.shutIn(d, 1, ...toWorld(...mid(stairsTop(s))), LEVEL_H)).toBe(false); expect(CITY_PLOT.shutIn(d, 0, ...toWorld(0, 12), 0)).toBe(false);
  });
  it('a home of one floor answers exactly as before', () => { const d = homeTemplate('cottage').make(), c = floorCells(d); for (let x = -15; x < 15; x++) for (let z = -13; z < 13; z++) { expect(floorY(d, c, 0, x, z)).toBeNull(); expect(nextStorey(d, c, 0, x, 0, z)).toBe(0); } expect(toPlot(...toWorld(3, 4)).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([3, 4]); });
  it('the slope rises one floor from foot to top', () => { const s: BuildItem = { id: 's', k: 'stairs', at: [2, 0, 3], t: 1, col: 1 }; expect(stairsY(s, 2 + 1.999, 3)).toBeCloseTo(0, 2); expect(stairsY(s, 2 - 1.999, 3)).toBeCloseTo(LEVEL_H, 2); expect(stairsY(s, 2, 4)).toBeNull(); expect(stairsY(s, 2, 3.7)! - stairsY(s, 2, 3)!).toBeCloseTo(0.95, 5); });
  it('a thousand presses upstairs never break the home or shut the stairs', () => {
    let s = 11; const r = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }, t = new BuildTool(tall('cottage'), 'in', 1), kinds = THING_KINDS.filter((k) => !THINGS[k].fixed); let done = 0;
    for (let n = 0; n < 900; n++) {
      const k = r(); t.aim(r() * 14 - 7, r() * 12 - 9);
      if (k < 0.3) t.hold(kinds[Math.floor(r() * kinds.length)]); else if (k < 0.45) t.useBrush({ kind: 'edge', p: (['wall', 'wall_arch', 'rail', 'wall_window'] as const)[Math.floor(r() * 4)] }); else if (k < 0.55) t.useBrush({ kind: 'floor', on: r() < 0.6 }); else if (k < 0.6) t.turn(); else if (k < 0.66) t.take(); else if (k < 0.7) t.goTo(t.level ? 0 : 1);
      if (t.press()) done++;
    }
    expect(done).toBeGreaterThan(60); expect(storeys(t.doc)).toBe(2); expect(stairsProblem(t.doc)).toBeNull(); expect(homeProblems(t.doc)).toEqual([]); expect(stairsOf(t.doc)).toHaveLength(1);
    expect(t.doc.items.some((i) => levelOf(i.at[1]) === 1)).toBe(true);
  });
  it('undo while you build upstairs puts you on the ground floor when upstairs is gone', () => { const t = new BuildTool(homeTemplate('cottage').make(), 'in'); expect(t.goTo(1)).toBe(false); expect(t.apply({ do: 'storey', on: true })).toBe(true); expect(t.goTo(1)).toBe(true); expect(t.undo()).toBe(true); expect(t.level).toBe(0); expect(new History(t.doc).canUndo).toBe(false); });
});
