// SCREEN-OFFER-1 (FE PM 2026-12-12, Elijah's pick): "Book a private session with Elijah" (paid in shards) at the end of
// an adult's Quick Screen results. New file; no existing test is touched. Off by default; only while the coach store is
// off (that is when /sessions has the private 1-on-1 section); a verified adult AND an 18+ answer; kids see nothing new.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ResultsView } from '@/app/play/mirror/assess/_components/results-view';
import { gradeSession } from '@/lib/assess/runner';
import { cmj, kneeWall, ohsFront, ohsSide, singleLegSquat, syntheticCalibration } from '@/lib/assess/replay';
import { isScreenOfferEnabled } from '@/lib/flags';
import { getSku } from '@/lib/wallet/catalog';
import { summarize, type ScreenSummary } from '@/lib/screen/checks';
import { AGE_BANDS, isKid, type AgeBand } from '@/lib/screen/age';
import {
  SCREEN_OFFER_HREF, SCREEN_OFFER_KEY, SCREEN_OFFER_TITLE, SCREEN_OFFER_TOP_UP_HREF,
  privateSessionPriceShards, screenOfferFor, type ScreenOffer,
} from './screenOffer';

const cal = syntheticCalibration();
const SUMMARY: ScreenSummary = summarize(gradeSession({
  calibration: cal, T1: { front: ohsFront({ kneeInL: 0.06 }).frames, side: ohsSide().frames },
  T2: { left: kneeWall('left').frames, right: kneeWall('right', { tibiaMax: 38.5 }).frames },
  T3: { left: singleLegSquat('left').frames, right: singleLegSquat('right').frames },
  T5: cmj([0, 1, 2].map(() => ({ heightM: 0.42 }))).frames,
}))!;
const view = (age: AgeBand | null, o: { offer?: ScreenOffer | null; train?: string | null } = {}) =>
  renderToStaticMarkup(createElement(ResultsView, {
    summary: SUMMARY, age, onClear: () => {}, onRunAgain: () => {},
    ...(o.train !== undefined ? { trainWithElijahHref: o.train } : {}),
    ...(o.offer !== undefined ? { offer: o.offer } : {}),
  }));
const env = ({ offer = true, store = false } = {}) => {
  vi.stubEnv('SCREEN_OFFER_ENABLED', offer ? 'true' : '');
  vi.stubEnv('COACH_STORE_ENABLED', store ? 'true' : '');
};
const PRICE = getSku('private_1on1')!.unitPrice;
const ADULT = { adult: true, privateOpen: true, shards: PRICE } as const;
const KID_BANDS = AGE_BANDS.filter((a) => isKid(a));
const offerWith = (shards: number | null) => { env(); return screenOfferFor({ ...ADULT, shards })!; };

afterEach(() => { vi.unstubAllEnvs(); });

describe('the switch', () => {
  it('is off by default', () => {
    vi.stubEnv('SCREEN_OFFER_ENABLED', '');
    expect(isScreenOfferEnabled()).toBe(false);
  });
  it('off → no offer, even for a verified adult', () => {
    env({ offer: false });
    expect(screenOfferFor(ADULT)).toBeNull();
  });
  it('coach store on → no offer (/sessions then hands private 1-on-1s to the store)', () => {
    env({ store: true });
    expect(screenOfferFor(ADULT)).toBeNull();
  });
});

describe('who gets it (server side)', () => {
  it('switch on + verified adult + private booking open → the one offer', () => {
    env();
    const o = screenOfferFor(ADULT)!;
    expect(o.key).toBe(SCREEN_OFFER_KEY);
    expect(o.title).toBe(SCREEN_OFFER_TITLE);
    expect(o.href).toBe(SCREEN_OFFER_HREF);
  });
  it('not a verified adult (signed out, under 18, unknown age) → null', () => {
    env();
    expect(screenOfferFor({ ...ADULT, adult: false })).toBeNull();
  });
  it('private booking closed → null (the card never leads to a closed section)', () => {
    env();
    expect(screenOfferFor({ ...ADULT, privateOpen: false })).toBeNull();
  });
});

