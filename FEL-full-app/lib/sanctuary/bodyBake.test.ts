// lane/models-c (models pass phase 2): one creature, one mesh. Every garden body (three shapes, three stages, each line, each accessory) is
// built twice in a NullEngine scene, one baked; both posed the same way by animateBody; every vertex of the baked mesh must land where a
// vertex of the unbaked parts is (2e-5 m), its colour must be its part's, and the baked body must be ONE mesh that disposes clean.
import { describe, expect, it } from 'vitest';
import { Color3, FreeCamera, NullEngine, Scene, Vector3, VertexBuffer, type AbstractMesh } from '@babylonjs/core';
import { animateBody, buildGardenBody, type BodySpec, type GardenBody } from './body';
import { BakeColourPlugin, bakeGardenBody, partColour } from './bodyBake';
import { NEUTRAL_LOOK } from './growthLook';

const scene = (): Scene => new Scene(new NullEngine());

function worldVerts(meshes: AbstractMesh[]): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (const m of meshes) {
    m.computeWorldMatrix(true);
    const w = m.getWorldMatrix(), p = m.getVerticesData(VertexBuffer.PositionKind) ?? [];
    for (let i = 0; i < p.length; i += 3) { const v = Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), w); out.push([v.x, v.y, v.z]); }
  }
  return out;
}

