// art phase 1 (lane/art-p1, owner 2026-12-04: players in-engine, console grade). The pure maths and the switches' off values; the
// pictures and the phone rows are the probes' (docs/FEEL-PANEL.md "art-p1").
import { describe, expect, it, vi } from 'vitest';
import { Bone, Matrix, MeshBuilder, NullEngine, PBRMaterial, Scene, ShaderLanguage, ShaderStore, Skeleton, TargetCamera, Vector3, VertexBuffer } from '@babylonjs/core';
import '@babylonjs/core/Shaders/outline.vertex';
import { SKIN_SCATTER, EYE_LIFE, HAIR_FLOW, HERO_BROWS, RIVAL_FIT, isOn } from './artPlayers';
import { INK_HEAD_OFF, autoInk, headOffWidth, headShare, installInkHeadMask, inkWidthAt, patchOutlineSource } from '../visual/AnimeInk';
import { EYE_UV_PER_SIN, EYE_MAX_YAW, EYE_MAX_PITCH, LID_SHADE, gazeAngles, gazeShift, isLeftIsland, lidShade, wetEyeMaterial, eyeballsOf, EYE_DEEP, eyeDeepOn, IRIS_R } from '../creator/eyes/eyeLife';
import { EYE_CENTRES } from '../creator/eyes/eyeTexture';
import { codeHairFlow, cardHairFlow, flowBytes, applyHairFlow, HAIR_ANISO, HAIR_CARD_ANISO } from '../creator/hair/hairFlow';
import { browAlpha, browShapeAt, lashAlpha, wearsBrows, baseSkinOf, attachBrows } from './heroBrows';
import { BROW_BODY_VERTS, BROW_VERTS, BROW_TRIS, BROW_SHAPE, LID_MARGINS } from './heroBrowsData';
import { scatterWanted, ensureSkinScatter, SKIN_SCATTER_MM } from './skinScatter';
import { applySkinShading } from './skinShading';
import { headEllipse, headRing, BAND_EASE, BAND_BELOW_CROWN } from './accessoryFit';

describe('art phase 1: the switches', () => {
  it('ship ON (owner direction 2026-12-04) but the scatter (it cost the desktop its MSAA on the rig: flagged), and 0 is off', () => {
    expect([SKIN_SCATTER, EYE_LIFE, HAIR_FLOW, HERO_BROWS, RIVAL_FIT, INK_HEAD_OFF]).toEqual([0, 1, 1, 1, 1, 1]);
    expect(isOn(0)).toBe(false); expect(isOn(1)).toBe(true);
  });
});

