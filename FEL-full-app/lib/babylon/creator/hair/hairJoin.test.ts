// The finished bodies' hanging hair (lane/builder-bar, 2026-12-25): it leaves the head without a step, and it is never lifted to grey.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NullEngine, PBRMaterial, Scene, SceneLoader, Vector3, VertexBuffer, type AbstractMesh, type Mesh, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../../anim/boneLookup';
import { gateContainerRig } from '../../anim/rigNormalize';
import { finishedRef } from '../../core/finishedRef';
import { ownMaterials } from '../../core/mirrorLook';
import { liftBlackMaterials } from '../../scene/LightRig';
import { pinnedWeights, stepSwing } from '../parts/swing';
import { clothFieldOf } from '../clothes/bodyField';
import { HELD_BACK } from './fineStyles';
import { headFieldOf } from './headField';
import { hairGeometry, hairMeshesOf, hairSwingRigOf, readHairFollow, syncHair } from './renderHair';

const LOOK = { beard: null, acc: [], colour: '#0B0B0B', colour2: null, tone: 'tips', accColour: '#C0A040', beardColour: '#0B0B0B', skin: '#8A5A3C' };
async function head(file: string) {
  const scene = new Scene(new NullEngine()); (scene.metadata ??= {}).felTier = 'desktop';
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public/models/players/${file}/${file}.glb`).toString('base64'), scene, undefined, '.glb'); gateContainerRig(c, file);
  const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[]; ownMaterials(root, meshes);
  return { scene, root, skeleton: inst.skeletons[0], body: finishedRef(root, meshes, scene)!.body };
}
/** Where a mesh's bones carry a place: `P` in its own space. */
function carried(m: Mesh, P: ArrayLike<number>, J: ArrayLike<number>, W: ArrayLike<number>, v: number): Vector3 {
  const T = m.skeleton!.getTransformMatrices(m), q = [0, 0, 0];
  for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) { const o = J[v * 4 + j] * 16; q[k] += W[v * 4 + j] * (P[v * 3] * T[o + k] + P[v * 3 + 1] * T[o + 4 + k] + P[v * 3 + 2] * T[o + 8 + k] + T[o + 12 + k]); }
  return Vector3.TransformCoordinates(new Vector3(q[0], q[1], q[2]), m.computeWorldMatrix(true));
}

describe('hair that hangs', () => {
  for (const file of ['hero-one', 'cast-one']) it(`${file}: with the head turned and nodded, every hanging strand is one piece that the head carries down to the neck`, async () => {
    const h = await head(file), H = headFieldOf(h.body)!, F = clothFieldOf(h.body)!;
    for (const style of ['Locs', 'Box Braids', 'Twists', 'Straight', 'Wavy', 'Long Layered', 'Mullet', 'Curly'].filter((x) => !HELD_BACK.has(x))) {   // (one held back is not the library's: it has no strands of one piece)
      const look = { ...LOOK, style } as never; syncHair({ root: h.root, skeleton: h.skeleton, meshes: [h.body] }, look, { fit: h.body, from: h.body });
      const [still, sway] = hairMeshesOf(h.root), rig = hairSwingRigOf(h.root)!, { geo } = hairGeometry(H, look, { tier: 'desktop', cover: 'none', sway: true, winding: F.winding, follow: readHairFollow(), fine: true }), s = H.local.scale, o = H.local.offset; expect(sway, style).toBeTruthy();
      // the sway mesh holds each chain's vertices in turn, each strand whole from its root
      const order: number[] = []; rig.chains.forEach((_, c) => { for (let v = 0; v < geo.verts; v++) if (geo.chain[v] === c) order.push(v); }); expect(order.length, style).toBe(sway.getTotalVertices());
      const local = Float32Array.from(geo.P, (x, i) => (x - o[i % 3]) / s), P = sway.getVerticesData(VertexBuffer.PositionKind)!, J = sway.getVerticesData(VertexBuffer.MatricesIndicesKind)!, W = sway.getVerticesData(VertexBuffer.MatricesWeightsKind)!, I = sway.getIndices()!, from = geo.chains[0].from!; expect(from, style).toBeTypeOf('number');
      const high = order.flatMap((v, i) => (geo.hf[v * 3 + 1] > from ? [i] : [])); expect(high.length, `${style}: the strands begin on the head`).toBeGreaterThan(order.length * 0.3);
      expect(Math.max(...order.map((v) => geo.hf[v * 3 + 1])), style).toBeGreaterThan(H.L.hairFront);
      const off = (Q: ArrayLike<number>, K: ArrayLike<number>): number => Math.max(...high.map((i) => Vector3.Distance(carried(sway, P, Q, K, i), carried(still, local, geo.J, geo.W, order[i]))));
      const lengths = (): number[] => { const X = order.map((_, i) => carried(sway, P, J, W, i)), out: number[] = []; for (let t = 0; t + 2 < I.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) out.push(Vector3.Distance(X[I[t + a]], X[I[t + b]])); return out; };
      const turned = new Map<TransformNode, unknown>(), settle = (): void => { h.root.computeWorldMatrix(true); for (const n of h.root.getDescendants(false)) (n as TransformNode).computeWorldMatrix?.(true); };
      settle(); for (let i = 0; i < 240; i++) stepSwing(rig, 1 / 60); h.skeleton.prepare(true); rig.skeleton.prepare(true); expect(off(J, W), `${style}, at rest`).toBeLessThan(0.0005); const was = lengths();
      for (const [b, yaw, nod] of [['Neck', 0.25, 0.15], ['Head', 0.45, 0.2]] as const) { const n = boneNode(h.skeleton, b)!; turned.set(n, n.rotationQuaternion!.clone()); n.rotate(Vector3.Up(), yaw, 1); n.computeWorldMatrix(true); n.rotate(Vector3.Right(), nod, 1); }
      settle(); for (let i = 0; i < 240; i++) stepSwing(rig, 1 / 60); h.skeleton.prepare(true); rig.skeleton.prepare(true);
      expect(off(J, W), `${style}: on the head it goes with the head`).toBeLessThan(0.0005);
      // and nowhere along a strand does it jump: no edge grows by more than half its length and 4 mm
      const now = lengths(); if (process.env.HAIR_WHY) { const bad = now.map((l, i) => [l - 1.5 * was[i], i] as const).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([d, i]) => { const t = Math.floor(i / 3) * 3, [a, b] = [[0, 1], [1, 2], [2, 0]][i % 3].map((k) => I[t + k]); return [d.toFixed(4), was[i].toFixed(4), now[i].toFixed(4), ...[a, b].map((v) => `y ${geo.hf[order[v] * 3 + 1].toFixed(3)} c${geo.chain[order[v]]} ${[0, 1, 2, 3].map((k) => `${J[v * 4 + k]}:${W[v * 4 + k].toFixed(2)}`).join(' ')}`)].join(' | '); }); console.log(`WHY ${file} ${style} from ${from.toFixed(3)} pins ${JSON.stringify(rig.pins.map((q) => q.bone.getIndex()))}\n${bad.join('\n')}`); }
      expect(Math.max(...now.map((l, i) => l - 1.5 * was[i])), `${style}: a jump`).toBeLessThan(0.004);
      // (the control: hung on its chain alone, the same turn pulls the strands off the head by a centimetre and more)
      if (style === 'Locs') { const J0 = new Float32Array(J.length), W0 = new Float32Array(W.length); order.forEach((v, i) => { J0[i * 4] = rig.chains[geo.chain[v]].bones[0].getIndex(); W0[i * 4] = 1; }); expect(off(J0, W0), 'the old way').toBeGreaterThan(0.01); }
      for (const [n, q] of turned) n.rotationQuaternion = q as never; settle();
    }
    h.scene.dispose();
  }, 120_000);

  it('the shade on its inside is worked out from what the colour block can see', async () => {   // (it is a function of its own: a local of main() there is no shader, and the hair is not drawn at all)
    const { FineHairPlugin } = await import('./fineShade'), h = await head('cast-one'), code = new FineHairPlugin(new PBRMaterial('t', h.scene)).getCustomCode('fragment')!.CUSTOM_FRAGMENT_UPDATE_ALBEDO; expect(code).toContain('felInside'); expect(code).not.toMatch(/viewDirectionW|\bnormalW\b/);
    // a combed sheet ends hair by hair, not on one line
    expect(code).toContain('if (felFull < stop) alpha = 0.0;'); expect(code.split('{').length).toBe(code.split('}').length); h.scene.dispose();
  }, 60_000);

  it('a style held back wears today’s hair whole on a finished body, and the others the library’s', async () => {
    expect([...HELD_BACK]).toEqual(['Curly']);
    for (const [style, name] of [['Curly', 'felHair'], ['Wavy', 'felHairFine']]) {
      const h = await head('cast-one'), r = syncHair({ root: h.root, skeleton: h.skeleton, meshes: [h.body] }, { ...LOOK, style } as never, { fit: h.body, from: h.body })!;
      expect(r.verts, style).toBeGreaterThan(100); for (const m of hairMeshesOf(h.root)) expect(m.material!.name, style).toBe(name); h.scene.dispose();
    }
  }, 60_000);

  it('a new colour reaches all of it, the hanging part too, when nothing else changes', async () => {   // (it kept the old one: blond locks under a black crown, seen in the 1v1 2026-12-27)
    const h = await head('cast-one'), put = (colour: string): void => { syncHair({ root: h.root, skeleton: h.skeleton, meshes: [h.body] }, { ...LOOK, style: 'Straight', colour } as never, { fit: h.body, from: h.body }); }, read = (): number[][] => hairMeshesOf(h.root).map((m) => Array.from(m.getVerticesData(VertexBuffer.ColorKind)!));
    put('#D9A85B'); const blond = read(), kept = hairMeshesOf(h.root); put('#0B0B0B'); const black = read(); expect(hairMeshesOf(h.root)).toEqual(kept); expect(black).toHaveLength(2);
    const red = (c: number[]): number => c.reduce((q, x, i) => (i % 4 === 0 ? q + x : q), 0) / (c.length / 4); black.forEach((c, i) => expect(red(c), i ? 'the hanging part' : 'the head').toBeLessThan(0.3 * red(blond[i])));
    put('#D9A85B'); expect(read()).toEqual(blond); h.scene.dispose();
  });
  it('its colour is its own: the rig that lifts black materials leaves it', async () => {
    const h = await head('cast-one');
    syncHair({ root: h.root, skeleton: h.skeleton, meshes: [h.body] }, { ...LOOK, style: 'Buzz' } as never, { fit: h.body, from: h.body }); liftBlackMaterials(h.scene);
    const e = (hairMeshesOf(h.root)[0].material as unknown as { emissiveColor: { r: number; g: number; b: number } }).emissiveColor; expect(Math.max(e.r, e.g, e.b)).toBeLessThan(0.002);
    h.scene.dispose();
  }, 60_000);

  it('a vertex keeps at most four bones, whole', () => {
    const w = pinnedWeights({ indices: [5, 6, 0, 0], weights: [0.7, 0.3, 0, 0] }, [0.2, 0.2, 0.1], 0, 3);
    expect(w.weights.reduce((a, b) => a + b)).toBeCloseTo(1, 6); expect(w.indices.slice(0, 4)).toContain(5);
    expect(pinnedWeights({ indices: [5, 6, 0, 0], weights: [0.7, 0.3, 0, 0] }, [1, 0, 0], 0, 3)).toEqual({ indices: [0, 0, 0, 0], weights: [1, 0, 0, 0] });
  });
});

describe('hair painted on the scalp', () => {
  it('is solid under the cut, soft at the hairline, bare on the face, and every loose or coily cut has it', async () => {
    const { angOf } = await import('./headField'), { scalpPicture } = await import('./scalpPaint'), { HeadKit } = await import('./headKit'), h = await head('hero-one'), H = headFieldOf(h.body)!, kit = new HeadKit(H);
    for (const style of ['Afro', 'Buzz', 'Swept', 'Ponytail', 'Bun', 'Bob', 'Afro Puffs', 'Locs', 'Straight', 'High-Top Fade', 'Waves', 'Cropped']) {
      const got = syncHair({ root: h.root, skeleton: h.skeleton, meshes: [h.body] }, { ...LOOK, style } as never, { fit: h.body, from: h.body })!; expect(got.skin, style).toBeTruthy();
      const at = (p: [number, number, number]): number => { const [a, b] = angOf(...p); return got.skin!(a, b, p); }, down = Array.from({ length: 60 }, (_, i) => { return at(kit.surf(0, ((80 - i * 2) * Math.PI) / 180) as [number, number, number]); });
      expect(Math.max(...down.slice(0, 8)), `${style} crown`).toBeGreaterThan(0.6); expect(down[59], `${style} chin`).toBe(0);
      expect(down.some((x) => x > 0.08 && x < 0.75), `${style}: a soft edge`).toBe(true);
    }
    // a flat card of skin: laid out where its uv says, grown past its edges, nothing elsewhere
    const pic = scalpPicture(() => 1, { P: [0, 0.1, 0, 0.1, 0.1, 0, 0, 0.1, 0.1], UV: [0.25, 0.25, 0.75, 0.25, 0.25, 0.75], I: [0, 1, 2] }, 32); expect(pic[10 * 32 + 10]).toBe(255); expect(pic[8 * 32 + 6]).toBe(255); expect(pic[2 * 32 + 2]).toBe(0);
    h.scene.dispose();
  }, 60_000);
});
