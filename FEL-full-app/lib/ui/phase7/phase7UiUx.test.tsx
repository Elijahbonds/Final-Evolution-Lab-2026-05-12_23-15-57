import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { GuestPlayShelf } from '@/components/shell/guest-play-shelf';
import { MeTopBar } from '@/components/profile-v2/me-top-bar';
import { UnifiedShopDoor } from '@/components/shop/unified-shop-door';
import { EmptyStateCard } from '@/components/ui/fel/empty-state-card';
import NotFound from '@/app/not-found';

afterEach(() => {
  resetFeelForTests();
});

describe('Phase 7 UI/UX components & wiring (T-P7-05, T-P7-07, T-P7-08, T-P7-09, T-P7-10)', () => {
  it('T-P7-05: GuestPlayShelf renders free playable games with /try CTA and no account required', () => {
    setFeelUser(true);
    setFeelSession(null);
    setFeelOverride('ui.p7PurpleGlass', 1);
    setFeelOverride('ui.p7First60Onboarding', 1);

    const html = renderToStaticMarkup(<GuestPlayShelf />);
    expect(html).toContain('data-testid="p7-guest-play-shelf"');
    expect(html).toContain('data-fel-p7-glass="1"');
    expect(html).toContain('href="/try"');
    expect(html).toContain('Play a free game now');
    expect(html).toContain('no account required');
    expect(html).toContain('Free Quick Game');
    expect(html).not.toContain('/play/threepoint');
    expect(html).not.toContain('/play/onevone');
  });

  it('T-P7-05b: NotFound preserves legacy copy when OFF and plain free-game recovery when ON', () => {
    const offHtml = renderToStaticMarkup(<NotFound />);
    expect(offHtml).toContain('WE CAN&#x27;T FIND THAT PAGE');
    expect(offHtml).not.toContain('data-fel-p7-glass="1"');

    setFeelUser(true);
    setFeelSession(null);
    setFeelOverride('ui.p7First60Onboarding', 1);
    setFeelOverride('ui.p7PurpleGlass', 1);

    const onHtml = renderToStaticMarkup(<NotFound />);
    expect(onHtml).toContain('WE CAN&#x27;T FIND THAT PAGE');
    expect(onHtml).toContain('data-fel-p7-glass="1"');
    expect(onHtml).toContain('href="/try"');
  });

  it('T-P7-07: MeTopBar renders Edit Profile, Settings, and Accessibility links', () => {
    const html = renderToStaticMarkup(<MeTopBar />);
    expect(html).toContain('data-testid="p7-me-top-bar"');
    expect(html).toContain('href="/profile/edit"');
    expect(html).toContain('href="/account"');
    expect(html).toContain('href="/account#accessibility"');
    expect(html).toContain('Edit Profile');
    expect(html).toContain('Settings');
    expect(html).toContain('Accessibility');
  });

  it('T-P7-08: UnifiedShopDoor renders Store and Wallet tabs with initial Store view', () => {
    setFeelUser(true);
    setFeelSession(null);
    setFeelOverride('ui.p7PurpleGlass', 1);

    const html = renderToStaticMarkup(
      <UnifiedShopDoor storeSlot={<div>STORE_SLOT</div>} walletSlot={<div>WALLET_SLOT</div>} />,
    );
    expect(html).toContain('data-testid="p7-unified-shop-door"');
    expect(html).toContain('data-fel-p7-glass="1"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('Store');
    expect(html).toContain('Wallet');
    expect(html).toContain('STORE_SLOT');
  });

  it('T-P7-09: EmptyStateCard renders title, plain body, and start CTA', () => {
    const html = renderToStaticMarkup(
      <EmptyStateCard
        testId="p7-test-empty"
        title="No activity yet"
        body="Finish your first game to see activity here."
        ctaLabel="Play a game"
        ctaHref="/play"
      />,
    );
    expect(html).toContain('data-testid="p7-test-empty"');
    expect(html).toContain('No activity yet');
    expect(html).toContain('Play a game');
    expect(html).toContain('href="/play"');
  });

  it('T-P7-10: EndScreen non-dunk primary guard and 18+ Arena gate remain intact', () => {
    const endSrc = readFileSync(resolve(process.cwd(), 'components/games/end-screen/end-screen.tsx'), 'utf8');
    expect(endSrc).toContain('phase7ModeAllowed(props.mode)');
    expect(endSrc).toContain('data-p7-primary-next');

    const arenaPageSrc = readFileSync(resolve(process.cwd(), 'app/arena/page.tsx'), 'utf8');
    expect(arenaPageSrc).toContain('arenaBand');
    expect(arenaPageSrc).toContain('TeenArenaView');
  });
});
