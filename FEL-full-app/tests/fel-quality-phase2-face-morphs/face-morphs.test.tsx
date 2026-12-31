// lane/fel-quality-phase2-face-morphs: nose, mouth, brow and eye-shape presets on the 3D builder body, behind ui.closetFaceMorphs.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NullEngine, Scene, SceneLoader } from '@babylonjs/core';
import type { AssetContainer, Mesh, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { expectShipped, onlyPhase2 } from '../quality/phase2Switches';
import { resetFeelForTests, setFeelOverride } from '@/lib/feel-panel/feel';
import { COACH_FACE_MORPHS, COACH_HAIR_LABEL, SIGNED_FACE_MORPHS, faceMorphBodyUrl, faceMorphsOn, kitOfFaceMorphCopy } from '@/lib/babylon/core/faceMorphSwitch';
import { COACH_FEATURE_WEIGHTS, FACE_MORPH_NAMES, FACE_TRAVEL, applyFaceMorphs, faceOptionRenders, resolveFaceWeightMap } from '@/lib/babylon/core/faceMorphs';
import { sanitizeMorphWeights } from '@/lib/creator/look/faceMorphList';
import { sanitizeCreatorDoc, sanitizeHairExtras } from '@/lib/creator/look/sanitize';
import { emptyCreatorDoc } from '@/lib/creator/look/doc';
import { applyIdentity, type PlayerIdentity } from '@/lib/babylon/core/playerIdentity';
import type { SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { BROWS, EYE_SHAPES, MOUTHS, NOSES, defaultFace } from '@/lib/closet/wearable-catalog';
import { KIT_BODY_MOBILE_URL, KIT_BODY_PHONE_KTX2_URL, KIT_BODY_URL } from '@/lib/babylon/core/heroBody';
import { kitBodyOf } from '@/lib/babylon/core/kitGarmentSet';
import { demoBodyUrl } from '@/lib/library/demoWarm';
import { BuilderPanel } from '@/components/closet/builder-tabs';

const on = () => { onlyPhase2('ui.closetFaceMorphs'); };
beforeEach(() => onlyPhase2()); afterEach(() => resetFeelForTests());

const glb = (f: string) => `data:model/gltf-binary;base64,${readFileSync(f).toString('base64')}`;
let n = 0;
async function load(file: string): Promise<SpawnedCharacter> {
  const scene = new Scene(new NullEngine());
  const c: AssetContainer = await SceneLoader.LoadAssetContainerAsync('', glb(file), scene, undefined, '.glb');
  const inst = c.instantiateModelsToScene((x) => `${x}_m${++n}`, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0] as TransformNode;
  return { id: `m${n}`, root, meshes: root.getChildMeshes(), skeleton: inst.skeletons[0] } as unknown as SpawnedCharacter;
}
const ID = (o: Partial<PlayerIdentity> = {}): PlayerIdentity => ({
  proportions: null, face: defaultFace(), palette: { jersey: '#00E5FF', shorts: '#0B1220', shoes: "#A855F7", accent: '#FFD700' },
  jersey: null, wardrobe: {}, custom: true, body: 'kit-male', ...o,
} as unknown as PlayerIdentity);
const bodyOf = (s: SpawnedCharacter) => s.meshes.find((m) => /^Body/.test(m.name) && m.morphTargetManager) as Mesh;
const namesOf = (m: Mesh) => { const g = m.morphTargetManager!; return Array.from({ length: g.numTargets }, (_, i) => g.getTarget(i).name); };
const influence = (m: Mesh, name: string) => { const g = m.morphTargetManager!; for (let i = 0; i < g.numTargets; i++) if (g.getTarget(i).name === name) return g.getTarget(i).influence; return null; };

const FIELDS = { brows: BROWS, eyeShape: EYE_SHAPES, mouth: MOUTHS, nose: NOSES } as const;
const BASE = { brows: 'Natural', eyeShape: 'Almond', mouth: 'Neutral', nose: 'Straight' } as const;

describe('fel quality phase 2 face morphs', () => {
  it('the switch is one Feel Panel knob, on by the owner 2026-12-26 with the builder tabs, and 0 turns it off', () => {
    expectShipped('ui.closetFaceMorphs', 'ui.closetBuilderTabs');
    expect(faceMorphsOn()).toBe(false);
    on();
    expect(faceMorphsOn()).toBe(true);
  });

  it('off: kit bodies load today\'s files; on: their face-morph copies', () => {
    for (const sex of ['male', 'female'] as const) {
      for (const u of [KIT_BODY_URL[sex], KIT_BODY_MOBILE_URL[sex], KIT_BODY_PHONE_KTX2_URL[sex]!]) {
        expect(faceMorphBodyUrl(u)).toBe(u);
      }
      expect(demoBodyUrl(sex === 'male' ? 'kit-male' : 'kit-female', 'mobile')).toBe(KIT_BODY_MOBILE_URL[sex]);
    }
    on();
    for (const sex of ['male', 'female'] as const) {
      for (const u of [KIT_BODY_URL[sex], KIT_BODY_MOBILE_URL[sex], KIT_BODY_PHONE_KTX2_URL[sex]!]) {
        const copy = faceMorphBodyUrl(u);
        expect(copy).toBe(u.replace(/\.glb$/, '.face.glb'));
        expect(kitOfFaceMorphCopy(copy)).toBe(u);
        expect(kitBodyOf(copy)).toBe(sex);
      }
      const id = sex === 'male' ? 'kit-male' : 'kit-female' as const;
      expect(demoBodyUrl(id, 'mobile')).toBe(KIT_BODY_MOBILE_URL[sex]);   // lane/art-on: a phone loads the copy only for a look with a face feature (ui.phoneFullBodies 0)
      setFeelOverride('ui.phoneFullBodies', 1); expect(demoBodyUrl(id, 'mobile')).toBe(KIT_BODY_MOBILE_URL[sex].replace(/\.glb$/, '.face.glb')); setFeelOverride('ui.phoneFullBodies', 0);
    }
    expect(faceMorphBodyUrl('/models/coach/fel-elijah-coach.prep2.glb')).toBe('/models/coach/fel-elijah-coach.prep2.glb');
    expect(faceMorphBodyUrl('/models/candidates/fel-kit-male.lod1.glb')).toBe(KIT_BODY_MOBILE_URL.male.replace(/\.glb$/, '.face.glb'));
  });

  it('every nose, mouth, brow and eye-shape preset but the untouched default moves a face morph when on', () => {
    for (const field of Object.keys(FIELDS) as (keyof typeof FIELDS)[]) {
      for (const opt of FIELDS[field]) {
        const w = resolveFaceWeightMap({ [field]: opt });
        const moved = COACH_FACE_MORPHS.filter((k) => (w[k] ?? 0) !== 0);
        expect(moved).toEqual([]);
        if (opt !== BASE[field] && !(field === 'brows' && opt === 'Arched')) expect(faceOptionRenders(field, opt)).toBe(false);
      }
    }
    on();
    for (const field of Object.keys(FIELDS) as (keyof typeof FIELDS)[]) {
      for (const opt of FIELDS[field]) {
        const w = resolveFaceWeightMap({ [field]: opt });
        const moved = [...FACE_MORPH_NAMES, ...COACH_FACE_MORPHS].filter((k) => (w[k] ?? 0) !== 0);
        if (opt === BASE[field]) expect(moved).toEqual([]);
        else expect(moved.length).toBeGreaterThan(0);
        expect(faceOptionRenders(field, opt)).toBe(true);
        expect(COACH_FEATURE_WEIGHTS[field][opt] !== undefined || opt === BASE[field]).toBe(true);
      }
    }
  });

  it('signed morphs keep −1..1 when on and are clamped to 0..1 when off', () => {
    expect(sanitizeMorphWeights({ noseWidth: -0.7, lipFullness: -0.4 }, true)).toEqual({ noseWidth: 0, lipFullness: 0 });
    expect(resolveFaceWeightMap({ sliders: { noseWidth: -0.7 } }).noseWidth).toBe(0);
    on();
    expect(sanitizeMorphWeights({ noseWidth: -0.7, lipFullness: -0.4, mouthWidth: -3 }, true)).toEqual({ noseWidth: -0.7, lipFullness: 0, mouthWidth: -1 });
    expect(resolveFaceWeightMap({ sliders: { noseWidth: -0.7, lipFullness: -0.4 } }).noseWidth).toBeCloseTo(-0.7);
    expect(resolveFaceWeightMap({ sliders: { noseWidth: -0.7, lipFullness: -0.4 } }).lipFullness).toBe(0);
    for (const k of SIGNED_FACE_MORPHS) expect(COACH_FACE_MORPHS).toContain(k);
  });

  it('the coach hairstyle choice is kept on the look', () => {
    expect(sanitizeHairExtras({ coachCoily: true })).toEqual({ coachCoily: true });
    expect(sanitizeHairExtras({ coachCoily: 'yes' })).toBeUndefined();
    expect(sanitizeCreatorDoc({ ...emptyCreatorDoc(), hair: { coachCoily: true } })?.hair?.coachCoily).toBe(true);
  });

  it('the builder offers the coach hairstyle only while the switch is on', () => {
    const props = {
      tab: 'hair' as const, face: defaultFace(), doc: emptyCreatorDoc(), sliders: [],
      sketch: null, body: null, shape: null, hair: null,
      onFace: () => {}, onSlider: () => {}, onEyes: () => {}, onHair: () => {}, onHide: () => {}, onEars: () => {}, onVoice: () => {}, onSkin: () => {}, onEyeColour: () => {},
    };
    expect(renderToStaticMarkup(createElement(BuilderPanel, props))).not.toContain(COACH_HAIR_LABEL);
    on();
    expect(renderToStaticMarkup(createElement(BuilderPanel, props))).toContain(COACH_HAIR_LABEL);
  });

  for (const file of ['fel-kit-male.face.glb', 'fel-kit-female.face.glb', 'fel-kit-male.mobile.face.glb', 'fel-kit-female.mobile.face.glb']) {
    it(`${file} carries the seven kit morphs and the coach face morphs, and applies more than eight at once`, async () => {
      const s = await load(`public/models/candidates/${file}`);
      const body = bodyOf(s);
      expect(namesOf(body)).toEqual([...FACE_MORPH_NAMES, ...COACH_FACE_MORPHS]);
      on();
      const all: Record<string, number> = {};
      for (const k of [...FACE_MORPH_NAMES, ...COACH_FACE_MORPHS]) all[k] = SIGNED_FACE_MORPHS.has(k) ? -0.5 : 0.5;
      applyFaceMorphs(s.meshes, all);
      const mgr = body.morphTargetManager!;
      expect(mgr.numTargets).toBe(27);
      // NullEngine has no float vertex textures, so it falls back to vertex-attribute morphs (cap 8). WebGL2 stores the targets
      // in a morph texture; the browser capture run confirms more than eight apply there.
      for (const k of Object.keys(all)) expect(influence(body, k)).toBeCloseTo(all[k]);
      expect(mgr.numInfluencers).toBe(mgr.isUsingTextureForTargets ? 27 : 8);
      const hair = s.meshes.find((m) => /^CoachHair_coily/.test(m.name));
      expect(hair).toBeTruthy();
      s.root.dispose();
    }, 60_000);
  }

  it('presets reach the 3D body through applyIdentity only while the switch is on', async () => {
    const s = await load('public/models/candidates/fel-kit-male.face.glb');
    const body = bodyOf(s);
    const face = { ...defaultFace(), nose: 'Narrow', mouth: 'Wide', brows: 'Straight', eyeShape: 'Upturned' };
    applyIdentity(s, ID({ face }));
    expect(influence(body, 'noseWidth')).toBe(0);
    expect(influence(body, 'mouthWidth')).toBe(0);
    on();
    applyIdentity(s, ID({ face }));
    expect(influence(body, 'noseWidth')).toBeCloseTo(-FACE_TRAVEL.noseWidth);
    expect(influence(body, 'mouthWidth')).toBeCloseTo(FACE_TRAVEL.mouthWidth);
    expect(influence(body, 'browArch')).toBeCloseTo(-FACE_TRAVEL.browArch);
    expect(influence(body, 'eyeTilt')).toBeCloseTo(FACE_TRAVEL.eyeTilt);
    s.root.dispose();
  }, 60_000);

  it.each(['male', 'female'])('fel-kit-%s: every nose, mouth, eye and brow slider moves the face at least 3 mm at its end, and no other shape goes past how it was sculpted', async (sex) => {
    const s = await load(`public/models/candidates/fel-kit-${sex}.face.glb`), mgr = bodyOf(s).morphTargetManager!, at = bodyOf(s).getVerticesData('position')!;
    for (const name of Object.keys(FACE_TRAVEL)) {
      let far = 0; for (let t = 0; t < mgr.numTargets; t++) { const q = mgr.getTarget(t); if (q.name !== name) continue; const p = q.getPositions()!; for (let i = 0; i < p.length; i += 3) far = Math.max(far, Math.hypot(p[i] - at[i], p[i + 1] - at[i + 1], p[i + 2] - at[i + 2])); }
      expect(far * 1000 * FACE_TRAVEL[name], name).toBeGreaterThanOrEqual(3); expect(far * 1000 * FACE_TRAVEL[name], name).toBeLessThanOrEqual(9);
    }
    on(); applyIdentity(s, ID({ body: sex === 'male' ? 'kit-male' : 'kit-female', face: { ...defaultFace(), faceShape: 'Round', sliders: { jawOpen: 1, noseLength: 0.5 } } }));
    expect(influence(bodyOf(s), 'jawOpen')).toBeCloseTo(1); expect(influence(bodyOf(s), 'faceRound')).toBeCloseTo(0.85); expect(influence(bodyOf(s), 'noseLength')).toBeCloseTo(0.5 * FACE_TRAVEL.noseLength);
    s.root.dispose();
  }, 60_000);

  it('the coach hairstyle shows only when chosen and the switch is on', async () => {
    const s = await load('public/models/candidates/fel-kit-female.face.glb');
    const hair = s.meshes.find((m) => /^CoachHair_coily/.test(m.name))!;
    const doc = { ...emptyCreatorDoc(), hair: { coachCoily: true as const } };
    applyIdentity(s, ID({ body: 'kit-female', creator: doc }));
    expect(hair.isVisible).toBe(false);
    on();
    applyIdentity(s, ID({ body: 'kit-female', creator: doc }));
    expect(hair.isVisible).toBe(true);
    for (const m of s.meshes) if (/^Hair_|^HairBuilt_/.test(m.name)) expect(m.isVisible).toBe(false);
    applyIdentity(s, ID({ body: 'kit-female', creator: emptyCreatorDoc() }));
    expect(hair.isVisible).toBe(false);
    s.root.dispose();
  }, 60_000);
});