/** Same multiset of points within tol. Returns the misses. */
function misses(a: Array<[number, number, number]>, b: Array<[number, number, number]>, tol = 2e-5): number {
  if (a.length !== b.length) return 1e6 + Math.abs(a.length - b.length);
  const cell = (v: number) => Math.round(v / 1e-3);
  const grid = new Map<string, number[]>();
  a.forEach((v, i) => { const k = `${cell(v[0])},${cell(v[1])},${cell(v[2])}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); });
  const used = new Uint8Array(a.length);
  let miss = 0;
  for (const v of b) {
    let hit = -1;
    for (let dx = -1; dx <= 1 && hit < 0; dx++) for (let dy = -1; dy <= 1 && hit < 0; dy++) for (let dz = -1; dz <= 1 && hit < 0; dz++) {
      for (const i of grid.get(`${cell(v[0]) + dx},${cell(v[1]) + dy},${cell(v[2]) + dz}`) ?? []) {
        const w = a[i];
        if (!used[i] && Math.abs(w[0] - v[0]) <= tol && Math.abs(w[1] - v[1]) <= tol && Math.abs(w[2] - v[2]) <= tol) { hit = i; break; }
      }
    }
    if (hit < 0) miss++; else used[hit] = 1;
  }
  return miss;
}

function pose(b: GardenBody, act: Parameters<typeof animateBody>[1]): void {
  b.root.position.set(1.5, 0.2, -3); b.root.rotation.y = 0.7;
  animateBody(b, act, 3.21, 0.37, 1.2, 0.5, { look: { ...NEUTRAL_LOOK, size: 1.1, belly: 1.2, mass: 0.5, legs: 0.4 }, headYaw: 0.4, pop: 1.08 });
  for (const n of [b.root, b.pose, b.head, b.eyes, ...b.legs, ...b.wings, ...(b.tail ? [b.tail] : [])]) n.computeWorldMatrix(true);
}

const SPECS: Array<Omit<BodySpec, 'id'>> = [];
for (const shape of ['quad', 'strider', 'round'] as const) {
  for (const stage of [0, 1, 2]) SPECS.push({ shape, element: 'fire', stage });
  for (const branch of ['war', 'swift', 'sage'] as const) SPECS.push({ shape, element: 'wind', stage: 2, branch });
  for (const accessory of ['scarf', 'bow', 'cap', 'bell']) SPECS.push({ shape, element: 'earth', stage: 1, accessory, tint: '#ec4899' });
}

describe('bodyBake: the garden body as one mesh', () => {
  it('every body lands every vertex where its parts are, in every act, as ONE mesh', () => {
    const sc = scene();
    for (const [i, s] of SPECS.entries()) {
      const a = buildGardenBody(sc, { ...s, id: `a${i}` });
      const b = buildGardenBody(sc, { ...s, id: `b${i}` });
      const parts = b.meshes.length;
      const baked = bakeGardenBody(sc, b, { cullOffscreen: false });
      expect(b.meshes.length, JSON.stringify(s)).toBe(1);
      expect(baked.info.parts).toBe(parts);
      for (const act of ['wander', 'sleep', 'happy', 'eat', 'refuse'] as const) {
        pose(a, act); pose(b, act); baked.update();
        expect(misses(worldVerts(a.meshes), worldVerts(b.meshes)), `${JSON.stringify(s)} ${act}`).toBe(0);
      }
      a.dispose(); b.dispose();
    }
    // nothing left behind: no mesh, no node of either body
    expect(sc.meshes.length).toBe(0);
    expect(sc.transformNodes.length).toBe(0);
  });

  it('lane/creature-size: its box travels with it: a baked body away from where it was built is drawn, and is culled where it is not', () => {
    const sc = scene();
    const cam = new FreeCamera('cam', new Vector3(0, 1, 90), sc);
    cam.setTarget(new Vector3(0, 0.5, 100));
    const b = buildGardenBody(sc, { id: 'far', shape: 'quad', element: 'fire', stage: 1 });
    bakeGardenBody(sc, b);
    b.root.position.set(0, 0, 100);
    sc.render(); sc.render();
    expect(sc.getActiveMeshes().length).toBe(1);   // was 0: the world box stayed at the origin, so a road body vanished
    b.root.position.set(0, 0, 0);
    sc.render(); sc.render();
    expect(sc.getActiveMeshes().length).toBe(0);
    b.dispose();
  });

  it('each vertex carries its part colour (an emissive part brighter), drawn by one shared material', () => {
    const sc = scene();
    const b = buildGardenBody(sc, { id: 'c', shape: 'quad', element: 'fire', stage: 2, branch: 'sage' });
    const torso = b.meshes.find((m) => m.name === 'c_torso')!;
    const want = partColour((torso.material as unknown as { diffuseColor: Color3 }).diffuseColor, (torso.material as unknown as { emissiveColor: Color3 }).emissiveColor);
    bakeGardenBody(sc, b);
    const col = b.meshes[0].getVerticesData(VertexBuffer.ColorKind)!;
    const seen = new Set<string>();
    for (let i = 0; i < col.length; i += 4) seen.add(Array.from(col.slice(i, i + 3)).map((x) => x.toFixed(3)).join(','));
    expect(seen.has(want.map((x) => x.toFixed(3)).join(','))).toBe(true);
    // the vertex colour is the material's diffuse (lit before the clamp, as a part's own material is), and the glow is linked to it
    const mat = b.meshes[0].material as unknown as { linkEmissiveWithDiffuse: boolean; pluginManager?: { getPlugin(n: string): unknown } };
    expect(mat.linkEmissiveWithDiffuse).toBe(true);
    expect(mat.pluginManager?.getPlugin('FELBakeColour')).toBeInstanceOf(BakeColourPlugin);
    expect(seen.size).toBeGreaterThanOrEqual(5);   // body, belly, eye, shine, horn, the Sage crest's glow
    const other = buildGardenBody(sc, { id: 'd', shape: 'round', element: 'earth', stage: 0 });
    bakeGardenBody(sc, other);
    expect(other.meshes[0].material).toBe(b.meshes[0].material);
    // a glowing part is brighter than its plain colour
    const glow = partColour(new Color3(0.5, 0.5, 0.5), new Color3(0.45, 0.45, 0.45));
    expect(glow[0]).toBeGreaterThan(0.5);
    expect(partColour(new Color3(0.5, 0.2, 0.1), new Color3(0.04, 0.016, 0.008))).toEqual([0.5, 0.2, 0.1]);
  });

  it('an own material (the partner whose warmth moves) is its own, and the growth look warms it', () => {
    const sc = scene();
    const b = buildGardenBody(sc, { id: 'p', shape: 'quad', element: 'fire', stage: 1, ownMaterial: true });
    const old = b.bodyMat;
    bakeGardenBody(sc, b, { ownMaterial: true });
    expect(sc.materials.includes(old)).toBe(false);
    expect(b.meshes[0].material).toBe(b.bodyMat);
    animateBody(b, 'idle', 1, 0, 0, 0, { look: { ...NEUTRAL_LOOK, warmth: 0.3 } });
    expect(b.bodyMat.emissiveColor.r).toBeCloseTo(0.3, 5);
    b.dispose();
    expect(sc.materials.includes(b.bodyMat)).toBe(false);
  });

  it('refuses a trimmed body (its eyes live in the garden batch), and the mesh bounds hold the body as it moves', () => {
    const sc = scene();
    const t = buildGardenBody(sc, { id: 't', shape: 'quad', element: 'fire', stage: 0, trim: true });
    expect(() => bakeGardenBody(sc, t)).toThrow();
    const b = buildGardenBody(sc, { id: 'h', shape: 'strider', element: 'wind', stage: 2 });
    const baked = bakeGardenBody(sc, b);
    const box = baked.mesh.getBoundingInfo().boundingBox;
    for (const act of ['happy', 'train', 'sleep', 'wander'] as const) {
      for (let k = 0; k < 20; k++) {
        animateBody(b, act, k * 0.11, k * 0.05, 3, 0);
        baked.update();
        const p = baked.mesh.getVerticesData(VertexBuffer.PositionKind)!;
        for (let i = 0; i < p.length; i += 3) {
          expect(p[i]).toBeGreaterThanOrEqual(box.minimum.x); expect(p[i]).toBeLessThanOrEqual(box.maximum.x);
          expect(p[i + 1]).toBeGreaterThanOrEqual(box.minimum.y); expect(p[i + 1]).toBeLessThanOrEqual(box.maximum.y);
          expect(p[i + 2]).toBeGreaterThanOrEqual(box.minimum.z); expect(p[i + 2]).toBeLessThanOrEqual(box.maximum.z);
        }
      }
    }
  });
});
