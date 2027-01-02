// NATURE SET (lane/rich-nature): the switch, the shapes, the pictures, the batches. NullEngine where a scene is needed; no GPU.
import { describe, expect, it, beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { resetFeelForTests } from '@/lib/feel-panel/feel';
import { ART_NATURE_ONE, LATE_SUN, LOD_HYSTERESIS, NATURE_BUDGET, natureOneOn, natureTierOf, toScreen } from './natureOne';
import { KIND_CLASS, NATURE_KINDS, TREE_KINDS, natureGeo, type NatureKind } from './natureGeo';
import { CUTOUT_TILES, SURFACES, TILES, packNormals, paintAtlas, paintControl, paintSurface, type TileName } from './naturePixels';
import { RESORT_M, castersOf, keepsGrass, mountNature, type NaturePlacement } from './natureField';
import { BLEND_DEPTH, controlSize, heightBlend, mountNatureGround, rollingHeight } from './natureGround';
import { CALM_WIND, FLUTTER_M, SWAY_M } from './natureMaterial';
import { SHOWCASE_RECT, SHOWCASE_VIEWS, mountNatureShowcase, pathZ, showcaseLayout } from './natureShowcase';

const sceneOf = (tier?: string): Scene => { const s = new Scene(new NullEngine()); if (tier) s.metadata = { felTier: tier }; new FreeCamera('c', new Vector3(0, 2, 0), s); return s; };
const row = (kind: NatureKind, n: number, stepM: number): NaturePlacement[] => Array.from({ length: n }, (_, i) => ({ kind, x: i * stepM, z: 0 }));

beforeEach(() => resetFeelForTests());

describe('the switch', () => {
  it('ships off, and off means nothing is built anywhere', () => {
    expect(ART_NATURE_ONE).toBe(0); expect(natureOneOn()).toBe(false);
    const s = sceneOf(), before = [s.meshes.length, s.materials.length, s.textures.length];
    expect(mountNature(s, row('palmTall', 4, 5))).toBeNull();
    expect(mountNatureGround(s, { x0: 0, z0: 0, width: 20, depth: 20, surfaceAt: () => ({ sand: 1 }) })).toBeNull();
    expect(mountNatureShowcase(s)).toBeNull();
    expect([s.meshes.length, s.materials.length, s.textures.length]).toEqual(before);
  });
  it('a scene says which build it is; anything but a phone is the computer build', () => {
    expect(natureTierOf(sceneOf('mobile'))).toBe('mobile'); expect(natureTierOf(sceneOf('tv'))).toBe('desktop'); expect(natureTierOf(sceneOf())).toBe('desktop'); expect(natureTierOf(null)).toBe('desktop');
  });
  it('only the test scene, the rich city (lane/rich-city, art.richCity, fetched only when on) and the agent yard use the set: no other file outside the folder imports it', () => {
    const hits: string[] = [], walk = (dir: string): void => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f); if (f === 'node_modules' || f.startsWith('.')) continue;
        // lane/rich-street: the other code-made sets (visual/street) are built on this one's light, batches and test scene, and are switched off the same way
        if (statSync(p).isDirectory()) { if (p !== join('lib', 'babylon', 'visual', 'nature') && p !== join('lib', 'babylon', 'visual', 'street')) walk(p); } else if (/\.(ts|tsx)$/.test(f) && /(from|import\()\s*['"][^'"]*(visual|\.\.?)\/nature['"/]/.test(readFileSync(p, 'utf8'))) hits.push(p);
      }
    };
    for (const d of ['lib', 'app', 'components']) walk(d);
    // lane/hub-yard: the owner-only agent yard is dressed with the sets (art.yardDressed, ships 0). No player route imports these two files.
    const RICH = ['richCityPlan.ts', 'richCityStone.ts', 'richCityView.ts'].map((f) => join('lib', 'adventure', 'city', f));   // lane/rich-city (art.richCity)
    expect(hits.sort()).toEqual([...RICH, join('lib', 'agents', 'yardDress.test.ts'), join('lib', 'agents', 'yardDress.ts'), join('lib', 'babylon', 'agents', 'yardDressView.ts')]);
  });
});

