// lane/homes-cities: the document, its rules, the edits, the templates, the save and the kit it is drawn with. No screen.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEVEL_H, LIMITS, cellKey, edgeKey, emptyBuild, floorCells, frontDoor, readBuild, type BuildDoc, type BuildItem } from './doc';
import { KIT_EXTRAS, PARTS, PART_KINDS, SHELVES, THINGS, THING_KINDS, type ThingDef } from './catalog';
import { FINISHES, FLOORS, PAINTS } from './lists';
import { HOME_TRIS, doorReachable, homeCost, homeProblems, itemBox, rimEdges, roofsFor, roomUsed, whyNot, yardBoxes } from './plan';
import { applyEdit, History } from './edit';
import { HOME_TEMPLATES, homeTemplate, starterHome } from './templates';
import { HOMES_ASIDE_KEY, HOMES_KEY, loadHome, storeHome } from './save';
import { readKit, SHEET_ROWS, sheetV } from './kitFile';
import { buildHome } from './build';
import { TROPHY_SLOTS, trophiesOf } from './trophies';
import { USES } from './uses';
import { KIT_COST } from './kitCost';
import { RIM_Y, SHOT, ballAt, barAt, hoopCam, shotEnd } from './hoopShot';
import { cityPageOpen } from '@/lib/adventure/city/cityClosedRooms';