describe('the ink off the head (art.inkHeadOff)', () => {
  it("patches Babylon's real outline vertex shader, once, and leaves the positive-width path as it was", () => {
    installInkHeadMask();
    const src = ShaderStore.ShadersStore.outlineVertexShader;
    expect(src).toContain('felInkOff');
    expect(src).toContain('vec3 offsetPosition=positionUpdated+(normalUpdated*felInkOff);');
    expect(patchOutlineSource(src)).toBe(src);                       // idempotent
    expect(patchOutlineSource('no such line')).toBe('no such line');  // an upgraded Babylon: untouched
    // re-registering (Babylon imports it on first use) patches again
    ShaderStore.ShadersStore.outlineVertexShader = 'x;vec3 offsetPosition=positionUpdated+(normalUpdated*offset);y';
    expect(ShaderStore.ShadersStore.outlineVertexShader).toContain('felInkOff');
  });
  it('carries the Head bone in the width: the shader decodes index = floor(−w), width = fract(−w)', () => {
    for (const [w, i] of [[0.0135, 17], [0.002, 5], [0.015, 0]] as const) {
      const enc = -headOffWidth(w, i);
      expect(Math.floor(enc)).toBe(i);
      expect(Math.fround(enc) - Math.floor(enc)).toBeCloseTo(w, 5);   // float32, as the uniform is
    }
    expect(headOffWidth(0.01, 3)).toBeLessThan(0);
  });
  const skinned = (s: Scene, name: string, headVerts: (y: number) => boolean) => {
    const m = MeshBuilder.CreateSphere(name, { diameter: 1, segments: 4 }, s);
    const sk = new Skeleton(`${name}_sk`, `${name}_sk`, s);
    const hips = new Bone('Hips', sk, null, Matrix.Identity());
    new Bone('Head', sk, hips, Matrix.Identity());
    m.skeleton = sk;
    const P = m.getVerticesData(VertexBuffer.PositionKind)!, n = P.length / 3;
    const mi = new Float32Array(n * 4), mw = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) { mi[v * 4] = headVerts(P[v * 3 + 1]) ? 1 : 0; mw[v * 4] = 1; }
    m.setVerticesData(VertexBuffer.MatricesIndicesKind, mi, false, 4);
    m.setVerticesData(VertexBuffer.MatricesWeightsKind, mw, false, 4);
    return m;
  };
  const tick = async (s: Scene, n = 2) => { await new Promise((r) => setTimeout(r, 5)); for (let i = 0; i < n; i++) s.onBeforeRenderObservable.notifyObservers(s); };
  it('reads which parts ride the head', () => {
    const s = new Scene(new NullEngine());
    expect(headShare(skinned(s, 'body', (y) => y > 0.2)).share).toBe('some');
    expect(headShare(skinned(s, 'eyes', () => true)).share).toBe('all');
    expect(headShare(skinned(s, 'shoe', () => false)).share).toBe('none');
    expect(headShare(skinned(s, 'body2', (y) => y > 0.2)).index).toBe(1);
  });
  it('a sports body: the hull leaves the head (a negative, head-carrying width) and a head-only part draws none', async () => {
    const s = new Scene(new NullEngine());
    const cam = new TargetCamera('cam', new Vector3(0, 0, -3), s); s.activeCamera = cam; cam.computeWorldMatrix(true);
    const un = autoInk(s, 'distance');
    const body = skinned(s, 'hero_body', (y) => y > 0.2), eyes = skinned(s, 'hero_eyes', () => true);
    await tick(s, 2);
    expect(body.renderOutline).toBe(true);
    expect(body.outlineWidth).toBeCloseTo(headOffWidth(inkWidthAt('distance', 3), 1), 4);
    expect(eyes.renderOutline).toBe(false);
    un();
  });
  it('the party modes keep the full anime line round the head', async () => {
    const s = new Scene(new NullEngine());
    autoInk(s, 'anime');
    const body = skinned(s, 'hero_body', (y) => y > 0.2), eyes = skinned(s, 'hero_eyes', () => true);
    await tick(s, 2);
    expect(body.outlineWidth).toBeGreaterThan(0);
    expect(eyes.renderOutline).toBe(true);
  });
});