describe('the shapes', () => {
  it('every kind has a near and a far shape of sound numbers, each on its own part of the sheet', () => {
    for (const kind of NATURE_KINDS) for (const lod of ['near', 'far'] as const) {
      const g = natureGeo(kind, lod), nv = g.positions.length / 3, at = `${kind} ${lod}`;
      expect(g.tris, at).toBeGreaterThan(0); expect(g.indices.length, at).toBe(g.tris * 3);
      expect([g.normals.length / 3, g.uvs.length / 2, g.colors.length / 4, g.uvs2.length / 2], at).toEqual([nv, nv, nv, nv]);
      for (const a of [g.positions, g.normals, g.uvs, g.colors, g.uvs2]) for (const v of a) if (!Number.isFinite(v)) throw new Error(`${at}: a number is not finite`);
      for (const i of g.indices) if (i >= nv) throw new Error(`${at}: an index is past the last vertex`);
      for (let i = 0; i < nv; i++) {
        const l = Math.hypot(g.normals[i * 3], g.normals[i * 3 + 1], g.normals[i * 3 + 2]); if (Math.abs(l - 1) > 1e-3) throw new Error(`${at}: a normal is not unit (${l})`);
        const u = g.uvs[i * 2], v = g.uvs[i * 2 + 1], tile = (Object.keys(TILES) as TileName[]).find((t) => u >= TILES[t][0] && u <= TILES[t][0] + TILES[t][2] && v >= TILES[t][1] && v <= TILES[t][1] + TILES[t][3]);
        if (!tile) throw new Error(`${at}: a vertex is off the sheet (${u}, ${v})`);
        for (let k = 0; k < 4; k++) { const c = g.colors[i * 4 + k]; if (c < 0 || c > 1) throw new Error(`${at}: a colour is out of range`); }
        // wood and stone never flutter; only what is drawn with a cut-out does
        if (g.uvs2[i * 2] > 0 && !CUTOUT_TILES.includes(tile)) throw new Error(`${at}: ${tile} flutters`);
      }
    }
  });
  it('the same shape every time, and the same arrays (built once)', () => {
    expect(natureGeo('shadeTree', 'near')).toBe(natureGeo('shadeTree', 'near'));
    expect(natureGeo('palmTall', 'far')).toBe(natureGeo('palmTall', 'far')); expect(natureGeo('palmTall', 'far')).not.toBe(natureGeo('palmTall', 'near'));
  });
  it('a far tree is a fraction of the near one and stands as tall and as wide', () => {
    for (const kind of TREE_KINDS) {
      const n = natureGeo(kind, 'near'), f = natureGeo(kind, 'far');
      expect(f.tris, kind).toBeLessThan(n.tris * 0.3); expect(f.tris, kind).toBeLessThanOrEqual(260); expect(n.tris, kind).toBeLessThanOrEqual(1600);
      expect(Math.abs(f.height - n.height) / n.height, kind).toBeLessThan(0.08); expect(Math.abs(f.halfWidth - n.halfWidth) / n.halfWidth, kind).toBeLessThan(0.25);
      expect(n.height, kind).toBeGreaterThan(5); expect(n.trunkR, kind).toBeGreaterThan(0.1);
    }
  });
  it('four kinds of tree beside the palms, and bushes, grass, flowers and stones', () => {
    expect(TREE_KINDS).toEqual(['palmTall', 'palmFeather', 'shadeTree', 'bloomTree', 'cypress']);
    expect(NATURE_KINDS.filter((k) => KIND_CLASS[k] === 'small')).toEqual(['bush', 'bushBloom', 'stone']); expect(NATURE_KINDS.filter((k) => KIND_CLASS[k] === 'grass')).toEqual(['grass', 'flowers']);
    for (const k of ['grass', 'flowers'] as const) expect(natureGeo(k, 'near').tris).toBeLessThanOrEqual(6);
  });
  it('the wind bends nothing at the foot and most at the top; leaves flutter, wood does not', () => {
    for (const kind of TREE_KINDS) {
      const g = natureGeo(kind, 'near'); let foot = 0, top = 0, leaf = 0;
      for (let i = 0; i < g.positions.length / 3; i++) { const y = g.positions[i * 3 + 1], a = g.colors[i * 4 + 3]; if (y < 0.05) foot = Math.max(foot, a); if (y > g.height * 0.8) top = Math.max(top, a); leaf = Math.max(leaf, g.uvs2[i * 2]); }
      expect(foot, kind).toBeLessThan(0.001); expect(top, kind).toBeGreaterThan(0.15); expect(leaf, kind).toBeGreaterThan(0.2);
    }
    expect(Math.max(...natureGeo('stone', 'near').colors.filter((_, i) => i % 4 === 3))).toBe(0);
    expect(SWAY_M).toBeLessThanOrEqual(1); expect(FLUTTER_M).toBeLessThanOrEqual(0.1); expect(CALM_WIND).toBeLessThan(0.2);
  });
});

