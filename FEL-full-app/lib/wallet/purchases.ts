/**
 * lib/wallet/purchases.ts — ONE truth for "can real money be spent here?".
 *
 * FEATURES-UX-SHOP (2026-09-08): /store said "shard packs are sold separately" while /shop/shards showed a disabled
 * placeholder on every Buy — two pages reading two different truths. Every surface that mentions buying coins or
 * shards now derives its copy from the same flag (Stripe configured or not) through the helpers below, so the copy
 * can only flip when the flag flips. Pure: no React, no network — unit-tested in purchases.test.ts.
 */

import { allowlistPermits } from '@/lib/payments/allowlist';
import { CURRENCY_LINE } from './currencyCopy';

/**
 * Real-money checkout exists only when Stripe is configured AND the B10 live-key fence
 * (VIRTUAL_PURCHASES_ENABLED) is on. Default OFF: no real-money product outside the coach store
 * sells at launch (FE PM 4:33 PM PT Oct 7). The flag read honours the PASSED env — the server
 * reads process.env; the client asks /api/v1/wallet/config.
 */
export function purchasesEnabledFromEnv(env: Record<string, string | undefined> = process.env): boolean {
  if (!Boolean(env.STRIPE_SECRET_KEY)) return false;
  const v = (env.VIRTUAL_PURCHASES_ENABLED ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}

/** Coin packs on /store: real money on, and PURCHASES_ALLOWLIST lets coins through: the answer GET /api/v1/wallet/config gives
 *  the client (that route keeps its own two calls; purchases.test.ts holds this to them), here for app/store/page.tsx's first
 *  draw (SCREEN-FIXES 2026-11-10). */
export function coinPacksOnSale(env: Record<string, string | undefined> = process.env): boolean {
  return purchasesEnabledFromEnv(env) && allowlistPermits('coins', env);
}

/** `null` = the client has not heard from the server yet — copy must stay neutral, never promise a sale or deny one. */
export type PurchasesState = boolean | null;

export interface ShardSaleCopy {
  /** Coin store subline about shards. */
  coinStoreShards: string;
  /** Shard store body line under the heading. */
  shardStoreIntro: string;
  /** The wallet page's button to the shard store. */
  walletShardButton: string;
  /** The header chip's tooltip. */
  chipShardsTitle: string;
  /** Badge next to store headings (empty when purchases are live). */
  badge: string;
  /** Shard store Buy button label (when not busy). */
  shardBuyLabel: string;
}

// HOTFIX (2026-09-24): class passes left this line when they went NOT_ON_SALE (lib/wallet/catalog.ts); the Shard Store
// was still promising them above a Buy button, the same promise the wallet's Get Shards widget made. Scans and seminars
// left it too: the movement scan is free, and Sessions books group workouts and 1-on-1s, not seminar seats.
// MIRROR-COACH P1 (2026-09-25): and "plans" left it when /workout's plans went NOT_ON_SALE (owner decision #3).
// LANG-PASS B10 (2026-12-17): the one shard sentence (lib/wallet/currencyCopy.ts). Was "Shards are the premium currency for group
// workouts & 1-on-1s."
const SHARD_ROLE = CURRENCY_LINE.shards;

export function shardSaleCopy(enabled: PurchasesState): ShardSaleCopy {
  if (enabled === true) {
    return {
      coinStoreShards: 'Top up coins, spend on unlocks. Shard packs are sold in the Shard Store.',
      shardStoreIntro: `${SHARD_ROLE} You can also buy a pack below.`,
      walletShardButton: 'Get Shards',
      chipShardsTitle: `${SHARD_ROLE} Packs are also sold in the Shard Store.`,
      badge: '',
      shardBuyLabel: 'Buy',
    };
  }
  if (enabled === false) {
    return {
      // NP-1: while real-money packs are off they are hidden, never given a placeholder label.
      coinStoreShards: 'Top up coins, spend on unlocks. Shards are earned in play (see the Shard Store).',
      shardStoreIntro: `${SHARD_ROLE} You can also convert coins in your wallet.`,
      walletShardButton: 'Shard Store',
      chipShardsTitle: SHARD_ROLE,
      badge: '',
      shardBuyLabel: '', // never shown: the packs are hidden while purchases are off
    };
  }
  return {
    coinStoreShards: 'Top up coins, spend on unlocks. Shards live in the Shard Store.',
    shardStoreIntro: SHARD_ROLE,
    walletShardButton: 'Shard Store',
    chipShardsTitle: SHARD_ROLE,
    badge: '',
    shardBuyLabel: 'Buy',
  };
}
