/**
 * lane/rewards-a (owner 2026-12-17, rewards calls rw2 and "include sharing the game"): the EARNED-ONLY looks a story chapter
 * and the friends ladder hand out. Like the season pass cosmetics they are real wearables that resolve in the closet
 * (lib/closet/wearable-catalog.ts getWearable, allWearablesForSlot) so a granted one can be worn, and they are NEVER listed:
 * not in WEARABLES, so isPurchasableWearable says no, the coin store never shows them, and nothing sells them for money.
 * The grant is an OwnedWearable row (userId + itemId unique), so a second grant of the same look is a no-op.
 *
 * Every name is a [PLACEHOLDER] until the owner names it. A name with "wristband", "headband" or "sleeve" in it renders as
 * that accessory (lib/closet/wearableAccessories.ts reads the name); the others show in the closet by their accent.
 */

import type { WearableSlot } from '@/lib/closet/wearable-catalog';

export interface EarnedLook {
  itemId: string;
  slot: WearableSlot;
  name: string;
  accent: string;
  /** Where it comes from, for the closet line and the tests. lane/rewards-b: 'training' (the Training Kit, R12) and 'closet' (rw3's
   *  shelf bought with Lab Credits, lib/rewards/lcCloset.ts). */
  from: 'chapter' | 'friends' | 'training' | 'closet';
}

/** One look per story chapter (rw2: "one chapter cosmetic"). */
export const CHAPTER_LOOKS: Readonly<Record<string, EarnedLook>> = {
  ch01: { itemId: 'earned_ch01_wristband', slot: 'accessory', name: '[PLACEHOLDER] Chapter 1 Wristband', accent: '#FFB347', from: 'chapter' },
  ch02: { itemId: 'earned_ch02_headband', slot: 'headwear', name: '[PLACEHOLDER] Chapter 2 Headband', accent: '#5AC8FA', from: 'chapter' },
};

/** The friends ladder (R31): a look at 1, 3, 5 and 10 friends who finish week one. The Neon Visor (the sign-up referral's
 *  card avatar, lib/marketing/referral.ts) comes before rung 1 and is unchanged. */
export const FRIENDS_LADDER: readonly { friends: number; look: EarnedLook }[] = [
  { friends: 1, look: { itemId: 'earned_friends_1_sleeve', slot: 'accessory', name: '[PLACEHOLDER] Friends Sleeve', accent: '#00E5FF', from: 'friends' } },
  { friends: 3, look: { itemId: 'earned_friends_3_headband', slot: 'headwear', name: '[PLACEHOLDER] Friends Headband', accent: '#00FF9D', from: 'friends' } },
  { friends: 5, look: { itemId: 'earned_friends_5_shoes', slot: 'shoes', name: '[PLACEHOLDER] Friends Trainers', accent: '#C79BFF', from: 'friends' } },
  { friends: 10, look: { itemId: 'earned_friends_10_top', slot: 'tops', name: '[PLACEHOLDER] Friends Jersey', accent: '#FFD700', from: 'friends' } },
];

/** lane/rewards-b (rewards plan R12, owner 2026-12-17 rw1): the Training Kit, a look at 1, 2, 4 and 8 training weeks (3 training days
 *  in a Monday-to-Sunday week; 8 is Camp's 8-week cycle). Earned only by training: never priced, never listed, never sold. */
export const TRAINING_KIT: readonly { weeks: number; look: EarnedLook }[] = [
  { weeks: 1, look: { itemId: 'earned_kit_1_wristband', slot: 'accessory', name: '[PLACEHOLDER] Training Wristband', accent: '#00FF9D', from: 'training' } },
  { weeks: 2, look: { itemId: 'earned_kit_2_headband', slot: 'headwear', name: '[PLACEHOLDER] Training Headband', accent: '#00E5FF', from: 'training' } },
  { weeks: 4, look: { itemId: 'earned_kit_4_shorts', slot: 'shorts', name: '[PLACEHOLDER] Training Shorts', accent: '#A855F7', from: 'training' } },
  { weeks: 8, look: { itemId: 'earned_kit_8_jersey', slot: 'tops', name: '[PLACEHOLDER] Training Jersey', accent: '#FFD700', from: 'training' } },
];

/** lane/rewards-b (owner 2026-12-17 rw3: "a small closet of earned-only looks priced in Lab Credits, never sold for money"): the
 *  shelf. Lab Credits are earned only (lib/lcNoOnRamp.guard.test.ts), so these are bought with play, never with money, and never
 *  with coins: they are not in the coin list (WEARABLES). The prices are lib/rewards/lcCloset.ts LC_CLOSET_PRICES. */
export const LC_CLOSET_LOOKS: readonly EarnedLook[] = [
  { itemId: 'lc_band_lab', slot: 'headwear', name: '[PLACEHOLDER] Lab Credit Headband', accent: '#5AC8FA', from: 'closet' },
  { itemId: 'lc_sleeve_lab', slot: 'accessory', name: '[PLACEHOLDER] Lab Credit Sleeve', accent: '#FFB347', from: 'closet' },
  { itemId: 'lc_shorts_lab', slot: 'shorts', name: '[PLACEHOLDER] Lab Credit Shorts', accent: '#00FF9D', from: 'closet' },
  { itemId: 'lc_top_lab', slot: 'tops', name: '[PLACEHOLDER] Lab Credit Tee', accent: '#C79BFF', from: 'closet' },
];

export const ALL_EARNED_LOOKS: readonly EarnedLook[] = [
  ...Object.values(CHAPTER_LOOKS), ...FRIENDS_LADDER.map((r) => r.look),
  ...TRAINING_KIT.map((r) => r.look), ...LC_CLOSET_LOOKS,   // lane/rewards-b
];

const BY_ID = new Map(ALL_EARNED_LOOKS.map((l) => [l.itemId, l]));

export function getEarnedLook(itemId: string): EarnedLook | undefined {
  return BY_ID.get(itemId);
}
