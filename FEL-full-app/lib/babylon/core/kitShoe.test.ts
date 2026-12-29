// art.kitShoe on the SHIPPED files: the kit's shoe put back in shape, on every kind of body and distance copy, and never in a locked mode.
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, SceneLoader, Space, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, AssetContainer, Mesh, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { applyKit } from './kit';
import { skinnedWorld } from './bodyMask';
import { KIT_SHOE, oldShoeMode, SHOE, shoePoint, sockPoint, type ShoeBody } from './kitShoe';

const FILES = ['candidates/fel-kit-male.mobile', 'candidates/fel-kit-female.mobile', 'candidates/fel-kit-male.lod2', 'rivals/ace', 'rivals/nyx'] as const;
let scene: Scene, n = 0; const boxes = new Map<string, AssetContainer>();
beforeAll(async () => {
  scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
  for (const f of FILES) boxes.set(f, await SceneLoader.LoadAssetContainerAsync('', `data:model/gltf-binary;base64,${readFileSync(`public/models/${f}.glb`).toString('base64')}`, scene, undefined, '.glb'));
}, 120_000);
const turn = (v: number): void => { setFeelUser(true); setFeelSession(null); setFeelOverride('art.kitShoe', v); };
afterEach(() => turn(KIT_SHOE));
function shoeOf(file: string, item: 'evo' | 'flight', mode: string): { m: Mesh; sole: Mesh; sock: Mesh; P: ArrayLike<number> } {
  scene.metadata = { felTier: 'desktop', felModeId: mode }; const inst = boxes.get(file)!.instantiateModelsToScene((x) => `${x}_c${++n}`, false, { doNotInstantiate: true }); for (const g of inst.animationGroups) g.stop();
  const all = (inst.rootNodes[0] as TransformNode).getChildMeshes(); applyKit(all, { shoes: `shoes_${item}` } as never, mode); const find = (k: number): Mesh => all.find((x: AbstractMesh) => x.name.startsWith(`Kit_shoes_shoes_${item}_primitive${k}`)) as Mesh, m = find(0);
  for (let i = 0; i < 200 && !m.metadata?.felGarmentFix?.includes('sole'); i++) scene.render();
  return { m, sock: find(1), sole: scene.meshes.find((x) => x.metadata?.felSoleOf === m.name) as Mesh, P: m.getVerticesData(VertexBuffer.PositionKind)! };
}
/** Each shoe's width and length on the ground, metres, as skinned. */
const size = (m: Mesh): { wide: number; long: number; high: number }[] => { const w = skinnedWorld(m)!.P, I = m.getVerticesData(VertexBuffer.MatricesIndicesKind)!, left: number[][] = [], right: number[][] = [];
  const name = (i: number): string => m.skeleton!.bones.find((b) => (b as unknown as { _index: number })._index === i)!.name; for (let v = 0; v < w.length / 3; v++) (/Left/.test(name(I[v * 4])) ? left : right).push([w[v * 3], w[v * 3 + 1], w[v * 3 + 2]]);
  return [left, right].map((q) => { const s = (k: number): number => Math.max(...q.map((p) => p[k])) - Math.min(...q.map((p) => p[k])); return { wide: s(0), high: s(1), long: s(2) }; }); };

