/**
 * lib/rewards/lcCloset.ts — rw3's closet shelf: a few looks bought with LAB CREDITS (lane/rewards-b, bundle L5; owner 2026-12-17:
 * "a small closet of earned-only looks priced in Lab Credits (never sold for money)").
 *
 * WHAT IT NEVER DOES
 *   - sell for money: Lab Credits have no on-ramp (lib/lcNoOnRamp.guard.test.ts), these looks are no wallet SKU, no coin pack, no
 *     checkout, and nothing here talks to a payment provider;
 *   - sell for coins: they are not in the coin list (lib/closet/wearable-catalog.ts WEARABLES), so isPurchasableWearable says no and
 *     the coin buy route refuses them (403 not_for_sale);
 *   - sell an earned-only look: the shelf holds only its own LC_CLOSET_LOOKS; a chapter look, a friends look, a Training Kit piece or
 *     a season item is never priced here (lib/rewards/lcCloset.test.ts).
 *   - make anything stronger: looks only (CARD-SAFE-2; plan 3.7 rule 4).
 *
 * ONE CHARGE PER LOOK PER ACCOUNT. The spend is an applyLc row under `lc-closet:<itemId>:<userId>` (unique), taken under the player's
 * row lock (the daily-cap lock POST /api/sessions takes) in one transaction with the OwnedWearable grant, so any number of taps at
 * once charge once. Too few Lab Credits charges nothing (applyLc's conditional decrement).
 *
 * Off with rewards.lcCloset at 0: the shelf lists nothing and a buy is refused before anything is read.
 */
import { LC_CLOSET_LOOKS, type EarnedLook } from './earnedLooks';
import { lcClosetOn } from './switches';

/** assumption: (new) the prices, in Lab Credits. A win pays 15 (150 a day at the cap) and the streak up to 35, so a look is two to
 *  four days of play. The owner's numbers to set; nothing is sold for money at any price. */
export const LC_CLOSET_PRICES: Readonly<Record<string, number>> = {
  lc_band_lab: 150,
  lc_sleeve_lab: 200,
  lc_shorts_lab: 300,
  lc_top_lab: 500,
};

export const LC_CLOSET_REASON = 'LC_CLOSET';
export const lcClosetKey = (itemId: string, userId: string): string => `lc-closet:${itemId}:${userId}`;

export interface ShelfItem { itemId: string; slot: EarnedLook['slot']; name: string; accent: string; lc: number }

/** The shelf, as the closet lists it (empty with the switch at 0). Lab Credits only: no coin price, no money price. */
export function lcShelf(on: () => boolean = lcClosetOn): ShelfItem[] {
  if (!on()) return [];
  return LC_CLOSET_LOOKS.map((l) => ({ itemId: l.itemId, slot: l.slot, name: l.name, accent: l.accent, lc: LC_CLOSET_PRICES[l.itemId] }))
    .filter((i) => Number.isInteger(i.lc) && i.lc > 0);
}

export const lcPriceOf = (itemId: string): number | null => {
  const p = LC_CLOSET_PRICES[itemId];
  return LC_CLOSET_LOOKS.some((l) => l.itemId === itemId) && Number.isInteger(p) && p > 0 ? p : null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export interface LcClosetDeps {
  on?: () => boolean;
  lock: (tx: Db, userId: string) => Promise<void>;
  /** lib/wallet/wallet-service's applyLc, given a negative delta: a spend, funds required. */
  spendLc: (tx: Db, a: { playerId: string; delta: number; reasonCode: string; source: 'spend'; idempotencyKey: string; metadata: Record<string, unknown> }) => Promise<{ balanceAfter: number; replayed: boolean }>;
  readProfile?: (userId: string) => Promise<unknown>;
}

export type BuyResult =
  | { ok: true; itemId: string; lc: number; balanceAfter: number }
  | { ok: false; itemId: string; reason: 'off' | 'not_for_sale' | 'owned' | 'insufficient_funds' };

export async function buyLcLook(db: Db, userId: string, itemId: string, deps: LcClosetDeps): Promise<BuyResult> {
  if (!(deps.on ?? lcClosetOn)()) return { ok: false, itemId, reason: 'off' };
  const price = lcPriceOf(itemId);
  if (price == null) return { ok: false, itemId, reason: 'not_for_sale' };
  if (deps.readProfile) await deps.readProfile(userId);   // the lock reads the player row
  try {
    return await db.$transaction(async (tx: Db) => {
      await deps.lock(tx, userId);
      // owned already (this shelf's earlier buy, or a grant): nothing is charged
      if (await tx.ownedWearable.findUnique({ where: { userId_itemId: { userId, itemId } } })) return { ok: false, itemId, reason: 'owned' } as const;
      const r = await deps.spendLc(tx, {
        playerId: userId, delta: -price, reasonCode: LC_CLOSET_REASON, source: 'spend', idempotencyKey: lcClosetKey(itemId, userId),
        metadata: { itemId, lc: price },
      });
      // the key was spent before (a look returned some other way): no second charge, and the look is handed back
      await tx.ownedWearable.createMany({ data: [{ userId, itemId }], skipDuplicates: true });
      if (r.replayed) return { ok: false, itemId, reason: 'owned' } as const;
      return { ok: true, itemId, lc: price, balanceAfter: r.balanceAfter } as const;
    });
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'INSUFFICIENT_FUNDS') return { ok: false, itemId, reason: 'insufficient_funds' };
    if (code === 'P2002') return { ok: false, itemId, reason: 'owned' };
    throw e;
  }
}