describe('eye life (art.eyeLife)', () => {
  it('tells the islands apart: the left eye is the one whose disc sits above the UV diagonal', () => {
    expect(isLeftIsland(EYE_CENTRES[0][0], EYE_CENTRES[0][1])).toBe(true);
    expect(isLeftIsland(EYE_CENTRES[1][0], EYE_CENTRES[1][1])).toBe(false);
  });
  it('turns toward the target, clamped to an eye\'s range', () => {
    expect(gazeAngles(0, 0, 1)).toEqual({ yaw: 0, pitch: 0 });
    expect(gazeAngles(1, 0, 1).yaw).toBeCloseTo(Math.min(EYE_MAX_YAW, Math.PI / 4), 6);
    expect(gazeAngles(10, 0, 1).yaw).toBe(EYE_MAX_YAW);
    expect(gazeAngles(0, -10, 1).pitch).toBe(-EYE_MAX_PITCH);
    expect(gazeAngles(1, 0, -1).yaw).toBe(EYE_MAX_YAW);   // behind: held at the edge, never past it
  });
  it('the UV shift: a sideways look moves u, an upward look moves v, by the disc radius × sin', () => {
    const s = gazeShift(0.3, -0.2);
    expect(s.u).toBeCloseTo(EYE_UV_PER_SIN * Math.sin(0.3), 9);
    expect(s.v).toBeCloseTo(EYE_UV_PER_SIN * Math.sin(-0.2), 9);
    expect(gazeShift(0, 0)).toEqual({ u: 0, v: 0 });
  });
  it('shades the upper lid, opens the middle', () => {
    const [cu, cv] = EYE_CENTRES[0];
    expect(lidShade(cu, cv)).toBeCloseTo(1, 1);                                  // the iris centre is open
    expect(lidShade(cu, cv - 0.25)).toBeCloseTo(1 - LID_SHADE, 1);              // near the top of the disc (v runs down)
    expect(lidShade(cu, cv - 0.25)).toBeLessThan(lidShade(cu, cv + 0.25));      // the upper lid darker than the lower
  });
  it('wets an eye material and attaches its plugin on GLSL and WGSL materials alike', () => {
    for (const gpu of [false, true]) {
      const e = new NullEngine(); if (gpu) (e as unknown as { _isWebGPU: boolean })._isWebGPU = true;
      const s = new Scene(e);
      const m = new PBRMaterial('eyes', s);
      expect(m.shaderLanguage).toBe(gpu ? ShaderLanguage.WGSL : ShaderLanguage.GLSL);
      expect(wetEyeMaterial(m)).toBe(true);
      expect(wetEyeMaterial(m)).toBe(true);   // idempotent
      expect(m.pluginManager?.getPlugin('FELEyeLife')).toBeTruthy();
      expect(m.clearCoat.isEnabled).toBe(true); expect(m.clearCoat.intensity).toBe(1); expect(m.roughness).toBeLessThan(0.5);
      s.dispose(); e.dispose();
    }
  });
  it('a clone of a wet eye material is born wet (the identity pipe clones the eyes per body)', () => {
    const s = new Scene(new NullEngine());
    const m = new PBRMaterial('eyes', s); wetEyeMaterial(m);
    const c = m.clone('eyes_fel_eyes');
    expect(c.pluginManager?.getPlugin('FELEyeLife')).toBeTruthy();
  });
  it('art.eyeDeep: ships off; on, only a finished body’s eyes (its file says felEye) take the cornea, and so does their clone', () => {
    expect(EYE_DEEP).toBe(0); expect(EYE_CENTRES[0][0] - IRIS_R).toBeGreaterThan(0.1);
    const s = new Scene(new NullEngine()), ask = (mat: PBRMaterial): boolean => { const d: Record<string, unknown> = {}; (mat.pluginManager!.getPlugin('FELEyeLife') as unknown as { prepareDefines(d: Record<string, unknown>): void }).prepareDefines(d); expect(d.FEL_EYELIFE).toBe(true); return d.FEL_EYEDEEP === true; };
    const eye = (finished: boolean): PBRMaterial => { const m = new PBRMaterial('eyes', s); if (finished) m.metadata = { gltf: { extras: { felEye: { coat: 0.14, glint: 0.7 } } } }; wetEyeMaterial(m); return m; };
    expect([ask(eye(true)), ask(eye(false))]).toEqual([false, false]);
    vi.stubGlobal('window', { location: { search: '?art.eyeDeep=1' } }); try { const m = eye(true); expect(eyeDeepOn()).toBe(true); expect([ask(m), ask(eye(false)), ask(m.clone('eyes_fel_eyes'))]).toEqual([true, false, true]); } finally { vi.unstubAllGlobals(); }
  });
  it('leaves the brows a forge rival carries under the eye name alone', () => {
    const s = new Scene(new NullEngine());
    const eye = MeshBuilder.CreateSphere('eyes', {}, s); eye.material = new PBRMaterial('eyes', s);
    const brow = MeshBuilder.CreatePlane('eyes', {}, s); const bm = new PBRMaterial('eyes', s);
    bm.albedoTexture = { name: 'eyebrow003' } as never; brow.material = bm;
    expect(eyeballsOf([eye, brow])).toEqual([eye]);
  });
});

