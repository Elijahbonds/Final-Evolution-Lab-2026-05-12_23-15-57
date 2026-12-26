// The Closet's slot lists (closet.wearEarned): an earned look you own can be worn, one you do not own is not shown, nothing earned is
// ever priced, and an item that draws nothing is never offered.
import { describe, expect, it } from 'vitest';
import { ALL_EARNED_LOOKS, LC_CLOSET_LOOKS } from '@/lib/rewards/earnedLooks';
import { ALL_SEASON_WEARABLES } from '@/lib/season/golden-hour';
import { closetItemsForSlot, offeredEntries, wearableDraw } from './closetShelf';
import { canEquip } from './ownership';
import { SLOTS, WEARABLES, allWearablesForSlot, isPurchasableWearable, wearablesForSlot } from './wearable-catalog';
import { wornPartsForEquipped } from './wearableAccessories';

describe('closetItemsForSlot', () => {
  it('with nothing earned (or the switch off) it is exactly the store list, in order', () => {
    for (const slot of SLOTS) {
      expect(closetItemsForSlot(slot, new Set()).map((e) => e.item.itemId)).toEqual(wearablesForSlot(slot).map((w) => w.itemId));
      const all = new Set(allWearablesForSlot(slot).map((w) => w.itemId));
      expect(closetItemsForSlot(slot, all, false).map((e) => e.item.itemId)).toEqual(wearablesForSlot(slot).map((w) => w.itemId));
    }
  });
  it('an earned look the account owns is listed after the store items; one it does not own is not', () => {
    for (const look of [...ALL_EARNED_LOOKS, ...ALL_SEASON_WEARABLES]) {
      const mine = closetItemsForSlot(look.slot, new Set([look.itemId]));
      const e = mine.find((x) => x.item.itemId === look.itemId);
      expect(e?.earned, look.itemId).toBe(true);
      expect(mine.indexOf(e!)).toBeGreaterThanOrEqual(wearablesForSlot(look.slot).length);
      expect(canEquip(look.itemId, new Set([look.itemId]))).toBe(true);
      expect(closetItemsForSlot(look.slot, new Set()).some((x) => x.item.itemId === look.itemId)).toBe(false);
    }
  });
  it('nothing earned is ever purchasable: the Lab Credits looks and the season looks carry no coin price', () => {
    for (const look of [...ALL_EARNED_LOOKS, ...ALL_SEASON_WEARABLES]) expect(isPurchasableWearable(look.itemId), look.itemId).toBe(false);
    for (const slot of SLOTS) for (const e of closetItemsForSlot(slot, new Set(allWearablesForSlot(slot).map((w) => w.itemId)))) {
      expect(e.earned).toBe(!WEARABLES.some((w) => w.itemId === e.item.itemId));
      if (e.earned) expect(e.item.coinPrice).toBe(0);
    }
  });
  it('every Lab Credits shelf look draws, so "wear it in your gear" is true of each of them', () => {
    for (const look of LC_CLOSET_LOOKS) expect(wearableDraw(look), look.itemId).not.toBeNull();
  });
  it('every store item draws; an item that draws nothing is listed and not offered', () => {
    for (const w of WEARABLES) expect(wearableDraw(w), w.itemId).not.toBeNull();
    const dust = ALL_SEASON_WEARABLES.find((w) => /Chalk Dust/.test(w.name))!;
    const list = closetItemsForSlot(dust.slot, new Set([dust.itemId]));
    expect(list.find((e) => e.item.itemId === dust.itemId)?.draw).toBeNull();
    expect(offeredEntries(list).some((e) => e.item.itemId === dust.itemId)).toBe(false);
  });
  it('the season visor now draws: the store visor\'s shape in its own colour', () => {
    const visor = ALL_SEASON_WEARABLES.find((w) => /Visor/.test(w.name))!;
    expect(wearableDraw(visor)).toBe('part');
    const parts = wornPartsForEquipped({ headwear: visor.itemId });
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({ shape: 'visor', bone: 'Head', colour: visor.accent.toUpperCase() });
  });
  it('the names that draw nothing yet, so the list for the owner stays true', () => {
    const none = new Set([...ALL_SEASON_WEARABLES, ...ALL_EARNED_LOOKS].filter((w) => wearableDraw(w) === null).map((w) => w.name));
    expect([...none].sort()).toEqual(['Boardwalk Grip Tape', 'Copper Sun Emblem Set', 'Golden Hour Glow Trail', 'Horizon Pulse Aura', 'Sandline Ankle Tape', 'Sunset Chalk Dust', 'Twilight Ripple Gloves']);
  });
});
