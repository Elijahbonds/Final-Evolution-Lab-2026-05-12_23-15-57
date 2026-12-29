// STARTING FACES, THE MIX AND THE SKIN BLOCK (lane/builder-bar, 2026-12-25).
import { describe, expect, it } from 'vitest';
import { BROWS, EYE_COLORS, HAIR_STYLES, defaultFace } from '../../closet/wearable-catalog';
import { isSkinHue } from '../../babylon/core/heroOneWho';
import { TATTOO_ART, emptyCreatorDoc, isEmptyCreatorDoc, type CreatorDoc } from './doc';
import { FINE_SHAPES, SHAPE_ALSO, SHAPE_TURNED, START_FACES, faceDistance, humanShapes, mixFace, shapeAmounts, slidersOf, wearFace } from './faces';
import { KNOWN_FACE_MORPHS, isFaceMorphName } from './faceMorphList';
import { sanitizeCreatorDoc, sanitizePaintLayer, sanitizeSkin } from './sanitize';
import { decodeShareCode, encodeShareCode } from './shareCode';
import { TONES, UNDERTONES, hasSkinMarks, nearestTone, withSkin } from './skin';
import { mergeDeviceNumbers } from './slots';
import { holdCreator } from './storage';
import { TATTOO_PLACES, atPlace, tattooKind } from './tattooPlaces';
import { describeStep } from './studio/historyStrip';
import { BAR_SHOTS, SHOTS, barFramingFor, frameShot, framingFor } from './studio/framing';

const tattoo = sanitizePaintLayer({ id: 'l1', type: 'tattoo', art: 'koi', region: 'forearmLeft', colours: ['#101010'] })!;

