// SESSION-PRICES-1216 (FE PM, Dec 16 2026): the screen offer card shows the private 1-on-1 price with a thousands
// separator ("6,500 shards"). New file; no existing test is touched.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ScreenOfferCard } from './screen-offer-card';
import { SCREEN_OFFER_HREF, SCREEN_OFFER_KEY, SCREEN_OFFER_TITLE, type ScreenOffer } from '@/lib/sessions/screenOffer';

const offer = (priceShards: number | null): ScreenOffer => ({
  key: SCREEN_OFFER_KEY, title: SCREEN_OFFER_TITLE, priceShards, href: SCREEN_OFFER_HREF, shortShards: null, topUpHref: null,
});
const html = (o: ScreenOffer) => renderToStaticMarkup(createElement(ScreenOfferCard, { offer: o }));

describe('SESSION-PRICES-1216: screen offer card price', () => {
  it('reads "6,500 shards" for the private 1-on-1 price', () => {
    expect(html(offer(6500))).toContain('6,500 shards');
    expect(html(offer(6500))).not.toContain('6500 shards');
  });
  it('leaves prices under 1,000 as they are', () => {
    expect(html(offer(800))).toContain('>800 shards<');
  });
  it('still shows no number when there is no price', () => {
    expect(html(offer(null))).not.toMatch(/\d[\d,]* shards/);
  });
});