const file = (n: string) => { const b = readFileSync(join(process.cwd(), 'public/models/homes', n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const phone = new Map([...readKit(file('kit-phone.glb')), ...readKit(file('city-phone.glb'))]), desk = new Map([...readKit(file('kit.glb')), ...readKit(file('city.glb'))]);
const thing = (d: BuildDoc, k: string): BuildItem => d.items.find((i) => i.k === k)!;
const memory = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('the shooting camera', () => {
  // how far above the middle of the picture a point sits (tan of the angle), from a camera looking level enough to treat its tilt as an angle
  const rise = (c: ReturnType<typeof hoopCam>, p: [number, number, number]): number => { const el = (q: [number, number, number]) => Math.atan2(q[1] - c.pos[1], Math.hypot(q[0] - c.pos[0], q[2] - c.pos[2])); return el(p) - el(c.look); };
  it('has the ring near the middle and you under it, from anywhere on the pad, both ways up', () => {
    const rim: [number, number, number] = [0, RIM_Y, 0];
    for (const tall of [true, false]) for (const p of [[0, 0, -4.3], [2.2, 0, -4.3], [-2.2, 0, -5], [0, 0, -2.2]] as Array<[number, number, number]>) {
      const c = hoopCam(p, rim, tall); expect(Math.abs(rise(c, rim))).toBeLessThan(0.12); expect(rise(c, [p[0], 1.8, p[2]])).toBeLessThan(-0.1); expect(Math.hypot(c.pos[0], c.pos[2])).toBeGreaterThan(Math.hypot(p[0], p[2]) + 3);
    }
  });
});

describe('a saved home', () => {
  it('reads back exactly as it was written, every template', () => {
    for (const t of HOME_TEMPLATES) { const d = t.make(), r = readBuild(JSON.parse(JSON.stringify(d))); expect(r.ok, t.id).toBe(true); if (r.ok) { expect(r.dropped, t.id).toBe(0); expect(r.doc, t.id).toEqual(d); } }
  });
  it('junk is dropped and counted, never thrown; numbers are clamped; lists are capped; no word can be stored', () => {
    for (const x of [null, 3, 'home', [], {}, { kind: 'fel-build', v: 2, id: 'a' }, { kind: 'fel-build', v: 1 }]) expect(readBuild(x).ok).toBe(false);
    const d = starterHome() as unknown as Record<string, unknown>, n = (d.items as unknown[]).length;
    d.items = [...(d.items as unknown[]), { id: 'x', k: 'constructor', at: [0, 0, 0], t: 0, col: 0 }, { id: 'y', k: 'sofa', at: [1e9, NaN, 'z'], t: 77, col: -4, text: 'hello' }, null, 'sofa', { id: 'bad id!', k: 'sofa', at: [0, 0, 0], t: 0, col: 0 }];
    d.parts = [...(d.parts as unknown[]), { id: 'q1', p: 'toString', c: [1, 0, 1], t: 0, m: 0, col: 0 }, { id: 'q2', p: 'floor', c: [99, 0, 1], t: 0, m: 0, col: 0 }];
    d.name = ['<b>', 400];
    const r = readBuild(d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc.items.length).toBe(n + 1); expect(r.dropped).toBe(6);
    const y = r.doc.items.find((i) => i.id === 'y')!;
    expect(y.at).toEqual([16, 0, 0]); expect(y.t).toBe(3); expect(y.col).toBe(0); expect('text' in y).toBe(false);
    expect(r.doc.name).toEqual([0, 11]);
    const many = { ...starterHome(), items: Array.from({ length: 999 }, (_, i) => ({ id: `m${i}`, k: 'rug', at: [0, 0, 0], t: 0, col: 0 })) };
    const m = readBuild(many); expect(m.ok && m.doc.items.length).toBe(LIMITS.items);
  });
  it('one edge holds one wall, whichever side it was put on; a thing whose table is gone comes down', () => {
    expect(edgeKey([3, 0, 4], 1)).toBe(edgeKey([4, 0, 4], 3)); expect(edgeKey([3, 0, 4], 0)).toBe(edgeKey([3, 0, 5], 2));
    const d = starterHome(); d.items = d.items.filter((i) => i.k !== 'nightstand');
    const r = readBuild(d); expect(r.ok && r.doc.items.find((i) => i.k === 'lamp_table')).toMatchObject({ at: [-5.5, 0, -1.75] });
  });
  it('the device copy: saved, loaded, a broken one kept aside, a full or missing device never breaks the home', () => {
    const s = memory(), a = loadHome(s); expect(a.home.template).toBe('cottage');
    const e = applyEdit(a.home, { do: 'trim', col: 5 }); expect(e.ok).toBe(true);
    if (e.ok) expect(storeHome({ ...a, home: e.doc, spare: homeTemplate('open').make(), rev: 4 }, s)).toBe(true);
    const b = loadHome(s); expect(b.home.trim).toBe(5); expect(b.spare?.template).toBe('open'); expect(b.rev).toBe(4);
    s.m.set(HOMES_KEY, '{oops'); expect(loadHome(s).home.template).toBe('cottage'); expect(s.m.get(HOMES_ASIDE_KEY)).toBe('{oops');
    expect(loadHome(null).home.template).toBe('cottage'); expect(storeHome(a, null)).toBe(false);
    expect(storeHome(a, { getItem: () => null, setItem: () => { throw new Error('full'); } })).toBe(false);
  });
});

describe('the templates', () => {
  for (const t of HOME_TEMPLATES) it(`${t.id}: a door you can reach, everything standing where it may, walls all round, room to spare`, () => {
    const d = t.make(), cells = floorCells(d);
    expect(homeProblems(d)).toEqual([]);
    expect(frontDoor(d)).not.toBeNull();
    for (const i of d.items) expect([i.k, whyNot(d, i)], `${i.k} at ${i.at}`).toEqual([i.k, null]);
    const walls = new Set(d.parts.filter((p) => PARTS[p.p].group === 'wall' && PARTS[p.p].edge).map((p) => edgeKey(p.c, p.t)));
    for (const r of rimEdges(d, 0)) expect(walls.has(r.key), r.key).toBe(true);
    const covered = new Set(d.roofs.flatMap((r) => Array.from({ length: r.w * r.d }, (_, i) => cellKey(r.c[0] + (i % r.w), 0, r.c[2] + Math.floor(i / r.w)))));
    expect([...cells].every((c) => covered.has(c)) && covered.size === cells.size).toBe(true);
    expect(roomUsed(d)).toBeLessThan(0.62);
  });
  it('the starter home has a thing for each use the player asked for', () => {
    const uses = new Set(starterHome().items.map((i) => (THINGS[i.k] as ThingDef).use).filter(Boolean));
    for (const u of ['hoop', 'gym', 'trophies', 'closet', 'music', 'garden', 'rides', 'partner']) expect(uses.has(u as never), u).toBe(true);
  });
});

describe('changing a home', () => {
  const home = starterHome(), sofa = thing(home, 'sofa');
  const why = (e: Parameters<typeof applyEdit>[1], d = home) => { const r = applyEdit(d, e); return r.ok ? null : r.why; };
  it('refuses in plain words what does not fit, and leaves the home as it was', () => {
    const before = JSON.stringify(home), at = (x: number, z: number, k = sofa) => ({ do: 'move' as const, item: { ...k, at: [x, 0, z] as [number, number, number] } });
    expect(why(at(3.5, 0.5))).toBe('The home gym is in the way.');
    expect(why(at(5.75, -3.75))).toBe('That goes through a wall.');
    expect(why(at(1, 0.5))).toBe('It would block the front door.');
    expect(why(at(16, 9))).toBe('That is over your fence.');
    expect(why({ do: 'move', item: { ...thing(home, 'bed'), at: [0, 0, 9] } })).toBe('That belongs inside.');
    expect(why({ do: 'move', item: { ...thing(home, 'hoop'), at: [0, 0, 0] } })).toBe('That belongs in the yard.');
    expect(why(at(0, 9))).toBeNull();   // a sofa on the lawn is your own business
    expect(JSON.stringify(home)).toBe(before);
  });
  it('never lets you shut yourself out: no fence across the path, no home without a door', () => {
    const gate = home.parts.find((p) => p.p === 'gate')!, door = frontDoor(home)!;
    expect(doorReachable(home)).toBe(true);
    expect(why({ do: 'edge', p: 'fence', c: gate.c, t: gate.t })).toBe('You could not walk from the gate to the door.');
    expect(why({ do: 'take', id: door.id })).toBe('It needs a front door.');
    const r = applyEdit({ ...home, items: [] }, { do: 'edge', p: 'wall_door', c: [6, 0, 7], t: 0 });   // the door moves: there is one
    expect(r.ok && r.doc.parts.filter((p) => p.p === 'wall_door').length).toBe(1);
  });
  it('walls and the roof follow the floor: a square more, a square less, and back is the same house', () => {
    const plain: BuildDoc = { ...home, items: [] }, a = applyEdit(plain, { do: 'floor', c: [11, 0, 6], on: true });
    expect(a.ok).toBe(true); if (!a.ok) return;
    const walls = (d: BuildDoc) => new Set(d.parts.filter((p) => PARTS[p.p].group === 'wall').map((p) => edgeKey(p.c, p.t)));
    for (const r of rimEdges(a.doc, 0)) expect(walls(a.doc).has(r.key)).toBe(true);
    expect(walls(a.doc).size).toBe(rimEdges(a.doc, 0).length);
    expect(a.doc.roofs.length).toBe(2);
    const b = applyEdit(a.doc, { do: 'floor', c: [11, 0, 6], on: false });
    expect(b.ok && walls(b.doc)).toEqual(walls(plain)); expect(b.ok && b.doc.roofs.map(({ id: _i, ...r }) => r)).toEqual(plain.roofs.map(({ id: _i, ...r }) => r));
    expect(why({ do: 'floor', c: [2, 0, 2], on: true })).toBe('Start next to the house.');
    expect(why({ do: 'floor', c: [5, 0, 6], on: false })).toBe('Move the bed first.');
    expect(why({ do: 'floor', c: [8, 1, 1], on: true })).toBe('A second floor needs a room under it.');
  });
  it('taking the square under the front door away moves the door to the new front', () => {
    const plain: BuildDoc = { ...home, items: [] }, r = applyEdit(plain, { do: 'floor', c: [8, 0, 7], on: false });
    expect(r.ok).toBe(true); if (r.ok) { expect(frontDoor(r.doc)!.t).toBe(0); expect(homeProblems(r.doc)).toEqual([]); }
  });
  it('a lamp rides its nightstand, turned with it, and goes with it; undo brings both back', () => {
    const h = new History(home), n = thing(home, 'nightstand');
    expect(h.do({ do: 'move', item: { ...n, at: [-0.25, 0, -5], t: 0 } }).ok).toBe(true);
    expect(thing(h.doc, 'lamp_table').at).toEqual([-0.25, 0.54, -5]);
    expect(h.do({ do: 'take', id: n.id }).ok).toBe(true);
    expect(h.doc.items.some((i) => i.k === 'lamp_table')).toBe(false);
    h.undo(); h.undo(); expect(h.doc).toEqual(home); expect(h.canUndo).toBe(false);
    h.redo(); expect(thing(h.doc, 'nightstand').at).toEqual([-0.25, 0, -5]);
  });
  it('a full home says so, and taking things out always works', () => {
    let d: BuildDoc = { ...home, items: [] }, n = 0, last = '';
    for (let z = -13.5; z < 13.5 && !last; z += 0.75) for (let x = -15.25; x < 15.5; x += 1.25) {
      const r = applyEdit(d, { do: 'put', item: { id: `r${n++}`, k: 'ball_rack', at: [x, 0, Math.round(z * 4) / 4], t: 0, col: 0 } });
      if (r.ok) d = r.doc; else if (/full/.test(r.why)) { last = r.why; break; }
    }
    expect(last).toBe('Your home is full. Take something out first.'); expect(homeCost(d)).toBeLessThanOrEqual(HOME_TRIS);
    expect(applyEdit(d, { do: 'take', id: d.items[0].id }).ok).toBe(true);
  });
});

describe('the kit', () => {
  it('has every part, thing and trophy, on a phone and on a computer, each on the floor and inside the size the rules use', () => {
    const names = [...PART_KINDS.filter((k) => k !== 'floor' && k !== 'path'), ...THING_KINDS, ...KIT_EXTRAS];
    for (const kit of [phone, desk]) for (const n of names) expect(kit.has(n), n).toBe(true);
    for (const k of THING_KINDS) for (const kit of [phone, desk]) {
      const p = kit.get(k)!, def = THINGS[k]; let [x, z, lo, hi] = [0, 0, 9, 0];
      for (let i = 0; i < p.pos.length; i += 3) { x = Math.max(x, Math.abs(p.pos[i])); z = Math.max(z, Math.abs(p.pos[i + 2])); lo = Math.min(lo, p.pos[i + 1]); hi = Math.max(hi, p.pos[i + 1]); }
      expect(lo, `${k} foot`).toBeGreaterThan(k === 'bush' ? -0.07 : -0.03);   // a bush sits in the ground a little
      if (k === 'tree' || k === 'parasol' || k === 'plant' || def.wall) continue;   // their crowns reach over what you walk under
      expect(x * 2, `${k} width`).toBeLessThan(def.w + 0.12); expect(z * 2, `${k} depth`).toBeLessThan(def.d + 0.12); expect(Math.abs(hi - def.h), `${k} height`).toBeLessThan(0.12);
    }
  });
  it('a home and its shelf need only the home\'s own file: the city\'s pieces are in theirs', () => {
    const own = readKit(file('kit-phone.glb'));
    for (const k of THING_KINDS) expect(own.has(k), k).toBe(THINGS[k].shelf !== 'shops');
    for (const t of HOME_TEMPLATES) { const d = t.make(); for (const q of [...d.items.map((i) => i.k), ...d.parts.map((p) => p.p)]) if (q !== 'floor' && q !== 'path') expect(own.has(q), `${t.id} ${q}`).toBe(true); }
  });
  it('the rows, the costs and the shelves match the files they mirror', () => {
    const py = readFileSync(join(process.cwd(), 'scripts/homes-kit/sheet.py'), 'utf8'), rows = [...py.matchAll(/\('(\w+)', (\d+), (\d+), ([\d.]+)\)/g)].map((m) => [Number(m[2]), Number(m[3]), Number(m[4])]);
    expect(rows).toEqual(SHEET_ROWS.map((r) => [...r]));
    for (const r of [...FINISHES, ...FLOORS]) expect(SHEET_ROWS[r.row]).toBeDefined();
    expect(sheetV(0, 1)).toBeGreaterThan(sheetV(0, 0)); expect(sheetV(0, 0)).toBeGreaterThan(sheetV(1, 1));
    for (const [n, p] of phone) expect(KIT_COST[n], n).toBe(p.idx.length / 3);
    for (const k of THING_KINDS) { expect(SHELVES.some((s) => s.id === THINGS[k].shelf)).toBe(true); expect(PAINTS[THINGS[k].col]).toBeDefined(); }
  });
  it('a home is at most three meshes, inside its triangles on a phone, its faces all looking out', () => {
    for (const t of HOME_TEMPLATES) for (const mode of ['yard', 'inside'] as const) {
      const g = buildHome(t.make(), phone, { mode }), all = [g.solid, g.glow, g.shade];
      expect(all.reduce((a, l) => a + l.tris, 0), `${t.id} ${mode}`).toBeLessThan(26_000);
      for (const l of all) { expect(l.pos.length / 3).toBe(l.col.length / 4); expect(l.pos.every(Number.isFinite) && l.col.every(Number.isFinite) && l.uv.every(Number.isFinite)).toBe(true); }
      let wrong = 0;
      const { pos: P, nrm: N, idx } = g.solid;
      for (let i = 0; i < idx.length; i += 3) {
        const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], w = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
        const x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        if (x[0] * N[a] + x[1] * N[a + 1] + x[2] * N[a + 2] > 1e-5) wrong++;   // Babylon draws the clockwise side
      }
      expect(wrong, `${t.id} ${mode} faces turned in`).toBeLessThan(idx.length / 3 / 100);
    }
  });
  it('the yard shows no furniture and the inside shows no roof', () => {
    const d = starterHome(), top = (m: 'yard' | 'inside') => Math.max(...buildHome({ ...d, items: [] }, phone, { mode: m }).solid.pos.filter((_, i) => i % 3 === 1));
    expect(top('yard')).toBeGreaterThan(5.5); expect(top('inside')).toBeLessThan(3.1);
    const a = buildHome(d, phone, { mode: 'yard' }).solid.tris, b = buildHome({ ...d, items: d.items.filter((i) => i.k !== 'shelf') }, phone, { mode: 'yard' }).solid.tris;
    expect(a).toBe(b);
  });
});

describe('what things do', () => {
  it('the yard hoop: the middle of the bar drops through the ring, a little early falls short, a little late goes long, and it always ends', () => {
    expect(barAt(0)).toBe(0); expect(barAt(SHOT.sweep / 2)).toBeCloseTo(1); expect(barAt(SHOT.sweep / 4)).toBeCloseTo(0.5);
    expect([0.1, 0.45, 0.5, 0.58, 0.9].map(shotEnd)).toEqual(['short', 'swish', 'swish', 'swish', 'long']);
    const rim: [number, number, number] = [0, RIM_Y, 0], from: [number, number, number] = [0, 2, 4.5];
    expect(ballAt(from, rim, 'swish', SHOT.flight)).toEqual(rim);
    const up = ballAt(from, rim, 'swish', SHOT.flight * 0.8)!; expect(up[1]).toBeGreaterThan(RIM_Y + 0.4);   // it comes down into the ring, never up through it
    expect(ballAt(from, rim, 'short', SHOT.flight)![2]).toBeGreaterThan(0.2); expect(ballAt(from, rim, 'long', SHOT.flight)![2]).toBeLessThan(-0.2);
    for (const e of ['swish', 'short', 'long'] as const) { expect(ballAt(from, rim, e, SHOT.flight + SHOT.after + 0.01)).toBeNull(); for (let t = 0; t < SHOT.flight + SHOT.after; t += 0.05) expect(ballAt(from, rim, e, t)![1]).toBeGreaterThan(0.11); }
  });
  it('every use opens a page that exists, and none is typed into a home', () => {
    for (const [u, v] of Object.entries(USES)) for (const o of v.opens) { expect(cityPageOpen(o.href), `${u} ${o.href}`).toBe(true); expect(() => readFileSync(join(process.cwd(), 'app', o.href, 'page.tsx'))).not.toThrow(); }
    expect(JSON.stringify(starterHome())).not.toMatch(/\/play|\/train|http/);
  });
  it('the trophy wall shows only what was won, and says what comes next', () => {
    const none = trophiesOf({ flags: null, mastery: null });
    expect(none.length).toBe(TROPHY_SLOTS); expect(none.every((t) => t.piece === 'trophy_empty')).toBe(true); expect(none[1].words).toBe('Sign in to bring your mastery cups');
    const some = trophiesOf({ flags: { 'chapter.ch01.done': true, 'chapter.ch02.done': false, 'sanctuary.ribbons': 3 }, mastery: [{ mode: 'a', name: 'Ones', tier: 2 }, { mode: 'b', name: 'Skate', tier: 5 }, { mode: 'c', name: 'Surf', tier: 0 }] });
    expect(some.slice(0, 5).map((t) => t.words)).toEqual(['Chapter 1 finished', 'Skate: Venice Legend', 'Ones: Silver', '3 garden runs won', 'Next: chapter 2 of the story']);
  });
  it('the house stands: its yard boxes hold it whole, and a rug never does', () => {
    const d = starterHome(), b = yardBoxes(d);
    expect(b.some((q) => q.id.startsWith('house.') && q.minX < 0 && q.maxX > 0 && q.minZ < 0 && q.maxZ > 0)).toBe(true);
    expect(itemBox(thing(d, 'hoop'), true).maxX - itemBox(thing(d, 'hoop'), true).minX).toBeLessThan(0.5);
    expect(roofsFor(emptyBuild('x'))).toEqual([]); expect(LEVEL_H).toBeGreaterThan(3);
  });
});