describe('the pictures', () => {
  const atlas = paintAtlas(256);
  const cover = (t: TileName): number => { const [u, v, w, h] = TILES[t], x0 = u * 256, y0 = v * 256; let on = 0, n = 0; for (let y = y0; y < y0 + h * 256; y++) for (let x = x0; x < x0 + w * 256; x++) { n++; if (atlas.data[(y * 256 + x) * 4 + 3] > 102) on++; } return on / n; };
  it('the sheet: leaf tiles have leaves and holes, bark and rock are solid, and it is the same picture every time', () => {
    for (const t of Object.keys(TILES) as TileName[]) { const c = cover(t); if (CUTOUT_TILES.includes(t)) { expect(c, t).toBeGreaterThan(0.18); expect(c, t).toBeLessThan(0.9); } else expect(c, t).toBe(1); }
    expect(Buffer.from(paintAtlas(256).data).equals(Buffer.from(atlas.data))).toBe(true);
  });
  it('no tile overlaps another', () => {
    const t = Object.values(TILES); for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) expect(t[i][0] < t[j][0] + t[j][2] - 1e-9 && t[j][0] < t[i][0] + t[i][2] - 1e-9 && t[i][1] < t[j][1] + t[j][3] - 1e-9 && t[j][1] < t[i][1] + t[i][3] - 1e-9).toBe(false);
  });
  it('each ground surface repeats without a seam and has relief', () => {
    for (const kind of SURFACES) {
      const s = paintSurface(kind, 128, 0), n = 128, d = s.pixels.data; let lo = 1, hi = 0;
      // how much one column (or row) differs from the next, all the way round: the step over the edge must be an ordinary one
      const step = (x: number, cols: boolean): number => { let sum = 0; const x1 = (x + 1) % n; for (let y = 0; y < n; y++) for (let c = 0; c < 3; c++) sum += cols ? Math.abs(d[(y * n + x) * 4 + c] - d[(y * n + x1) * 4 + c]) : Math.abs(d[(x * n + y) * 4 + c] - d[(x1 * n + y) * 4 + c]); return sum; };
      for (const cols of [true, false]) { let most = 0; for (let x = 0; x < n - 1; x++) most = Math.max(most, step(x, cols)); expect(step(n - 1, cols), `${kind} ${cols ? 'left to right' : 'top to bottom'}`).toBeLessThanOrEqual(most * 1.15); }
      for (const h of s.height) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
      expect(hi - lo, kind).toBeGreaterThan(0.3);
    }
  });
  it('a phone paints the late sun into the colour; a computer carries the slopes in two packed pictures', () => {
    const flat = paintSurface('paving', 64, 0), baked = paintSurface('paving', 64, 0.75); let diff = 0; for (let i = 0; i < flat.pixels.data.length; i += 4) diff += Math.abs(flat.pixels.data[i] - baked.pixels.data[i]);
    expect(diff).toBeGreaterThan(1000);
    const nm = packNormals(paintSurface('sand', 64, 0), flat); let mean = 0; for (const v of nm.data) mean += v; expect(mean / nm.data.length).toBeGreaterThan(110); expect(mean / nm.data.length).toBeLessThan(145);
    expect(NATURE_BUDGET.mobile.groundNormals).toBe(false); expect(NATURE_BUDGET.desktop.groundNormals).toBe(true);
    expect(NATURE_BUDGET.mobile.atlasPx).toBe(NATURE_BUDGET.desktop.atlasPx / 2); expect(NATURE_BUDGET.mobile.groundPx).toBe(NATURE_BUDGET.desktop.groundPx / 2);
  });
  it('the control picture: surfaces by share, and a crown throws its shade away from the sun, never toward it', () => {
    const sun = LATE_SUN.sunTo, c = paintControl(128, -32, -32, 64, 64, (x) => (x < 0 ? { sand: 2 } : { grass: 1, dirt: 1 }), [{ x: 0, z: 0, crownY: 6, crownR: 3, trunkR: 0.3 }], sun);
    const at = (x: number, z: number): number[] => { const i = (Math.floor((z + 32) * 2) * 128 + Math.floor((x + 32) * 2)) * 4; return Array.from(c.data.slice(i, i + 4)); };
    expect(at(-20, 20).slice(0, 3)).toEqual([255, 0, 0]); expect(at(20, 20).slice(0, 3)).toEqual([0, 128, 128]);
    const run = 6 * Math.hypot(sun[0], sun[2]) / sun[1], hl = Math.hypot(sun[0], sun[2]), away: [number, number] = [-sun[0] / hl * run, -sun[2] / hl * run];
    expect(at(away[0], away[1])[3]).toBeLessThan(150); expect(at(-away[0], -away[1])[3]).toBe(255); expect(at(25, -25)[3]).toBe(255);
  });
  it('light to the screen never clips and keeps its order', () => { expect(toScreen(0)).toBe(0); expect(toScreen(0.2)).toBeLessThan(toScreen(0.8)); expect(toScreen(50)).toBeLessThanOrEqual(1); });
});

