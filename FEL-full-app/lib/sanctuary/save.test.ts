// The Sanctuary's save (slices 1–2, docs/SANCTUARY-PLAN.md §3.6): story flags in the Adventure save — no schema, no version bump. They
// round-trip through the REAL sanitiser and device store; junk reads as fresh; nothing outside `sanctuary.*` ever changes.
import { describe, expect, it } from 'vitest';
import { emptyAdventureSave, ADVENTURE_SAVE_MAX_BYTES } from '@/lib/babylon/adventure/contracts';
import { sanitizeAdventureSave } from '@/lib/babylon/adventure/save/save';
import { ADVENTURE_SAVE_KEY, loadAdventureSave, type SaveStorage } from '@/lib/babylon/adventure/save/deviceStore';
import { adventureSavePolicy } from '@/lib/babylon/adventure/save/policy';
import { createCreaturePartner } from '@/lib/babylon/adventure/partner/defs';
import { applyCare, freshCare } from './care';
import { BASKET_FLAG, BASKET_MAX, GardenKeeper, careFlag, decodeCare, encodeCare, readBasket, readCare, withBasket, withCare } from './save';
import { gardenRoster } from './roster';

const T0 = Date.UTC(2026, 10, 25, 9);
function memory(): SaveStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
}

describe('sanctuary save', () => {
  it('a care state survives the flag string and the real sanitiser', () => {
    const s = applyCare(freshCare(T0, true), 'play', { nowMs: T0, tSec: 0, lastSec: null }).state;
    expect(decodeCare(encodeCare(s))).toEqual(s);
    const save = withCare(emptyAdventureSave(T0), 'partner', s);
    const clean = sanitizeAdventureSave(JSON.parse(JSON.stringify(save)), T0);
    expect(readCare(clean, 'partner', T0, true)).toEqual(s);
  });

  it('junk in a flag reads as a fresh creature', () => {
    for (const junk of ['', 'x', '2|1|1|1|1|1|1', '1|500|0|0|0|0|0', '1|a|b|c|d|e|f', 42, null, '1|1|1|1|1|1'.padEnd(200, '|')]) {
      expect(decodeCare(junk)).toBeNull();
    }
    const save = { ...emptyAdventureSave(T0), story: { ...emptyAdventureSave(T0).story, flags: { [careFlag('res.gardenite')]: 'nope' } } };
    expect(readCare(save, 'res.gardenite', T0, false)).toEqual(freshCare(T0, false));
  });

  it('the basket never holds more than its cap, whatever the flag says', () => {
    const b = readBasket(withBasket(emptyAdventureSave(T0), { red: 2, blue: 1, gold: 3 }));
    expect(b).toEqual({ red: 2, blue: 1, gold: 3 });
    const over = { ...emptyAdventureSave(T0), story: { ...emptyAdventureSave(T0).story, flags: { [BASKET_FLAG]: '6|6|6' } } };
    const r = readBasket(over);
    expect(r.red + r.blue + r.gold).toBe(BASKET_MAX);
  });

  it('only sanctuary.* flags change: the partner, the story and the rest are untouched', () => {
    const base = { ...emptyAdventureSave(T0), partner: createCreaturePartner({ id: 'partner', speciesId: 'gardenite' }) };
    base.story.flags['coast.log.shellhopper'] = 2;
    const next = withBasket(withCare(base, 'partner', freshCare(T0, true)), { red: 1, blue: 0, gold: 0 });
    const { story: s1, ...rest1 } = base, { story: s2, ...rest2 } = next;
    expect(rest2).toEqual(rest1);
    expect({ ...s2, flags: {} }).toEqual({ ...s1, flags: {} });
    const added = Object.keys(s2.flags).filter((k) => !(k in s1.flags));
    expect(added.every((k) => k.startsWith('sanctuary.'))).toBe(true);
    expect(s2.flags['coast.log.shellhopper']).toBe(2);
  });

  it('a whole garden fits easily inside the save\'s size cap', () => {
    let save = { ...emptyAdventureSave(T0), partner: createCreaturePartner({ id: 'partner', speciesId: 'cinderpup' }) };
    for (const c of ['shellhopper', 'embergull', 'palmglider', 'reefstone']) save.story.flags[`coast.log.${c}`] = 2;
    for (const d of gardenRoster(save.partner, save, { residents: true })) save = withCare(save, d.id, { mood: 99.9, full: 99.9, aff: 99.9, affDay: 11.9, day: 99999, atMin: 99999999 });
    save = withBasket(save, { red: 2, blue: 2, gold: 2 });
    expect(JSON.stringify(save).length).toBeLessThan(ADVENTURE_SAVE_MAX_BYTES / 4);
  });

  it('the keeper stores through the device store and a new visit reads it back', () => {
    const storage = memory();
    const k = new GardenKeeper({ now: () => T0, policy: adventureSavePolicy({ signedIn: false }), storage });
    expect(k.canStore).toBe(true);
    const s = { ...freshCare(T0, false), aff: 33 };
    k.update((sv) => withBasket(withCare(sv, 'res.gardenite', s), { red: 0, blue: 2, gold: 0 }));
    expect(storage.map.has(ADVENTURE_SAVE_KEY)).toBe(true);
    const again = loadAdventureSave({ now: T0, storage });
    expect(readCare(again.save, 'res.gardenite', T0, false).aff).toBe(33);
    expect(readBasket(again.save).blue).toBe(2);
  });

  it('the keeper never writes over a save it could not read', () => {
    const storage = memory();
    storage.map.set(ADVENTURE_SAVE_KEY, '{not json');
    const k = new GardenKeeper({ now: () => T0, policy: adventureSavePolicy({ signedIn: false }), storage });
    expect(k.canStore).toBe(false);
    k.update((sv) => withBasket(sv, { red: 1, blue: 0, gold: 0 }));
    expect(storage.map.get(ADVENTURE_SAVE_KEY)).toBe('{not json');
  });
});

describe('sanctuary roster', () => {
  it('your partner first; the residents are the species you did not pick; visitors are the Coast creatures you met', () => {
    const save = { ...emptyAdventureSave(T0), partner: createCreaturePartner({ id: 'partner', speciesId: 'strideraptor', name: 'Zip' }) };
    save.story.flags['coast.log.embergull'] = 2;
    save.story.flags['coast.log.shellhopper'] = 1;   // only seen: not yet a visitor
    const r = gardenRoster(save.partner, save, { residents: true });
    expect(r.map((d) => d.id)).toEqual(['partner', 'res.cinderpup', 'res.gardenite', 'vis.embergull']);
    expect(r[0]).toMatchObject({ name: 'ZIP', shape: 'strider' });
    expect(gardenRoster(save.partner, save, { residents: false }).map((d) => d.id)).toEqual(['partner', 'vis.embergull']);
  });

  it('no new names: a resident is its species\' stage label, a visitor its Coast placeholder name', () => {
    const r = gardenRoster(null, { story: { ...emptyAdventureSave(0).story, flags: { 'coast.log.reefstone': 2 } } }, { residents: true });
    expect(r.map((d) => d.name)).toEqual(['Pup', 'Chick', 'Sprout', '[PLACEHOLDER] Reef Stone']);
  });
});
