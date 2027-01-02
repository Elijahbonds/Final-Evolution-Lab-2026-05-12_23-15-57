// STREET SET (lane/rich-street): the switch, the shapes, the sheet, the batches, the test scene. NullEngine where a scene is needed; no GPU.
import { describe, expect, it, beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { resetFeelForTests } from '@/lib/feel-panel/feel';
import { LOD_HYSTERESIS } from '../nature/natureOne';
import { RESORT_M } from '../nature/batches';
import { SHOWCASE_PLAZA, pathZ, showcaseLayout } from '../nature/natureShowcase';
import { ART_STREET_ONE, LAMP_GLOW_LATE, STREET_BUDGET, streetOneOn } from './streetOne';
import { STREET_KINDS, STREET_SMALL, streetGeo, type StreetKind } from './streetGeo';
import { SIGN_FACES, STREET_CUTOUT, STREET_TILES, paintStreetAtlas, type StreetTile } from './streetPixels';
import { mountStreet, streetCasters, type StreetPlacement } from './streetField';
import { STREET_VIEWS, mountStreetShowcase, streetShowcaseLayout } from './streetShowcase';

const sceneOf = (tier?: string): Scene => { const s = new Scene(new NullEngine()); if (tier) s.metadata = { felTier: tier }; new FreeCamera('c', new Vector3(0, 2, 0), s); return s; };
const row = (kind: StreetKind, n: number, stepM: number): StreetPlacement[] => Array.from({ length: n }, (_, i) => ({ kind, x: i * stepM, z: 0 }));
beforeEach(() => resetFeelForTests());

describe('the switch', () => {
  it('ships off, and off means nothing is built anywhere', () => {
    expect(ART_STREET_ONE).toBe(0); expect(streetOneOn()).toBe(false);
    const s = sceneOf(), before = [s.meshes.length, s.materials.length, s.textures.length, s.transformNodes.length];
    expect(mountStreet(s, row('lamp', 4, 5))).toBeNull(); expect(mountStreetShowcase(s)).toBeNull();
    expect([s.meshes.length, s.materials.length, s.textures.length, s.transformNodes.length]).toEqual(before);
  });
  it('only the test scene, the rich city (lane/rich-city, art.richCity, fetched only when on) and the agent yard use the set: no other file outside the folder imports it', () => {
    const hits: string[] = [], walk = (dir: string): void => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f); if (f === 'node_modules' || f.startsWith('.')) continue;
        if (statSync(p).isDirectory()) { if (p !== join('lib', 'babylon', 'visual', 'street')) walk(p); } else if (/\.(ts|tsx)$/.test(f) && /(from|import\()\s*['"][^'"]*(visual|\.\.?)\/street['"/]/.test(readFileSync(p, 'utf8'))) hits.push(p);
      }
    };
    for (const d of ['lib', 'app', 'components']) walk(d);
    // lane/hub-yard: the owner-only agent yard is dressed with the sets (art.yardDressed, ships 0). No player route imports these two files.
    const RICH = ['richCityPlan.ts', 'richCityStone.ts', 'richCityView.ts'].map((f) => join('lib', 'adventure', 'city', f));   // lane/rich-city (art.richCity)
    expect(hits.sort()).toEqual([...RICH, join('lib', 'agents', 'yardDress.test.ts'), join('lib', 'agents', 'yardDress.ts'), join('lib', 'babylon', 'agents', 'yardDressView.ts')]);
  });
});

