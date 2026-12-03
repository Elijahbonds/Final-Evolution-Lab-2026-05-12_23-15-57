// PASSION-2: the storefront shell's pure rules (lib/coach/storefront.ts) and its switch (lib/flags.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { isCoachStorefrontEnabled, isCoachStoreEnabled, isCoachStorePaymentsEnabled } from '../flags';
import { isCoachMarketplaceEnabled } from '../coach-business/config';
import type { CoachPackage } from '../coach-business/packages';
import type { CheckinFormRow } from './checkins/types';
import { STOREFRONT_COPY, storefrontCheckins, storefrontHref, storefrontOffers, storefrontViewer } from './storefront';

const KEYS = ['COACH_STOREFRONT_ENABLED', 'COACH_STORE_ENABLED', 'COACH_STORE_PAYMENTS_ENABLED', 'COACH_MARKETPLACE_ENABLED'] as const;
const ORIGINAL = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
afterEach(() => { for (const k of KEYS) { if (ORIGINAL[k] === undefined) delete process.env[k]; else process.env[k] = ORIGINAL[k]; } });

const NOW = new Date(2026, 11, 2);
const Y = NOW.getFullYear();

const pkg = (id: string, kind: CoachPackage['kind'], active = true): CoachPackage => ({
  id, coachId: 'c1', kind, title: `T ${id}`, summary: 'S', priceCents: 4900, includes: ['a', 'b'], capacity: 5, sessions: kind === 'session_pack' ? 4 : null, active, sortOrder: 0,
});
const form = (id: string, painCheck = false, archivedAt: string | null = null): CheckinFormRow =>
  ({ id, coachId: 'c1', title: `F ${id}`, cadence: 'weekly', painCheck, questions: [{}, {}] as unknown as CheckinFormRow['questions'], archivedAt } as CheckinFormRow);

describe('PASSION-2: COACH_STOREFRONT_ENABLED', () => {
  it('is off unset and for every falsy spelling; on only for 1/true/on/yes', () => {
    delete process.env.COACH_STOREFRONT_ENABLED;
    expect(isCoachStorefrontEnabled()).toBe(false);
    for (const v of ['', '0', 'false', 'off', 'no']) { process.env.COACH_STOREFRONT_ENABLED = v; expect(isCoachStorefrontEnabled(), v).toBe(false); }
    for (const v of ['1', 'true', ' ON ', 'yes']) { process.env.COACH_STOREFRONT_ENABLED = v; expect(isCoachStorefrontEnabled(), v).toBe(true); }
  });

  it('turning it on does not turn on the coach store, its payments, or the marketplace', () => {
    for (const k of KEYS) delete process.env[k];
    process.env.COACH_STOREFRONT_ENABLED = '1';
    expect(isCoachStoreEnabled()).toBe(false);
    expect(isCoachStorePaymentsEnabled()).toBe(false);
    expect(isCoachMarketplaceEnabled()).toBe(false);
  });
});

describe('PASSION-2: who sees what', () => {
  it('viewer bands: signed out or no year = free; teen = free; under 13 = blocked; verified adult = adult', () => {
    expect(storefrontViewer(null, false, NOW)).toBe('free');
    expect(storefrontViewer(Y - 30, false, NOW)).toBe('free');
    expect(storefrontViewer(null, true, NOW)).toBe('free');
    expect(storefrontViewer(Y - 16, true, NOW)).toBe('free');
    expect(storefrontViewer(Y - 18, true, NOW)).toBe('free'); // exactly 18 by year may still be 17
    expect(storefrontViewer(Y - 10, true, NOW)).toBe('blocked');
    expect(storefrontViewer(Y - 30, true, NOW)).toBe('adult');
  });

  it('offers: adults only, words only (no price, capacity or button), never team_fee or an inactive one', () => {
    const list = [pkg('m', 'monthly'), pkg('s', 'session_pack'), pkg('t', 'team_fee'), pkg('x', 'program', false)];
    expect(storefrontOffers('free', list)).toEqual([]);
    expect(storefrontOffers('blocked', list)).toEqual([]);
    const adult = storefrontOffers('adult', list);
    expect(adult.map((o) => o.id)).toEqual(['m', 's']);
    for (const o of adult) expect(Object.keys(o).sort()).toEqual(['id', 'includes', 'kindLabel', 'summary', 'title']);
  });

  it('check-ins: title and cadence only; archived never; the pain-check form for adults only; nothing when blocked', () => {
    const forms = [form('a'), form('p', true), form('z', false, '2026-11-01')];
    expect(storefrontCheckins('adult', forms).map((c) => c.id)).toEqual(['a', 'p']);
    expect(storefrontCheckins('free', forms).map((c) => c.id)).toEqual(['a']);
    expect(storefrontCheckins('blocked', forms)).toEqual([]);
    expect(storefrontCheckins('adult', forms)[0]).toEqual({ id: 'a', title: 'F a', cadenceLabel: 'Weekly check-in', questions: 2 });
  });

  it('F7: a non-adult sees a check-in only when painCheck is exactly false (missing, null or any other value fails closed)', () => {
    const odd = (id: string, painCheck: unknown): CheckinFormRow => ({ ...form(id), painCheck } as unknown as CheckinFormRow);
    const forms = [odd('f', false), odd('t', true), odd('u', undefined), odd('n', null), odd('s', 'false'), odd('z', 0)];
    expect(storefrontCheckins('free', forms).map((c) => c.id)).toEqual(['f']);
    expect(storefrontCheckins('blocked', forms)).toEqual([]);
    expect(storefrontCheckins('adult', forms).map((c) => c.id)).toEqual(['f', 't', 'u', 'n', 's', 'z']); // adults: unchanged
  });

  it('the storefront lives on the coach slug', () => {
    expect(storefrontHref('jane-doe')).toBe('/coach/jane-doe/storefront');
    expect(storefrontHref('a/b')).toBe('/coach/a%2Fb/storefront');
  });

  it('copy: no diagnosis or clinical claim, no income promise, no placeholder phrase', () => {
    const all = Object.values(STOREFRONT_COPY).join('\n');
    expect(all).not.toMatch(/diagnos|clinical|\bearn|income|coming soon|opens soon|\bTBD\b/i);
    for (const b of ['SMF', 'AMFS', 'MSAN', 'SOXE'].map((x) => [...x].reverse().join(''))) expect(all).not.toMatch(new RegExp(`\\b${b}\\b`, 'i'));
    expect(STOREFRONT_COPY.offersAdult).toMatch(/18 and over/);
  });
});
