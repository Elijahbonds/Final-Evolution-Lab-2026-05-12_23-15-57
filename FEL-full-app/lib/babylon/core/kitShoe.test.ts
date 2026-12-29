// art.kitShoe on the SHIPPED files: the kit's shoe put back in shape, on every kind of body and distance copy, and never in a locked mode.
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, SceneLoader, Space, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, AssetContainer, Mesh, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { applyKit } from './kit';
import { skinnedWorld } from './bodyMask';
import { KIT_SHOE, oldShoeMode, SHOE, shoeParts, shoePoint, sockAt, sockCorners, sockPoint } from './kitShoe';

const FILES = ['candidates/fel-kit-male.mobile', 'candidates/fel-kit-female.mobile', 'candidates/fel-kit-male.lod2', 'rivals/ace', 'rivals/nyx'] as const;
let scene: Scene, n = 0; const boxes = new Map<string, AssetContainer>();
beforeAll(async () => {
  scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
  for (const f of FILES) boxes.set(f, await SceneLoader.LoadAssetContainerAsync('', `data:model/gltf-binary;base64,${readFileSync(`public/models/${f}.glb`).toString('base64')}`, scene, undefined, '.glb'));
}, 120_000);
const turn = (v: number): void => { setFeelUser(true); setFeelSession(null); setFeelOverride('art.kitShoe', v); };
afterEach(() => turn(KIT_SHOE));
function shoeOf(file: string, item: 'evo' | 'flight', mode: string): { m: Mesh; sole: Mesh; sock: Mesh; body: Mesh; P: ArrayLike<number> } {
  scene.metadata = { felTier: 'desktop', felModeId: mode }; const inst = boxes.get(file)!.instantiateModelsToScene((x) => `${x}_c${++n}`, false, { doNotInstantiate: true }); for (const g of inst.animationGroups) g.stop();
  const all = (inst.rootNodes[0] as TransformNode).getChildMeshes(); applyKit(all, { shoes: `shoes_${item}` } as never, mode); const find = (k: number): Mesh => all.find((x: AbstractMesh) => x.name.startsWith(`Kit_shoes_shoes_${item}_primitive${k}`)) as Mesh, m = find(0);
  for (let i = 0; i < 200 && !m.metadata?.felGarmentFix?.includes('sole'); i++) scene.render();
  return { m, sock: find(1), body: all.find((x) => /^Body/.test(x.name) && !!x.skeleton && x.getTotalVertices() > 300) as Mesh, sole: scene.meshes.find((x) => x.metadata?.felSoleOf === m.name) as Mesh, P: m.getVerticesData(VertexBuffer.PositionKind)! };
}
/** Each shoe's width and length on the ground, metres, as skinned. */
const size = (m: Mesh): { wide: number; long: number; high: number }[] => { const w = skinnedWorld(m)!.P, I = m.getVerticesData(VertexBuffer.MatricesIndicesKind)!, left: number[][] = [], right: number[][] = [];
  const name = (i: number): string => m.skeleton!.bones.find((b) => (b as unknown as { _index: number })._index === i)!.name; for (let v = 0; v < w.length / 3; v++) (/Left/.test(name(I[v * 4])) ? left : right).push([w[v * 3], w[v * 3 + 1], w[v * 3 + 2]]);
  return [left, right].map((q) => { const s = (k: number): number => Math.max(...q.map((p) => p[k])) - Math.min(...q.map((p) => p[k])); return { wide: s(0), high: s(1), long: s(2) }; }); };

/** The point of a triangle nearest to `p`. */
function nearest(p: Vector3, [a, b, c]: [Vector3, Vector3, Vector3]): Vector3 {
  const n = Vector3.Cross(b.subtract(a), c.subtract(a)).normalize(), on = p.subtract(n.scale(Vector3.Dot(p.subtract(a), n))), rim = [[a, b], [b, c], [c, a]] as const;
  if (rim.every(([x, y]) => Vector3.Dot(Vector3.Cross(y.subtract(x), on.subtract(x)), n) >= 0)) return on;
  return rim.map(([x, y]) => { const e = y.subtract(x); return x.add(e.scale(Math.min(1, Math.max(0, Vector3.Dot(p.subtract(x), e) / e.lengthSquared())))); }).reduce((q, w) => (Vector3.DistanceSquared(p, w) < Vector3.DistanceSquared(p, q) ? w : q));
}