describe('the shapes', () => {
  const tileOf = (u: number, v: number): StreetTile | null => (Object.keys(STREET_TILES) as StreetTile[]).find((k) => { const t = STREET_TILES[k]; return u >= t[0] - 1e-6 && u <= t[0] + t[2] + 1e-6 && v >= t[1] - 1e-6 && v <= t[1] + t[3] + 1e-6; }) ?? null;
  it('every kind has a near and a far shape of sound numbers, each on the sheet', () => {
    for (const kind of STREET_KINDS) for (const lod of ['near', 'far'] as const) {
      const g = streetGeo(kind, lod), nv = g.positions.length / 3, tag = `${kind}/${lod}`;
      expect(nv, tag).toBeGreaterThan(3); expect(g.indices.length % 3, tag).toBe(0); expect(g.tris, tag).toBe(g.indices.length / 3);
      expect(g.normals.length, tag).toBe(nv * 3); expect(g.uvs.length, tag).toBe(nv * 2); expect(g.uvs2.length, tag).toBe(nv * 2); expect(g.colors.length, tag).toBe(nv * 4);
      for (const a of [g.positions, g.normals, g.uvs, g.uvs2, g.colors]) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) throw new Error(`${tag}: a number is not finite`);
      for (let i = 0; i < g.indices.length; i++) if (g.indices[i] >= nv) throw new Error(`${tag}: an index points past the shape`);
      for (let i = 0; i < nv; i++) {
        const l = Math.hypot(g.normals[i * 3], g.normals[i * 3 + 1], g.normals[i * 3 + 2]); if (Math.abs(l - 1) > 0.02) throw new Error(`${tag}: a normal is ${l} long`);
        if (!tileOf(g.uvs[i * 2], g.uvs[i * 2 + 1])) throw new Error(`${tag}: a corner is off the sheet's tiles`);
        if (g.colors[i * 4 + 3] !== 0) throw new Error(`${tag}: furniture does not sway`);
        const gloss = g.uvs2[i * 2], glow = g.uvs2[i * 2 + 1]; if (gloss < 0 || gloss > 1 || glow < 0 || glow > 1) throw new Error(`${tag}: shine ${gloss}, glow ${glow}`);
        if (g.positions[i * 3 + 1] < -0.001) throw new Error(`${tag}: a corner is under the ground`);
      }
    }
  });
  it('the same arrays every time (built once)', () => { expect(streetGeo('bench', 'near')).toBe(streetGeo('bench', 'near')); expect(streetGeo('bench', 'near')).not.toBe(streetGeo('bench', 'far')); });
  it('a far shape is a fraction of the near one and stands as tall and as wide', () => {
    for (const kind of STREET_KINDS) {
      const n = streetGeo(kind, 'near'), f = streetGeo(kind, 'far');
      expect(f.tris / n.tris, kind).toBeLessThan(0.62); expect(Math.abs(f.height / n.height - 1), kind).toBeLessThan(0.06); expect(Math.abs(f.halfWidth / n.halfWidth - 1), kind).toBeLessThan(0.12);
    }
  });
  it('they are the size of the real things (m)', () => {
    const h = (k: StreetKind): number => streetGeo(k, 'near').height;
    expect(h('lamp')).toBeGreaterThan(5); expect(h('lamp')).toBeLessThan(7); expect(h('bench')).toBeGreaterThan(0.8); expect(h('bench')).toBeLessThan(1);
    expect(h('bin')).toBeCloseTo(0.95, 1); expect(h('bollard')).toBeCloseTo(0.92, 1); expect(h('busStop')).toBeGreaterThan(2.4); expect(h('hydrant')).toBeLessThan(0.85); expect(h('signPost')).toBeCloseTo(2.7, 1);
  });
  it('a near shape is light enough to stand in rows: at most 700 triangles, and the far ones at most 260', () => {
    for (const kind of STREET_KINDS) { expect(streetGeo(kind, 'near').tris, kind).toBeLessThanOrEqual(700); expect(streetGeo(kind, 'far').tris, kind).toBeLessThanOrEqual(260); }
  });
  it('only the lamp glows, near and far, and its glass faces down', () => {
    for (const kind of STREET_KINDS) for (const lod of ['near', 'far'] as const) {
      const g = streetGeo(kind, lod); let glowing = 0, down = 0;
      for (let i = 0; i < g.uvs2.length / 2; i++) if (g.uvs2[i * 2 + 1] > 0.5) { glowing++; if (g.normals[i * 3 + 1] < -0.9) down++; }
      if (kind === 'lamp') { expect(glowing, lod).toBeGreaterThan(4); expect(down, lod).toBeGreaterThan(4); } else expect(glowing, `${kind}/${lod}`).toBe(0);
    }
  });
  it('metal and steel shine; wood, concrete and soil hardly do', () => {
    const glossOn = (kind: StreetKind, tile: StreetTile): number[] => { const g = streetGeo(kind, 'near'), out: number[] = []; for (let i = 0; i < g.uvs.length / 2; i++) if (tileOf(g.uvs[i * 2], g.uvs[i * 2 + 1]) === tile) out.push(g.uvs2[i * 2]); return out; };
    expect(Math.min(...glossOn('bikeRack', 'steel'))).toBeGreaterThanOrEqual(0.6); expect(Math.min(...glossOn('lamp', 'metalDark'))).toBeGreaterThanOrEqual(0.5);
    expect(Math.max(...glossOn('bench', 'wood'))).toBeLessThanOrEqual(0.15); expect(Math.max(...glossOn('planter', 'concrete'))).toBe(0); expect(Math.max(...glossOn('planter', 'soil'))).toBe(0);
  });
});

