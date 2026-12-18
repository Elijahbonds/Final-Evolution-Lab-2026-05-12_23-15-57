import { describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// The Shard Store reads ?session_id= from the URL; outside a mounted app router useSearchParams has nothing to read.
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: () => {} }) }));

import { CoinStore, WHERE_TO_SPEND } from './coin-store';
import { ExchangeWidget } from './exchange-widget';
import { ShardStore } from './shard-store';
import { CATALOG, COIN_STORE_PACKS } from '@/lib/wallet/catalog';
import { shardSaleCopy } from '@/lib/wallet/purchases';
import { CURRENCY_LINE } from '@/lib/wallet/currencyCopy';

// /store's "Spend Your Balance" listed every SKU on sale with a Buy button on the generic spend, and 24 of the 30 took
// the balance and delivered nothing (a wearable nobody could wear, a plan or a kit paid for twice, a session never
// booked, a retry token nothing reads). Owner decision 2026-09-24: refuse dead-end buys. /store now sells coin packs
// and points at the page that sells and delivers each thing.
describe('/store, Spend Your Balance', () => {
  const html = renderToStaticMarkup(createElement(CoinStore));

  it('offers no catalog SKU for sale: the only buttons on the page are the coin packs', () => {
    expect(html.match(/<button/g)).toHaveLength(COIN_STORE_PACKS.length);
    expect(html).not.toMatch(/>(Buy|Unlock)</);
    for (const id of Object.keys(CATALOG)) expect(html, id).not.toContain(id); // no raw SKU id either
  });

  it('points at each place the balance is really spent, and every one of them is a page', () => {
    expect(WHERE_TO_SPEND.length).toBeGreaterThan(0);
    for (const w of WHERE_TO_SPEND) {
      expect(html, w.href).toContain(`href="${w.href}"`);
      expect(html, w.href).toContain(w.what);
      expect(existsSync(new URL(`../../app${w.href}/page.tsx`, import.meta.url)), `app${w.href}/page.tsx`).toBe(true);
    }
  });

  it('no coin pack promises a retry token, which no longer exists', () => {
    expect(html).not.toMatch(/retry token/i);
    for (const p of COIN_STORE_PACKS) expect(p.blurb, p.id).not.toMatch(/retry token/i);
  });
});

describe('the copy that tells people what Shards buy', () => {
  it('the wallet Get Shards widget promises neither class passes nor scans', () => {
    const html = renderToStaticMarkup(createElement(ExchangeWidget));
    expect(html).toContain('Get Shards');
    expect(html).toContain(CURRENCY_LINE.shards); // LANG-PASS B10: the one shard sentence (was "Shards unlock group workouts and 1-on-1 sessions.")
    expect(CURRENCY_LINE.shards).toMatch(/group and 1-on-1 sessions/);
    expect(html).not.toMatch(/class pass|scans/i);
  });

  it('the Shard Store and every purchases state promise no class pass, scan or seminar either', () => {
    expect(renderToStaticMarkup(createElement(ShardStore))).not.toMatch(/class pass|scans|seminar/i);
    for (const state of [true, false, null] as const) {
      for (const line of Object.values(shardSaleCopy(state))) expect(line, String(state)).not.toMatch(/class pass|scans|seminar/i);
    }
  });

  // MIRROR-COACH P1 (2026-09-25), owner decision #3: /workout's plans are off sale, so nothing that tells people what
  // shards buy may still sell them: not the Get Shards widget, not the Shard Store, not /store's Spend Your Balance.
  it('no longer promises workout plans anywhere, and /store no longer points at /workout', () => {
    const plans = /\bplans?\b/i;
    expect(renderToStaticMarkup(createElement(ExchangeWidget))).not.toMatch(plans);
    expect(renderToStaticMarkup(createElement(ShardStore))).not.toMatch(/personali[sz]ed plan|training plan|workout plan/i);
    for (const state of [true, false, null] as const) {
      for (const line of Object.values(shardSaleCopy(state))) expect(line, String(state)).not.toMatch(plans);
    }
    expect(WHERE_TO_SPEND.map((w) => w.href)).not.toContain('/workout');
    expect(renderToStaticMarkup(createElement(CoinStore))).not.toMatch(/training plan/i);
  });
});

// SCREEN-FIXES (2026-11-10): /store jumped as it loaded (layout shift 0.421 on the every-screen rig; the budget is 0.02).
// The coin packs were drawn while the client asked whether they sell, then removed when the answer was "no". The server
// knows the answer, so /store passes it and the first draw is the final one.
describe('/store draws the coin packs, or not, from the first render', () => {
  it('with real money off, the first draw has no coin packs (nothing to remove later)', () => {
    const off = renderToStaticMarkup(createElement(CoinStore, { initialPurchasesEnabled: false }));
    expect(off).not.toContain('Coin Packs');
    expect(off.match(/<button/g) ?? []).toHaveLength(0);
  });
  it('with real money on, the first draw has them; with no answer it is as before', () => {
    expect(renderToStaticMarkup(createElement(CoinStore, { initialPurchasesEnabled: true }))).toContain('Coin Packs');
    expect(renderToStaticMarkup(createElement(CoinStore))).toContain('Coin Packs');
  });
  it('the page passes the server\'s answer, the same one the config route gives the client', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const root = join(__dirname, '..', '..');
    expect(readFileSync(join(root, 'app/store/page.tsx'), 'utf8')).toMatch(/<CoinStore initialPurchasesEnabled=\{coinPacksOnSale\(\)\} \/>/);
    // the config route keeps its own two calls (lib/payments/allowlist.test.ts reads every real-money route's source for
    // the allow list); lib/wallet/purchases.test.ts holds coinPacksOnSale to the same answer
    expect(readFileSync(join(root, 'app/api/v1/wallet/config/route.ts'), 'utf8')).toMatch(/purchasesEnabled: purchasesEnabledFromEnv\(\) && allowlistPermits\('coins'\)/);
  });
});
