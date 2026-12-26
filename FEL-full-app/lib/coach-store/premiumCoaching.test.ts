import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PREMIUM_COACHING, PREMIUM_HELD_STATUSES, afterJoin, afterLeave, canTakePremiumClient, holdsPremiumPlace, offerForNewClient,
  premiumPlacesLeft, type RosterCounts,
} from './premiumCoaching';
import { STORE_PRICES } from './storePrices';
import { FOUNDERS_PRICE_CENTS, FOUNDERS_SPOTS, STORE_OFFERS } from './storeOffers';

describe('premium coaching: the owner\'s numbers, as data', () => {
  it('is around $199 a month, 25 places, adults only, and not sellable', () => {
    expect(PREMIUM_COACHING.priceCents).toBe(19_900);
    expect(PREMIUM_COACHING.billing).toBe('month');
    expect(PREMIUM_COACHING.places).toBe(25);
    expect(PREMIUM_COACHING.buyer).toBe('verified_adult');
    expect(PREMIUM_COACHING.sellable).toBe(false);
  });

  it('carries no Stripe id', () => {
    expect(JSON.stringify(PREMIUM_COACHING)).not.toMatch(/price_|prod_|plink_/);
  });

  it('is in no price list and no offer, so nothing shows or sells it', () => {
    expect(STORE_PRICES.some((r) => r.key === PREMIUM_COACHING.key || r.priceCents === PREMIUM_COACHING.priceCents)).toBe(false);
    expect(STORE_OFFERS.some((r) => r.key === PREMIUM_COACHING.key || r.priceCents === PREMIUM_COACHING.priceCents)).toBe(false);
  });

  it('is imported by nothing but its own test', () => {
    const skip = new Set(['node_modules', '.next', '.git', 'public', 'docs']);
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
      if (skip.has(name)) return [];
      const p = join(dir, name);
      if (statSync(p).isDirectory()) return walk(p);
      return /\.(ts|tsx|mts|js|mjs)$/.test(name) ? [p] : [];
    });
    const users = ['app', 'components', 'lib', 'scripts', 'tests'].flatMap(walk)
      .filter((f) => /premiumCoaching['"]/.test(readFileSync(f, 'utf8')))
      .map((f) => f.replace(/\\/g, '/'));
    expect(users).toEqual(['lib/coach-store/premiumCoaching.test.ts']);
  }, 60_000);
});

describe('premium coaching: the places rule', () => {
  it('counts down from 25 and stops at 0', () => {
    expect(premiumPlacesLeft(0)).toBe(25);
    expect(premiumPlacesLeft(1)).toBe(24);
    expect(premiumPlacesLeft(24)).toBe(1);
    expect(premiumPlacesLeft(25)).toBe(0);
    expect(premiumPlacesLeft(26)).toBe(0);
    expect(premiumPlacesLeft(1000)).toBe(0);
  });

  it('takes the 25th client and refuses the 26th', () => {
    for (let held = 0; held < 25; held++) expect(canTakePremiumClient(held), `held ${held}`).toBe(true);
    for (const held of [25, 26, 100]) expect(canTakePremiumClient(held), `held ${held}`).toBe(false);
  });

  it('a count that is not a whole number of 0 or more reads as full', () => {
    for (const bad of [-1, 0.5, 24.9, NaN, Infinity, -Infinity, '3' as unknown as number, null as unknown as number, undefined as unknown as number]) {
      expect(premiumPlacesLeft(bad), String(bad)).toBe(0);
      expect(canTakePremiumClient(bad), String(bad)).toBe(false);
    }
  });

  it('a cap that is not a whole number of 0 or more opens no place', () => {
    for (const bad of [-1, 2.5, NaN, Infinity, '25' as unknown as number, null as unknown as number]) {
      expect(premiumPlacesLeft(0, bad), String(bad)).toBe(0);
    }
    expect(premiumPlacesLeft(0, 0)).toBe(0);
  });

  it('works for another cap', () => {
    expect(premiumPlacesLeft(3, 10)).toBe(7);
    expect(canTakePremiumClient(10, 10)).toBe(false);
  });

  it('a place is held by an active, past-due or paused membership and by nothing else', () => {
    expect([...PREMIUM_HELD_STATUSES]).toEqual(['ACTIVE', 'PAST_DUE', 'PAUSED']);
    for (const s of ['ACTIVE', 'PAST_DUE', 'PAUSED']) expect(holdsPremiumPlace(s), s).toBe(true);
    for (const s of ['PENDING', 'REFUND_DUE', 'REFUNDED', 'CANCELED', 'EXPIRED', '', 'active', null, undefined]) expect(holdsPremiumPlace(s), String(s)).toBe(false);
  });
});

