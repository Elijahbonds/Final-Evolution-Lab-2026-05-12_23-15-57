import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { phase7ModeAllowed } from './guard';
import { p7ReadableProps, p7GlassProps } from './readableFloor';
import { p7ArenaExpiredForfeit, p7ArenaWonForfeit, p7Copy, p7CurrencyUnit } from './plainWords';
import { GuestPlayShelf, FREE_GUEST_GAMES } from '@/components/shell/guest-play-shelf';
import { UnifiedShopDoor } from '@/components/shop/unified-shop-door';
import { EmptyStateCard } from '@/components/ui/fel/empty-state-card';
import NotFound from '@/app/not-found';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) =>
    React.createElement('a', { href, ...rest }, children),
}));

const APP_ROOT = path.resolve(__dirname, '../../..');

function enableSwitch(id: string) {
  setFeelUser(true);
  setFeelSession(null);
  setFeelOverride(id, 1);
}

afterEach(() => {
  resetFeelForTests();
});

describe('Phase 7 UI/UX r2 guardrails (Q-1..Q-8, N-1, N-2)', () => {
  it('N-2: phase7ModeAllowed fails closed when mode and pathname are both missing or empty', () => {
    expect(phase7ModeAllowed()).toBe(false);
    expect(phase7ModeAllowed(null, null)).toBe(false);
    expect(phase7ModeAllowed('', '')).toBe(false);
    expect(phase7ModeAllowed('   ', '   ')).toBe(false);
    expect(phase7ModeAllowed('dunk')).toBe(false);
    expect(phase7ModeAllowed('dunkduel')).toBe(false);
    expect(phase7ModeAllowed('karate')).toBe(false);
    expect(phase7ModeAllowed('onevone', '/play/dunk')).toBe(false);
    expect(phase7ModeAllowed('onevone')).toBe(true);
    expect(phase7ModeAllowed(null, '/arena')).toBe(true);
  });

  it('Q-2: GuestPlayShelf renders only signed-out-playable routes and never links to login-walled /play/* routes', () => {
    const SIGNED_OUT_PLAYABLE = new Set(['/try']);
    expect(FREE_GUEST_GAMES.length).toBeGreaterThan(0);
    for (const card of FREE_GUEST_GAMES) {
      expect(SIGNED_OUT_PLAYABLE.has(card.href)).toBe(true);
      expect(card.href.startsWith('/play/')).toBe(false);
    }
    const html = renderToStaticMarkup(React.createElement(GuestPlayShelf));
    expect(html).toContain('data-testid="p7-guest-play-shelf"');
    expect(html).toContain('href="/try"');
    expect(html).not.toContain('/play/threepoint');
    expect(html).not.toContain('/play/onevone');
  });

  it('Q-3: NotFound preserves Table 40B copy ("WE CAN&#x27;T FIND THAT PAGE") both OFF and ON', () => {
    const offHtml = renderToStaticMarkup(React.createElement(NotFound));
    expect(offHtml).toContain('WE CAN&#x27;T FIND THAT PAGE');
    expect(offHtml).toContain('That link doesn&#x27;t go anywhere now.');
    expect(offHtml).not.toContain('data-fel-p7-glass');

    enableSwitch('ui.p7PlainWords');
    enableSwitch('ui.p7First60Onboarding');
    enableSwitch('ui.p7PurpleGlass');
    const onHtml = renderToStaticMarkup(React.createElement(NotFound));
    expect(onHtml).toContain('WE CAN&#x27;T FIND THAT PAGE');
    expect(onHtml).toContain('That link doesn&#x27;t go anywhere now.');
    expect(onHtml).toContain('data-fel-p7-glass="1"');
  });

  it('Q-8: UnifiedShopDoor renders Store + Wallet tabs and app/shop/page.tsx + app/account/page.tsx gate cleanly', () => {
    enableSwitch('ui.p7PurpleGlass');
    const html = renderToStaticMarkup(
      React.createElement(UnifiedShopDoor, {
        storeSlot: React.createElement('div', null, 'STORE_SLOT'),
        walletSlot: React.createElement('div', null, 'WALLET_SLOT'),
      }),
    );
    expect(html).toContain('data-testid="p7-unified-shop-door"');
    expect(html).toContain('Store');
    expect(html).toContain('Wallet');
    expect(html).toContain('STORE_SLOT');

    const shopPageSrc = fs.readFileSync(path.join(APP_ROOT, 'app/shop/page.tsx'), 'utf8');
    expect(shopPageSrc).toContain('isP7MeAndShopOn');
    expect(shopPageSrc).toContain('UnifiedShopDoor');

    const accountSrc = fs.readFileSync(path.join(APP_ROOT, 'app/account/page.tsx'), 'utf8');
    expect(accountSrc).toContain('isP7MeAndShopOn');
    expect(accountSrc).toContain('p7-account-accessibility-top');

    const playSrc = fs.readFileSync(path.join(APP_ROOT, 'app/play/page.tsx'), 'utf8');
    expect(playSrc).toContain('isP7First60On');
    expect(playSrc).toContain('GuestPlayShelf');
  });

  it('Q-1 & N-1: EmptyStateCard renders accessible CTA; ledger-history keeps exact OFF markup; no extra OFF wrapper divs', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(EmptyStateCard, {
        testId: 'p7-wallet-empty',
        title: 'No activity yet',
        body: 'Your earned Lab Credits will appear here after your first game.',
        ctaLabel: 'Play a game',
        ctaHref: '/play',
      }),
    );
    expect(emptyHtml).toContain('data-testid="p7-wallet-empty"');
    expect(emptyHtml).toContain('href="/play"');

    const ledgerSrc = fs.readFileSync(path.join(APP_ROOT, 'components/wallet/ledger-history.tsx'), 'utf8');
    expect(ledgerSrc).toContain(
      '<div className="rounded-xl border border-fel-wire-10 bg-white/[0.03] p-8 text-center text-sm text-fel-white-50">',
    );

    const arenaPageSrc = fs.readFileSync(path.join(APP_ROOT, 'app/arena/page.tsx'), 'utf8');
    expect(arenaPageSrc).not.toContain("<div {...p7ReadableProps('arena', '/arena')}><ArenaView /></div>");
    expect(arenaPageSrc).toContain("<main {...p7ReadableProps('arena', '/arena')}");

    const profileBodySrc = fs.readFileSync(path.join(APP_ROOT, 'components/profile-v2/profile-body.tsx'), 'utf8');
    expect(profileBodySrc).not.toContain('<div {...p7GlassProps()}>');
  });

  it('Q-4, Q-6 & Q-7: BootSplash, Mirror results-view, coach dashboard, tab-bar, and EndScreen wire Phase 7 cleanly', () => {
    const bootSrc = fs.readFileSync(path.join(APP_ROOT, 'components/games/boot-splash.tsx'), 'utf8');
    expect(bootSrc).toContain('<div data-fel-fullbleed data-splash-phase={props.phase} {...p7ReadableProps(props.modeId)}');

    const resultsSrc = fs.readFileSync(
      path.join(APP_ROOT, 'app/play/mirror/assess/_components/results-view.tsx'),
      'utf8',
    );
    expect(resultsSrc).toContain("{...p7ReadableProps('mirror', '/play/mirror/assess')}");

    const endSrc = fs.readFileSync(path.join(APP_ROOT, 'components/games/end-screen/end-screen.tsx'), 'utf8');
    expect(endSrc).toContain("data-fel-p7-clear={p7Clear ? '1' : undefined}");
    expect(endSrc).toContain("data-p7-primary-next={p7Clear ? '1' : undefined}");
    expect(endSrc).toContain("data-p7-secondary-action={p7Clear ? '1' : undefined}");

    const tabBarSrc = fs.readFileSync(path.join(APP_ROOT, 'components/shell/tab-bar.tsx'), 'utf8');
    expect(tabBarSrc).toContain(
      '<div {...v2GlassPageProps(\'menu\', pathname)} className="fel-bar fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-fel-bg/90 backdrop-blur-xl md:hidden">',
    );
    expect(tabBarSrc).toContain("<nav aria-label={t('shell.nav.main')}>");
    expect(tabBarSrc).toContain("isP7PurpleGlassOn() ? 'p7-glass-shell ' : ''");
    expect(tabBarSrc).toContain('p7-glass-tab-active');

    const appChromeSrc = fs.readFileSync(path.join(APP_ROOT, 'components/shell/app-chrome.tsx'), 'utf8');
    expect(appChromeSrc).not.toContain('p7GlassProps');

    for (const rel of ['app/coach/dashboard/page.tsx', 'app/coach/dashboard/settings/page.tsx']) {
      const src = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');
      expect(src).toContain("isP7PurpleGlassOn() ? 'p7-glass-shell ' : ''");
      expect(src).not.toContain('className="p7-glass-shell ');
    }

    setFeelUser(true); setFeelSession(null); setFeelOverride('ui.p7ReadableFloor', 0);   // it ships 1 since 2026-12-30
    expect(p7ReadableProps('onevone')).toEqual({});
    expect(p7GlassProps()).toEqual({});
    enableSwitch('ui.p7ReadableFloor');
    enableSwitch('ui.p7PurpleGlass');
    expect(p7ReadableProps('onevone')).toEqual({ 'data-fel-p7-readable': '1' });
    expect(p7ReadableProps('dunk')).toEqual({});
    expect(p7GlassProps()).toEqual({ 'data-fel-p7-glass': '1' });
  });

  it('Q-5: Plain words switch rewrites arena forfeit, currency unit, shop-view, and story-map cleanly', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('ui.p7PlainWords', 0);   // it ships 1 since 2026-12-30
    expect(p7CurrencyUnit()).toBe('LC');
    expect(p7ArenaWonForfeit()).toBe('Won by forfeit');
    expect(p7ArenaExpiredForfeit()).toBe('Expired — forfeited');
    expect(p7Copy('plain', 'legacy')).toBe('legacy');

    enableSwitch('ui.p7PlainWords');
    expect(p7CurrencyUnit()).toBe('Lab Credits');
    expect(p7ArenaWonForfeit().toLowerCase()).not.toContain('forfeit');
    expect(p7ArenaExpiredForfeit().toLowerCase()).not.toContain('forfeit');
    expect(p7Copy('plain', 'legacy')).toBe('plain');

    const arenaSrc = fs.readFileSync(path.join(APP_ROOT, 'components/arena-view.tsx'), 'utf8');
    expect(arenaSrc).toContain('p7ArenaWonForfeit()');
    expect(arenaSrc).toContain('p7ArenaExpiredForfeit()');
    expect(arenaSrc).toContain("p7Copy('NEED LAB CREDITS', 'NEED LC')");

    const shopSrc = fs.readFileSync(path.join(APP_ROOT, 'components/shop-view.tsx'), 'utf8');
    expect(shopSrc).toContain('p7CurrencyUnit()');

    const storySrc = fs.readFileSync(path.join(APP_ROOT, 'components/story-map.tsx'), 'utf8');
    expect(storySrc).toContain('p7CurrencyUnit()');
  });

  it('Q-8: Every individual CSS selector in app/phase7-glass.css is strictly scoped and never touches HUD', () => {
    const cssPath = path.join(APP_ROOT, 'app/phase7-glass.css');
    const raw = fs.readFileSync(cssPath, 'utf8');
    const noComments = raw.replace(/\/\*[\s\S]*?\*\//g, '');
    const allowedPrefixes = [
      "[data-fel-p7-glass='1']",
      "[data-fel-p7-readable='1']",
      "[data-fel-p7-clear='1']",
    ];
    const blocks = noComments.match(/[^{}]+\{/g) ?? [];
    const checkedSelectors: string[] = [];
    for (const block of blocks) {
      const header = block.slice(0, -1).trim();
      if (!header || header.startsWith('@')) continue;
      for (const sel of header.split(',').map((s) => s.trim()).filter(Boolean)) {
        checkedSelectors.push(sel);
        const scoped = allowedPrefixes.some((p) => sel.startsWith(p));
        expect(scoped, `Unscoped Phase 7 CSS selector: ${sel}`).toBe(true);
        expect(sel).not.toMatch(/\.tv-hud|hud-zones/);
      }
    }
    expect(checkedSelectors.length).toBeGreaterThanOrEqual(15);
  });

  it('Q-8: Zero forbidden third-party brand names or private contact strings in Phase 7 net-new files', () => {
    const phase7Files = [
      'app/phase7-glass.css',
      'lib/ui/phase7/guard.ts',
      'lib/ui/phase7/switches.ts',
      'lib/ui/phase7/readableFloor.ts',
      'lib/ui/phase7/plainWords.ts',
      'components/shell/guest-play-shelf.tsx',
      'components/shop/unified-shop-door.tsx',
      'components/ui/fel/empty-state-card.tsx',
    ];
    const forbiddenRe = /\b(passion\.io|skool|kajabi|duolingo|strava|whoop|peloton|draftkings|fanduel|stake\.com)\b/i;
    const phoneRe = /\b\d{3}[-.]\d{3}[-.]\d{4}\b/;
    for (const rel of phase7Files) {
      const txt = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');
      expect(txt, `Forbidden brand in ${rel}`).not.toMatch(forbiddenRe);
      expect(txt, `Phone-like PII in ${rel}`).not.toMatch(phoneRe);
    }
  });
});
