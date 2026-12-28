// quality pass 9 (plan Phase 2, the builder tabs). The tab guide is data the Studio draws from: every tab has plain words
// and a reset that touches only what that tab owns.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultEquipped, defaultFace } from '@/lib/closet/wearable-catalog';
import { COSMETIC_CLAMP } from '@/lib/babylon/core/playFrame';
import { emptyCreatorDoc, type CreatorSlotV2 } from '../doc';
import { blankSlot } from '../slots';
import { sanitizeCreatorSlot } from '../sanitize';
import { CHARS_BUILDER_TABS, HEIGHT_NOTE, TAB_GUIDE, builderTabsOn, guideFor, heightWords, resetTab, tabIsAtStart } from './tabGuide';
import type { StudioTab } from './framing';

const TABS: StudioTab[] = ['face', 'hair', 'shape', 'parts', 'paint', 'clothes', 'wear', 'skins'];

/** A character with something set on every tab. */
function busy(): CreatorSlotV2 {
  const s = blankSlot({ id: 's1', label: 'NOVA', body: 'female' });
  return {
    ...s,
    base: { ...s.base, skinTone: '#AA7755', faceShape: 'Round', hairStyle: 'Afro', hairColor: '#112233', eyeColor: '#00FF00', brows: 'Arched' },
    sliders: { faceRound: 0.4 },
    frame: { heightScale: 1.03, buildScale: 0.97 },
    presentation: { scale: 1.2 },
    equipped: { ...defaultEquipped(), headwear: 'head_x', tops: 'top_other' },
    doc: {
      ...emptyCreatorDoc(),
      parts: [{ id: 'p1' } as never],
      paint: [{ id: 'l1' } as never],
      marks: [{ id: 'm1' } as never],
      clothes: [{ id: 'c1' } as never],
      colours: { jersey: '#FF0000' },
      shape: { face: { jawOpen: 0.2 }, body: { head: 1.2, legs: 1.01 }, girth: { chest: 1.3 } },
      flags: { suit: true, hide: { ears: true } },
      eyes: { glow: 0.5 },
      skin: { freckles: 0.5 } as never,   // lane/builder-bar (2026-12-25): the skin's marks, edited on the Face tab
      hair: { beard: 'full' } as never,
    },
  };
}

