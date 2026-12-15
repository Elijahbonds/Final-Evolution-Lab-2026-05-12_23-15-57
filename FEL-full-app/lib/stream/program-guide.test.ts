// lane/adv-phone (2026-12-08): the Live tab's "Build your Creator Card" house promo opened /cards, the boost-card shelf, where no
// Creator Card can be made. It opens the card editor on /profile/edit (its #card section) now. These hold the promo to its job.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AD_SLOTS, pickAd } from './program-guide';

const APP = join(__dirname, '../..');
const pageOf = (href: string) => join(APP, 'app', href.split('#')[0].split('?')[0].replace(/^\//, ''), 'page.tsx');

describe('the Live tab house promos', () => {
  const card = AD_SLOTS.find((s) => s.headline === 'Build your Creator Card');

  it('"Build your Creator Card" opens the card editor on /profile/edit, not the boost-card shelf', () => {
    expect(card).toBeDefined();
    expect(card!.href).toBe('/profile/edit#card');
    expect(card!.href.startsWith('/cards')).toBe(false);
  });

  it('the editor is where the link lands: /profile/edit mounts the CardEditor in a section with id "card"', () => {
    const src = readFileSync(pageOf(card!.href), 'utf8');
    expect(src).toMatch(/<CardEditor\b/);
    expect(src).toMatch(/<section id="card"/);
  });

  it('every house promo opens a page that exists', () => {
    for (const s of AD_SLOTS) expect(existsSync(pageOf(s.href)), `${s.id} → ${s.href}`).toBe(true);
  });

  it('the card promo is still in the Live tab rotation', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 1000; seed += 7) { const a = pickAd(AD_SLOTS, seed); if (a) seen.add(a.id); }
    expect(seen.has(card!.id)).toBe(true);
  });
});
