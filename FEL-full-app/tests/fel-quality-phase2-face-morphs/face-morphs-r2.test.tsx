// lane/fel-quality-phase2-face-morphs-r2: LOD face-morph copies, Coily Taper in both Hair tabs, expression sliders hidden,
// and the Thick, Bold and Soft presets.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NullEngine, Scene, SceneLoader } from '@babylonjs/core';
import type { AssetContainer, Mesh, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { COACH_FACE_MORPHS, COACH_HAIR_LABEL, CLOSET_FACE_MORPHS, faceFarLodUrl, faceLodSetOf, faceMorphBodyUrl, faceMorphLoadUrl, kitOfFaceMorphCopy } from '@/lib/babylon/core/faceMorphSwitch';
import { CLOSET_BUILDER_TABS } from '@/lib/ui/closetBuilderTabs';
import { COACH_FEATURE_WEIGHTS, FACE_MORPH_NAMES, resolveFaceWeightMap } from '@/lib/babylon/core/faceMorphs';
import { EXPRESSION_FACE_MORPHS, closetFaceSliders, faceMorphList } from '@/lib/creator/look/faceMorphList';
import { KIT_BODY_MOBILE_URL, KIT_BODY_URL } from '@/lib/babylon/core/heroBody';
import { HairTab } from '@/components/closet/hair-tab';
import { browPresetAlpha, styleBrowPreset } from '@/lib/babylon/core/heroBrows';
import { applyIdentity, type PlayerIdentity } from '@/lib/babylon/core/playerIdentity';
import type { SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { defaultFace } from '@/lib/closet/wearable-catalog';

const on = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('ui.closetFaceMorphs', 1); };
afterEach(() => resetFeelForTests());

const glb = (f: string) => `data:model/gltf-binary;base64,${readFileSync(f).toString('base64')}`;
let n = 0;
async function load(file: string): Promise<SpawnedCharacter> {
  const scene = new Scene(new NullEngine());
  const c: AssetContainer = await SceneLoader.LoadAssetContainerAsync('', glb(file), scene, undefined, '.glb');
  const inst = c.instantiateModelsToScene((x) => `${x}_r${++n}`, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0] as TransformNode;
  return { id: `r${n}`, root, meshes: root.getChildMeshes(), skeleton: inst.skeletons[0] } as unknown as SpawnedCharacter;
}
const ID = (o: Partial<PlayerIdentity> = {}): PlayerIdentity => ({
  proportions: null, face: defaultFace(), palette: { jersey: '#00E5FF', shorts: '#0B1220', shoes: '#A855F7', accent: '#FFD700' },
  jersey: null, wardrobe: {}, custom: true, body: 'kit-male', ...o,
} as unknown as PlayerIdentity);

const LODS = (['male', 'female'] as const).flatMap((sex) => ([1, 2, 3] as const).map((lod) => ({
  sex, lod,
  kit: `/models/candidates/fel-kit-${sex}.lod${lod}.glb`,
  face: `/models/candidates/fel-kit-${sex}.lod${lod}.face.glb`,
})));

describe('face-morphs r2', () => {
  it('keeps both switches off by default', () => {
    expect(CLOSET_FACE_MORPHS).toBe(0);
    expect(CLOSET_BUILDER_TABS).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.closetFaceMorphs')?.def).toBe(0);
  });

  it('loads the face-morph copy of the same LOD level at the load site while the switch is on', () => {
    for (const { kit, face } of LODS) {
      expect(faceMorphLoadUrl(kit)).toBe(kit);
      expect(faceMorphLoadUrl(kit, true)).toBe(face);
      expect(faceMorphLoadUrl(kit, false)).toBe(kit);
      expect(kitOfFaceMorphCopy(face)).toBe(kit);
    }
    on();
    for (const { kit, face } of LODS) expect(faceMorphLoadUrl(kit)).toBe(face);
    // the older helper keeps its pinned lod1 answer
    expect(faceMorphBodyUrl('/models/candidates/fel-kit-male.lod1.glb')).toBe(KIT_BODY_MOBILE_URL.male.replace(/\.glb$/, '.face.glb'));
    for (const sex of ['male', 'female'] as const) expect(faceMorphLoadUrl(KIT_BODY_URL[sex])).toBe(KIT_BODY_URL[sex].replace(/\.glb$/, '.face.glb'));
    expect(faceMorphLoadUrl('/models/coach/fel-elijah-coach.prep2.glb')).toBe('/models/coach/fel-elijah-coach.prep2.glb');
    const src = readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8');
    expect(src).toContain('const tiered = faceMorphLoadUrl(picked);');
  });

  for (const { sex, lod, face } of LODS) {
    it(`fel-kit-${sex}.lod${lod}.face.glb carries the seven kit morphs, the coach face morphs and a brow card`, async () => {
      const sp = await load(`public${face}`);
      const body = sp.meshes.find((m) => /^Body/.test(m.name)) as Mesh;
      const mgr = body.morphTargetManager!;
      const names = Array.from({ length: mgr.numTargets }, (_, i) => mgr.getTarget(i).name);
      expect(names.slice(0, 7).map((x) => (x === 'faceDiagonal' ? 'faceDiamond' : x))).toEqual([...FACE_MORPH_NAMES]);
      for (const k of COACH_FACE_MORPHS) expect(names).toContain(k);
      expect(sp.meshes.some((m) => m.name.startsWith('__felBrows_lod'))).toBe(true);
      expect(sp.meshes.some((m) => m.name.startsWith('CoachHair_coily'))).toBe(true);
      sp.root.getScene().dispose();
    });
  }

  it('recognises a face-morph copy as its kit LOD set for the far LOD', () => {
    for (const sex of ['male', 'female'] as const) {
      const kit = `/models/candidates/fel-kit-${sex}.glb`;
      for (const u of [kit.replace(/\.glb$/, '.face.glb'), ...LODS.filter((l) => l.sex === sex).map((l) => l.face)]) {
        expect(faceLodSetOf(u)).toBe(kit);
        expect(faceFarLodUrl(u)).toBe(`/models/candidates/fel-kit-${sex}.lod3.face.glb`);
      }
      expect(faceLodSetOf(kit)).toBeNull();
    }
    expect(faceFarLodUrl('/models/rivals/ace.glb')).toBeNull();
    const src = readFileSync('lib/babylon/core/autoLodDistance.ts', 'utf8');
    expect(src).toContain('const faceSet = faceLodSetOf(sourceUrl);');
  });

  it('offers Coily Taper in the older Closet Hair tab only while the switch is on', () => {
    const props = { style: 'Locs', colour: '#2B1B0E', extras: undefined, onStyle: () => {}, onColour: () => {}, onExtras: () => {} };
    expect(renderToStaticMarkup(createElement(HairTab, props))).not.toContain(COACH_HAIR_LABEL);
    on();
    expect(renderToStaticMarkup(createElement(HairTab, props))).toContain(COACH_HAIR_LABEL);
    expect(renderToStaticMarkup(createElement(HairTab, { ...props, coachAbove: true }))).not.toContain(COACH_HAIR_LABEL);
    const src = readFileSync('components/closet-view.tsx', 'utf8');
    expect(src).toContain('onStyle={(st) => setF(\'hairStyle\', st)}');
  });

  it('leaves blink, smile, viseme and tongue morphs off the Closet face sliders while the switch is on', () => {
    const names = [...FACE_MORPH_NAMES, ...COACH_FACE_MORPHS];
    expect(closetFaceSliders(names)).toEqual(faceMorphList(names));
    on();
    const keys = closetFaceSliders(names).map((s) => s.key);
    for (const k of EXPRESSION_FACE_MORPHS) expect(keys).not.toContain(k);
    for (const k of ['faceLong', 'browRaise', 'browArch', 'eyeOpen', 'eyeTilt', 'eyeHood', 'noseWidth', 'noseLength', 'noseBridge', 'mouthWidth', 'lipFullness', 'browDown']) expect(keys).toContain(k);
  });

  it('keeps the four untouched defaults unchanged and makes Thick, Bold and Soft distinct', () => {
    on();
    const zero = resolveFaceWeightMap({ brows: 'Natural', eyeShape: 'Almond', mouth: 'Neutral', nose: 'Straight' });
    for (const v of Object.values(zero)) expect(v).toBe(0);
    const thick = resolveFaceWeightMap({ brows: 'Thick' });
    const bold = resolveFaceWeightMap({ brows: 'Bold' });
    expect(thick).not.toEqual(bold);
    expect(thick.browDown).toBeGreaterThan(0);
    expect(bold.browArch).toBeGreaterThan(0);
    expect(bold.browDown ?? 0).toBe(0);
    const soft = resolveFaceWeightMap({ mouth: 'Soft' });
    expect(soft.mouthSmileLeft ?? 0).toBe(0);
    expect(soft.mouthSmileRight ?? 0).toBe(0);
    expect(soft.lipFullness).toBeGreaterThan(0);
    expect(soft.lipFullness).toBeLessThan(1);
    // the two brow cards are different shapes
    let diff = 0;
    for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) {
      const u = (i + 0.5) / 32, v = (j + 0.5) / 32;
      diff += Math.abs(browPresetAlpha('Thick', u, v) - browPresetAlpha('Bold', u, v));
    }
    expect(diff).toBeGreaterThan(10);
  });

  it('wears the Thick and Bold brow cards on a LOD face copy', async () => {
    on();
    const sp = await load('public/models/candidates/fel-kit-male.lod1.face.glb');
    const brow = sp.meshes.find((m) => m.name.startsWith('__felBrows_lod')) as Mesh;
    const face = defaultFace();
    applyIdentity(sp, ID({ face: { ...face, brows: 'Thick' } }));
    expect(brow.material?.name).toBe('felBrowsThick');
    applyIdentity(sp, ID({ face: { ...face, brows: 'Bold' } }));
    expect(brow.material?.name).toBe('felBrowsBold');
    styleBrowPreset(sp.meshes, 'Natural');
    expect(brow.material?.name).toBe('felBrows');
    sp.root.getScene().dispose();
  });
});