describe('the ground', () => {
  it('surfaces blend by their own height: at an even edge the higher one shows, and what is not there never does', () => {
    const even = heightBlend([0.5, 0.5, 0, 0], [0.2, 0.9, 1, 1]); expect(even[1]).toBeGreaterThan(0.95); expect(even[2]).toBe(0); expect(even[3]).toBe(0);
    const close = heightBlend([0.5, 0.5, 0, 0], [0.5, 0.5 + BLEND_DEPTH * 0.5, 0, 0]); expect(close[0]).toBeGreaterThan(0.1); expect(close[1]).toBeGreaterThan(close[0]);
    for (const w of [[1, 0, 0, 0], [0.3, 0.3, 0.2, 0.2], [0, 0, 0.6, 0.4]]) expect(heightBlend(w, [0.4, 0.7, 0.2, 0.9]).reduce((a, v) => a + v, 0)).toBeCloseTo(1, 6);
    expect(heightBlend([1, 0, 0, 0], [0, 1, 1, 1])).toEqual([1, 0, 0, 0]);
  });
  it('the ground rolls, and lies flat under paving', () => {
    const paved = rollingHeight(() => ({ paving: 1 })), open = rollingHeight(() => ({ grass: 1 })); let span = 0;
    for (let x = -40; x <= 40; x += 5) for (let z = -40; z <= 40; z += 5) { expect(Math.abs(paved(x, z))).toBe(0); span = Math.max(span, Math.abs(open(x, z))); }
    expect(span).toBeGreaterThan(0.15); expect(span).toBeLessThan(0.7);
  });
  it('one mesh, one draw; a phone gets a coarser mesh, smaller pictures and no normal pictures', () => {
    const o = { x0: -30, z0: -30, width: 60, depth: 60, surfaceAt: () => ({ sand: 1 }), force: true }, d = mountNatureGround(sceneOf(), o)!, m = mountNatureGround(sceneOf('mobile'), o)!;
    expect(d.tier).toBe('desktop'); expect(m.tier).toBe('mobile'); expect(m.triangles).toBeLessThan(d.triangles / 3); expect(m.textureBytes).toBeLessThan(d.textureBytes / 4); expect(m.textureBytes).toBeLessThan(2.2 * 1048576);
    expect(controlSize('mobile', 96, 72)).toBe(256); expect(controlSize('desktop', 96, 72)).toBe(512); expect(controlSize('desktop', 4000, 4000)).toBe(1024);
    const s = d.mesh.getScene(); d.dispose(); expect(s.meshes.length).toBe(0); expect(s.textures.length).toBe(0); expect(s.materials.length).toBe(0); m.dispose();
  });
});

