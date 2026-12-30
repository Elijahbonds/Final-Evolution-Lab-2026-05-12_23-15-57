// lane/world-integrate, homes.city: the street costs a phone less and looks the same. What is left out could not be seen, what is lighter keeps its shape.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Layer, buildHome } from './build';
import { STREET } from './cityStreet';
import { STREET_LIGHTER, STREET_PAST_M } from './cityStreetView';
import { readKit, type Kit } from './kitFile';
import { lighterKit, lighterPiece } from './lighter';
import { EYE_M, GAZE_IN, GAZE_OUT, Row, boundsOf, gazeHalf, inGaze, patches, sided, type Standing } from './sides';

const read = (f: string): Kit => { const b = readFileSync(join(__dirname, '../../public/models/homes', f)); return readKit(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
const KIT: Kit = new Map([...read('kit-phone.glb'), ...read('city-phone.glb')]), LIGHT = STREET_LIGHTER.phone.map((l) => lighterKit(KIT, l));
const put = (b: (typeof STREET)[number], kit: Kit): Layer => { const w = new Layer(); w.add(buildHome(b.make(), kit, { mode: 'yard', night: 0.6 }).solid, b.x, b.z, b.t); return w; };
const stand = (b: (typeof STREET)[number]): Standing => { const L = put(b, KIT); return { looks: [sided(L), ...LIGHT.map((k) => sided(put(b, k)))], at: boundsOf(L) }; };
const BLOCK = STREET.slice(0, 6).map(stand), past = STREET_PAST_M.phone;
/** Is triangle t of L turned to an eye that stands exactly there? */
const turned = (q: ReturnType<typeof sided>, t: number, x: number, y: number, z: number): boolean => { const p = q.plane, i = t * 4; return p[i] * x + p[i + 1] * y + p[i + 2] * z - p[i + 3] > 1e-4; };

describe('only what can be seen', () => {
  it('no triangle turned to the eye is ever left out, wherever in the cell it stands', () => {
    let seed = 7; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647, one = BLOCK[0], row = new Row([one], { sides: true, past: [] }), q = one.looks[0];
    for (let n = 0; n < 60; n++) {
      const x = one.at.minX - 40 + rnd() * 90, y = 0.5 + rnd() * 25, z = one.at.minZ - 40 + rnd() * 90, idx = row.look(x, y, z) ?? row.look(x + EYE_M * 9, y, z) ?? row.look(x, y, z);
      row.look(1e4, 0, 1e4); const have = new Set<string>(), I = row.look(x, y, z)!; expect(idx).not.toBeNull(); for (let t = 0; t < I.length; t += 3) have.add(`${I[t]},${I[t + 1]},${I[t + 2]}`);
      for (let t = 0; t < q.L.idx.length / 3; t++) if (turned(q, t, x, y, z)) expect(have.has(`${q.L.idx[t * 3]},${q.L.idx[t * 3 + 1]},${q.L.idx[t * 3 + 2]}`)).toBe(true);
    }
  });
  it('from across the way it is a third of the triangles or fewer, and standing still asks for nothing', () => {
    const row = new Row(BLOCK, { sides: true, past }), all = BLOCK.reduce((n, b) => n + b.looks[0].L.tris, 0), I = row.look(352, 3, 251)!;
    expect(I.length / 3).toBeLessThan(all / 3); expect(row.look(352.2, 3, 251)).toBeNull();
  });
  it('up close it is the building itself; it goes lighter as you leave, and comes back 4 m nearer than it went', () => {
    const b = BLOCK[0], one = new Row([b], { sides: false, past }), at = (d: number) => one.look((b.at.minX + b.at.maxX) / 2, 3, b.at.minZ - d)?.length;
    expect(at(5)).toBe(b.looks[0].L.idx.length); expect(at(past[0] + 2)).toBeUndefined(); expect(at(past[0] + 5)).toBe(b.looks[1].L.idx.length); expect(at(past[0] + 2)).toBeUndefined(); expect(at(past[1] + 5)).toBe(b.looks[2].L.idx.length); expect(at(5)).toBe(b.looks[0].L.idx.length);
  });
  it('a row that throws a shadow keeps every triangle', () => { const b = BLOCK[0], row = new Row([b], { sides: false, past: [] }); expect(row.look(0, 3, 0, { yaw: 0, half: 0.1 })!.length).toBe(b.looks[0].L.idx.length); });
  it('a building out of the picture is not sent, one that shows an edge is, and a small turn back does not flick it', () => {
    const at = { minX: -5, maxX: 5, minZ: 45, maxZ: 55 }, R = Math.asin(Math.hypot(10, 10) / 2 / 50), edge = 0.3 + R;
    expect(inGaze(at, 0, 0, { yaw: 0, half: 0.3 }, 0)).toBe(true); expect(inGaze(at, 0, 0, { yaw: edge - 0.01, half: 0.3 }, 0)).toBe(true); expect(inGaze(at, 0, 0, { yaw: edge + GAZE_IN + 0.02, half: 0.3 }, GAZE_IN)).toBe(false); expect(inGaze(at, 0, 0, { yaw: edge + GAZE_IN + 0.02, half: 0.3 }, GAZE_OUT)).toBe(true);
    expect(inGaze(at, 0, 50, { yaw: Math.PI, half: 0.1 }, 0), 'you stand in it').toBe(true);
    expect(gazeHalf(0, 0.5, 0.25)).toBeCloseTo(Math.atan(0.25), 6); expect(gazeHalf(-0.8, 0.5, 0.25)).toBeGreaterThan(gazeHalf(0, 0.5, 0.25)); expect(gazeHalf(-1.4, 0.5, 0.25)).toBe(Math.PI);
  });
});

describe('the kit from across the street', () => {
  it('from 26 m every piece keeps its size to within the grid; none gets heavier or bigger', () => {
    for (const [name, P] of KIT) STREET_LIGHTER.phone.forEach((o, n) => {
      const Q = lighterPiece(P, o); expect(Q.idx.length, name).toBeLessThanOrEqual(P.idx.length); if (!Q.idx.length) return;
      for (const i of Q.idx) expect(i).toBeLessThan(Q.pos.length / 3); expect(Q.pos.every(Number.isFinite), name).toBe(true);
      for (let a = 0; a < 3; a++) { const ext = (p: Float32Array) => { let lo = Infinity, hi = -Infinity; for (let i = a; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return [lo, hi]; }, [l0, h0] = ext(P.pos), [l1, h1] = ext(Q.pos); expect(l1, `${name} ${n}`).toBeGreaterThanOrEqual(l0 - 1e-4); expect(h1).toBeLessThanOrEqual(h0 + 1e-4); if (n) continue;   // the furthest look leaves small parts out whole: the walls below hold it
        expect(l1 - l0, `${name} ${n} ${a}`).toBeLessThan(o.cell + o.drop); expect(h0 - h1, `${name} ${n} ${a}`).toBeLessThan(o.cell + o.drop); }
    });
  });
  it('the street\'s walls stand where they stood', () => { for (const b of BLOCK) for (const q of b.looks.slice(1)) { const c = boundsOf(q.L); for (const k of ['minX', 'maxX', 'minZ', 'maxZ'] as const) expect(Math.abs(c[k] - b.at[k])).toBeLessThan(1); } });
  it('a piece is made when it is asked for, once, and next() makes the rest one at a time', () => { const k = lighterKit(KIT, STREET_LIGHTER.phone[0]), [first] = KIT.keys(), p = k.get(first); expect(k.get(first)).toBe(p); expect(k.get('no such piece')).toBeUndefined(); let n = 0; while (k.next()) n++; expect(n).toBe(KIT.size - 1); });
});

describe('a yard in patches', () => {
  it('every triangle is in one patch, where it was, and a lighter look keeps to the same patches', () => {
    const L = put(STREET[0], KIT), P = patches(L, 8), key = (q: Layer, t: number): string => [0, 1, 2].map((c) => [0, 1, 2].map((a) => q.pos[q.idx[t * 3 + c] * 3 + a]).join()).join(';'), all = (q: Layer): string[] => Array.from({ length: q.tris }, (_, t) => key(q, t));
    expect(P.size).toBeGreaterThan(1); expect([...P.values()].flatMap(all).sort()).toEqual(all(L).sort());
    const light = put(STREET[0], LIGHT[1]), Q = patches(light, 8, [...P.keys()]); expect([...Q.keys()]).toEqual([...P.keys()]); expect([...Q.values()].reduce((n, q) => n + q.tris, 0)).toBe(light.tris);
  });
});
