/** lane/travel, world.seams step 4: the Coast and the garden live side by side, each with its own copy of the ONE save. Neither may write an old copy back
 *  over what the other did. */
import { describe, expect, it } from 'vitest';
import { LogKeeper } from '@/lib/adventure/coast/zoneLife';
import { ZONE_CREATURES } from '@/lib/adventure/coast/zoneCreatures';
import { GardenKeeper, readBasket, readCare, withBasket, withCare } from './save';
import { freshCare } from './care';
import { adventureSavePolicy } from '@/lib/babylon/adventure/save/policy';

const NOW = 1_800_000_000_000;
const rig = () => {
  const m = new Map<string, string>(), storage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
  const o = { now: () => NOW, policy: adventureSavePolicy({ signedIn: false }), storage };
  return { coast: () => new LogKeeper(o as never), garden: () => new GardenKeeper(o as never) };
};
const CARED = { ...freshCare(NOW, true), aff: 37 }, FRUIT = { red: 2, blue: 1, gold: 0 };

describe('one save, two places', () => {
  it('without reading again, the older copy would wipe the garden (the fault this guards against)', () => {
    const r = rig(), coast = r.coast(), garden = r.garden();
    garden.update((s) => withBasket(s, FRUIT)); coast.note(ZONE_CREATURES[0].id, 1);
    expect(readBasket(r.garden().doc)).not.toEqual(FRUIT);
  });
  it('back on the Coast: what you did in the garden is still there after the next creature is logged', () => {
    const r = rig(), coast = r.coast(), garden = r.garden();
    garden.reload(); garden.update((s) => withCare(withBasket(s, FRUIT), 'partner', CARED));
    coast.reload(); expect(coast.note(ZONE_CREATURES[0].id, 2)).not.toBeNull();
    const now = r.garden().doc; expect(readBasket(now)).toEqual(FRUIT); expect(readCare(now, 'partner', NOW, true).aff).toBe(37); expect(r.coast().entries().some((e) => e.level === 2)).toBe(true);
  });
  it('a garden built while you still walked the Coast keeps the creature you logged meanwhile', () => {
    const r = rig(), coast = r.coast(), garden = r.garden();
    coast.note(ZONE_CREATURES[1].id, 1); garden.reload(); garden.update((s) => withBasket(s, FRUIT));
    expect(r.coast().entries().some((e) => e.id === ZONE_CREATURES[1].id && e.level === 1)).toBe(true);
  });
});