describe('art.kitShoe: the kit shoe back in shape', () => {
  it('ships on, a repair (the coordinator, 2026-12-29), and stays off in the locked modes at any value', () => {
    expect(KIT_SHOE).toBe(1); for (const id of ['dunk', 'dunkduel', 'karate', 'physics_arena', 'physics_arena_3v3']) expect(oldShoeMode(id)).toBe(true); for (const id of ['onevone', 'threevthree', 'threepoint', 'karate-vs', null]) expect(oldShoeMode(id)).toBe(false);
    turn(0); const was = Array.from(shoeOf(FILES[0], 'evo', 'dunk').P); turn(1);
    for (const mode of ['dunk', 'dunkduel', 'karate', 'physics_arena', 'physics_arena_3v3']) expect(Array.from(shoeOf(FILES[0], 'evo', mode).P)).toEqual(was);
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
  it.each(FILES)('%s: every part of both shoes faces out: wall, sole, underside, tongue, laces and bow', (f) => {
    turn(1); const { m, sole } = shoeOf(f, 'evo', 'onevone'), P = m.getVerticesData(VertexBuffer.PositionKind)!, I = [...m.getIndices()!, ...sole.getIndices()!], parts = shoeParts(I, m.getVerticesData(VertexBuffer.UVKind)!), seen: Record<string, [number, number]> = {}; let lo = Infinity, hi = -Infinity; for (let v = 1; v < P.length; v += 3) { lo = Math.min(lo, P[v]); hi = Math.max(hi, P[v]); }
    const mids = [1, -1].map((s) => { const q: number[] = []; for (let v = 0; v < P.length; v += 3) if (P[v] * s > 0) q.push(v); return [0, 2].map((k) => q.reduce((a, v) => a + P[v + k], 0) / q.length); });
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => Vector3.FromArray(P as number[], I[t + k] * 3)), n = Vector3.Cross(b.subtract(a), c.subtract(a)), part = I.slice(t, t + 3).some((v) => parts[v].part === 'tread') ? 'tread' : parts[I[t]].part, mid = mids[a.x > 0 ? 0 : 1], e = a.add(b).add(c).scale(1 / 3); if (n.length() < (hi - lo) ** 2 * 1e-6) continue;
      const out = part === 'tread' ? -n.y : part === 'upper' || part === 'sole' ? n.x * (e.x - mid[0]) + n.z * (e.z - mid[1]) : n.z; const q = seen[part] ??= [0, 0]; q[1]++; if (out > 0) q[0]++; }
    if (process.env.SAY) console.log(f, JSON.stringify(seen)); expect(Object.keys(seen).sort()).toEqual(/lod2/.test(f) ? ['sole', 'tongue', 'tread', 'upper'] : ['bow', 'lace', 'sole', 'tongue', 'tread', 'upper']); for (const [part, [ok, all]] of Object.entries(seen)) expect(ok / all, part).toBeGreaterThan(0.93);
  });
  it.each(FILES)('%s: neither the sock nor the foot comes through the shoe', (f) => {
    turn(1); const { m, sole, sock, body } = shoeOf(f, 'evo', 'onevone'), S = skinnedWorld(m)!.P, all = [...m.getIndices()!, ...sole.getIndices()!], parts = shoeParts(all, m.getVerticesData(VertexBuffer.UVKind)!), at = (P: ArrayLike<number>, v: number): Vector3 => Vector3.FromArray(P as number[], v * 3), tris: { of: [Vector3, Vector3, Vector3]; n: Vector3 }[] = []; let top = -Infinity, low = Infinity; for (let v = 1; v < S.length; v += 3) { top = Math.max(top, S[v]); low = Math.min(low, S[v]); }
    for (let t = 0; t < all.length; t += 3) if (parts[all[t]].part === 'upper' || parts[all[t]].part === 'sole') { const of = [0, 1, 2].map((k) => at(S, all[t + k])) as [Vector3, Vector3, Vector3], n = Vector3.Cross(of[1].subtract(of[0]), of[2].subtract(of[0])); if (n.length() > 1e-9) tris.push({ of, n: n.normalize().scale(-1) }); }
    const worst = (P: ArrayLike<number>, name: string): number => { let w = -Infinity, where = ''; for (let v = 0; v < P.length / 3; v++) { const p = at(P, v); if (p.y > top - 0.035 || p.y < low + 0.045) continue; let d = Infinity, o = 0; for (const t of tris) { const q = nearest(p, t.of), e = Vector3.Distance(p, q); if (e < d - 1e-6 || (e < d + 1e-6 && Math.abs(Vector3.Dot(p.subtract(q), t.n)) > Math.abs(o))) { d = e; o = Vector3.Dot(p.subtract(q), t.n); } } if (d < 0.05 && o > w) { w = o; where = p.asArray().map((q) => q.toFixed(3)).join(' '); } } if (process.env.SAY) console.log(f, name, 'worst out mm', (w * 1e3).toFixed(1), 'at', where, 'low', low.toFixed(3)); return w; };
    expect(worst(skinnedWorld(sock)!.P, 'sock')).toBeLessThan(0.0005); expect(worst(skinnedWorld(body)!.P, 'foot')).toBeLessThan(/lod2/.test(f) ? 0.015 : 0.0005);   // (the farthest copy's shoe has eight corners round, which cut across the foot: a pixel, from there)
  });
  it('the loaded file is not touched: the next body in a locked mode still has the old shoe', () => { turn(1); shoeOf(FILES[1], 'evo', 'onevone'); const held = size(shoeOf(FILES[1], 'evo', 'dunk').m); expect(held[0].wide).toBeGreaterThan(0.155); });
  it('the toe is one smooth cap: neighbours on a row are close, and each row stands over the one below', () => {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 20; c++) { const p = shoePoint('upper', c / 20, r * 0.0775).p, q = shoePoint('upper', (c + 1) / 20, r * 0.0775).p, u = shoePoint('upper', c / 20, (r + 1) * 0.0775).p; expect(Math.hypot(p[0] - q[0], p[2] - q[2])).toBeLessThan(0.05); expect(u[1]).toBeGreaterThan(p[1]); }
    expect(shoePoint('sole', 0.25, 0.73).p[2]).toBeCloseTo(SHOE.front, 3); expect(shoePoint('sole', 0.75, 0.73).p[2]).toBeCloseTo(SHOE.back, 3);
  });
  it('the sock is a round tube on either foot, whichever way its corners go', () => {
    for (const side of [1, -1] as const) for (let v = 0; v < 33; v++) { const a = sockAt(v, side), p = sockPoint(a.y, a.turn).p, k = (v % 11) / 10 * Math.PI * 2; if (Math.abs(Math.cos(k)) > 0.1) expect(Math.sign((p[0] - 0.0015) * side)).toBe(Math.sign(Math.cos(k))); expect(p[1]).toBeCloseTo([0.072, 0.108, 0.15][Math.floor(v / 11)], 5); }
    expect(sockPoint(2, 0).p[1]).toBeGreaterThan(shoePoint('upper', 0.75, 0.59).p[1] + 0.01);   // over the collar
  });
  it('the full sock is known corner by corner, a far copy is not', () => { for (const f of FILES) { const q = sockCorners(shoeOf(f, 'evo', 'dunk').sock.getVerticesData(VertexBuffer.PositionKind)!); if (/lod2/.test(f)) expect(q).toBeNull(); else expect(new Set(q).size).toBe(66); } });
  it.each(FILES.flatMap((f) => [0, 35, -35].map((d) => [f, d] as const)))('%s, ankle %i degrees: the leg ends inside the sock', (f, deg) => {
    turn(1); const { sock, body } = shoeOf(f, 'evo', 'onevone'), bones = sock.skeleton!.bones, B0 = skinnedWorld(body)!.P, S0 = skinnedWorld(sock)!.P; let low = Infinity, high = -Infinity; for (let v = 1; v < S0.length; v += 3) { low = Math.min(low, S0[v]); high = Math.max(high, S0[v]); }
    for (const q of bones.filter((b) => /Foot/.test(b.name))) q.getTransformNode()!.rotate(Vector3.Right(), (deg * Math.PI) / 180, Space.WORLD); bones.forEach((b) => b.getTransformNode()!.computeWorldMatrix(true)); sock.skeleton!.prepare(true);
    const B = skinnedWorld(body)!.P, S = skinnedWorld(sock)!.P, I = sock.getIndices()!, tris: { c: Vector3; n: Vector3; of: [Vector3, Vector3, Vector3] }[] = []; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => Vector3.FromArray(S as unknown as number[], I[t + k] * 3)), n = Vector3.Cross(b.subtract(a), c.subtract(a)); if (n.length() > 1e-9) tris.push({ c: a.add(b).add(c).scale(1 / 3), n: n.normalize(), of: [a, b, c] }); }
    const mids = [1, -1].map((s) => { const q = tris.filter((t) => t.c.x * s > 0); return q.reduce((a, t) => a.add(t.c), Vector3.Zero()).scale(1 / q.length); }); let out = 0; for (const t of tris) { const m = mids[t.c.x > 0 ? 0 : 1]; out += Math.sign(t.n.x * (t.c.x - m.x) + t.n.z * (t.c.z - m.z)); }
    let worst = -Infinity, seen = 0; for (let v = 0; v < B0.length / 3; v++) { const y = B0[v * 3 + 1]; if (y < high - 0.026 || y > high - 0.003) continue; const p = Vector3.FromArray(B as unknown as number[], v * 3); let d = Infinity, k = -1; tris.forEach((t, i) => { const q = Vector3.DistanceSquared(p, nearest(p, t.of)); if (q < d - 1e-10 || (q < d + 1e-10 && k >= 0 && Math.abs(Vector3.Dot(p.subtract(t.c), t.n)) > Math.abs(Vector3.Dot(p.subtract(tris[k].c), tris[k].n)))) { d = q; k = i; } }); if (d > 0.0036) continue; seen++; const o = Vector3.Dot(p.subtract(tris[k].c), tris[k].n) * Math.sign(out); if (process.env.SAY && o > 0.002) console.log('  at', p.asArray().map((q) => q.toFixed(3)).join(' '), (o * 1e3).toFixed(1), Math.sqrt(d), tris[k].of.map((q) => q.asArray().map((e) => e.toFixed(3)).join(' '))); worst = Math.max(worst, o); }
    if (process.env.SAY) console.log(f, deg, 'sock', low.toFixed(3), high.toFixed(3), 'skin seen', seen, 'worst out mm', (worst * 1e3).toFixed(1)); expect(seen).toBeGreaterThan(4); expect(worst).toBeLessThan(/lod2/.test(f) ? 0.005 : 0.001);
  });
});
