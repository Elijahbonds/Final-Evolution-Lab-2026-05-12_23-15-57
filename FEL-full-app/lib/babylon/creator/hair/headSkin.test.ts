// THE HAIR FOLLOWS THE HEAD (lane/hair-fit, 2026-12-24; `art.hairFollow`), on the REAL kit bodies.
//
// The bug: build.bindAt's height band ran upside down on both kit bodies (their neck top less 3 cm is above the chin), so every code-built
// hairstyle and beard was bound to the Neck and none of it to the Head. Clean at rest; the skull came out of the hair as soon as the head
// moved against the neck. CONTROL: the same reading at 0 must still show it, so these pins are known to see the bug they guard.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ArcRotateCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, AssetContainer, Mesh, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { HAIR_STYLES } from '../../../closet/wearable-catalog';
import { BEARD_STYLES } from '../../../creator/look/doc';
import { resolveHair } from '../../../creator/look/hair';
import { resetAllFeelOverrides, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { bodyMeshOf } from '../shape/renderShape';
import { clothFieldOf } from '../clothes/bodyField';
import { headFieldOf, type HeadField } from './headField';
import { bindAt, buildHair, hairGeometryKey } from './build';
import { FOLLOW_NEAR, skinUnder } from './headSkin';
import { hairMeshOf, syncHair } from './renderHair';
import { K } from './geo';
import { findBone } from '@/lib/babylon/anim/boneLookup';

const FILES = { male: 'fel-kit-male', female: 'fel-kit-female', phone: 'fel-kit-male.mobile', lod1: 'fel-kit-male.lod1' } as const;
type Kit = keyof typeof FILES;
const kits = {} as Record<Kit, AssetContainer>;
let scene: Scene;
beforeAll(async () => {
  scene = new Scene(new NullEngine());
  scene.activeCamera = new ArcRotateCamera('c', -Math.PI / 2, 1.2, 3.2, new Vector3(0, 1, 0), scene);
  scene.metadata = { felTier: 'desktop' };
  for (const k of Object.keys(FILES) as Kit[]) kits[k] = await SceneLoader.LoadAssetContainerAsync('', `data:model/gltf-binary;base64,${readFileSync(`public/models/candidates/${FILES[k]}.glb`).toString('base64')}`, scene, undefined, '.glb');
}, 180_000);
afterAll(() => resetAllFeelOverrides());

let n = 0;
function spawn(kit: Kit) {
  const inst = kits[kit].instantiateModelsToScene((x) => `${x}_f${++n}`, false, { doNotInstantiate: true });
  for (const g of inst.animationGroups) g.stop();
  const root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes();
  return { root, meshes, skeleton: inst.skeletons[0], body: bodyMeshOf(meshes)! as Mesh };
}
/** The share of the hair's vertices above the ears that the Head carries less than 99 % of. */
function offHead(H: HeadField, style: string, follow: boolean, winding: 1 | -1): number {
  const g = buildHair(H, { style, beard: null, acc: [] }, { tier: 'desktop', winding, follow });
  let all = 0, off = 0;
  for (let v = 0; v < g.verts; v++) if (g.hf[v * 3 + 1] > H.L.ear.top) { all++; if (g.J[v * 4] !== H.joints.head || g.W[v * 4] < 0.99) off++; }
  return off / Math.max(1, all);
}

describe('art.hairFollow: what the hair is bound to', () => {
  for (const kit of ['male', 'female', 'phone'] as const) it(`${kit}: every style's crown is the Head's, near the skin each vertex is bound as the skin is, a beard is the jaw's`, () => {
    const s = spawn(kit), H = headFieldOf(s.body)!, w = clothFieldOf(s.body)!.winding, S = H.skin!()!;
    expect(S).toBeTruthy();
    for (const style of HAIR_STYLES) {
      if (style === 'Bald') continue;
      expect(offHead(H, style, true, w), `${style}: crown off the Head`).toBe(0);
      const g = buildHair(H, { style, beard: null, acc: [] }, { tier: 'mobile', winding: w, follow: true });
      let bad = 0;
      for (let v = 0; v < g.verts; v++) {
        const sum = g.W[v * 4] + g.W[v * 4 + 1] + g.W[v * 4 + 2]; if (!(Math.abs(sum - 1) < 1e-4)) bad++;
        const u = skinUnder(S, g.hf[v * 3], g.hf[v * 3 + 1], g.hf[v * 3 + 2]);
        if (u && u.d < FOLLOW_NEAR) for (let k = 0; k < 3; k++) if (Math.abs(u.w[k] - g.W[v * 4 + k]) > 1e-3) bad++;
      }
      expect(bad, `${style}: vertices not bound like the skin under them`).toBe(0);
      // a hanging piece rides the joint its root is bound to
      for (const ch of g.chains) expect(['Head', 'Neck']).toContain(ch.attach);
    }
    for (const beard of BEARD_STYLES) {
      const g = buildHair(H, { style: 'Bald', beard, acc: [] }, { tier: 'desktop', winding: w, follow: true });
      let bad = 0, free = 0;
      for (let v = 0; v < g.verts; v++) {
        if (g.kind[v] !== K.beard) continue; const u = skinUnder(S, g.hf[v * 3], g.hf[v * 3 + 1], g.hf[v * 3 + 2]);
        if (!u) { free++; if (g.W[v * 4] !== 1) bad++; } else if (u.d < FOLLOW_NEAR && Math.abs(u.w[0] - g.W[v * 4]) > 1e-3) bad++;
      }
      expect(bad, `${beard}: off the skin or the jaw`).toBe(0); if (beard === 'long') expect(free).toBeGreaterThan(0);
    }
    s.root.dispose();
  }, 180_000);

  it('CONTROL: at 0 the whole crown rides the Neck on both kits (the bug), and LOD1 of the male kit did not', () => {
    for (const [kit, off] of [['male', 1], ['female', 1], ['phone', 1], ['lod1', 0]] as const) {
      const s = spawn(kit), H = headFieldOf(s.body)!;
      expect(offHead(H, 'Fade', false, clothFieldOf(s.body)!.winding), kit).toBe(off);
      s.root.dispose();
    }
  }, 120_000);

  it('the height band is the right way up on every body, and 0 keeps the old key and the old shares', () => {
    for (const kit of Object.keys(FILES) as Kit[]) {
      const s = spawn(kit), H = headFieldOf(s.body)!;
      expect(bindAt(H, H.L.top, true)[0], kit).toBe(1);
      expect(bindAt(H, H.L.neckBase - 0.1, true)[2], kit).toBeCloseTo(1, 5);
      let last = 2; for (let y = H.L.top; y > H.L.neckBase - 0.1; y -= 0.002) { const h = bindAt(H, y, true)[0]; expect(h).toBeLessThanOrEqual(last + 1e-9); last = h; }
      s.root.dispose();
    }
    const h = { style: 'Fade', beard: null, acc: [] };
    expect(hairGeometryKey(h, { tier: 'mobile' })).toBe('Fade|-||mobile|none|1');
    expect(hairGeometryKey(h, { tier: 'mobile', follow: true })).not.toBe(hairGeometryKey(h, { tier: 'mobile' }));
  });
});

describe('art.hairFollow: on the body, through syncHair', () => {
  /** How far (mm) the crown slides against the scalp when the head looks 0.6 rad up. */
  const slide = (kit: Kit, follow: number): number => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.hairFollow', follow);
    const s = spawn(kit), face = { hairStyle: 'Fade', hairColor: '#2B1B0E', skinTone: '#C68642' };
    expect(syncHair(s as never, resolveHair(face, null), { cover: 'none' })).toBeTruthy();
    const hair = hairMeshOf(s.root)!, bone = findBone(s.skeleton, 'Head')!.getTransformNode()!;
    const at = (m: AbstractMesh): Float32Array => { for (const x of s.root.getChildTransformNodes(false)) x.computeWorldMatrix(true); m.skeleton!.prepare(true); return Float32Array.from((m as Mesh).getPositionData(true, true)!); };
    const world = (m: AbstractMesh, p: Float32Array, v: number): Vector3 => Vector3.TransformCoordinates(new Vector3(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]), m.computeWorldMatrix(true));
    // the crown's highest hair, and the scalp vertex nearest it
    const h0 = at(hair), b0 = at(s.body); let hv = 0, bv = 0, best = Infinity; for (let v = 1; v < h0.length / 3; v++) if (world(hair, h0, v).y > world(hair, h0, hv).y) hv = v;
    const top = world(hair, h0, hv); for (let v = 0; v < b0.length / 3; v++) { const d = Vector3.Distance(world(s.body, b0, v), top); if (d < best) { best = d; bv = v; } }
    bone.rotationQuaternion = (bone.rotationQuaternion ?? Quaternion.FromEulerVector(bone.rotation)).multiply(Quaternion.RotationYawPitchRoll(0, -0.6, 0));
    const h1 = at(hair), b1 = at(s.body), d = Math.abs(Vector3.Distance(world(hair, h1, hv), world(s.body, b1, bv)) - best) * 1000;
    s.root.dispose(); return d;
  };
  it('the crown stays on the scalp when the head looks up (1), and slides off it at 0', () => {
    for (const kit of ['male', 'female'] as const) { expect(slide(kit, 1), kit).toBeLessThan(0.5); expect(slide(kit, 0), `${kit} CONTROL`).toBeGreaterThan(30); }
  }, 120_000);
});
