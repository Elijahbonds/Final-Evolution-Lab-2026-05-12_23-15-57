// Make it yours (slice 4, docs/SANCTUARY-PLAN.md §4's bar): the name through the sanitiser, a look opened only by hearts (never paid,
// never random), the card's data, all in the save's own fields and story flags.
import { describe, expect, it } from 'vitest';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { createCreaturePartner } from '@/lib/babylon/adventure/partner/defs';
import { sanitizeAdventureSave } from '@/lib/babylon/adventure/save/save';
import { freshCare } from './care';
import { ACCESSORIES, TINTS, partnerCard, readLook, withLook, withPartnerName, withSince } from './custom';

const T0 = Date.UTC(2026, 10, 25, 9);
const withPartner = () => ({ ...emptyAdventureSave(T0), partner: createCreaturePartner({ id: 'partner', speciesId: 'gardenite' }) });

describe('make it yours', () => {
  it('a new name goes through the sanitiser and survives the real save; junk keeps the old name', () => {
    const s = withPartnerName(withPartner(), 'Mossy')!;
    expect(s.partner!.name).toBe('MOSSY');
    expect(sanitizeAdventureSave(JSON.parse(JSON.stringify(s)), T0).partner!.name).toBe('MOSSY');
    expect(withPartnerName(s, '   ')!.partner!.name).toBe('MOSSY');
    expect(withPartnerName(emptyAdventureSave(T0), 'x')).toBeNull();
  });

  it('every tint and accessory opens with hearts and nothing else; a locked or unknown choice is refused', () => {
    for (const x of [...TINTS, ...ACCESSORIES]) expect(Object.keys(x).sort()).toEqual(x === TINTS.find((t) => t.id === x.id) ? ['hearts', 'hex', 'id', 'label'] : ['hearts', 'id', 'label']);
    const s = withPartner();
    expect(withLook(s, { tint: 'coral', accessory: 'none' }, 79)).toBeNull();
    expect(readLook(withLook(s, { tint: 'coral', accessory: 'bell' }, 80)!)).toEqual({ tint: 'coral', accessory: 'bell' });
    expect(withLook(s, { tint: 'gold-plated', accessory: 'none' }, 100)).toBeNull();
    expect(readLook(s)).toEqual({ tint: 'element', accessory: 'none' });
  });

  it('the card: name, species, stage, hearts, the top three stats, days together', () => {
    const s = withSince(withPartner(), T0)!;
    expect(withSince(s, T0 + 9e9)).toBeNull();
    const c = partnerCard(s.partner!, { ...freshCare(T0, true), aff: 45 }, s, T0 + 3.5 * 86_400_000);
    expect(c).toMatchObject({ species: 'Gardenite', form: 'Sprout', line: null, hearts: 2, daysTogether: 3 });
    expect(c.top.map((t) => t.attr)).toEqual(['recovery', 'mental', 'flexibility']);
  });
});
