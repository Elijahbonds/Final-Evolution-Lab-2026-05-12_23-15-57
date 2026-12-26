import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PREMIUM_COACHING, PREMIUM_HELD_STATUSES, canTakePremiumClient, holdsPremiumPlace, premiumPlacesLeft } from './premiumCoaching';
import { STORE_PRICES } from './storePrices';
import { STORE_OFFERS } from './storeOffers';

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
    expect(Object.keys(STORE_OFFERS)).not.toContain(PREMIUM_COACHING.key);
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
