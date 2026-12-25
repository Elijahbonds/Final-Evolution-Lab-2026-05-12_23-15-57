// lane/builder-bar (coordinator, 2026-12-25): "a player who picks a style must get it". The style every account is born with is worn as named only when
// the player picked it; beside it, `doc.hair.picked` is the mark. No table and no column: it lives in the saved look's own hair block.
import { describe, expect, it } from 'vitest';
import { defaultFace } from '../../closet/wearable-catalog';
import { identityFrom, type HeroBodyAnswer } from '../../babylon/core/playerIdentity';
import { CAST_ONE_CAN, HERO_ONE_CAN, ownsCut, styleWorn } from '../../babylon/core/heroOneWho';
import { emptyCreatorDoc, isEmptyCreatorDoc } from './doc';
import { START_FACES, wearFace } from './faces';
import { BORN_STYLE, pickHair, pickedOver, withHairExtras } from './hair';
import { creatorDeviceLook, foldDeviceFace } from '../localLook';
import { athleteSaveRequest } from '../lookPrivacy';
import { randomiseLook } from './randomise';
import { sanitizeCreatorDoc } from './sanitize';
import { decodeSlotCode, encodeSlotCode } from './shareCode';
import { activeLook, blankSlot, slotFace, withFace } from './slots';
import { holdCreator, type StoredFace } from './storage';

const HER: HeroBodyAnswer = { body: 'kit-female', guest: false }, adult = { uploadFace: true, uploadNumbers: true };
/** What she wears in the game with this saved face. */
const worn = (face: unknown): string => { const id = identityFrom({ look: { face } }, HER, null); return styleWorn(CAST_ONE_CAN, id.face.hairStyle, id.creator?.hair?.picked); };
/** The Closet: the tap, then the save as the route writes it. */
const tapped = (face: object, style: string): unknown => { const f = { ...defaultFace(), ...face } as StoredFace; return holdCreatorOver({ ...f, hairStyle: style, creator: pickHair(f.creator ?? emptyCreatorDoc(), style) }); };
const holdCreatorOver = (f: object): unknown => JSON.parse(JSON.stringify({ ...f, creator: undefined, ...holdCreator(f, null, adult) }));

