// The outfit system's rules (owner decision card 2026-12-26): the registry is sound, a whole set swaps for a whole set, nothing an
// account does not own is put on it, what is worn can be read back from the look, and nothing saved changes shape.
import { describe, expect, it } from 'vitest';
import { defaultEquipped, getWearable } from '@/lib/closet/wearable-catalog';
import { MAX_CLOTHES, type CreatorCloth, type CreatorPart } from '@/lib/creator/look/doc';
import { sanitizeCreatorDoc } from '@/lib/creator/look/sanitize';
import { emptyCreatorDoc } from '@/lib/creator/look/doc';
import { OUTFITS, OUTFIT_CEILING, getOutfit, outfitsForFamily } from './registry';
import { OUTFIT_FAMILIES, type OutfitDef } from './types';
import { MAX_OUTFIT_PARTS, overBudget, placeholderNames, validateOutfit, validateRegistry } from './validate';
import { canWearOutfit, fitFor, fitsBody, fromPipe, isOutfitPieceId, outfitColours, outfitPieces, removeOutfit, toPipe, wearOutfit, wornOutfit, type OutfitLook } from './wear';

const bare = (): OutfitLook => ({ equipped: defaultEquipped(), clothes: [], parts: [], colours: {} });
const NONE: ReadonlySet<string> = new Set();
const built = OUTFITS.filter((o) => o.fits.male.kind === 'built');

describe('the outfit registry', () => {
  it('is sound: every outfit passes its own rules, ids and codes are unique, every family has a shelf', () => {
    expect(validateRegistry(OUTFITS)).toEqual([]);
    for (const f of OUTFIT_FAMILIES) expect(outfitsForFamily(f).length, f).toBeGreaterThan(0);
  });
  it('codes and ids are append only: the ones shipped on 2026-12-26 are still here, unchanged', () => {
    const shipped: Record<string, string> = { starter_kit: 'k0', athletic_first: 'a1', adventurer_first: 'v1', fighter_first: 'f1', streetwear_first: 's1', hero_one: 'h1' };
    for (const [id, code] of Object.entries(shipped)) expect(getOutfit(id)?.code, id).toBe(code);
  });
  it('every invented name is marked for the owner', () => {
    // TEST CHANGED (owner, decision card 2026-12-26: the four first sets are named): was toHaveLength(OUTFITS.length), every name a
    // placeholder. The owner's four carry no mark; the two still invented keep theirs.
    expect(placeholderNames(OUTFITS)).toEqual(['starter_kit: [PLACEHOLDER] Starter Kit', 'hero_one: [PLACEHOLDER] Tailored Game Day']);
    expect(['athletic_first', 'adventurer_first', 'fighter_first', 'streetwear_first'].map((id) => getOutfit(id)?.name)).toEqual(['Tip-Off Set', 'Wayfarer Coat', 'First Form', 'After Hours']);
  });
  it('names no item that does not exist, and the finished set stays off the shelves behind its knob', () => {
    for (const o of OUTFITS) for (const fit of [o.fits.male, o.fits.female]) {
      if (!fit || fit.kind === 'finished') continue;
      for (const id of Object.values(fit.equipped ?? {})) if (id) expect(getWearable(id), `${o.id} ${id}`).not.toBeNull();
    }
    for (const id of OUTFITS.flatMap((o) => o.requires)) expect(getWearable(id), id).not.toBeNull();
    const hero = getOutfit('hero_one')!;
    expect(hero.offered).toBe(false);
    expect(fitFor(hero, 'male')).toMatchObject({ kind: 'finished', knob: 'art.heroOne', modes: ['onevone'] });
    expect(fitsBody(hero, 'female')).toBe(false);
    expect(fitsBody(hero, 'scan')).toBe(false);
  });
  it('the validator catches a bad outfit: too many pieces, a rigid shape that swings, a budget past the brief', () => {
    const base = getOutfit('adventurer_first')!;
    const male = base.fits.male as Extract<OutfitDef['fits']['male'], { kind: 'built' }>;
    const tooMany: OutfitDef = { ...base, fits: { male: { ...male, pieces: [...male.pieces, ...male.pieces] }, female: null } };
    expect(validateOutfit(tooMany).join(' ')).toMatch(/pieces, the builder takes/);
    const rigid: OutfitDef = { ...base, fits: { male: { ...male, swing: [{ shape: 'box', bone: 'Hips', pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], colour: 'primary', finish: 'matte', mirror: false, swing: 1 }] }, female: null } };
    expect(validateOutfit(rigid).join(' ')).toMatch(/cannot swing/);
    const bone: OutfitDef = { ...base, fits: { male: { ...male, parts: [{ shape: 'belt', bone: 'Tail' as never, pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], colour: 'primary', finish: 'matte', mirror: false }] }, female: null } };
    expect(validateOutfit(bone).join(' ')).toMatch(/not one of the 22/);
    const fat: OutfitDef = { ...base, budget: { ...base.budget, mobile: { tris: OUTFIT_CEILING.mobile.tris + 1, draws: 9, textureMB: 99 } } };
    expect(validateOutfit(fat).filter((m) => /over the art brief/.test(m))).toHaveLength(3);
    expect(overBudget(base, { adventurer_first: { male: { mobile: { tris: base.budget.mobile.tris + 1, draws: 1, textureMB: 0 } } } })).toHaveLength(1);
    expect(overBudget(base, {})).toEqual([]);
  });
});

