// lane/fel-quality-phase2-height-silhouette: coach at 1.91 m, builder height in metres, athletic builder proportions, lighter LOD hair.
import { readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NullEngine, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AssetContainer, Mesh, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { faceFarLodUrl, faceLodSetOf, faceMorphLoadUrl } from '@/lib/babylon/core/faceMorphSwitch';
import { COSMETIC_CLAMP, clampCosmetic, playScales } from '@/lib/babylon/core/playFrame';
import { applyProportions } from '@/lib/babylon/core/playerIdentity';
import type { SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import {
  BUILDER_STANDING_M, COACH_STANDING_M, HEIGHT_SILHOUETTE, SILHOUETTE_HEIGHT_M, SILHOUETTE_HEIGHT_SCALE,
  chosenBuilderHeightM, heightScaleForMetres, kitOfSilhouetteCopy, silhouetteCopyOf, silhouetteLoadUrl,
} from '@/lib/babylon/core/heightSilhouetteSwitch';
import { measuredStandingHeight, stampSilhouette } from '@/lib/babylon/core/heightSilhouette';
import { garmentSetsFor } from '@/lib/babylon/core/kitGarmentSet';

const on = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('ui.heightSilhouette', 1); };
afterEach(() => resetFeelForTests());

const glb = (f: string) => `data:model/gltf-binary;base64,${readFileSync(f).toString('base64')}`;
let n = 0;
async function load(file: string, meta: Record<string, unknown> = {}): Promise<SpawnedCharacter> {
  const scene = new Scene(new NullEngine());
  scene.metadata = { ...meta };
  const c: AssetContainer = await SceneLoader.LoadAssetContainerAsync('', glb(file), scene, undefined, '.glb');
  const inst = c.instantiateModelsToScene((x) => `${x}_c${++n}`, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0] as TransformNode;
  return { id: `s${n}`, root, meshes: root.getChildMeshes(), skeleton: inst.skeletons[0] } as unknown as SpawnedCharacter;
}
const C = 'public/models/candidates/';

describe('height silhouette', () => {
  it('adds one new switch that is off by default and leaves the existing switches off', () => {
    expect(HEIGHT_SILHOUETTE).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.heightSilhouette')?.def).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.closetFaceMorphs')?.def).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.closetBuilderTabs')?.def).toBe(0);
    expect([...COSMETIC_CLAMP.height]).toEqual([0.96, 1.04]);
    expect(clampCosmetic(1.2, 'height')).toBe(1.04);
    expect(silhouetteLoadUrl('/models/candidates/fel-kit-male.glb')).toBe('/models/candidates/fel-kit-male.glb');
  });

  it('loads silhouette copies of the builder bodies only while the switch is on', () => {
    on();
    for (const u of ['/models/candidates/fel-kit-male.glb', '/models/candidates/fel-kit-female.mobile.glb', '/models/candidates/fel-kit-male.face.glb', '/models/candidates/fel-kit-female.lod2.face.glb']) {
      const sil = silhouetteCopyOf(u)!;
      expect(sil).toBe(u.replace(/\.glb$/, '.silhouette.glb'));
      expect(kitOfSilhouetteCopy(sil)).toBe(u);
      expect(faceMorphLoadUrl(u, false)).toBe(sil);
      expect(statSync(`public${sil}`).size).toBeGreaterThan(0);
    }
    expect(faceMorphLoadUrl('/models/coach/fel-elijah-coach.prep2.glb')).toBe('/models/coach/fel-elijah-coach.prep2.glb');
    const sil = '/models/candidates/fel-kit-male.silhouette.glb';
    expect(faceLodSetOf(sil)).toBe('/models/candidates/fel-kit-male.glb');
    expect(faceFarLodUrl(sil)).toBe('/models/candidates/fel-kit-male.lod3.silhouette.glb');
    expect(faceFarLodUrl('/models/candidates/fel-kit-female.face.silhouette.glb')).toBe('/models/candidates/fel-kit-female.lod3.face.silhouette.glb');
    expect(garmentSetsFor(sil, { shorts: true, jerseys: true })).toEqual([
      '/models/kits/sets/fel-kit-male.shorts1p.silhouette.glb',
      '/models/kits/sets/fel-kit-male.jerseys.silhouette.glb',
    ]);
    expect(garmentSetsFor('/models/candidates/fel-kit-male.glb', { shorts: true, jerseys: false })).toEqual(['/models/kits/sets/fel-kit-male.shorts1p.glb']);
  });

  it('widens the Height range only while the switch is on', () => {
    expect(clampCosmetic(1.15, 'height')).toBe(1.04);
    on();
    expect(clampCosmetic(1.15, 'height')).toBeCloseTo(1.15, 6);
    expect(clampCosmetic(3, 'height')).toBeCloseTo(SILHOUETTE_HEIGHT_SCALE[1], 6);
    expect(clampCosmetic(0.5, 'height')).toBeCloseTo(SILHOUETTE_HEIGHT_SCALE[0], 6);
    expect(SILHOUETTE_HEIGHT_M).toEqual([1.5, 2.15]);
    expect([...COSMETIC_CLAMP.height]).toEqual([0.96, 1.04]);
    expect(chosenBuilderHeightM(1)).toBe(1.8);
    expect(heightScaleForMetres(2.1)).toBeCloseTo(2.1 / 1.8, 9);
  });

  it('stands the coach at 1.91 m and the builder at the chosen height', async () => {
    on();
    const coach = await load('public/models/coach/fel-elijah-coach.prep2.glb');
    stampSilhouette(coach.root, coach.meshes, '/models/coach/fel-elijah-coach.prep2.glb');
    expect(Math.abs(measuredStandingHeight(coach.root, coach.meshes) - COACH_STANDING_M)).toBeLessThan(0.01);
    coach.root.getScene().dispose();

    for (const sex of ['male', 'female'] as const) {
      const url = `/models/candidates/fel-kit-${sex}.silhouette.glb`;
      const sp = await load(`public${url}`);
      stampSilhouette(sp.root, sp.meshes, url);
      expect(Math.abs(measuredStandingHeight(sp.root, sp.meshes) - BUILDER_STANDING_M)).toBeLessThan(0.01);
      const base = sp.root.scaling.clone();
      applyProportions(sp, { heightScale: heightScaleForMetres(2.1), buildScale: 1 }, base);
      expect(Math.abs(measuredStandingHeight(sp.root, sp.meshes) - 2.1)).toBeLessThan(0.01);
      applyProportions(sp, { heightScale: heightScaleForMetres(1.6), buildScale: 1 }, base);
      expect(Math.abs(measuredStandingHeight(sp.root, sp.meshes) - 1.6)).toBeLessThan(0.01);
      sp.root.getScene().dispose();
    }
  });

  it('keeps ranked and standard-frame bodies at 1.0', async () => {
    on();
    const url = '/models/candidates/fel-kit-male.silhouette.glb';
    const sp = await load(`public${url}`, { felModeId: 'onevone' });
    const before = measuredStandingHeight(sp.root, sp.meshes);
    stampSilhouette(sp.root, sp.meshes, url);
    expect(Math.abs(measuredStandingHeight(sp.root, sp.meshes) - before)).toBeLessThan(0.001);
    applyProportions(sp, playScales({ heightScale: 1.1, buildScale: 1 }, { modeId: 'onevone' }));
    expect(Math.abs(measuredStandingHeight(sp.root, sp.meshes) - before)).toBeLessThan(0.001);
    sp.root.getScene().dispose();

    const ranked = await load('public/models/coach/fel-elijah-coach.prep2.glb', { felRanked: true });
    const r0 = measuredStandingHeight(ranked.root, ranked.meshes);
    stampSilhouette(ranked.root, ranked.meshes, '/models/coach/fel-elijah-coach.prep2.glb');
    expect(Math.abs(measuredStandingHeight(ranked.root, ranked.meshes) - r0)).toBeLessThan(0.001);
    ranked.root.getScene().dispose();
  });

  it('leaves bodies as they are today while the switch is off', async () => {
    const url = '/models/candidates/fel-kit-male.glb';
    const sp = await load(`${C}fel-kit-male.glb`);
    const before = measuredStandingHeight(sp.root, sp.meshes);
    stampSilhouette(sp.root, sp.meshes, url);
    expect(Math.abs(measuredStandingHeight(sp.root, sp.meshes) - before)).toBeLessThan(0.001);
    sp.root.getScene().dispose();
  });

  it('gives the builder copies a wider athletic shoulder', async () => {
    const a = await load(`${C}fel-kit-male.glb`);
    const b = await load(`${C}fel-kit-male.silhouette.glb`);
    const chestDepth = (sp: SpawnedCharacter) => {
      const body = sp.meshes.find((m) => /^Body/.test(m.name)) as Mesh;
      body.computeWorldMatrix(true);
      const pos = body.getVerticesData('position')!;
      const w = body.getWorldMatrix();
      const ys: number[] = [];
      const pts: { y: number; z: number }[] = [];
      for (let i = 0; i < pos.length; i += 3) {
        const v = Vector3.TransformCoordinates(new Vector3(pos[i], pos[i + 1], pos[i + 2]), w);
        ys.push(v.y); pts.push({ y: v.y, z: v.z });
      }
      const lo = Math.min(...ys), h = Math.max(...ys) - lo;
      const band = pts.filter((q) => q.y > lo + 0.68 * h && q.y < lo + 0.74 * h).map((q) => q.z);
      return Math.max(...band) - Math.min(...band);
    };
    expect(chestDepth(b)).toBeGreaterThan(chestDepth(a) + 0.01);
    a.root.getScene().dispose(); b.root.getScene().dispose();
  });

  it('lightens CoachHair_coily on the six LOD face copies', async () => {
    for (const sex of ['male', 'female'] as const) {
      for (const lod of [1, 2, 3]) {
        const sp = await load(`${C}fel-kit-${sex}.lod${lod}.face.glb`);
        const hair = sp.meshes.find((m) => m.name.startsWith('CoachHair_coily')) as Mesh;
        expect(hair.getTotalVertices()).toBeLessThan(5304);
        sp.root.getScene().dispose();
      }
    }
    expect(statSync(`${C}fel-kit-male.lod3.face.glb`).size).toBeLessThan(1737924);
  });

  it('shows the Height control in metres only while the switch is on', async () => {
    const { BodyControls } = await import('@/components/closet/character-controls');
    const frame = { heightScale: 1, buildScale: 1 };
    const props = { body: 'male', frame, scanOwned: false, numbersSaved: false, onBody: () => {}, onFrame: () => {} } as never;
    const off = renderToStaticMarkup(createElement(BodyControls, props));
    expect(off).not.toContain('Height (m)');
    on();
    const shown = renderToStaticMarkup(createElement(BodyControls, props));
    expect(shown).toContain('Height (m)');
    expect(shown.toLowerCase()).not.toContain('inch');
  });
});