describe('the sheet', () => {
  const px = paintStreetAtlas(256), a = (x: number, y: number): number => px.data[(y * 256 + x) * 4 + 3];
  it('the tiles do not overlap and lie on the sheet', () => {
    const names = Object.keys(STREET_TILES) as StreetTile[];
    for (const n of names) { const t = STREET_TILES[n]; expect(t[0] >= 0 && t[1] >= 0 && t[0] + t[2] <= 1 && t[1] + t[3] <= 1, n).toBe(true); }
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const p = STREET_TILES[names[i]], q = STREET_TILES[names[j]]; expect(p[0] + p[2] <= q[0] || q[0] + q[2] <= p[0] || p[1] + p[3] <= q[1] || q[1] + q[3] <= p[1], `${names[i]}/${names[j]}`).toBe(true); }
  });
  it('the same pixels every time', () => { expect(Buffer.from(paintStreetAtlas(64).data).equals(Buffer.from(paintStreetAtlas(64).data))).toBe(true); });
  it('the signs and the wire are cut out; every other tile is solid', () => {
    for (const n of Object.keys(STREET_TILES) as StreetTile[]) {
      const t = STREET_TILES[n]; let clear = 0, solid = 0;
      for (let y = Math.ceil(t[1] * 256) + 1; y < (t[1] + t[3]) * 256 - 1; y++) for (let x = Math.ceil(t[0] * 256) + 1; x < (t[0] + t[2]) * 256 - 1; x++) { if (a(x, y) < 100) clear++; else solid++; }
      if (STREET_CUTOUT.includes(n)) { expect(clear, n).toBeGreaterThan(200); expect(solid, n).toBeGreaterThan(200); } else expect(clear, n).toBe(0);
    }
  });
  it('the wire is two fifths air or more even on the smallest sheet, so a fence is seen through', () => {
    const t = STREET_TILES.mesh; let clear = 0, all = 0;
    for (let y = Math.ceil(t[1] * 256) + 1; y < (t[1] + t[3]) * 256 - 1; y++) for (let x = Math.ceil(t[0] * 256) + 1; x < (t[0] + t[2]) * 256 - 1; x++) { all++; if (a(x, y) < 100) clear++; }
    expect(clear / all).toBeGreaterThan(0.4);
  });
  it('each sign face is a quarter of the signs tile, with a picture in its middle', () => {
    const t = STREET_TILES.signs;
    for (const [name, [fu, fv]] of Object.entries(SIGN_FACES)) { const x = Math.round((t[0] + t[2] * (fu + 0.25)) * 256), y = Math.round((t[1] + t[3] * (fv + 0.25)) * 256); expect(a(x, y + 6), name).toBe(255); }
  });
});

