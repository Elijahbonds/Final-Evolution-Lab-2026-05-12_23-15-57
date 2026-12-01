// TabPage — one frame for all three tabs, so they cannot drift apart.
//
// The premium of a premium interface is mostly restraint: one column width, one heading size, one rhythm of
// spacing, one place the eye starts. Three pages that each invent their own is how an app starts to feel cheap
// even when every screen is individually fine.
//
// PREMIUM-UI P3 (2026-10-27; docs/PLAN-UI-10PHASE.md). The owner: "it still feels cheap" — flat and empty, too much text,
// no motion. The frame now has two forms:
//   hero     a full-bleed image (a venue, a 3D scene capture) or figure (the player's avatar) under a scrim, the headline
//            on it, and the screen's ONE primary action docked where a thumb is (components/ui/fel);
//   compact  the type scale's eyebrow, title and one short line, for the 20-odd sub-pages that use this frame.
// Both arrive with a short fade (opacity only, zero under reduced motion). ONE ACCENT: the eyebrow and the page's glow are
// FEL cyan on every tab; `accent` is still accepted from the pages that pass it, and no longer paints the frame
// (LOOK CHANGE, flagged: Train's green and Profile's gold washes are gone).

import type { ReactNode } from 'react';
import { HeroHeader } from '@/components/ui/fel/hero-header';
import { TYPE, lineSize } from '@/lib/design/type';
// DEPTH-SCREENS phase 9 (ui.menuDepthV1 = 2, the owner's call): the hero's picture carries on behind the list
import { MenuBackdrop } from '@/components/shell/menu-backdrop';
import { menuDepth } from '@/lib/ui/depthScreens';

export interface TabHero {
  /** a public/ image, credited in lib/credits/credits.ts */
  image?: string;
  imagePosition?: string;
  /** a figure over the scrim instead of (or with) the image: the player's avatar */
  media?: ReactNode;
  /** the ONE primary action (a docked PrimaryCta) */
  primary?: ReactNode;
  /** at most a couple of secondary doors (Chip with href) */
  chips?: ReactNode;
}

export function TabPage({
  eyebrow, title, lede, children, aside, hero,
}: {
  eyebrow: string; title: string; lede?: string;
  /** @deprecated the frame is one accent now (premium-ui P3); kept so the pages that pass it compile */
  accent?: string;
  children: ReactNode; aside?: ReactNode; hero?: TabHero;
}) {
  // data-couch-scale: the couch view (lib/design/couch.ts) zooms this column on a TV driven by a pad or a remote
  const column = (
    <main data-couch-scale className={`fel-fade relative mx-auto max-w-[1080px] px-5 ${hero ? 'pt-2' : 'pt-8 md:pt-10'} ${hero?.primary ? 'pb-[8.75rem] md:pb-0' : ''}`}>
      {!hero && (
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <p className={`${TYPE.label} text-fel-cyan`}>{eyebrow}</p>
            <h1 className={`${TYPE.title} text-white`}>{title}</h1>
            {lede && <p className={`${lineSize(lede)} max-w-lg text-fel-soft`}>{lede}</p>}
          </div>
          {aside}
        </header>
      )}
      {children}
    </main>
  );
  const backdrop = hero?.image && menuDepth() === 2 ? hero.image : null;
  return (
    // the glow only where there is no hero: under a hero it lightened the ink behind the first cards (a 10 px label on Train
    // fell to 4.35:1 in the P4 audit), and the hero is the light there anyway
    <div className="relative min-h-screen bg-fel-bg pb-28 md:pb-12" style={hero ? undefined : { backgroundImage: 'var(--fel-page-glow)' }}>
      {hero && (
        <HeroHeader image={hero.image} imagePosition={hero.imagePosition} media={hero.media} eyebrow={eyebrow} title={title} line={lede}>
          {hero.primary}
          {hero.chips}
          {aside}
        </HeroHeader>
      )}
      {/* READABLE (2026-11-02): with a docked primary, the column ends 8.75rem up — the dock's own rem offset (4.75rem) plus
          its height (3.5rem) and a gap — so the last line clears the dock at every root font size (pb-20 left the last
          line under it at 150 %). */}
      {backdrop ? (
        // DEPTH-SCREENS phase 9 (ui.menuDepthV1 = 2): the layer under the column, from the hero's foot down. It is absolute and
        // drawn only after mount, so the column lays out exactly as without it.
        <div className="relative">
          <MenuBackdrop image={backdrop} />
          {column}
        </div>
      ) : column}
    </div>
  );
}