describe('starting faces', () => {
  it('sixteen or more, each with its own name, known shapes, hair, eyes and a natural tone', () => {
    expect(START_FACES.length).toBeGreaterThanOrEqual(16); expect(new Set(START_FACES.map((f) => f.id)).size).toBe(START_FACES.length); expect(new Set(START_FACES.map((f) => f.label)).size).toBe(START_FACES.length);
    for (const f of START_FACES) {
      for (const [k, v] of Object.entries(f.shapes)) { expect((KNOWN_FACE_MORPHS as readonly string[]).includes(k) || k in FINE_SHAPES, `${f.id} ${k}`).toBe(true); expect(isFaceMorphName(k)).toBe(true); expect(v > 0 && v <= 1).toBe(true); }
      expect(f.shapes).not.toHaveProperty('jawOpen');
      for (const h of [f.him, f.her]) { expect(HAIR_STYLES).toContain(h[0]); expect(h[1]).toMatch(/^#[0-9A-F]{6}$/); }
      expect(BROWS).toContain(f.brows ?? 'Natural'); expect(isSkinHue(TONES[f.tone[0]][f.tone[1]]), f.id).toBe(true); expect(f.eyes).toMatch(/^#[0-9A-F]{6}$/); expect(EYE_COLORS.length).toBeGreaterThan(0);
    }
  });
  it('no two are the same person, and they cover the range of tones', () => {
    for (const a of START_FACES) for (const b of START_FACES) if (a !== b) expect(faceDistance(a.shapes, b.shapes), `${a.id} ${b.id}`).toBeGreaterThan(0.6);
    const depth = START_FACES.map((f) => f.tone[1]); expect(Math.min(...depth)).toBe(0); expect(Math.max(...depth)).toBeGreaterThanOrEqual(10); for (const u of UNDERTONES) expect(START_FACES.some((f) => f.tone[0] === u)).toBe(true);
  });
  it('putting one on changes the face and keeps the body, clothes, parts, paint, tattoos and drawings', () => {
    const doc = sanitizeCreatorDoc({ ...emptyCreatorDoc(), paint: [tattoo], colours: { jersey: '#112233' }, clothes: [{ id: 'c1', kind: 'top', style: 'tank', colour: '#20242C' }], shape: { face: { faceLong: 1 }, body: { hands: 1.1 } } })!;
    for (const f of START_FACES) for (const her of [false, true]) {
      const w = wearFace(defaultFace(), doc, f, her); expect(sanitizeCreatorDoc(w.doc)).toEqual(w.doc);
      expect([w.doc.paint, w.doc.colours, w.doc.clothes, w.doc.shape.body, w.doc.parts]).toEqual([doc.paint, doc.colours, doc.clothes, doc.shape.body, doc.parts]);
      expect(w.doc.shape.face).toEqual({}); expect(w.doc.skin?.tone).toBe(2); if (her) { expect(w.doc.hair?.beard).toBeUndefined(); expect(w.doc.skin?.stubble).toBeUndefined(); }
    }
    expect(doc.shape.face).toEqual({ faceLong: 1 });   // the player's own doc is not written to
  });
});

describe('a face stays human', () => {
  it('the slider in hand gets what it asks for and its rivals give way', () => {
    const all = Object.fromEntries([...KNOWN_FACE_MORPHS, ...Object.keys(FINE_SHAPES)].map((k) => [k, 1])); const h = humanShapes(all, 'faceHeart');
    expect(h.faceHeart).toBe(1); expect(h.faceLong + h.faceRound + h.faceSquare + h.faceHeart + h.faceDiamond).toBeLessThanOrEqual(1.16);
    const none = humanShapes(all); expect(none.noseWide + none.noseNarrow + none.noseRounded + none.noseButton + none.noseAquiline).toBeLessThanOrEqual(1.31);
  });
  it('one slider at either end is left alone, and what is already human does not move', () => {
    for (const k of [...KNOWN_FACE_MORPHS, ...Object.keys(FINE_SHAPES)]) { expect(humanShapes({ [k]: 1 }, k)).toEqual({ [k]: 1 }); expect(humanShapes({ [k]: 0 }, k)).toEqual({ [k]: 0 }); }
    for (const f of START_FACES) { const once = humanShapes(f.shapes); expect(humanShapes(once)).toEqual(once); }
  });
});

describe('the mix', () => {
  const a = { shapes: { faceLong: 0.8, noseNarrow: 0.5 }, tone: '#F5DBC7' }, b = { shapes: { faceRound: 0.6 }, tone: '#3B2218' };
  it('starts at the player, ends at the other, moves evenly between, and never leaves skin colours', () => {
    expect(mixFace(a, b, 0)).toEqual(a); expect(mixFace(a, b, 1).tone).toBe(b.tone); expect(mixFace(a, b, 1).shapes).toEqual(b.shapes); expect(mixFace(a, b, 0.5).shapes).toEqual({ faceLong: 0.4, faceRound: 0.3, noseNarrow: 0.25 });
    for (const f of START_FACES) for (const g of START_FACES) expect(isSkinHue(mixFace({ shapes: f.shapes, tone: TONES[f.tone[0]][f.tone[1]] }, { shapes: g.shapes, tone: TONES[g.tone[0]][g.tone[1]] }, 0.5).tone)).toBe(true);
    expect(mixFace(a, b, NaN)).toEqual(a);
  });
});

describe('the skin', () => {
  it('thirty-six natural tones: each undertone runs pale to deep, and each is itself', () => {
    for (const u of UNDERTONES) { expect(TONES[u]).toHaveLength(12); const l = TONES[u].map((h) => [1, 3, 5].reduce((s, i) => s + parseInt(h.slice(i, i + 2), 16), 0)); l.slice(1).forEach((v, i) => expect(v).toBeLessThan(l[i])); TONES[u].forEach((h, i) => { expect(isSkinHue(h)).toBe(true); expect(nearestTone(h)).toEqual({ under: u, i, exact: true }); }); }
  });
  it('keeps only what it knows, clamped; nothing set is nothing stored', () => {
    expect(sanitizeSkin({ freckles: 2, moles: -1, lines: 0.333, scars: ['lip', 'brow', 'brow', 'x'], seed: 4, tone: 3, evil: 1 })).toEqual({ freckles: 1, lines: 0.33, scars: ['brow', 'lip'], seed: 4 });
    for (const v of [null, 5, [], {}, { seed: 3 }, { freckles: 0 }]) expect(sanitizeSkin(v)).toBeUndefined();
    expect('skin' in sanitizeCreatorDoc(emptyCreatorDoc())!).toBe(false); expect(isEmptyCreatorDoc(withSkin(emptyCreatorDoc(), { moles: 0.5 }))).toBe(false); expect(hasSkinMarks({ tone: 2 })).toBe(false);
  });
  const doc: CreatorDoc = withSkin({ ...emptyCreatorDoc(), paint: [tattoo] }, { tone: 2, freckles: 0.5, scars: ['cheek'] });
  it('travels in a share code with the tattoos', () => { const r = decodeShareCode(encodeShareCode(doc)); expect(r.ok && r.doc.skin).toEqual(doc.skin); expect(r.ok && r.doc.paint).toEqual(doc.paint); });
  it('its marks are look numbers: they leave the device only with the same opt-in, and come back from the device', () => {
    const off = holdCreator({ creator: doc }, null, { uploadFace: true, uploadNumbers: false }), on = holdCreator({ creator: doc }, null, { uploadFace: true, uploadNumbers: true });
    expect(off.creator?.skin).toEqual({ tone: 2 }); expect(on.creator?.skin).toEqual(doc.skin); expect(holdCreator({ creator: doc }, null, { uploadFace: false, uploadNumbers: false })).toEqual({});
    expect((mergeDeviceNumbers({ creator: off.creator }, { creator: doc }).creator as CreatorDoc).skin).toEqual(doc.skin);
    const only = withSkin(emptyCreatorDoc(), { moles: 0.4 }); expect((mergeDeviceNumbers({}, { creator: only }).creator as CreatorDoc).skin).toEqual({ moles: 0.4 });
  });
  it('is named on the undo strip', () => { const s = (d: CreatorDoc) => ({ id: 'a', label: 'A', body: 'male', base: {}, doc: d }) as never; expect(describeStep(s(emptyCreatorDoc()), s(withSkin(emptyCreatorDoc(), { moles: 0.4 })))).toBe('Skin'); });
});

describe('places and the camera', () => {
  it('every design has a place, and a place is a layer the sanitiser takes as it is', () => {
    for (const art of TATTOO_ART) for (const p of TATTOO_PLACES[tattooKind(art)]) { const at = atPlace(p, 30), l = sanitizePaintLayer({ id: 'x', type: 'tattoo', art, colours: ['#101010'], ...at })!; expect([l.region, l.at, l.mirror]).toEqual([at.region, at.at, at.mirror]); }
  });
  it('looks at what is being edited; today\'s framing is untouched', () => {
    expect(barFramingFor('face', null)).toEqual({ shot: 'face', facing: 0 }); expect(framingFor('face', null)).toEqual({ shot: 'bust', facing: null });
    const l = barFramingFor('paint', { kind: 'layer', region: 'forearmLeft' }), r = barFramingFor('paint', { kind: 'layer', region: 'forearmRight' }); expect(l.facing).toBe(-r.facing!); expect(frameShot(l.shot, 1.8, 1, l.def).radius).toBeLessThan(frameShot('full').radius / 3);
    expect(barFramingFor('paint', { kind: 'layer', region: 'torsoBack' }).facing).toBe(Math.PI); expect(BAR_SHOTS.face.distance).toBeLessThan(SHOTS.face.distance); expect(frameShot('face')).toEqual({ targetY: SHOTS.face.look * 1.8, radius: SHOTS.face.distance * 1.8, beta: SHOTS.face.beta });
  });
  it('every slider reaches a shape the finished heads have, both ways, and nothing moves at 0', () => {
    expect(shapeAmounts({})).toEqual({}); expect(shapeAmounts({ noseWide: 1 }).noseWide).toBeGreaterThan(1); expect(shapeAmounts({ faceRound: 0.5 })).toEqual({ faceRound: 0.5 }); expect(shapeAmounts({ faceLong: 0.5 })).toMatchObject({ faceLong: 0.5 });
    for (const [k, [of, by]] of Object.entries(SHAPE_TURNED)) { expect(k in FINE_SHAPES).toBe(true); expect(of in FINE_SHAPES || (KNOWN_FACE_MORPHS as readonly string[]).includes(of)).toBe(true); if (!/^eyes(Up|Down)turned$/.test(k)) expect(by).toBeLessThan(0); expect(shapeAmounts({ [k]: 1 })).toEqual({ [of]: by, ...SHAPE_ALSO[k] }); expect(humanShapes({ [k]: 1, [of]: 1 }, k)[of] ?? 0, k).toBeLessThanOrEqual(k === 'eyesSmall' || k === 'noseFlat' ? 0.3 : 0); }
    expect(slidersOf(['noseAquiline'])).toEqual(['noseAquiline', 'noseFlat']); expect(slidersOf(['faceLong'])).toEqual(['faceLong']);
  });
});