describe('the batches', () => {
  it('a kind at a distance is one draw, however many stand there', () => {
    const s = sceneOf(), f = mountStreet(s, row('lamp', 60, 4), { force: true })!; f.update({ x: 0, y: 2, z: 0 }, true);
    const st = f.stats(); expect(st.draws).toBe(2); expect(st.kinds.lamp!.near + st.kinds.lamp!.far).toBe(60); expect(s.meshes.filter((m) => m.name.startsWith('felStreet_')).length).toBe(2);
    f.dispose();
  });
  it('near inside the ring, far outside, and the line does not flicker', () => {
    const s = sceneOf(), f = mountStreet(s, [{ kind: 'bench', x: 0, z: 0 }], { force: true })!, near = STREET_BUDGET.desktop.nearM;
    const at = (d: number): number => { f.update({ x: d, y: 2, z: 0 }, true); return f.stats().kinds.bench!.near; };
    expect(at(near * 3)).toBe(0); expect(at(near * 1.05)).toBe(0); expect(at(near * 0.9)).toBe(1); expect(at(near * 1.05)).toBe(1); expect(at(near * LOD_HYSTERESIS * 1.01)).toBe(0);
    f.dispose();
  });
  it('sorted again only when the eye has moved', () => {
    const s = sceneOf(), f = mountStreet(s, [{ kind: 'bench', x: 0, z: 0 }], { force: true })!, near = STREET_BUDGET.desktop.nearM;
    f.update({ x: near - 0.2, y: 2, z: 0 }, true); expect(f.stats().kinds.bench!.near).toBe(1);
    f.update({ x: near - 0.2 + RESORT_M * 0.5, y: 2, z: 0 }); expect(f.stats().kinds.bench!.near).toBe(1);
    f.dispose();
  });
  it('a phone has a nearer ring and stops drawing the small things far off; a computer never drops them', () => {
    expect(STREET_BUDGET.mobile.nearM).toBeLessThan(STREET_BUDGET.desktop.nearM); expect(STREET_BUDGET.mobile.atlasPx).toBeLessThan(STREET_BUDGET.desktop.atlasPx);
    const mix: StreetPlacement[] = [{ kind: 'bollard', x: 0, z: 0 }, { kind: 'lamp', x: 0, z: 2 }], far = { x: STREET_BUDGET.mobile.smallCullM + 20, y: 2, z: 0 };
    const phone = mountStreet(sceneOf('mobile'), mix, {})?.stats() ?? null; expect(phone).toBeNull();   // the switch still decides
    const p = mountStreet(sceneOf('mobile'), mix, { force: true })!; p.update(far, true); expect(p.tier).toBe('mobile'); expect(p.stats().kinds.bollard).toEqual({ near: 0, far: 0 }); expect(p.stats().kinds.lamp).toEqual({ near: 0, far: 1 });
    const d = mountStreet(sceneOf(), mix, { force: true })!; d.update(far, true); expect(d.stats().kinds.bollard).toEqual({ near: 0, far: 1 });
    for (const k of STREET_SMALL) expect(streetGeo(k, 'near').height, k).toBeLessThan(1.2);
    p.dispose(); d.dispose();
  });
  it('dispose leaves the scene as it was, and two fields share one material', () => {
    const s = sceneOf(), before = [s.meshes.length, s.materials.length, s.textures.length, s.transformNodes.length];
    const a = mountStreet(s, row('bin', 3, 2), { force: true })!, b = mountStreet(s, row('lamp', 3, 9), { force: true })!;
    expect(s.materials.filter((m) => m.name === 'felStreet').length).toBe(1);
    a.dispose(); expect(s.materials.filter((m) => m.name === 'felStreet').length).toBe(1); b.dispose();
    expect([s.meshes.length, s.materials.length, s.textures.length, s.transformNodes.length]).toEqual(before);
  });
  it('the furniture throws shade for the ground to paint; a fence and a rack throw none', () => {
    const c = streetCasters([{ kind: 'lamp', x: 1, z: 2 }, { kind: 'fence', x: 0, z: 0 }, { kind: 'bikeRack', x: 0, z: 0 }, { kind: 'busStop', x: 5, z: 5, scale: 2 }]);
    expect(c.length).toBe(2); expect(c[0]).toMatchObject({ x: 1, z: 2 }); expect(c[1].crownR).toBeCloseTo(3.2, 5);
    expect(LAMP_GLOW_LATE).toBeGreaterThan(0); expect(LAMP_GLOW_LATE).toBeLessThanOrEqual(1);
  });
});

describe('the test scene', () => {
  const placed = streetShowcaseLayout(), nature = showcaseLayout();
  it('every kind stands in it, the same places every time', () => {
    for (const k of STREET_KINDS) expect(placed.some((p) => p.kind === k), k).toBe(true);
    expect(streetShowcaseLayout()).toEqual(placed); expect(placed.length).toBeGreaterThan(40); expect(placed.length).toBeLessThan(90);
  });
  it('the furniture stands on the paving, never in a tree', () => {
    for (const p of placed) {
      const onPath = Math.abs(p.z - pathZ(p.x)) < 3.2, onSquare = Math.hypot(p.x - SHOWCASE_PLAZA[0], p.z - SHOWCASE_PLAZA[1]) < SHOWCASE_PLAZA[2] + 0.3;
      expect(onPath || onSquare, `${p.kind} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(true);
      for (const t of nature.placements) if (t.kind !== 'grass' && t.kind !== 'flowers' && t.kind !== 'bush' && t.kind !== 'bushBloom' && t.kind !== 'stone') expect(Math.hypot(t.x - p.x, t.z - p.z), `${p.kind} and ${t.kind}`).toBeGreaterThan(0.6);
    }
  });
  it('it mounts on the nature set scene and takes everything with it when it goes', () => {
    const s = sceneOf('mobile'), before = [s.meshes.length, s.materials.length, s.textures.length, s.transformNodes.length], show = mountStreetShowcase(s, { force: true })!;
    expect(show.street.tier).toBe('mobile'); expect(show.placements.length).toBe(placed.length); expect(show.street.stats().draws).toBeLessThanOrEqual(STREET_KINDS.length * 2);
    show.dispose(); expect([s.meshes.length, s.materials.length, s.textures.length, s.transformNodes.length]).toEqual(before);
  });
  it('each picture stands on the ground and looks at the scene', () => { for (const v of Object.values(STREET_VIEWS)) { expect(v.eye[1]).toBeGreaterThan(1); expect(Math.hypot(v.eye[0] - v.look[0], v.eye[2] - v.look[2])).toBeGreaterThan(3); } });
});
