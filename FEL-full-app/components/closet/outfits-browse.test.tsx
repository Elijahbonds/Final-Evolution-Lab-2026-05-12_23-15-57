// The Closet's outfit browse (closet.outfits). No DOM here: a server render is the first paint, and the Closet's wiring is read from
// its source (as the other tab tests do). What a tap writes is lib/outfits/wear.ts, tested in lib/outfits/outfits.test.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { defaultEquipped } from '@/lib/closet/wearable-catalog';
import { OUTFITS, getOutfit, outfitThumb, outfitsForFamily } from '@/lib/outfits/registry';
import { OUTFIT_FAMILIES, OUTFIT_FAMILY_LABELS } from '@/lib/outfits/types';
import { wearOutfit, type OutfitLook } from '@/lib/outfits/wear';
import { OutfitsBrowse, outfitLabel, type OutfitsBrowseProps } from './outfits-browse';

const bare = (): OutfitLook => ({ equipped: defaultEquipped(), clothes: [], parts: [], colours: {} });
const NONE: ReadonlySet<string> = new Set();
const render = (o: Partial<OutfitsBrowseProps> = {}) => renderToStaticMarkup(createElement(OutfitsBrowse, { body: 'male', look: bare(), owned: NONE, swing: false, onWear: () => {}, ...o }));

describe('OutfitsBrowse', () => {
  it('has a tab per family, and opens on the family of the worn outfit (the starter kit: pro athletic)', () => {
    const html = render();
    for (const f of OUTFIT_FAMILIES) expect(html).toContain(`>${OUTFIT_FAMILY_LABELS[f]}<`);
    expect(html).toMatch(/aria-selected="true"[^>]*>Pro athletic</);
    for (const o of outfitsForFamily('athletic')) expect(html).toContain(`data-outfit="${o.id}"`);
    expect(html).not.toContain('data-outfit="adventurer_first"');   // another family's set is a tap away
    expect(html).not.toContain('data-outfit="hero_one"');           // behind art.heroOne: on no shelf
  });
  it('every card has its rendered picture, its name without the owner\'s placeholder mark, and a phone-sized button', () => {
    for (const o of OUTFITS.filter((x) => x.offered)) {
      const html = render({ look: wearOutfit(bare(), o, 'male', NONE) });
      expect(html, o.id).toContain(`src="${outfitThumb(o.id, 'male')}"`);
      expect(html).toContain(outfitLabel(o));
      expect(html).not.toContain('[PLACEHOLDER]');
      expect(html).toContain('min-h-11');
    }
  });
  it('the worn set says Wearing and shows only the colours it uses, its trims and Take off', () => {
    const o = getOutfit('adventurer_first')!;
    const html = render({ look: wearOutfit(bare(), o, 'male', NONE) });
    expect(html).toMatch(/aria-selected="true"[^>]*>Adventurer</);
    expect(html).toContain('Wearing');
    for (const label of ['Main colour', 'Second colour', 'Trim colour', 'Metal colour']) expect(html).toContain(`aria-label="${label}"`);
    for (const t of o.trims) expect(html).toContain(`>${t.label}<`);
    expect(html).toContain('>Take off<');
    // the picker shows the colour the card shows, not the converted value written to the pieces
    expect(html.toLowerCase()).toContain(`value="${o.colours.primary.toLowerCase()}"`);
    const street = render({ look: wearOutfit(bare(), getOutfit('streetwear_first')!, 'female', NONE), body: 'female' });
    expect(street).not.toContain('aria-label="Metal colour"');
    expect(street).toContain(`src="${outfitThumb('streetwear_first', 'female')}"`);
  });
  it('a body an outfit is not fitted to cannot wear it', () => {
    const noFemale = OUTFITS.filter((o) => o.offered && !o.fits.female);
    for (const o of noFemale) expect(render({ body: 'female', look: wearOutfit(bare(), o, 'male', NONE) })).toContain('Not fitted to this body yet');
    expect(noFemale.length).toBe(0);   // 2026-12-26: every offered set has a female first pass
  });
  it('the Closet mounts it at the top of the Wearables tab behind closet.outfits, and lists earned looks behind closet.wearEarned', () => {
    const src = readFileSync('components/closet-view.tsx', 'utf8');
    expect(src).toMatch(/closetOutfitsOn\(\) && \(\s*<OutfitsBrowse body=\{slot\.body\} look=\{outfitLook\} owned=\{owned\} swing=\{closetOutfitSwingOn\(\)\} onWear=\{setOutfitLook\} \/>/);
    expect(src).toMatch(/closetWearEarnedOn\(\) \? closetItemsForSlot\(slot, owned\) : wearablesForSlot\(slot\)/);
    expect(src).toContain('Yours. Not wearable yet.');
  });
});
