// lane/finish-p6 (sanctuary.bodyTrimOn): the same creature in fewer draws. Every body the garden builds (three silhouettes, three
// stages, each line, each accessory) is built twice in a NullEngine scene, as before and trimmed; posed the same way; and every vertex
// of the trimmed body (the merged parts and the batched eyes) must land where a vertex of the old body was, with the same material.
import { describe, expect, it } from 'vitest';
import { Matrix, Mesh, NullEngine, Scene, Vector3, VertexBuffer, type AbstractMesh } from '@babylonjs/core';
import { animateBody, buildGardenBody, type BodySpec, type GardenBody } from './body';
import { eyeBatch } from './bodyBatch';
import { NEUTRAL_LOOK } from './growthLook';

function scene(): Scene { return new Scene(new NullEngine()); }

/** Every drawn vertex in world space with its material's name (a body's eye slots count as their batch's sphere). */
function worldVerts(sc: Scene, b: GardenBody): Array<[string, number, number, number]> {
  const out: Array<[string, number, number, number]> = [];
  const push = (m: AbstractMesh, world: Matrix, mat: string) => {
    const pos = m.getVerticesData(VertexBuffer.PositionKind) ?? [];
    for (let i = 0; i < pos.length; i += 3) {
      const v = Vector3.TransformCoordinates(new Vector3(pos[i], pos[i + 1], pos[i + 2]), world);
      out.push([mat, v.x, v.y, v.z]);
    }
  };
  for (const m of b.meshes) { m.computeWorldMatrix(true); push(m, m.getWorldMatrix(), m.material?.name ?? '-'); }
  if (b.eyeSlots.length) {
    const batch = sc.meshes.filter((m) => m.name === 'sanct_eyes_batch' || m.name === 'sanct_shines_batch') as Mesh[];
    for (const sl of b.eyeSlots) {
      sl.node.computeWorldMatrix(true);
      const master = batch.find((m) => m.name === (sl.part === 'eye' ? 'sanct_eyes_batch' : 'sanct_shines_batch'))!;
      push(master, sl.node.getWorldMatrix(), master.material?.name ?? '-');
    }
  }
  return out;
}

/** The two vertex sets are the same multiset, each vertex within `tol` (m) of its match, with the same material. Returns the misses. */
function sameVerts(a: Array<[string, number, number, number]>, b: Array<[string, number, number, number]>, tol = 2e-5): number {
  if (a.length !== b.length) return Math.abs(a.length - b.length) + 1e6;
  const cell = (v: number) => Math.round(v / 1e-3);
  const grid = new Map<string, number[]>();
  a.forEach((v, i) => { const k = `${v[0]}|${cell(v[1])},${cell(v[2])},${cell(v[3])}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); });
  const used = new Uint8Array(a.length);
  let miss = 0;
  for (const v of b) {
    let hit = -1;
    for (let dx = -1; dx <= 1 && hit < 0; dx++) for (let dy = -1; dy <= 1 && hit < 0; dy++) for (let dz = -1; dz <= 1 && hit < 0; dz++) {
      for (const i of grid.get(`${v[0]}|${cell(v[1]) + dx},${cell(v[2]) + dy},${cell(v[3]) + dz}`) ?? []) {
        const w = a[i];
        if (!used[i] && Math.abs(w[1] - v[1]) <= tol && Math.abs(w[2] - v[2]) <= tol && Math.abs(w[3] - v[3]) <= tol) { hit = i; break; }
      }
    }
    if (hit < 0) miss++; else used[hit] = 1;
  }
  return miss;
}

function pose(b: GardenBody, act: Parameters<typeof animateBody>[1]): void {
  b.root.position.set(1.5, 0.2, -3); b.root.rotation.y = 0.7;
  animateBody(b, act, 3.21, 0.37, 1.2, 0.5, { look: NEUTRAL_LOOK, headYaw: 0.4, pop: 1.08 });
  // the ancestors first, as a render does
  for (const n of [b.root, b.pose, b.head, b.eyes, ...b.legs, ...b.wings, ...(b.tail ? [b.tail] : [])]) n.computeWorldMatrix(true);
}

const SPECS: Array<Omit<BodySpec, 'id' | 'trim'>> = [];
for (const shape of ['quad', 'strider', 'round'] as const) {
  for (const stage of [0, 1, 2]) for (const branch of [null, 'war', 'swift', 'sage'] as const) SPECS.push({ shape, element: 'fire', stage, branch });
  for (const accessory of ['scarf', 'bow', 'cap', 'bell']) SPECS.push({ shape, element: 'water', stage: 2, branch: 'sage', accessory });
}

describe('the creature trim (lane/finish-p6, sanctuary.bodyTrimOn)', () => {
  it('every body: the same vertices in the same places with the same materials, in fewer draws', () => {
    let before = 0, after = 0;
    for (const spec of SPECS) {
      const a = scene(), b = scene();
      const old = buildGardenBody(a, { ...spec, id: 'x' });
      const neu = buildGardenBody(b, { ...spec, id: 'x', trim: true });
      for (const act of ['wander', 'pet', 'sleep'] as const) {
        pose(old, act); pose(neu, act);
        expect(sameVerts(worldVerts(a, old), worldVerts(b, neu)), `${spec.shape} ${spec.stage} ${spec.branch} ${spec.accessory ?? ''} ${act}`).toBe(0);
      }
      before += old.meshes.length; after += neu.meshes.length;
      expect(neu.eyeSlots.length).toBe(4);
      expect(neu.meshes.length).toBeLessThan(old.meshes.length - 4);
      a.dispose(); b.dispose();
    }
    // the garden's eyes are two draws however many live there, so per body the draws drop by more than a third
    expect(after / before).toBeLessThan(0.67);
  });
  it('the batch: two draws for any number of eyes; a body that goes takes its eyes with it', () => {
    const sc = scene();
    const bodies = [0, 1, 2, 3, 4, 5, 6].map((i) => buildGardenBody(sc, { id: `c${i}`, shape: (['quad', 'strider', 'round'] as const)[i % 3], element: 'earth', stage: i % 3, trim: true }));
    const masters = sc.meshes.filter((m) => /^sanct_(eyes|shines)_batch$/.test(m.name)) as Mesh[];
    expect(masters.length).toBe(2);
    expect(masters.map((m) => m.thinInstanceCount)).toEqual([14, 14]);
    bodies[3].dispose();
    expect(masters.map((m) => m.thinInstanceCount)).toEqual([12, 12]);
    for (const b of bodies) if (b !== bodies[3]) b.dispose();
    expect(masters.every((m) => m.thinInstanceCount === 0 && !m.isVisible)).toBe(true);
    expect(eyeBatch(sc, masters[0].material as never, masters[1].material as never).count()).toBe(0);
  });
  it('off (the control): one mesh per part, as before, and no batch', () => {
    const sc = scene();
    const b = buildGardenBody(sc, { id: 'o', shape: 'strider', element: 'wind', stage: 2, branch: 'war', accessory: 'cap' });
    expect(b.eyeSlots.length).toBe(0);
    expect(sc.meshes.some((m) => /batch/.test(m.name))).toBe(false);
    expect(b.meshes.length).toBeGreaterThanOrEqual(20);
  });
});
