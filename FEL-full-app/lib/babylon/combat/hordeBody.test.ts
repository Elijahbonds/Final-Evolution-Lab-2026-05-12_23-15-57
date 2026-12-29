// lane/fight-b: the horde's one-mesh body (hordeBody.ts). The bake must stand exactly where its parts stood, in any pose, wear their
// colours, and give the parts back untouched.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@babylonjs/core/Misc/textureTools', () => ({ GetTextureDataAsync: vi.fn(async () => new Uint8Array(0)) }));

import { Bone, Color3, FreeCamera, Matrix, Mesh, MeshBuilder, NullEngine, PBRMaterial, Quaternion, Scene, Skeleton, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import { skinnedWorld } from '../core/bodyMask';
import { isBodyPart, joinBody, mountHordeBodies, paint, sampleMap, toLinear } from './hordeBody';

let scene: Scene | null = null;
afterEach(() => { scene?.dispose(); scene = null; });

/** A two-bone rig on transform nodes (as the loader builds one), a skin, a shirt on it, and an armband hung from the upper bone. */
function rig() {
  const s = scene = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 1, -5), s);
  const root = new TransformNode('root', s); root.position.set(3, 0, -2); root.rotation.y = 0.7; root.scaling.setAll(0.95);
  const hips = new TransformNode('Hips', s), arm = new TransformNode('Arm', s); hips.parent = root; hips.position.y = 1; arm.parent = hips; arm.position.y = 0.5;
  const sk = new Skeleton('sk', 'sk', s);
  const b0 = new Bone('Hips', sk, null, Matrix.Translation(0, 1, 0)); b0.linkTransformNode(hips);
  const b1 = new Bone('Arm', sk, b0, Matrix.Translation(0, 0.5, 0)); b1.linkTransformNode(arm);
  const skin = (name: string, size: number, hex: string): Mesh => {
    const m = MeshBuilder.CreateBox(name, { size }, s); m.bakeTransformIntoVertices(Matrix.Translation(0, 1.3, 0)); m.parent = root; m.skeleton = sk;
    const n = m.getTotalVertices(), mi = new Float32Array(n * 4), mw = new Float32Array(n * 4), P = m.getVerticesData(VertexBuffer.PositionKind)!;
    for (let v = 0; v < n; v++) { const up = P[v * 3 + 1] > 1.3 ? 0.75 : 0.25; mi[v * 4] = 0; mi[v * 4 + 1] = 1; mw[v * 4] = 1 - up; mw[v * 4 + 1] = up; }
    m.setVerticesData(VertexBuffer.MatricesIndicesKind, mi); m.setVerticesData(VertexBuffer.MatricesWeightsKind, mw);
    const mat = new PBRMaterial(`${name}_m`, s); mat.albedoColor = Color3.FromHexString(hex); m.material = mat;
    return m;
  };
  const body = skin('Body_c1', 1, '#804020'), top = skin('Kit_tops_tee_c1', 1.1, '#ff0000');
  const band = MeshBuilder.CreateBox('acc_1_wrist', { size: 0.2 }, s); band.parent = arm; band.position.set(0.3, 0.1, 0); band.material = new PBRMaterial('band_m', s);
  const pose = (): void => { hips.rotationQuaternion = Quaternion.RotationYawPitchRoll(0.4, 0.2, -0.3); arm.rotationQuaternion = Quaternion.RotationYawPitchRoll(-0.6, 0.9, 0.5); hips.position.x = 0.2;
    for (const n of [root, hips, arm]) n.computeWorldMatrix(true); sk.prepare(true); };
  return { s, root, sk, body, top, band, pose, char: { root, skeleton: sk, meshes: [body, top] } };
}

describe('the join', () => {
  it('stands every vertex where its part stood, in a pose it was not built in (skin, garment and hung accessory)', () => {
    const r = rig();
    const geo = joinBody([r.body, r.top, r.band], r.body, r.sk)!;
    expect(geo.ranges.map((x) => x.part.name)).toEqual(['Body_c1', 'Kit_tops_tee_c1', 'acc_1_wrist']);
    const baked = new Mesh('baked', r.s); baked.parent = r.root; baked.skeleton = r.sk; geo.data.applyToMesh(baked, true);
    r.pose();
    const got = skinnedWorld(baked)!;
    let worst = 0;
    for (const g of geo.ranges) {
      const P = g.part.skeleton ? skinnedWorld(g.part)!.P : (() => {
        const src = g.part.getVerticesData(VertexBuffer.PositionKind)!, W = g.part.computeWorldMatrix(true), out = new Float32Array(src.length);
        for (let v = 0; v < src.length / 3; v++) { const p = Vector3.TransformCoordinates(new Vector3(src[v * 3], src[v * 3 + 1], src[v * 3 + 2]), W); out.set([p.x, p.y, p.z], v * 3); }
        return out;
      })();
      g.src.forEach((v, k) => { for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(got.P[(g.at + k) * 3 + c] - P[v * 3 + c])); });
    }
    expect(worst).toBeLessThan(1e-4);
  });

  it('brings only the drawn triangles (the skin the kit hides stays hidden)', () => {
    const r = rig(); const all = joinBody([r.body], r.body, r.sk)!;
    r.body.setIndices(Array.from(r.body.getIndices()!).slice(0, 6));
    const cut = joinBody([r.body], r.body, r.sk)!;
    expect([all.data.indices!.length, cut.data.indices!.length, cut.ranges[0].src.length]).toEqual([36, 6, 4]);
  });
});