describe('hair flow (art.hairFlow)', () => {
  it('encodes a direction as Babylon reads it (RG = dir × 0.5 + 0.5, B = strength)', () => {
    expect(flowBytes({ turn: 0, strength: 1 })).toEqual([255, 128, 255]);
    expect(flowBytes({ turn: Math.PI / 2, strength: 0 })).toEqual([128, 255, 0]);
  });
  it('the code hair\'s bands: streaks strong and near across, the plait on its diagonals, coils weak', () => {
    const streak = codeHairFlow(0.1, 0.3), plait = codeHairFlow(0.3, 0.3), coil = codeHairFlow(0.6, 0.3);
    expect(Math.abs(streak.turn)).toBeLessThan(0.7);
    expect(Math.abs(plait.turn)).toBeGreaterThan(0.9);
    expect(coil.strength).toBeLessThan(streak.strength);
    for (let i = 0; i < 50; i++) { const t = cardHairFlow(i / 50, (i * 7 % 50) / 50); expect(t.strength).toBeGreaterThanOrEqual(0); expect(t.strength).toBeLessThanOrEqual(1); }
  });
  it('desktop: anisotropy with the flow map on the hair materials only; a phone: nothing', () => {
    const s = new Scene(new NullEngine());
    const card = MeshBuilder.CreatePlane('h', {}, s); card.material = new PBRMaterial('hair.buzz', s);
    const code = MeshBuilder.CreatePlane('c', {}, s); const cm = new PBRMaterial('felHair', s); cm.metadata = { felHair: true }; code.material = cm;
    const skin = MeshBuilder.CreatePlane('b', {}, s); skin.material = new PBRMaterial('skin', s);
    expect(applyHairFlow([card, code, skin], s, 'mobile')).toBe(0);
    expect((card.material as PBRMaterial).anisotropy.isEnabled).toBe(false);
    expect(applyHairFlow([card, code, skin], s, 'desktop')).toBe(2);
    expect((card.material as PBRMaterial).anisotropy.intensity).toBe(HAIR_CARD_ANISO);
    expect(cm.anisotropy.intensity).toBe(HAIR_ANISO); expect(cm.anisotropy.texture).toBeTruthy();
    expect((skin.material as PBRMaterial).anisotropy.isEnabled).toBe(false);
  });
});

describe('brows and lashes (art.heroBrows)', () => {
  it('the measured data is whole: every brow vertex on the base mesh, the triangles in range, two lids', () => {
    expect(BROW_BODY_VERTS).toBe(14517);
    for (const v of BROW_VERTS) {
      expect(v).toHaveLength(8);
      for (const i of v.slice(0, 3)) { expect(i).toBeGreaterThanOrEqual(0); expect(i).toBeLessThan(BROW_BODY_VERTS); }
      expect(v[3] + v[4]).toBeLessThanOrEqual(1.00001);
    }
    expect(BROW_TRIS.length % 3).toBe(0);
    expect(Math.max(...BROW_TRIS)).toBeLessThan(BROW_VERTS.length);
    expect(LID_MARGINS).toHaveLength(2);
    for (const l of LID_MARGINS) expect(l.loop.length).toBeGreaterThanOrEqual(8);
    expect(BROW_SHAPE).toHaveLength(2);
  });
  it('the brow map: dense inside the measured shape, empty well away from it; the lashes taper to the tip', () => {
    const col = BROW_SHAPE[0].find((c) => c[3] > 0.6)!;
    const s = browShapeAt(0, col[0]);
    expect(s.dens).toBeGreaterThan(0.5);
    let inside = 0; for (let k = 0; k < 20; k++) inside = Math.max(inside, browAlpha(col[0] + k * 0.0007, s.vc));
    expect(inside).toBeGreaterThan(0.5);
    expect(browAlpha(col[0], s.vc + s.half * 3)).toBe(0);
    let root = 0, tip = 0; for (let k = 0; k < 200; k++) { root += lashAlpha(k / 200, 0.05); tip += lashAlpha(k / 200, 0.97); }
    expect(root).toBeGreaterThan(tip * 2);
  });
  it('builds nothing on a body that is not the base mesh, or one that already wears brows', () => {
    const s = new Scene(new NullEngine());
    const body = MeshBuilder.CreateBox('Body', {}, s); body.material = new PBRMaterial('skin', s);
    body.skeleton = new Skeleton('sk', 'sk', s);
    expect(baseSkinOf([body])).toBeNull();
    expect(attachBrows(s, [body], body.skeleton)).toBeNull();
    const brow = MeshBuilder.CreatePlane('eyes', {}, s); const bm = new PBRMaterial('eyes', s); bm.albedoTexture = { name: 'eyebrow003' } as never; brow.material = bm;
    expect(wearsBrows([body, brow])).toBe(true);
  });
});