describe('premium coaching: Founders are the first 10 of the 25, at $129 locked (owner, 2026-12-26)', () => {
  it('the Founders numbers are the store offer\'s own, not a second copy', () => {
    expect(PREMIUM_COACHING.foundersPlaces).toBe(FOUNDERS_SPOTS);
    expect(PREMIUM_COACHING.foundersPriceCents).toBe(FOUNDERS_PRICE_CENTS);
    expect(PREMIUM_COACHING.foundersPlaces).toBe(10);
    expect(PREMIUM_COACHING.foundersPriceCents).toBe(12_900);
    expect(PREMIUM_COACHING.foundersPlaces).toBeLessThan(PREMIUM_COACHING.places);
    const src = readFileSync('lib/coach-store/premiumCoaching.ts', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).not.toMatch(/12_?900|\b10\b/);
  });

  it('filling an empty roster: ten at $129 locked, then fifteen at $199, then full', () => {
    let c: RosterCounts = { held: 0, foundersEver: 0 };
    const prices: number[] = [];
    for (let i = 0; i < 30; i++) {
      const o = offerForNewClient(c);
      if (o.offer === 'full') break;
      prices.push(o.priceCents);
      expect(o.locked).toBe(o.offer === 'founders');
      c = afterJoin(c, o);
    }
    expect(prices).toEqual([...Array(10).fill(12_900), ...Array(15).fill(19_900)]);
    expect(c).toEqual({ held: 25, foundersEver: 10 });
    expect(offerForNewClient(c)).toEqual({ offer: 'full', placesLeft: 0, foundersLeft: 0 });
    expect(afterJoin(c, offerForNewClient(c))).toEqual(c);
  });

  it('the 10th client is a founder and the 11th is not', () => {
    expect(offerForNewClient({ held: 9, foundersEver: 9 })).toMatchObject({ offer: 'founders', priceCents: 12_900, foundersLeft: 1, placesLeft: 16 });
    expect(offerForNewClient({ held: 10, foundersEver: 10 })).toMatchObject({ offer: 'premium', priceCents: 19_900, foundersLeft: 0, placesLeft: 15 });
  });

  it('assumption: a founder who leaves frees a premium place, not a founder place', () => {
    let c: RosterCounts = { held: 10, foundersEver: 10 };
    c = afterLeave(c);                                   // a founder leaves
    expect(c).toEqual({ held: 9, foundersEver: 10 });
    expect(offerForNewClient(c)).toMatchObject({ offer: 'premium', priceCents: 19_900 });
    // and from a full roster
    c = afterLeave({ held: 25, foundersEver: 10 });
    expect(offerForNewClient(c)).toMatchObject({ offer: 'premium', placesLeft: 1 });
  });

  it('the $129 price is offered ten times in all, however people come and go', () => {
    let c: RosterCounts = { held: 0, foundersEver: 0 };
    let founders = 0;
    for (let i = 0; i < 200; i++) {
      const o = offerForNewClient(c);
      if (o.offer === 'founders') founders += 1;
      c = afterJoin(c, o);
      if (i % 3 === 0) c = afterLeave(c);
      expect(c.held).toBeLessThanOrEqual(25);
    }
    expect(founders).toBe(10);
    expect(c.foundersEver).toBe(10);
  });

  it('a full roster is full even if Founders places were never all given', () => {
    expect(offerForNewClient({ held: 25, foundersEver: 3 })).toEqual({ offer: 'full', placesLeft: 0, foundersLeft: 7 });
  });

  it('a count that cannot be trusted opens no place and gives no discount', () => {
    for (const bad of [-1, 0.5, NaN, Infinity, '3' as never, null as never, undefined as never]) {
      expect(offerForNewClient({ held: bad, foundersEver: 0 }).offer, `held ${bad}`).toBe('full');
      expect(offerForNewClient({ held: 0, foundersEver: bad }).offer, `foundersEver ${bad}`).toBe('premium');
    }
    expect(offerForNewClient(null as never).offer).toBe('full');
    expect(offerForNewClient({ held: 0, foundersEver: 99 }).offer).toBe('premium');
  });

  it('leaving never takes the count under zero or gives a Founders place back', () => {
    expect(afterLeave({ held: 0, foundersEver: 4 })).toEqual({ held: 0, foundersEver: 4 });
  });
});