describe('art.kitShoe: the kit shoe back in shape', () => {
  it('is off as shipped, and stays off in the locked modes at any value', () => {
    expect(KIT_SHOE).toBe(0); for (const id of ['dunk', 'dunkduel', 'karate']) expect(oldShoeMode(id)).toBe(true); for (const id of ['onevone', 'threevthree', 'threepoint', 'karate-vs', null]) expect(oldShoeMode(id)).toBe(false);
    turn(0); const was = Array.from(shoeOf(FILES[0], 'evo', 'dunk').P); turn(1);
    for (const mode of ['dunk', 'dunkduel', 'karate']) expect(Array.from(shoeOf(FILES[0], 'evo', mode).P)).toEqual(was);
  });
  it.each(FILES.flatMap((f) => (['evo', 'flight'] as const).map((k) => [f, k] as const)))('%s %s: as narrow as a shoe, as long and as high as it was, the same sheet and faces', (f, k) => {
    turn(0); const a = shoeOf(f, k, 'onevone'), was = size(a.m); turn(1); const b = shoeOf(f, k, 'onevone'), now = size(b.m);
    was.forEach((q, i) => { expect(q.wide).toBeGreaterThan(0.155); expect(now[i].wide).toBeLessThan(0.128); expect(now[i].wide).toBeGreaterThan(0.09); expect(Math.abs(now[i].long - q.long)).toBeLessThan(0.02); expect(Math.abs(now[i].high - q.high)).toBeLessThan(0.02); });
    expect(Array.from(b.m.getVerticesData(VertexBuffer.UVKind)!)).toEqual(Array.from(a.m.getVerticesData(VertexBuffer.UVKind)!)); expect(b.m.getTotalIndices() + b.sole.getTotalIndices()).toBe(a.m.getTotalIndices() + a.sole.getTotalIndices());
    expect(b.sole.isVisible).toBe(true); expect(b.sock.getTotalVertices()).toBe(a.sock.getTotalVertices());
    const w = b.m.getVerticesData(VertexBuffer.MatricesWeightsKind)!; for (let v = 0; v < w.length; v += 4) expect(w[v] + w[v + 1] + w[v + 2] + w[v + 3]).toBeCloseTo(1, 4);
  });
  it.each([35, -35])('the ankle bent %i degrees: no edge is crushed, and the shoe tears less than the file\'s', (deg) => {
    const edges = (m: Mesh, I: ArrayLike<number>): { low: number; high: number; crushed: number } => {
      const at = (): Float64Array => Float64Array.from(skinnedWorld(m)!.P), rest = at(), nodes = m.skeleton!.bones.filter((b) => /Foot/.test(b.name)).map((b) => b.getTransformNode()!), was = nodes.map((q) => q.rotationQuaternion!.clone());
      for (const q of nodes) q.rotate(Vector3.Right(), (deg * Math.PI) / 180, Space.WORLD); m.skeleton!.bones.forEach((b) => b.getTransformNode()!.computeWorldMatrix(true)); m.skeleton!.prepare(true); const bent = at(); nodes.forEach((q, i) => { q.rotationQuaternion = was[i]; });
      const len = (P: Float64Array, x: number, y: number): number => Math.hypot(P[x * 3] - P[y * 3], P[x * 3 + 1] - P[y * 3 + 1], P[x * 3 + 2] - P[y * 3 + 2]), r: number[] = []; for (let t = 0; t < I.length; t += 3) for (const [x, y] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]], [I[t + 2], I[t]]]) { const l = len(rest, x, y); if (l > 0.004) r.push(len(bent, x, y) / l); }
      return { low: Math.min(...r), high: Math.max(...r), crushed: r.filter((q) => q < 0.7).length / r.length }; };
    turn(0); const a = shoeOf(FILES[0], 'flight', 'onevone'), old = edges(a.m, a.m.getIndices()!); turn(1); const b = shoeOf(FILES[0], 'flight', 'onevone'), now = edges(b.m, b.m.getIndices()!); if (process.env.SAY) console.log(deg, old, now);
    expect(Math.abs(old.high - 1)).toBeGreaterThan(0.2);   // the bend reached the shoe
    expect(now.crushed).toBeLessThanOrEqual(old.crushed); expect(now.crushed).toBeLessThan(0.01); expect(now.high).toBeLessThan(old.high);
  });
  it.each(FILES)('%s: both shoes are right side out', (f) => {
    turn(1); const { m, sole } = shoeOf(f, 'evo', 'onevone'), P = skinnedWorld(m)!.P, idx = m.getVerticesData(VertexBuffer.MatricesIndicesKind)!, N = m.getVerticesData(VertexBuffer.NormalKind)!;
    const I = [...m.getIndices()!, ...sole.getIndices()!], left = (v: number): boolean => /Left/.test(m.skeleton!.bones.find((b) => (b as unknown as { _index: number })._index === idx[v * 4])!.name), out = [0, 0], all = [0, 0], lit = [0, 0], mid = [0, 1].map((s) => { const q: number[] = []; for (let v = 0; v < P.length / 3; v++) if (left(v) === (s === 0)) q.push(v); return [0, 2].map((k) => q.reduce((a, v) => a + P[v * 3 + k], 0) / q.length); }), B = m.getVerticesData(VertexBuffer.PositionKind)!;
    const T = m.getVerticesData(VertexBuffer.UVKind)!;
    for (let t = 0; t < I.length; t += 3) { if ([0, 1, 2].some((k) => T[I[t + k] * 2 + 1] > 0.6)) continue;   // (the wall alone: not the tongue, the laces or the sole)
      const s = left(I[t]) ? 0 : 1, p = [0, 1, 2].map((k) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]]), n = Vector3.Cross(Vector3.FromArray(p[1]).subtract(Vector3.FromArray(p[0])), Vector3.FromArray(p[2]).subtract(Vector3.FromArray(p[0]))), c = [0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3);
      if (n.length() < 1e-7 || Math.abs(n.y) > 0.6 * n.length()) continue; all[s]++; if (n.x * (c[0] - mid[s][0]) + n.z * (c[2] - mid[s][1]) > 0) out[s]++;
      const q = [0, 1, 2].map((k) => Vector3.FromArray(B as number[], I[t + k] * 3)); if (Vector3.Dot(Vector3.Cross(q[1].subtract(q[0]), q[2].subtract(q[0])), Vector3.FromArray(N as number[], I[t] * 3)) > 0) lit[s]++; }
    const share = out.map((q, s) => q / all[s]); if (process.env.SAY) console.log(f, share, lit.map((q, s) => q / all[s])); expect(Math.abs(share[0] - share[1])).toBeLessThan(0.1); for (const q of share) expect(Math.abs(q - 0.5)).toBeGreaterThan(0.35); for (const s of [0, 1]) expect(Math.abs(lit[s] / all[s] - 0.5)).toBeGreaterThan(0.4); expect(Math.sign(lit[0] / all[0] - 0.5)).toBe(Math.sign(lit[1] / all[1] - 0.5));
  });
  it('the loaded file is not touched: the next body in a locked mode still has the old shoe', () => { turn(1); shoeOf(FILES[1], 'evo', 'onevone'); const held = size(shoeOf(FILES[1], 'evo', 'dunk').m); expect(held[0].wide).toBeGreaterThan(0.155); });
  it('the toe is one smooth cap: neighbours on a row are close, and each row stands over the one below', () => {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 20; c++) { const p = shoePoint(c / 20, r * 0.0775, 0.3).p, q = shoePoint((c + 1) / 20, r * 0.0775, 0.3).p, u = shoePoint(c / 20, (r + 1) * 0.0775, 0.9).p; expect(Math.hypot(p[0] - q[0], p[2] - q[2])).toBeLessThan(0.05); expect(u[1]).toBeGreaterThan(p[1]); }
    expect(shoePoint(0.25, 0.73, 0.1).p[2]).toBeCloseTo(SHOE.front, 3); expect(shoePoint(0.75, 0.73, 0.1).p[2]).toBeCloseTo(SHOE.back, 3);
  });
  it('a sock corner inside the collar stays, one pushed out comes in', () => { const b: ShoeBody = { side: 1, ankle: [0, 0, 0], floor: 0, k: [1, 1, 1], back: SHOE.back }; expect(sockPoint(b, [0, 0.13, 0])).toEqual([0, 0.13, 0]); expect(Math.abs(sockPoint(b, [-0.11, 0.13, 0])[0])).toBeLessThan(0.05); });
});
