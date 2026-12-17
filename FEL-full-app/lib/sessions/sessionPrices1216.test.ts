// SESSION-PRICES-1216 (FE PM tip, Dec 16 2026): Elijah's pick, 10:34 AM PT: "Set private 1-on-1 to 6,500 shards,
// seminar seat to 1,500, group workout to 800." New file; no existing test is touched. Pins the price the /sessions
// page shows (SESSION_PRICING) to the price the book route charges (the wallet catalog), and the screen offer's number.
import { describe, expect, it } from 'vitest';
import { SESSION_PRICING } from './schedule';
import { privateSessionPriceShards } from './screenOffer';
import { getSku } from '@/lib/wallet/catalog';

describe('SESSION-PRICES-1216: session shard prices', () => {
  it('sets the /sessions prices to Elijah\'s numbers', () => {
    expect(SESSION_PRICING.private_1on1).toBe(6500);
    expect(SESSION_PRICING.seminar_seat).toBe(1500);
    expect(SESSION_PRICING.group_workout).toBe(800);
  });

  it('charges the same numbers in the wallet catalog, in shards', () => {
    expect(getSku('private_1on1')).toMatchObject({ currency: 'shards', unitPrice: 6500 });
    expect(getSku('seminar_seat')).toMatchObject({ currency: 'shards', unitPrice: 1500 });
    expect(getSku('session_group_workout')).toMatchObject({ currency: 'shards', unitPrice: 800 });
  });

  it('shows 6,500 on the screen offer card', () => {
    expect(privateSessionPriceShards()).toBe(6500);
  });
});
