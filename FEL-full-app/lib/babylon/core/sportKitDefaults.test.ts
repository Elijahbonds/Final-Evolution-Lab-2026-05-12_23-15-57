import { describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { SEWN_BASEBALL } from './clothTailored';
import { BASEBALL_JERSEY, BASKETBALL_JERSEY, FALLBACK_KIT, SPORT_KIT_DEFAULTS, catalogueKitIds, sportKitDefault } from './sportKitDefaults';
import { KIT_PACKS } from './kit';
import { WEARABLES, wearablesForSlot } from '../../closet/wearable-catalog';
import { KIT_SLOTS } from './kit';

describe('sportKitDefaults (owner decision 2026-09-05: per-sport defaults)', () => {
  const ids = catalogueKitIds();

  it('draws every id in the table from the wearable catalogue, in the right slot', () => {
    const slotOf = new Map(WEARABLES.map((w) => [w.itemId, w.slot]));
    for (const [mode, kit] of Object.entries({ ...SPORT_KIT_DEFAULTS, __fallback: FALLBACK_KIT })) {
      for (const slot of KIT_SLOTS) {
        expect(ids.has(kit[slot]), `${mode}.${slot} = ${kit[slot]} is not in the catalogue`).toBe(true);
        expect(slotOf.get(kit[slot]), `${mode}.${slot} = ${kit[slot]} is a ${slotOf.get(kit[slot])}`).toBe(slot);
      }
    }
  });

  it('gives every registry mode a default (by its modeId and by its registry key) or the fallback', async () => {
    const { MODES } = await import('../modes/registry');
    for (const [key, def] of Object.entries(MODES)) {
      for (const id of [key, def.modeId]) {
        const kit = sportKitDefault(id);
        // kit-tight, owner pick (3) 2026-11-18: with kit.newJerseys on (it ships on) the court modes' top is the new basketball jersey,
        // which the kit BODY carries (kitGarmentSet.ts); it is not a Closet item, so it is the one default allowed outside the catalogue,
        // with the gi of Karate VS (art.clothGi, the owner 2026-12-29), which that mode alone fetches
        for (const slot of KIT_SLOTS) expect(ids.has(kit[slot]) || (slot === 'tops' && kit[slot] === BASKETBALL_JERSEY) || (id === 'karate-vs' && ['top_gi', 'pants_gi'].includes(kit[slot])), `${id}.${slot}`).toBe(true);
      }
    }
    expect(sportKitDefault('no_such_mode')).toBe(FALLBACK_KIT);
    expect(sportKitDefault(undefined)).toBe(FALLBACK_KIT);
    expect(sportKitDefault(null)).toBe(FALLBACK_KIT);
  });

  it('differs per sport family: combat, board and court are not one outfit', () => {
    const karate = sportKitDefault('karate'), skate = sportKitDefault('skateboard'), tennis = sportKitDefault('tennis');
    expect(karate).not.toEqual(skate);
    expect(karate).not.toEqual(tennis);
    expect(skate).not.toEqual(tennis);
    // the registry key and the harness modeId land on the same kit
    // (Karate VS with its gi off: the gi asks for the running mode's own id, which the game always hands over)
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothGi', 0); expect(sportKitDefault('karate_vs')).toBe(sportKitDefault('karate-vs')); resetFeelForTests();
    expect(sportKitDefault('snowboard_slalom')).toBe(sportKitDefault('snowboard'));
    expect(sportKitDefault('derby')).toBe(sportKitDefault('baseball'));
    expect(sportKitDefault('penalty')).toBe(sportKitDefault('soccer'));
  });

  it('the catalogue carries the garments dress-kit fits (two per slot) plus the kit-pack items', () => {
    // kit packs (kit.ts KIT_PACKS): garments skinned to the rig outside the body file, one glb each
    for (const slot of KIT_SLOTS) {
      const packed = wearablesForSlot(slot).filter((w) => w.itemId in KIT_PACKS).length;
      expect(wearablesForSlot(slot).length - packed).toBe(2);
    }
    for (const id of Object.keys(KIT_PACKS)) expect(WEARABLES.some((w) => w.itemId === id), `${id} is a pack without a catalogue entry`).toBe(true);
  });
});

// QA P1-04 (2026-09-27): the batter's Meshy jersey tore in the batting stance (skin through the back and shoulder, shards
// past the hip — lane capture of /dev/mode/derby). Data-only fallback: the derby's default top is the plain tee (captured
// in the same stance, no tear); the jersey stays sellable and a Closet pick still wins.
describe('QA P1-04: the derby default top', () => {
  // 2026-12-29: the tailor's baseball shirt tears in the same stance, at the back shoulder, on him and on her (scripts/probes/clothes-check: up to 14 %
  // of her skin beside the cloth came through). So the plain tee is the default as on main, with the new clothes on or off, until SEWN_BASEBALL is true again.
  it('is the plain tee, the new clothes on or off: both baseball shirts tear in the batting stance', () => {
    expect(SEWN_BASEBALL).toBe(false);
    expect(sportKitDefault('baseball').tops).toBe('top_lab'); expect(sportKitDefault('derby').tops).toBe('top_lab');
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothTailored', 0);
    try { expect(sportKitDefault('baseball').tops).toBe('top_lab'); } finally { resetFeelForTests(); }
    expect(catalogueKitIds().has(BASEBALL_JERSEY)).toBe(true);   // still in the catalogue
  });
});
