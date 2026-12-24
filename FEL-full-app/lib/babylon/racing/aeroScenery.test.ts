// AERO SCENERY, SEATED (lane/scenery-seat, 2026-12-24; Feel panel `art.scenerySeat`). Every piece on every course, on the real kit files, the real
// terrain mesh and the real loader: none on ground steeper than it could stand on, none off the ground, none in the corridor.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DracoDecoder, FreeCamera, Matrix, NullEngine, Quaternion, Ray, Scene, SceneLoader, TransformNode, Vector3 } from '@babylonjs/core';
import type { Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { mountVenueProps } from '../visual/VenueProps';
import { DRACO_DECODER_URLS } from '../visual/meshyProps';
import { VENUE_PROP_SETS, type PropPlacement } from '../visual/venuePropSets';
import { isPlant, kitSurfaceOn, varyPlant } from '../visual/kitSurfaces';
import { aeroCircuits, locate, type AeroCircuit } from './aeroCircuits';
import { buildTerrain, sceneryFor } from './aeroWorlds';
import { KIT_SIZE, SCENERY_SEAT, SEAT_SLOPE, archPath, archRadius, groundAt, kindOf, seatAt, seatScenery, terrainGrid, type SeatReport } from './aeroScenery';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

/** The most a piece's base may stand clear of the ground (m), at its worst corner. */
const GAP_M = 0.12;
const realI = SceneLoader.ImportMeshAsync.bind(SceneLoader);
const pub = (u: string) => path.resolve('public', u.replace(/^\//, ''));
const file = (sc: Scene, f: string) => realI('', '', 'data:model/gltf-binary;base64,' + readFileSync(f).toString('base64'), sc, undefined, '.glb');
beforeEach(() => {
  const require = createRequire(import.meta.url);
  DracoDecoder.DefaultConfiguration = { ...DRACO_DECODER_URLS, numWorkers: 0, jsModule: require(pub(DRACO_DECODER_URLS.wasmUrl)), wasmBinary: readFileSync(pub(DRACO_DECODER_URLS.wasmBinaryUrl)) };
  vi.spyOn(SceneLoader, 'ImportMeshAsync').mockImplementation(((_n: string, root: string, f: string, sc: Scene) => (existsSync(pub(`${root}${f}`)) ? file(sc, pub(`${root}${f}`)) : Promise.reject(new Error(`missing ${f}`)))) as never);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  setFeelUser(true); setFeelSession(null);
});
afterEach(() => { vi.restoreAllMocks(); setFeelUser(false); delete VENUE_PROP_SETS.__t; });

const seatedSet = (c: AeroCircuit, on: 0 | 1): PropPlacement[] => { setFeelOverride('art.scenerySeat', on); const s = sceneryFor(c); setFeelOverride('art.scenerySeat', 1); return s; };
/** A model's vertices in its own space, as VenueProps reads them. */
const shapes = new Map<string, Vector3[]>();
async function shape(p: PropPlacement): Promise<Vector3[]> {
  const k = `${p.kit}/${p.model}`, had = shapes.get(k);
  if (had) return had;
  const sc = new Scene(new NullEngine()), r = await file(sc, pub(`/models/props/${k}.glb`)), pts: Vector3[] = [];
  for (const m of r.meshes) {
    const v = m.getVerticesData?.('position'); if (!v) continue;
    const l = Matrix.Compose(m.scaling, m.rotationQuaternion ?? Quaternion.FromEulerVector(m.rotation), m.position);
    for (let i = 0; i < v.length; i += 3) pts.push(Vector3.TransformCoordinates(new Vector3(v[i], v[i + 1], v[i + 2]), l));
  }
  sc.dispose(); shapes.set(k, pts); return pts;
}
/** Where the loader stands piece `i` (checked against the loader itself below). */
function standing(p: PropPlacement, i: number): Matrix {
  const v = kitSurfaceOn() && isPlant(p.kit, p.model) ? varyPlant(p.at[0], p.at[2], i) : null, s = (p.scale ?? 1) * (v?.scale ?? 1), q = new Quaternion();
  Quaternion.FromUnitVectorsToRef(Vector3.Up(), Vector3.FromArray([...(p.up ?? [0, 1, 0])]), q);
  return Matrix.Compose(new Vector3(s, s, s), q.multiply(Quaternion.RotationYawPitchRoll((p.yaw ?? 0) + (v?.yaw ?? 0), 0, 0)), Vector3.FromArray(p.at));
}
/** What a piece stands on: the terrain mesh, or a tower's roof in the city. */
function ground(c: AeroCircuit, x: number, z: number): number {
  for (const [tx, tz, hw, top] of c.towers) if (Math.max(Math.abs(x - tx), Math.abs(z - tz)) <= hw - 0.5) return top + 1.6;
  return groundAt(terrainGrid(c), x, z);
}
/** The worst gap under each piece's base (its lowest vertices), and how much of its height is out of the ground. */
async function stand(c: AeroCircuit, set: PropPlacement[]) {
  const out: { model: string; gap: number; shows: number; near: number }[] = [];
  for (let i = 0; i < set.length; i++) {
    const p = set[i], pts = await shape(p), m = standing(p, i), lowest = Math.min(...pts.map((v) => v.y));
    let gap = -Infinity, top = -Infinity, near = Infinity;
    const w = pts.map((v) => Vector3.TransformCoordinates(v, m));
    pts.forEach((v, k) => { const g = w[k].y - ground(c, w[k].x, w[k].z); if (v.y < lowest + 0.02) gap = Math.max(gap, g); top = Math.max(top, w[k].y - ground(c, p.at[0], p.at[2])); });
    for (let a = 0; a < 16; a++) {   // the outermost vertex each way round: is any inside the corridor?
      const cx = Math.cos((a * Math.PI) / 8), cz = Math.sin((a * Math.PI) / 8), far = w.reduce((b, v) => (v.x * cx + v.z * cz > b.x * cx + b.z * cz ? v : b));
      const at = locate(c.line, far.x, far.z); near = Math.min(near, Math.hypot(far.x - at.point.x, far.z - at.point.z) - c.corridor);
    }
    out.push({ model: p.model, gap, shows: top / (Math.max(...pts.map((v) => v.y)) * m.getRow(1)!.toVector3().length()), near });
  }
  return out;
}

describe('Aero Aces scenery stands on ground it could stand on (art.scenerySeat)', () => {
  it('no piece on any course is on ground steeper than its limit, off the ground, buried, or in the corridor', async () => {
    const said: string[] = [];
    for (const c of aeroCircuits()) {
      const set = seatedSet(c, 1), g = terrainGrid(c), at = await stand(c, set);
      if (c.theme !== 'city') set.forEach((p) => {
        const kind = kindOf(p.model), foot = (kind === 'pylon' ? 0.39 : KIT_SIZE[p.model][0]) * p.scale!;
        expect(seatAt(g, p.at[0], p.at[2], foot, false, 0).slope, `${c.theme} ${p.model} ${p.at}`).toBeLessThanOrEqual(SEAT_SLOPE[kind] + 0.03);
      });
      expect(at.filter((q) => q.gap > GAP_M), `${c.theme}: off the ground`).toEqual([]);
      expect(at.filter((q) => q.shows < 0.5), `${c.theme}: buried`).toEqual([]);
      expect(at.filter((q) => q.near < -0.35), `${c.theme}: in the corridor`).toEqual([]);
      said.push(`${c.theme} worst gap ${Math.max(...at.map((q) => q.gap)).toFixed(2)} least shown ${Math.min(...at.map((q) => q.shows)).toFixed(2)} nearest ${Math.min(...at.map((q) => q.near)).toFixed(2)}`);
    }
    if (process.env.SHOW) process.stdout.write(said.join('\n') + '\n');
  }, 120000);
  it('as it was (0), the same question fails on every course with a wall', async () => {
    for (const c of aeroCircuits().filter((q) => ['canyon', 'glacier', 'volcano'].includes(q.theme))) {
      const g = terrainGrid(c), set = seatedSet(c, 0).map((p): PropPlacement => ({ ...p, at: [p.at[0], groundAt(g, p.at[0], p.at[2]) + p.at[1], p.at[2]] }));
      expect((await stand(c, set)).filter((q) => q.gap > 1).length).toBeGreaterThan(40);
    }
  }, 120000);
  it('no tree, spire or flag tower pokes up into the foot of an arch', () => {
    const into = (c: AeroCircuit, set: PropPlacement[]) => c.arches.flatMap((a) => archPath(c, a).map((p, k) => ({ p, r: archRadius(k) }))).filter(({ p, r }) => set.some((q) => {
      const [foot, , height] = KIT_SIZE[q.model];
      return kindOf(q.model) !== 'rock' && height * q.scale! > 2.5 && Math.hypot(p.x - q.at[0], p.z - q.at[2]) < r + (kindOf(q.model) === 'pylon' ? 0.39 : foot) * q.scale! && p.y - r < q.at[1] + height * q.scale! - 0.1;
    })).length;
    for (const c of aeroCircuits().filter((q) => q.theme !== 'city')) expect(into(c, seatedSet(c, 1)), c.theme).toBe(0);
  });
  it('nothing is lost and nobody moves far: every piece placed is still on the course, the ones that could stay did', () => {
    const slid: Record<string, number> = {};
    for (const c of aeroCircuits()) {
      setFeelOverride('art.tintedPlacesOwn', 0);
      const was = seatedSet(c, 0), r: SeatReport = { stayed: 0, slid: 0, leftOut: {}, farthest: 0 }, now = seatScenery(c, was, r);
      expect(r.leftOut).toEqual({});
      expect(now.map((p) => p.model)).toEqual(was.map((p) => p.model));
      slid[c.theme] = r.slid;
      expect(now.filter((p, i) => p.at[0] === was[i].at[0] && p.at[2] === was[i].at[2]).length).toBe(r.stayed);
      for (const [i, p] of now.entries()) { if (kindOf(p.model) !== 'rock') expect(p.scale).toBe(was[i].scale); else expect(p.scale! / was[i].scale!).toBeGreaterThan(0.59); expect(p.tint).toBe(was[i].tint); }
    }
    setFeelOverride('art.tintedPlacesOwn', 1);
    expect(slid.island).toBeLessThan(10); expect(slid.city).toBeLessThan(10);
  });
  it('a tall piece that slid keeps clear of the chase camera, and nothing stands in the ice cave or the lava tube', () => {
    for (const c of aeroCircuits()) {
      const was = seatedSet(c, 0), now = seatedSet(c, 1), stood = new Set(was.map((p) => `${p.at[0]} ${p.at[2]}`));
      for (const p of now) {
        if (kindOf(p.model) === 'pylon' || c.theme === 'city') continue;
        const at = locate(c.line, p.at[0], p.at[2]), side = Math.hypot(p.at[0] - at.point.x, p.at[2] - at.point.z) - c.corridor;
        if (KIT_SIZE[p.model][2] * p.scale! > 6 && !stood.has(`${p.at[0]} ${p.at[2]}`)) expect(side, `${c.theme} ${p.model}`).toBeGreaterThan(14);
        if (c.tunnel && at.dist > c.tunnel.from && at.dist < c.tunnel.to) expect(side).toBeGreaterThan(8);
      }
    }
  });
  it('the same course for everyone: asked twice, the same places', () => { for (const c of aeroCircuits()) expect(seatedSet(c, 1)).toEqual(seatedSet(c, 1)); });
  it('the size table is the files', async () => {
    const used = new Map(aeroCircuits().flatMap((c) => seatedSet(c, 1)).map((p) => [p.model, p]));
    expect([...used.keys()].filter((k) => !KIT_SIZE[k])).toEqual([]);
    for (const [k, p] of used) {
      const pts = await shape(p), low = Math.min(...pts.map((v) => v.y)), wide = (q: Vector3[]) => Math.max(...q.map((v) => Math.hypot(v.x, v.z)));
      const [foot, reach, height] = KIT_SIZE[k];
      const real = [wide(pts.filter((v) => v.y < low + 0.02)), wide(pts), Math.max(...pts.map((v) => v.y))];
      for (const [said, is] of [[foot, real[0]], [reach, real[1]], [height, real[2]]]) { expect(said, k).toBeGreaterThanOrEqual(is - 0.005); }
      expect(reach - real[1], k).toBeLessThan(0.02); expect(height - real[2], k).toBeLessThan(0.02);
    }
  }, 60000);
  it('the ground asked is the ground drawn, and the loader stands a piece where the course put it', async () => {
    for (const c of aeroCircuits().filter((q) => q.theme === 'canyon' || q.theme === 'glacier')) {
      const s = new Scene(new NullEngine()), g = terrainGrid(c), root = new TransformNode('r', s), mesh = buildTerrain(s, c, root);
      new FreeCamera('cam', new Vector3(0, 5, -12), s);
      mesh.computeWorldMatrix(true);
      const set = seatedSet(c, 1);
      for (const p of set.filter((_, i) => i % 40 === 0)) {
        const hit = s.pickWithRay(new Ray(new Vector3(p.at[0], 400, p.at[2]), Vector3.Down(), 800));
        expect(hit!.pickedPoint!.y).toBeCloseTo(groundAt(g, p.at[0], p.at[2]), 1);
      }
      VENUE_PROP_SETS.__t = set;
      await mountVenueProps(s, '__t', root, { snapToGround: true });
      const drawn = s.meshes.filter((m) => /rock_large/.test(m.name) || (m as Mesh).thinInstanceCount > 0) as Mesh[];
      const places = new Set(drawn.flatMap((m) => (m.thinInstanceCount ? m.thinInstanceGetWorldMatrices() : []).map((w) => Array.from(w.asArray()).map((v) => (Math.round(v * 50) / 50 || 0).toFixed(1)).join())));
      const parts = async (p: PropPlacement, i: number) => { const sc = new Scene(new NullEngine()), r = await file(sc, pub(`/models/props/${p.kit}/${p.model}.glb`)); const m = r.meshes.find((q) => q.getTotalVertices() > 0)!; const l = Matrix.Compose(m.scaling, m.rotationQuaternion ?? Quaternion.FromEulerVector(m.rotation), m.position).multiply(standing(p, i)); sc.dispose(); return Array.from(l.asArray()).map((v) => (Math.round(v * 50) / 50 || 0).toFixed(1)).join(); };
      let leaning = 0;
      for (let i = 0; i < set.length; i++) { const leans = set[i].up![1] < 0.98; if (leans) leaning++; else if (i % 9) continue; expect(places.has(await parts(set[i], i)), `${set[i].model} ${i}`).toBe(true); }
      expect(leaning).toBeGreaterThan(5);
      s.dispose();
    }
  }, 120000);
  it('ships beside its constant', () => { expect([0, 1]).toContain(SCENERY_SEAT); });
});