describe('wearing an outfit', () => {
  it('puts the whole set on and takes every other code-built piece off; the player\'s own parts stay', () => {
    const mine: CreatorCloth = { id: 'c1', kind: 'top', style: 'tee', colour: '#FF0000' };
    const part: CreatorPart = { id: 'p1', shape: 'horn', bone: 'Head', pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], colour: '#FFFFFF', finish: 'matte', mirror: false };
    for (const o of built) {
      const look = wearOutfit({ ...bare(), clothes: [mine], parts: [part] }, o, 'male', NONE);
      expect(look.clothes.every((c) => isOutfitPieceId(c.id)), o.id).toBe(true);
      expect(look.clothes).toHaveLength((o.fits.male as { pieces: unknown[] }).pieces.length);
      expect(look.parts.find((p) => p.id === 'p1')).toBeTruthy();
      expect(new Set([...look.clothes, ...look.parts].map((x) => x.id)).size).toBe(look.clothes.length + look.parts.length);
      // swapping to another set leaves nothing of this one behind
      const next = wearOutfit(look, built[(built.indexOf(o) + 1) % built.length], 'male', NONE);
      expect([...next.clothes, ...next.parts].some((x) => x.id.startsWith(`zo${o.code}`)), o.id).toBe(built.length === 1);
    }
  });
  it('survives the look sanitiser unchanged: every piece and part is in the saved shape already', () => {
    for (const o of built) for (const body of ['male', 'female'] as const) {
      const made = outfitPieces(o, body, null, true);
      const doc = sanitizeCreatorDoc({ ...emptyCreatorDoc(), clothes: made.clothes, parts: made.parts });
      expect(doc.clothes ?? [], `${o.id} ${body}`).toHaveLength(made.clothes.length);
      expect(doc.clothes?.map((c) => c.id)).toEqual(made.clothes.map((c) => c.id));
      expect(doc.parts.map((p) => p.id)).toEqual(made.parts.map((p) => p.id));
      expect(made.clothes.length).toBeLessThanOrEqual(MAX_CLOTHES);
      expect(made.parts.length).toBeLessThanOrEqual(MAX_OUTFIT_PARTS);
    }
  });
  it('reads the worn outfit, its trim and its colours back from the look', () => {
    for (const o of OUTFITS.filter((x) => x.fits.male.kind !== 'finished')) for (const t of o.trims) {
      const pick = { trim: t.id, colours: { primary: '#123456' } };
      const worn = wornOutfit(wearOutfit(bare(), o, 'male', NONE, pick), OUTFITS, 'male');
      expect(worn?.outfit.id, o.id).toBe(o.id);
      expect(worn?.trim).toBe(t.id);
      // 8 bits of linear light cannot hold every dark sRGB value: the colour read back is within a few steps of the one picked
      for (const i of [1, 3, 5]) expect(Math.abs(parseInt(worn!.colours.primary!.slice(i, i + 2), 16) - parseInt('#123456'.slice(i, i + 2), 16))).toBeLessThanOrEqual(6);
    }
    expect(wornOutfit({ ...bare(), equipped: { ...defaultEquipped(), tops: 'top_bonds' } }, OUTFITS, 'male')).toBeNull();
  });
  it('a set with a piece taken off is no longer that set; taking the outfit off leaves the worn items', () => {
    const o = getOutfit('adventurer_first')!;
    const look = wearOutfit(bare(), o, 'male', NONE);
    expect(wornOutfit({ ...look, clothes: look.clothes.slice(1) }, OUTFITS, 'male')).toBeNull();
    const off = removeOutfit(look);
    expect(off.clothes).toEqual([]);
    expect(off.parts).toEqual([]);
    expect(off.equipped).toEqual(defaultEquipped());
  });
  it('swinging pieces go on only when asked, and are the bendable shapes', () => {
    const o = getOutfit('adventurer_first')!;
    const still = outfitPieces(o, 'male', null, false), moving = outfitPieces(o, 'male', null, true);
    expect(still.parts.some((p) => p.swing)).toBe(false);
    expect(moving.parts.filter((p) => p.swing).length).toBeGreaterThan(0);
    expect(wornOutfit(wearOutfit(bare(), o, 'male', NONE, null, true), OUTFITS, 'male')?.swing).toBe(true);
  });
  it('never dresses an account in an item it does not own, and an owned top, short or shoe still resolves', () => {
    const needs: OutfitDef = { ...getOutfit('starter_kit')!, id: 'needs_bonds', code: 'zz', requires: ['top_bonds'], fits: { male: { kind: 'kit', equipped: { tops: 'top_bonds', shorts: 'shorts_court' } }, female: null } };
    expect(canWearOutfit(needs, NONE)).toBe(false);
    expect(canWearOutfit(needs, new Set(['top_bonds']))).toBe(true);
    expect(wearOutfit(bare(), needs, 'male', NONE).equipped.tops).toBe('top_lab');            // not owned: the worn top stays
    expect(wearOutfit(bare(), needs, 'male', new Set(['top_bonds'])).equipped.tops).toBe('top_bonds');
    // a built set leaves the worn items alone: the kit garment under it comes back when the set comes off
    const own = { ...bare(), equipped: { ...defaultEquipped(), tops: 'top_bonds', shoes: 'shoes_evo' } };
    expect(removeOutfit(wearOutfit(own, getOutfit('fighter_first')!, 'male', new Set(['top_bonds', 'shoes_evo']))).equipped).toEqual(own.equipped);
    for (const o of OUTFITS.filter((x) => x.offered)) expect(canWearOutfit(o, NONE), `${o.id} is free`).toBe(true);
  });
  it('colours: a bad pick falls back to the outfit\'s own; the true-colour conversion round-trips', () => {
    const o = getOutfit('athletic_first')!;
    expect(outfitColours(o, { colours: { primary: 'red' as never, trim: '#abcdef' } })).toMatchObject({ primary: o.colours.primary.toUpperCase(), trim: '#ABCDEF' });
    for (const hex of ['#000000', '#FFFFFF', '#16233F', '#B3122B', '#808080']) {
      const back = fromPipe(toPipe(hex));
      for (const i of [1, 3, 5]) expect(Math.abs(parseInt(back.slice(i, i + 2), 16) - parseInt(hex.slice(i, i + 2), 16))).toBeLessThanOrEqual(6);
    }
    expect(toPipe('#808080')).toBe('#373737');   // mid grey is 21.6 % linear
  });
  it('the scanned body wears the male fit, a body with no fit of its own falls back to it', () => {
    const o = getOutfit('athletic_first')!;
    expect(fitFor(o, 'scan')).toBe(o.fits.male);
    expect(fitFor(o, 'female')).toBe(o.fits.female);
    expect(fitFor({ ...o, fits: { ...o.fits, female: null } }, 'female')).toBe(o.fits.male);
  });
});