describe('the offer itself', () => {
  it('is the private 1-on-1 the book route sells, at the catalog price', () => {
    expect(SCREEN_OFFER_KEY).toBe('private_1on1');
    expect(getSku(SCREEN_OFFER_KEY)?.currency).toBe('shards');
    expect(privateSessionPriceShards()).toBe(PRICE);                // /sessions' number is the one the book route charges
    expect(offerWith(PRICE).priceShards).toBe(PRICE);
  });
  it('enough shards → no shortfall line, no wallet link', () => {
    const o = offerWith(PRICE);
    expect(o.shortShards).toBeNull();
    expect(o.topUpHref).toBeNull();
  });
  it('short → how many more, and the existing wallet page', () => {
    const o = offerWith(PRICE - 100);
    expect(o.shortShards).toBe(100);
    expect(o.topUpHref).toBe(SCREEN_OFFER_TOP_UP_HREF);
    expect(SCREEN_OFFER_TOP_UP_HREF).toBe('/wallet');
  });
  it('balance unknown → no shortfall line (the book route still checks the balance)', () => {
    expect(offerWith(null).shortShards).toBeNull();
  });
  it('no catalog price → no number on the card', () => {
    const o: ScreenOffer = { ...offerWith(PRICE), priceShards: null };
    const h = view('18+', { offer: o });
    expect(h).toContain(SCREEN_OFFER_TITLE);
    expect(h).not.toContain('data-screen-offer-price');
    expect(h).not.toMatch(/\d+ shards/);
  });
});

describe('the results screen', () => {
  it('18+ with an offer → exactly one card, its price, and links only to /sessions', () => {
    const h = view('18+', { offer: offerWith(PRICE) });
    expect(h.match(/data-screen-offer="/g)).toHaveLength(1);
    expect(h).toContain(`${PRICE.toLocaleString('en-US')} shards`);
    const card = h.slice(h.indexOf('data-screen-offer="'), h.indexOf('</section>', h.indexOf('data-screen-offer="')));
    expect(card.match(/href="([^"]+)"/g)).toEqual([`href="${SCREEN_OFFER_HREF}"`]);
    expect(h).not.toMatch(/checkout|stripe/i);
  });
  it('18+ and short → the card adds the wallet link, nothing else', () => {
    const h = view('18+', { offer: offerWith(0) });
    const card = h.slice(h.indexOf('data-screen-offer="'), h.indexOf('</section>', h.indexOf('data-screen-offer="')));
    expect(card.match(/href="([^"]+)"/g)).toEqual([`href="${SCREEN_OFFER_HREF}"`, `href="${SCREEN_OFFER_TOP_UP_HREF}"`]);
    expect(card).toContain(`You need ${PRICE.toLocaleString('en-US')} more shards`);
  });
  it.each(KID_BANDS.map((a) => [a]))('%s → no card, no price, no booking link, no wallet link, no parent line', (age) => {
    const h = view(age, { offer: offerWith(0) });
    expect(h).not.toContain('data-screen-offer');
    expect(h).not.toContain('shards');
    expect(h).not.toContain(`href="${SCREEN_OFFER_HREF}"`);
    expect(h).not.toContain(`href="${SCREEN_OFFER_TOP_UP_HREF}"`);
    expect(h).not.toMatch(/show (a|your) (parent|grown-up)/i);
    expect(h).toBe(view(age));                                     // the kid view is unchanged
  });
  it('no answer yet → no card', () => {
    expect(view(null, { offer: offerWith(PRICE) })).not.toContain('data-screen-offer');
  });
  it('switch off (offer null or absent) → the markup is exactly today\'s', () => {
    expect(view('18+', { offer: null })).toBe(view('18+'));
    expect(view('18+', { offer: null, train: '/coach/elijahbonds' })).toBe(view('18+', { train: '/coach/elijahbonds' }));
  });
});