describe('skin scatter (art.skinScatter)', () => {
  it('desktop and TV only', () => {
    expect(scatterWanted('desktop', 1)).toBe(true); expect(scatterWanted('high', 1)).toBe(true);
    expect(scatterWanted('mobile', 1)).toBe(false); expect(scatterWanted('desktop', 0)).toBe(false);
    expect(SKIN_SCATTER_MM.r).toBeGreaterThan(SKIN_SCATTER_MM.g); expect(SKIN_SCATTER_MM.g).toBeGreaterThan(SKIN_SCATTER_MM.b);
  });
  it('a headless engine keeps the translucency (no pre-pass), and never throws', () => {
    const s = new Scene(new NullEngine());
    expect(ensureSkinScatter(s)).toBe(-1);
    const m = MeshBuilder.CreateBox('b', {}, s); m.material = new PBRMaterial('skin', s);
    expect(applySkinShading([m], s, 'desktop').skin).toBe(1);
    const mat = m.material as PBRMaterial;
    expect(mat.subSurface.isTranslucencyEnabled).toBe(true);
    expect(mat.subSurface.isScatteringEnabled).toBe(false);
  });
});

describe('the headband on an oval head (art.rivalFit)', () => {
  // a head: an oval 15 cm across and 20 cm front to back, its crown at 1.8 m, its axes turned 30° in the world
  const head = (turn: number) => {
    const P: number[] = [], ca = Math.cos(turn), sa = Math.sin(turn);
    for (let y = 1.58; y <= 1.8; y += 0.004) {
      const k = y < 1.76 ? 1 : Math.sqrt(Math.max(0, 1 - ((y - 1.76) / 0.04) ** 2));   // upright sides, a rounded crown
      for (let t = 0; t < 64; t++) {
        const a = (t / 64) * Math.PI * 2, x = 0.075 * k * Math.cos(a), z = 0.1 * k * Math.sin(a);
        P.push(0.3 + x * ca + z * sa, y, -0.2 - x * sa + z * ca);
      }
    }
    return { P, right: { x: ca, z: -sa }, fwd: { x: sa, z: ca } };
  };
  it('fits the oval in the body\'s own frame, where the circle stood off the temples', () => {
    const { P, right, fwd } = head(Math.PI / 6);
    const e = headEllipse(P, right, fwd)!;
    const k = 1; expect(1.8 - BAND_BELOW_CROWN).toBeLessThan(1.76);
    expect(e.rx).toBeGreaterThan(0.075 * k); expect(e.rx).toBeLessThan(0.075 * k + BAND_EASE + 0.004);
    expect(e.rz).toBeGreaterThan(0.1 * k); expect(e.rz).toBeLessThan(0.1 * k + BAND_EASE + 0.004);
    expect(Math.hypot(e.c.x - 0.3, e.c.z + 0.2)).toBeLessThan(0.006);
    const ring = headRing(P)!;
    expect(ring.r - 0.075).toBeGreaterThan(0.015);   // the circle: off the temples
  });
});
