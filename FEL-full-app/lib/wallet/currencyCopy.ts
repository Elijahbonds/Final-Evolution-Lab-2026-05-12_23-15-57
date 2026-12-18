// lib/wallet/currencyCopy.ts — LANG-PASS B10 (owner 2026-12-17, "take every recommendation"): ONE sentence per currency, used
// everywhere a currency is explained (the wallet tiles, the header chip's tooltips, the shard store intro, the emails, the
// profile's referral line). Before this, Coins were "Bought in the Coin Store" on /wallet and "earned by playing, buyable in
// the shop" on the chip; Shards were "the premium currency" in one place and "for group and 1-on-1 sessions" in another;
// Lab Credits were "Earned by training" on /wallet and "Credits" in the teen Arena.
//
// What each sentence says is what the code does today (no economy change):
//   · Lab Credits: earned by training and play (lib/wallet/reward-rules.ts, currency 'lc'); no LC is ever sold and no cash
//     on-ramp exists (app/arena/page.tsx), so "no cash value" (the 2026-10-20 referral decision's words).
//   · Coins: earned by playing (DAILY_FIRST_SESSION, dunk rules) and spent on looks and unlocks (lib/wallet/catalog.ts).
//   · Shards: earned in play and spent on group workouts and 1-on-1s (lib/wallet/purchases.ts).
// assumption: "earned" leads for all three. Coin and shard packs are sold only where the store is open, and the stores
// say that themselves through shardSaleCopy (lib/wallet/purchases.ts), so these sentences never promise or deny a sale.
// Each line stays at 12 words or fewer (tests/shop/copy.test.ts holds the wallet's lines to that).

export type CurrencyKey = 'lc' | 'coins' | 'shards';

export const CURRENCY_NAME: Record<CurrencyKey, string> = {
  lc: 'Lab Credits',
  coins: 'Coins',
  shards: 'Shards',
};

export const CURRENCY_LINE: Record<CurrencyKey, string> = {
  lc: 'Lab Credits are earned by training and playing. No cash value.',
  coins: 'Coins are earned by playing and spent on looks and unlocks.',
  shards: 'Shards are earned in play and spent on group and 1-on-1 sessions.',
};