describe('the style every account is born with', () => {
  it('a new account keeps her own braids', () => { expect(BORN_STYLE).toBe('Fade'); expect([worn(null), worn(defaultFace())]).toEqual(['Box Braids', 'Box Braids']); });
  it('an old account, saved before the mark, keeps them too, with or without other hair extras and in a slot', () => {
    const slot = { ...blankSlot({ id: 's1', label: 'A', body: 'female' }) };
    expect(worn({ ...defaultFace(), skinTone: '#6F4321', creator: { ...emptyCreatorDoc(), hair: { colour2: '#D4AF37' } } })).toBe('Box Braids');
    expect(worn({ ...slotFace(slot), creatorSlots: [slot], activeSlot: 's1' })).toBe('Box Braids');
  });
  it('a real pick is what she gets, saved and read back', () => {
    expect(worn(tapped({}, 'Fade'))).toBe('Fade'); expect(worn(tapped(tapped({}, 'Fade') as object, 'Taper'))).toBe('Taper'); expect(worn(tapped(tapped({}, 'Taper') as object, 'Fade'))).toBe('Fade'); expect(worn(tapped({}, 'Box Braids'))).toBe('Box Braids');
  });
  it('a pick made on a saved character stays with that character, share code and all', async () => {
    const slot = blankSlot({ id: 's1', label: 'A', body: 'female' }), f = slotFace(slot), next = withFace(slot, { ...f, hairStyle: 'Fade', creator: pickHair(f.creator, 'Fade') });
    const face = { ...slotFace(next), creatorSlots: [next, slot2()], activeSlot: 's1' }; expect(worn(JSON.parse(JSON.stringify(face)))).toBe('Fade'); expect(worn({ ...face, activeSlot: 's2' })).toBe('Box Braids');
    const back = await decodeSlotCode(await encodeSlotCode(next)); expect(back.ok && back.doc.hair?.picked).toBe(true);
  });
  const slot2 = () => blankSlot({ id: 's2', label: 'B', body: 'female' });
  it('the Athlete Creator hands back a whole face: a style that changed there was picked, one that did not says nothing', () => {
    const save = (previous: object, hairStyle: string): unknown => { const face = { ...defaultFace(), hairStyle }; return JSON.parse(JSON.stringify({ ...face, ...holdCreator(undefined, previous, adult, { fold: { face } }) })); };
    expect(worn(save(defaultFace(), 'Fade'))).toBe('Box Braids'); expect(worn(save({ ...defaultFace(), hairStyle: 'Taper' }, 'Fade'))).toBe('Fade'); expect(worn(save(tapped({}, 'Fade') as object, 'Fade'))).toBe('Fade');
    const s = blankSlot({ id: 's1', label: 'A', body: 'female' }); s.base = { ...s.base, hairStyle: 'Bun' }; const prev = { ...slotFace(s), creatorSlots: [s], activeSlot: 's1' };
    expect(worn(save(prev, 'Fade'))).toBe('Fade'); expect(activeLook(save(prev, 'Fade')).slot?.id).toBe('s1');
    expect(pickedOver(emptyCreatorDoc(), undefined, 'Fade').hair).toBeUndefined();
  });
  it('the Athlete Creator saw the tap: Fade picked over the Fade that was saved', () => {
    const save = (previous: object | null): unknown => { const face = defaultFace(); return JSON.parse(JSON.stringify({ ...face, ...holdCreator(undefined, previous, adult, { fold: { face, picked: true } }) })); };
    const s = blankSlot({ id: 's1', label: 'A', body: 'female' }); expect([worn(save(null)), worn(save(defaultFace())), worn(save({ ...slotFace(s), creatorSlots: [s], activeSlot: 's1' }))]).toEqual(['Fade', 'Fade', 'Fade']);
    const ask = { values: { appearance: { hairStyle: 'Fade' } }, plate: '', hairPicked: true }; expect(athleteSaveRequest({ ...ask, adult: true }).hairPicked).toBe(true); expect(athleteSaveRequest({ ...ask, adult: false })).not.toHaveProperty('hairPicked');
  });
  it('on a device that keeps the look itself, the Athlete Creator changes the character being played and wipes nothing the Closet built', () => {
    const a = { ...blankSlot({ id: 's1', label: 'A', body: 'female' }), equipped: { tops: 'top_football' } }, b = slot2(); a.doc = { ...a.doc, colours: { jersey: '#112233' } };
    const prev = { ...slotFace(a), creatorSlots: [a, b], activeSlot: 's1' } as StoredFace, next = foldDeviceFace(prev, { ...defaultFace(), hairStyle: 'Afro' }), look = activeLook(JSON.parse(JSON.stringify(next)));
    expect([look.face.hairStyle, look.doc?.colours.jersey, look.equipped?.tops, next.creatorSlots?.length]).toEqual(['Afro', '#112233', 'top_football', 2]);
    expect(worn(foldDeviceFace(prev, defaultFace(), true))).toBe('Fade'); expect(worn(foldDeviceFace(prev, defaultFace()))).toBe('Box Braids'); expect(foldDeviceFace(undefined, defaultFace())).toEqual(defaultFace());
    expect(creatorDeviceLook({ appearance: { hairStyle: 'Afro' } }, '', { face: prev }, { ...defaultFace(), hairStyle: 'Afro' }).face).toHaveProperty('creatorSlots');
  });
  it('a rolled look and a starting face are picks', () => {
    for (let i = 0, n = 0; n < 3 && i < 400; i++) { let k = i * 7919 + 1; const r = randomiseLook({ face: defaultFace(), doc: null }, [], () => { k = (k * 48271) % 2147483647; return k / 2147483647; }); if (r.face.hairStyle !== 'Fade') continue; n++; expect(r.doc?.hair?.picked).toBe(true); }
    for (const f of START_FACES) for (const her of [true, false]) { const w = wearFace(defaultFace(), emptyCreatorDoc(), f, her); expect(!!w.doc.hair?.picked).toBe(w.face.hairStyle === 'Fade'); }
  });
  it('the mark is a yes or nothing, comes off with another style, and leaves every other extra alone', () => {
    for (const bad of [1, 'yes', {}, false, null]) expect(sanitizeCreatorDoc({ ...emptyCreatorDoc(), hair: { picked: bad } })?.hair).toBeUndefined();
    const d = pickHair(withHairExtras(emptyCreatorDoc(), { beard: 'full' }), 'Fade'); expect(d.hair).toEqual({ beard: 'full', picked: true }); expect(pickHair(d, 'Afro').hair).toEqual({ beard: 'full' }); expect(isEmptyCreatorDoc(pickHair(pickHair(emptyCreatorDoc(), 'Fade'), 'Afro'))).toBe(true);
  });
  it('his own cut is the same cut, picked or not', () => { expect([ownsCut(HERO_ONE_CAN, 'Fade'), ownsCut(HERO_ONE_CAN, 'Fade', true)]).toEqual([true, true]); expect(ownsCut(CAST_ONE_CAN, 'Box Braids', true)).toBe(true); });
});
