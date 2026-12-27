import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FACE_MORPH_NAMES, resolveFaceWeights } from './faceMorphs';

describe('resolveFaceWeights', () => {
  it('Oval is the neutral head', () => {
    expect(resolveFaceWeights({ faceShape: 'Oval' })).toEqual(FACE_MORPH_NAMES.map(() => 0));
  });
  it('each catalog shape drives exactly one morph', () => {
    for (const [shape, morph] of [['Round', 'faceRound'], ['Square', 'faceSquare'], ['Heart', 'faceHeart'], ['Diamond', 'faceDiamond'], ['Long', 'faceLong']] as const) {
      const w = resolveFaceWeights({ faceShape: shape });
      const on = FACE_MORPH_NAMES.filter((_, i) => w[i] > 0);
      expect(on).toEqual([morph]);
    }
  });
  it('sliders override the preset for that morph only and clamp to 0..1', () => {
    const w = resolveFaceWeights({ faceShape: 'Round', sliders: { faceRound: 0.2, jawOpen: 5, browRaise: -1 } });
    const get = (n: string) => w[FACE_MORPH_NAMES.indexOf(n as never)];
    expect(get('faceRound')).toBeCloseTo(0.2);
    expect(get('jawOpen')).toBe(1);
    expect(get('browRaise')).toBe(0);
  });
  it('unknown presets resolve to neutral rather than throwing', () => {
    expect(resolveFaceWeights({ faceShape: 'Octagon', brows: 'Laser' })).toEqual(FACE_MORPH_NAMES.map(() => 0));
  });
});

// IMPROVE (2026-10-06), research item 3: the face menu is honest about which options shape the 3D body.
import { readFileSync } from 'node:fs';
import { FEATURE_WEIGHTS, faceFieldRenders, faceOptionRenders, resolveFaceWeightMap } from './faceMorphs';
import { BROWS, EYE_COLORS, EYE_SHAPES, FACE_SHAPES, MOUTHS, NOSES } from '../../closet/wearable-catalog';
import { onlyPhase2 } from '@/tests/quality/phase2Switches';
import { resetFeelForTests } from '@/lib/feel-panel/feel';

describe('faceOptionRenders (the honest face menu), with the face morphs on (ui.closetFaceMorphs)', () => {
  beforeEach(() => onlyPhase2('ui.closetFaceMorphs')); afterEach(() => resetFeelForTests());
  it('every brow, eye shape, mouth and nose on the menu renders, and every one but the untouched default changes the face', () => {
    const plain = resolveFaceWeightMap({});
    for (const [field, list, base] of [['brows', BROWS, 'Natural'], ['eyeShape', EYE_SHAPES, 'Almond'], ['mouth', MOUTHS, 'Neutral'], ['nose', NOSES, 'Straight']] as const) {
      expect(faceFieldRenders(field, list), field).toBe(true);
      for (const o of list) { expect(faceOptionRenders(field, o), `${field} ${o}`).toBe(true); if (o !== base) expect(resolveFaceWeightMap({ [field]: o }), `${field} ${o}`).not.toEqual(plain); }
    }
  });
});

describe('faceOptionRenders (the honest face menu), at 0', () => {
  beforeEach(() => onlyPhase2()); afterEach(() => resetFeelForTests());
  it('every face shape renders; brows only Natural (the baseline) and Arched', () => {
    for (const s of FACE_SHAPES) expect(faceOptionRenders('faceShape', s), s).toBe(true);
    expect(BROWS.filter((b) => faceOptionRenders('brows', b))).toEqual(['Natural', 'Arched']);
    expect(faceFieldRenders('brows', BROWS)).toBe(true);
    expect(faceFieldRenders('faceShape', FACE_SHAPES)).toBe(true);
  });
  it('eye shape, mouth and nose have no 3D effect yet, so the whole field says "coming soon"; eye colour renders now', () => {
    expect(faceFieldRenders('eyeShape', EYE_SHAPES)).toBe(false);
    expect(faceFieldRenders('mouth', MOUTHS)).toBe(false);
    expect(faceFieldRenders('nose', NOSES)).toBe(false);
    // CREATOR-PLAN phase 4a: the procedural eye texture draws any iris colour (eyeTexture.test.ts proves the pixels)
    expect(faceFieldRenders('eyeColor', EYE_COLORS)).toBe(true);
    for (const c of [...EYE_COLORS, '#7FD8FF']) expect(faceOptionRenders('eyeColor', c)).toBe(true);
    expect(faceOptionRenders('brows', 'toString')).toBe(false);   // prototype keys are not options
  });
  it('the claim is true: every option it calls "renders" changes the weights, every other one does not', () => {
    const neutral = resolveFaceWeights({});
    const changes = (i: Parameters<typeof resolveFaceWeights>[0]) => resolveFaceWeights(i).some((v, k) => v !== neutral[k]);
    for (const b of BROWS) if (b !== 'Natural') expect(changes({ brows: b }), b).toBe(faceOptionRenders('brows', b));
    for (const s of FACE_SHAPES) if (s !== 'Oval') expect(changes({ faceShape: s }), s).toBe(faceOptionRenders('faceShape', s));
    for (const [field, list] of [['eyeShape', EYE_SHAPES], ['mouth', MOUTHS], ['nose', NOSES]] as const) {
      for (const o of list) expect(changes({ [field]: o }), `${field} ${o}`).toBe(faceOptionRenders(field, o));
    }
  });
  it('a feature turns honest by data alone once a morph is baked for it', () => {
    FEATURE_WEIGHTS.nose.Wide = { faceSquare: 0.2 };
    try {
      expect(faceOptionRenders('nose', 'Wide')).toBe(true);
      expect(faceFieldRenders('nose', NOSES)).toBe(true);
      expect(resolveFaceWeights({ nose: 'Wide' })[FACE_MORPH_NAMES.indexOf('faceSquare')]).toBeCloseTo(0.2);
    } finally { delete FEATURE_WEIGHTS.nose.Wide; }
  });
  it('the kit bodies really carry no iris material (why eye colour needed the procedural eye texture)', () => {
    for (const f of ['public/models/candidates/fel-kit-male.glb', 'public/models/candidates/fel-kit-female.glb']) {
      const b = readFileSync(f);
      const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { materials: { name: string }[]; extras?: unknown };
      expect(j.materials.some((m) => /iris/i.test(m.name)), f).toBe(false);
    }
  });
});