describe('the colours', () => {
  it('a part with no map wears its own colour; a map is read at the vertex, times that colour', () => {
    const r = rig(); const geo = joinBody([r.body, r.top], r.body, r.sk)!; const c = new Float32Array(geo.data.colors!.length);
    expect(paint(geo, c, { get: () => null })).toBe(true);
    const at = geo.ranges[1].at * 4;
    expect([c[at], c[at + 1], c[at + 2]]).toEqual([1, 0, 0]);
    expect(c[0]).toBeCloseTo(0x80 / 255, 5);
    (r.top.material as PBRMaterial).emissiveColor = new Color3(0.06, 0.02, 0);   // the light rig's 6% glow goes into the part's own colour, at half
    paint(geo, c, { get: () => null }); expect([c[at], c[at + 1], c[at + 2]].map((v) => +v.toFixed(3))).toEqual([1.03, 0.01, 0]);
    expect(paint(geo, c, { get: () => undefined })).toBe(false);   // a map still on its way: painted again when it lands
  });
  it('sampleMap reads linear colour, repeats, and is exact at a texel centre', () => {
    const px = [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 128, 128, 128, 255], out: [number, number, number] = [0, 0, 0];
    sampleMap(px, 2, 2, 0.25, 0.25, false, out); expect(out).toEqual([1, 0, 0]);
    sampleMap(px, 2, 2, 1.75, -0.75, false, out); expect(out).toEqual([0, 1, 0]);
    sampleMap(px, 2, 2, 0.75, 0.75, true, out); expect(out[0]).toBeCloseTo(toLinear(128 / 255), 6);
  });
});

describe('the mount', () => {
  it('hides the parts and draws one mesh; back to the parts and to the bake in one step; one material for every body', () => {
    const r = rig(); const before = [r.body.layerMask, r.top.layerMask, r.band.layerMask];
    const h = mountHordeBodies(r.s); h.add(r.char);
    const mesh = r.s.meshes.find((m) => m.name.startsWith('horde_body_'))!;
    const step = (): void => { r.s.onBeforeActiveMeshesEvaluationObservable.notifyObservers(r.s); };
    step();
    expect([r.body.layerMask, r.top.layerMask, r.band.layerMask]).toEqual([0, 0, 0]);
    expect(mesh.layerMask).not.toBe(0); expect(mesh.skeleton).toBe(r.sk); expect(isBodyPart(mesh)).toBe(false);
    h.force(true); step();
    expect([r.body.layerMask, r.top.layerMask, r.band.layerMask]).toEqual(before); expect(mesh.layerMask).toBe(0);
    h.force(false); step();
    expect([r.body.layerMask, mesh.layerMask === 0]).toEqual([0, false]);
    h.dispose(); expect(mesh.isDisposed()).toBe(true);
  });
  it('a change of clothes repaints; a garment refitted is joined again; the ink follows the skin part', () => {
    const r = rig(); const h = mountHordeBodies(r.s); h.add(r.char); const mesh = r.s.meshes.find((m) => m.name.startsWith('horde_body_')) as Mesh;
    const step = (): void => { r.s.onBeforeActiveMeshesEvaluationObservable.notifyObservers(r.s); };
    const blue = new PBRMaterial('blue', r.s); blue.albedoColor = new Color3(0, 0, 1); r.top.material = blue; h.dress(r.char);
    const c = Array.from(mesh.getVerticesData(VertexBuffer.ColorKind)!), worn = (x: number[]): number => { let k = 0; for (let i = 0; i < c.length; i += 4) if (c[i] === x[0] && c[i + 1] === x[1] && c[i + 2] === x[2]) k++; return k; };
    expect([worn([0, 0, 1]), worn([1, 0, 0])]).toEqual([r.top.getTotalVertices(), 0]);   // the shirt went from red to blue, nothing else moved
    const builds = h.stats().builds;
    r.top.setVerticesData(VertexBuffer.PositionKind, Float32Array.from(r.top.getVerticesData(VertexBuffer.PositionKind)!, (x) => x * 1.01)); step();
    expect(h.stats().builds).toBe(builds + 1); step(); expect(h.stats().builds).toBe(builds + 1);
    r.body.renderOutline = true; r.body.outlineWidth = 0.029; step();
    expect([mesh.renderOutline, mesh.outlineWidth]).toEqual([true, 0.029]);
  });
  it('every part switched off by its owner takes the bake with it; switched on again, the bake is back without a new join', () => {
    const r = rig(); const h = mountHordeBodies(r.s); h.add(r.char); const mesh = r.s.meshes.find((m) => m.name.startsWith('horde_body_')) as Mesh;
    const step = (): void => { r.s.onBeforeActiveMeshesEvaluationObservable.notifyObservers(r.s); };
    step(); const builds = h.stats().builds, all = [r.body, r.top, r.band];
    for (const p of all) p.setEnabled(false); step(); expect(mesh.isVisible).toBe(false);   // not drawn, and no body to the counter (core/skinnedBodies)
    for (const p of all) p.setEnabled(true); step(); expect([mesh.isVisible, mesh.layerMask === 0, h.stats().builds]).toEqual([true, false, builds]);
  });
  it('is wired phone-only, and no fight number moved', () => {
    const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8'); const mode = src('modes/KarateEndlessMode.ts');
    expect(mode).toContain('bodies = hordeBakedBody(ctx.scene) ? mountHordeBodies(ctx.scene');
    expect(src('combat/fightPhone.ts')).toContain('return onPhone(scene) && hordeBakedBodyOn();');
    expect(src('core/HundredPacing.ts')).toMatch(/HORDE_LIVE_CAP_MOBILE = 10\b/);
  });
});