describe('the Studio tab guide', () => {
  it('the switch ships off', () => {
    expect(CHARS_BUILDER_TABS).toBe(0);
    expect(builderTabsOn()).toBe(false);
  });

  it('names every Studio tab once, in the Studio order, with the label its chip shows', () => {
    expect(TAB_GUIDE.map((t) => t.id)).toEqual(TABS);
    const src = readFileSync('components/closet-view.tsx', 'utf8');
    expect(src).toContain("const STUDIO_TABS: readonly StudioTab[] = ['face', 'hair', 'shape', 'parts', 'paint', 'clothes', 'wear', 'skins'];");
    for (const t of TAB_GUIDE) expect(src, t.id).toContain(`<Chip label="${t.label}" active={tab === '${t.id}'}`);
  });

  it('every tab says what it changes and what its reset does, in short plain sentences', () => {
    for (const t of TAB_GUIDE) {
      for (const line of [t.help, t.resetSays]) {
        expect(line.length, `${t.id}: ${line}`).toBeGreaterThan(15);
        expect(line.length, `${t.id}: ${line}`).toBeLessThanOrEqual(110);
        expect(line.endsWith('.'), line).toBe(true);
        // plain words: none of the engine terms the code uses
        expect(line).not.toMatch(/\b(morph|mesh|rig|bone|slot|doc|sanitis|clamp|blendshape|shader|PBR)\b/i);
      }
    }
    expect(guideFor('paint').label).toBe('Paint');
  });

  it('a reset puts back only what its own tab owns', () => {
    const b = busy();
    const fresh = blankSlot({ id: 's1', label: 'NOVA', body: 'female' });

    const face = resetTab('face', b);
    expect(face.base.skinTone).toBe(fresh.base.skinTone);
    expect(face.base.faceShape).toBe(defaultFace().faceShape);
    expect(face.base.brows).toBe(defaultFace().brows);
    expect(face.base.hairStyle).toBe('Afro');   // hair is the Hair tab's
    expect(face.base.hairColor).toBe('#112233');
    expect(face.sliders).toBeUndefined();
    expect(face.frame).toBeUndefined();   // height and build live on the Face tab
    expect(face.doc.eyes).toBeUndefined();
    expect(face.doc.skin).toBeUndefined();
    expect(face.doc.flags).toEqual({ suit: true });
    expect(face.doc.shape.face).toEqual({});
    expect(face.doc.shape.body).toEqual(b.doc.shape.body);
    expect(face.doc.parts).toBe(b.doc.parts);
    expect(face.presentation).toEqual({ scale: 1.2 });

    const hair = resetTab('hair', b);
    expect(hair.base.hairStyle).toBe(defaultFace().hairStyle);
    expect(hair.base.hairColor).toBe(fresh.base.hairColor);
    expect(hair.doc.hair).toBeUndefined();
    expect(hair.base.skinTone).toBe('#AA7755');

    const shape = resetTab('shape', b);
    expect(shape.doc.shape).toEqual({ face: { jawOpen: 0.2 }, body: {} });
    expect(shape.presentation).toBeUndefined();
    expect(shape.frame).toEqual(b.frame);   // height and build are not the Shape tab's

    expect(resetTab('parts', b).doc.parts).toEqual([]);
    expect(resetTab('parts', b).doc.paint).toBe(b.doc.paint);

    const paint = resetTab('paint', b);
    expect(paint.doc.paint).toEqual([]);
    expect(paint.doc.marks).toBeUndefined();
    expect(paint.doc.flags).toEqual({ suit: false, hide: { ears: true } });

    expect(resetTab('clothes', b).doc.clothes).toBeUndefined();

    const wear = resetTab('wear', b);
    expect(wear.equipped).toEqual(defaultEquipped());
    expect(wear.doc.colours).toEqual({});
    expect(wear.doc.paint).toBe(b.doc.paint);

    expect(resetTab('skins', b)).toBe(b);   // the card skin is kept beside the characters: the Closet clears it
    // never the name, the id or the body type
    for (const t of TABS) { const r = resetTab(t, b); expect([r.id, r.label, r.body]).toEqual(['s1', 'NOVA', 'female']); }
    // and the input is never changed in place
    expect(b).toEqual(busy());
  });

  it('resetting every tab of a busy character gives the blank character, and the result still passes the save rules', () => {
    let s = busy();
    for (const t of TABS) s = resetTab(t, s);
    const fresh = { ...blankSlot({ id: 's1', label: 'NOVA', body: 'female' }), equipped: { ...defaultEquipped() } };
    expect(s).toEqual(fresh);
    expect(sanitizeCreatorSlot(s)).not.toBeNull();
  });

  it('a tab already at its start says so (the reset button is disabled, never a button that does nothing)', () => {
    const fresh = blankSlot({ id: 's1', label: 'NOVA', body: 'male' });
    for (const t of TABS) expect(tabIsAtStart(t, fresh), t).toBe(true);
    const b = busy();
    for (const t of TABS.filter((x) => x !== 'skins')) expect(tabIsAtStart(t, b), t).toBe(false);
    expect(tabIsAtStart('skins', b, { skinCardId: 'card1' })).toBe(false);
    expect(tabIsAtStart('skins', b, { skinCardId: null })).toBe(true);
    // one tab reset reads as at its start, the others do not move
    const r = resetTab('paint', b);
    expect(tabIsAtStart('paint', r)).toBe(true);
    expect(tabIsAtStart('parts', r)).toBe(false);
  });

  it('height reads out in words, inside the cosmetic range only', () => {
    expect(heightWords(1)).toBe('Standard height');
    expect(heightWords(null)).toBe('Standard height');
    expect(heightWords(1.004)).toBe('Standard height');
    expect(heightWords(1.03)).toBe('3 percent taller than standard');
    expect(heightWords(0.965)).toBe('3.5 percent shorter than standard');
    expect(heightWords(COSMETIC_CLAMP.height[1])).toBe('4 percent taller than standard');
    expect(heightWords(2)).toBe('4 percent taller than standard');   // never more than the range allows
    expect(heightWords(0.5)).toBe('4 percent shorter than standard');
    expect(HEIGHT_NOTE).toContain('never changes how far you reach');
  });
});
