// A MODEL PLACED PLAIN AND TINTED (lane/play-fixes-b, 2026-12-24; Feel panel `art.tintedPlacesOwn`). VenueProps draws a tinted placement through
// a clone of the plain master; a clone shares its source's geometry, and Babylon keeps thin-instance places on the GEOMETRY, so the last of the
// two to upload won and the other was drawn at its places. Headless, on the real kit files.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DracoDecoder, FreeCamera, NullEngine, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { Mesh, VertexBuffer } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { mountVenueProps, TINTED_PLACES_OWN } from './VenueProps';
import { VENUE_PROP_SETS, type PropPlacement } from './venuePropSets';
import { DRACO_DECODER_URLS } from './meshyProps';
import { aeroCircuits } from '../racing/aeroCircuits';
import { sceneryFor } from '../racing/aeroWorlds';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

type Thin = Mesh & { _thinInstanceDataStorage: { matrixBuffer: unknown; matrixData: Float32Array } };
const realI = SceneLoader.ImportMeshAsync.bind(SceneLoader);
beforeEach(() => {
  const require = createRequire(import.meta.url), pub = (u: string) => path.resolve('public', u.replace(/^\//, ''));
  DracoDecoder.DefaultConfiguration = { ...DRACO_DECODER_URLS, numWorkers: 0, jsModule: require(pub(DRACO_DECODER_URLS.wasmUrl)), wasmBinary: readFileSync(pub(DRACO_DECODER_URLS.wasmBinaryUrl)) };
  vi.spyOn(SceneLoader, 'ImportMeshAsync').mockImplementation(((names: string, root: string, file: string, sc: Scene) => {
    const f = pub(`${root}${file}`);
    return existsSync(f) ? realI(names, '', 'data:model/gltf-binary;base64,' + readFileSync(f).toString('base64'), sc, undefined, '.glb') : Promise.reject(new Error(`missing ${f}`));
  }) as never);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => { vi.restoreAllMocks(); setFeelUser(false); delete VENUE_PROP_SETS.__t; });

async function stand(set: PropPlacement[], own: 0 | 1): Promise<Scene> {
  setFeelUser(true); setFeelSession(null); setFeelOverride('art.tintedPlacesOwn', own);
  const scene = new Scene(new NullEngine());
  new FreeCamera('cam', new Vector3(0, 5, -12), scene);
  VENUE_PROP_SETS.__t = set;
  await mountVenueProps(scene, '__t');
  return scene;
}
const drawn = (s: Scene): Thin[] => s.meshes.filter((m) => m.isEnabled() && (m as Mesh).thinInstanceCount > 0) as Thin[];
/** The masters whose geometry carries another master's places: what they are drawn at is not where they were put. */
const misplaced = (s: Scene): string[] => drawn(s).filter((m) => (m.geometry!.getVertexBuffer('world0') as unknown as { _buffer: unknown })._buffer !== m._thinInstanceDataStorage.matrixBuffer).map((m) => m.name);
/** Where the GPU draws a master's copies: the x of each place on its geometry. */
const drawnX = (m: Thin): number[] => { const vb = m.geometry!.getVertexBuffer('world3') as VertexBuffer, d = vb.getData() as Float32Array; return Array.from({ length: m.thinInstanceCount }, (_, i) => d[i * 16 + 12]); };
const rock = (x: number, tint?: string): PropPlacement => ({ kit: 'nature', model: 'rock_largeA', at: [x, 0, 0], ...(tint ? { tint } : {}) });

describe('a model placed plain and tinted', () => {
  const SET = [rock(10, '#c9714a'), rock(20, '#c9714a'), rock(30, '#c9714a'), rock(100), rock(200), rock(300, '#3a2a26')];
  it('every copy is drawn where it was put, in its own tint', async () => {
    const s = await stand(SET, 1);
    expect(misplaced(s)).toEqual([]);
    const at = (re: RegExp) => drawn(s).filter((m) => re.test(m.name)).map((m) => drawnX(m).map(Math.round));
    for (const xs of at(/_tm_c9714a$/)) expect(xs).toEqual([10, 20, 30]);
    for (const xs of at(/_tm_3a2a26$/)) expect(xs).toEqual([300]);
    const plain = at(/primitive\d$/);
    expect(plain.length).toBeGreaterThan(0);
    for (const xs of plain) expect(xs).toEqual([100, 200]);
    s.dispose();
  }, 30000);
  it('as it was (0): the last to upload wins, and the others are drawn at its places', async () => {
    const s = await stand(SET, 0);
    expect(misplaced(s).length).toBeGreaterThan(0);
    s.dispose();
  }, 30000);
  it('a model placed one way only still shares its geometry with nothing new', async () => {
    const only = [rock(1, '#c9714a'), rock(2, '#c9714a')];
    const a = await stand(only, 0), n0 = a.geometries.length; a.dispose();
    const b = await stand(only, 1); expect(b.geometries.length).toBe(n0); b.dispose();
  }, 30000);
  it('the shape is the same shape: vertices and materials as before', async () => {
    const a = await stand(SET, 0), b = await stand(SET, 1);
    const look = (s: Scene) => drawn(s).map((m) => `${m.name} ${m.getTotalVertices()} ${m.getTotalIndices()} ${m.thinInstanceCount} ${m.material!.name}`).sort();
    expect(look(b)).toEqual(look(a));
    a.dispose(); b.dispose();
  }, 30000);
});

describe('every venue', () => {
  it('no authored set and no Aero Aces course has a piece drawn where it was not put', async () => {
    const sets: Record<string, PropPlacement[]> = { ...VENUE_PROP_SETS };
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.tintedPlacesOwn', 1);
    for (const c of aeroCircuits()) sets[`aero ${c.theme}`] = sceneryFor(c);
    const bad: string[] = [];
    for (const [k, set] of Object.entries(sets)) { const s = await stand(set, 1); for (const n of misplaced(s)) bad.push(`${k}: ${n}`); s.dispose(); }
    expect(bad).toEqual([]);
  }, 120000);
  it('Aero Aces: the near rocks and pines are let into the slope; everything already on screen keeps its place and colour', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.scenerySeat', 0);   // scenery-seat stands every piece since; this is the older way, still at 0
    const out: Record<string, number[]> = {};
    for (const c of aeroCircuits()) {
      setFeelOverride('art.tintedPlacesOwn', 0); const was = sceneryFor(c);
      setFeelOverride('art.tintedPlacesOwn', 1); const now = sceneryFor(c);
      const at = (p: PropPlacement) => `${p.model} ${p.at[0]} ${p.at[2]} ${p.yaw} ${p.scale}`, held = new Map(now.map((p) => [at(p), p]));
      const left: Record<string, number> = {}, plain = new Set(was.filter((p) => !p.tint).map((p) => p.model));
      for (const p of was) if (p.tint && plain.has(p.model)) left[p.model] = (left[p.model] ?? 0) + 1;   // how many tinted copies the old way drew over the far band
      let let_in = 0, gone = 0;
      expect(held.size).toBe(now.length);
      for (const p of was) {
        const q = held.get(at(p));
        if (!(p.model in left)) { expect(q).toEqual(p); continue; }   // placed one way only: it was right, and nothing changes
        if (p.tint) { if (!q) { expect(p.model).toMatch(/^rock_tall/); gone++; } else { expect(q.tint).toBe(p.tint); expect(q.at[1]).toBeLessThanOrEqual(0); if (q.at[1] < 0) let_in++; } continue; }
        expect(q!.at).toEqual(p.at);
        expect(!!q!.tint).toBe(left[p.model]-- > 0);
      }
      out[c.theme] = [let_in, gone];
      expect(now.length).toBe(was.length - gone);
    }
    expect(Object.keys(out).filter((k) => out[k][0] > 0).sort()).toEqual(['canyon', 'glacier', 'volcano']);
    if (process.env.SHOW) process.stdout.write(`LET IN / LEFT OUT ${JSON.stringify(out)}\n`);
  });
  it('ships beside its constant', () => { expect([0, 1]).toContain(TINTED_PLACES_OWN); });
});
