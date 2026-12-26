// WHAT THE CLOSET LISTS IN A SLOT (2026-12-26, the outfit pass). Until now the Wearables tab listed the coin store only
// (wearablesForSlot), so a look that was EARNED (the season pass, a chapter, the friends ladder, the Training Kit) or bought on the
// Lab Credits shelf was owned and could never be put on; `allWearablesForSlot` was called by tests alone. This is the list the tab
// shows instead (closet.wearEarned): the store's items as before, then every earned look THIS ACCOUNT OWNS. An earned look is never
// priced and never offered to someone who has not earned it (owner 2026-12-17: "Never sold for coins or money").
//
// AN ITEM THAT DRAWS NOTHING IS NOT OFFERED. A season name such as a trail, an aura or chalk dust maps to no garment, accessory or
// part yet; equipping it changed nothing on the body. Such an owned item is listed as "not wearable yet" and has no button.
// Pure: the tab, the tests and the CI suite read the same answer.
import { accessoryForWearable, partsForWearable } from './wearableAccessories';
import { allWearablesForSlot, isPurchasableWearable, wearablesForSlot, type Wearable, type WearableSlot } from './wearable-catalog';

/** How an item shows on the body: its own kit garment's colour, a code-built accessory, a part; or nothing yet. */
export type WearableDraw = 'garment' | 'accessory' | 'part' | null;
export function wearableDraw(w: Pick<Wearable, 'itemId' | 'slot'>): WearableDraw {
  if (w.slot === 'tops' || w.slot === 'shorts' || w.slot === 'shoes') return 'garment';   // the slot's garment, in the item's colour
  if (accessoryForWearable(w.itemId)) return 'accessory';
  return partsForWearable(w.itemId) ? 'part' : null;
}

export interface ShelfEntry { item: Wearable; earned: boolean; draw: WearableDraw }
/** The slot's list: the store, then the earned looks this account owns. `earnedOn` false is the list as it was. */
export function closetItemsForSlot(slot: WearableSlot, owned: ReadonlySet<string>, earnedOn = true): ShelfEntry[] {
  const store = wearablesForSlot(slot).map((item): ShelfEntry => ({ item, earned: false, draw: wearableDraw(item) }));
  if (!earnedOn) return store;
  const earned = allWearablesForSlot(slot).filter((w) => !isPurchasableWearable(w.itemId) && owned.has(w.itemId))
    .map((item): ShelfEntry => ({ item, earned: true, draw: wearableDraw(item) }));
  return [...store, ...earned];
}
/** The entries a player may put on: everything listed that draws. */
export const offeredEntries = (list: readonly ShelfEntry[]): ShelfEntry[] => list.filter((e) => e.draw !== null);