describe('the batches', () => {
  it('one draw per kind per distance, however many stand there', () => {
    const s = sceneOf(), near = NATURE_BUDGET.desktop.treeNearM, f = mountNature(s, [...row('palmTall', 300, 1), ...row('shadeTree', 300, 1), ...row('stone', 300, 1)], { force: true })!;
    f.update({ x: 0, y: 2, z: 0 }, true); const st = f.stats();
    expect(st.draws).toBe(6); expect(st.near + st.far).toBe(900); expect(st.kinds.palmTall).toEqual({ near: Math.ceil(near), far: 300 - Math.ceil(near) });
    expect(s.meshes.filter((m) => m.isEnabled()).length).toBe(6); expect(s.materials.length).toBe(1);
    f.dispose(); expect(s.meshes.length).toBe(0); expect(s.materials.length).toBe(0); expect(s.textures.length).toBe(0);
  });
  it('a tree on the line does not flicker: leaving the near ring takes further than entering it', () => {
    const near = NATURE_BUDGET.desktop.treeNearM, f = mountNature(sceneOf(), [{ kind: 'cypress', x: 0, z: 0 }], { force: true })!, at = (d: number): number => { f.update({ x: d, y: 0, z: 0 }, true); return f.stats().near; };
    expect(at(near * 3)).toBe(0); expect(at(near * 1.05)).toBe(0); expect(at(near * 0.9)).toBe(1); expect(at(near * 1.05)).toBe(1); expect(at(near * LOD_HYSTERESIS * 1.01)).toBe(0); expect(at(near * 1.05)).toBe(0);
  });
  it('grass is drawn near only, and a phone keeps under half of it; a phone switches to far shapes sooner', () => {
    const grass = row('grass', 400, 0.5), d = mountNature(sceneOf(), grass, { force: true })!, m = mountNature(sceneOf('mobile'), grass, { force: true })!;
    d.update({ x: 0, y: 0, z: 0 }, true); m.update({ x: 0, y: 0, z: 0 }, true);
    expect(d.stats().grass).toBe(Math.ceil(NATURE_BUDGET.desktop.grassM / 0.5)); expect(d.stats().draws).toBe(1);
    expect(m.stats().grass).toBeLessThan(d.stats().grass * 0.3); expect(m.stats().grass).toBeGreaterThan(0);
    expect(grass.filter((p) => keepsGrass(p, 0.45)).length / 400).toBeGreaterThan(0.3); expect(grass.filter((p) => keepsGrass(p, 0.45)).length / 400).toBeLessThan(0.6);
    expect(NATURE_BUDGET.mobile.treeNearM).toBeLessThan(NATURE_BUDGET.desktop.treeNearM); expect(m.tier).toBe('mobile');
  });
  it('the batches are sorted again only when the eye has moved', () => {
    const f = mountNature(sceneOf(), row('bush', 60, 1), { force: true })!; f.update({ x: 0, y: 0, z: 0 }, true); const a = f.stats().near;
    f.update({ x: RESORT_M * 0.5, y: 0, z: 30 * 0 }); expect(f.stats().near).toBe(a);
    f.update({ x: 40, y: 0, z: 0 }); expect(f.stats().near).not.toBe(a);
  });
  it('shade comes from everything but grass, sized by each placement', () => {
    const c = castersOf([{ kind: 'shadeTree', x: 1, z: 2, scale: 2 }, { kind: 'grass', x: 0, z: 0 }, { kind: 'palmTall', x: 5, z: 5, tall: 1.5 }]);
    expect(c.length).toBe(2); expect(c[0].crownR).toBeCloseTo(natureGeo('shadeTree', 'near').crownR * 2); expect(c[1].fronds).toBe(true); expect(c[1].crownY).toBeCloseTo(natureGeo('palmTall', 'near').crownY * 1.5);
  });
});

describe('the test scene', () => {
  const layout = showcaseLayout();
  it('is the same plot every time, with every kind on it and all four surfaces', () => {
    const again = showcaseLayout(); expect(again.placements.length).toBe(layout.placements.length); expect(again.placements[40]).toEqual(layout.placements[40]);
    for (const k of NATURE_KINDS) expect(layout.placements.some((p) => p.kind === k), k).toBe(true);
    const seen = { sand: 0, grass: 0, dirt: 0, paving: 0 };
    for (let x = -46; x <= 46; x += 2) for (let z = -34; z <= 34; z += 2) { const m = layout.surfaceAt(x, z); for (const k of SURFACES) if ((m[k] ?? 0) > 0.8) seen[k]++; expect((m.sand ?? 0) + (m.grass ?? 0) + (m.dirt ?? 0) + (m.paving ?? 0)).toBeCloseTo(1, 5); }
    for (const k of SURFACES) expect(seen[k], k).toBeGreaterThan(8);
  });
  it('nothing stands on the paving or off the plot, and every picture is taken from inside it', () => {
    const { x0, z0, width, depth } = SHOWCASE_RECT;
    for (const p of layout.placements) { expect(p.x > x0 && p.x < x0 + width && p.z > z0 && p.z < z0 + depth).toBe(true); if (KIND_CLASS[p.kind] !== 'grass') expect(layout.surfaceAt(p.x, p.z).paving ?? 0, `${p.kind} at ${p.x}, ${p.z}`).toBeLessThan(0.06); }
    expect(layout.surfaceAt(0, pathZ(0)).paving).toBe(1);
    for (const v of Object.values(SHOWCASE_VIEWS)) expect(v.eye[0] > x0 && v.eye[0] < x0 + width && v.eye[2] > z0 && v.eye[2] < z0 + depth).toBe(true);
  });
  it('mounts whole and goes whole', () => {
    const s = sceneOf('mobile'), base = [s.meshes.length, s.materials.length, s.textures.length], show = mountNatureShowcase(s, { force: true, layout })!;
    expect(show.field.stats().draws).toBeLessThanOrEqual(18); expect(show.ground.mesh.material).toBeTruthy();
    show.dispose(); expect([s.meshes.length, s.materials.length, s.textures.length]).toEqual(base);
  });
});
