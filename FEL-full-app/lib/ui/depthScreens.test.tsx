// depth-screens, phases 9 and 10 of docs/DEPTH-PASS-AUDIT.md (lib/ui/depthScreens.ts): the menus and the cards in layers.
// vitest runs in node (no layout engine, no pixels), so this pins what decides it: both knobs' three steps (0 = the screen exactly
// as before), that every picture is a file that ships and is credited (no new art), that a closed family requests nothing, and the
// wiring in the files that draw it. The pictures, the first paint, the layout shift and the scroll cost are measured in a browser:
// scripts/probes/depth-screens/screens.mts.
import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { FAMILIES } from '@/lib/nav/families';
import { creditForPublicPath } from '@/lib/credits/credits';
import {
  CARD_DEPTH_V1, CARD_VIGNETTE, END_PANEL_DEPTH, MENU_DEPTH_V1, ROW_ART_BANDS, VENUE_PHOTO, cardDepth, cardPicture, familyShadow, menuDepth,
  MENU_BACKDROP, rowArts, rowSurface, venueArtFor,
} from './depthScreens';
import { PlayShelf } from '@/components/shell/play-shelf';
import { TabPage } from '@/components/shell/tab-page';
import { SplashCard } from '@/components/games/boot-splash';
import { PlaceLoadingCard } from '@/components/games/place-loading-card';

// next/image needs the app's image config, which a unit test does not load: a plain <img> stands in (the hero is not under test)
vi.mock('next/image', () => ({ default: (p: { src: string }) => createElement('img', { src: p.src, alt: '' }) }));

const g = globalThis as { window?: unknown };
/** The knobs at a given step, through the feel panel's own gate (an allowed user, an open session, a stored override). */
function at(id: 'ui.menuDepthV1' | 'ui.cardDepthV1', v: number) {
  const m = new Map<string, string>();
  g.window = { localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, s: string) => { m.set(k, s); }, removeItem: (k: string) => { m.delete(k); } } };
  setFeelUser(true); setFeelSession(null);
  setFeelOverride(id, v);
}
beforeEach(() => { resetFeelForTests(); });
afterEach(() => { resetFeelForTests(); delete g.window; });
const read = (f: string) => readFileSync(f, 'utf8');
const credited = (src: string) => creditForPublicPath(src) !== null;

describe('the knobs: three steps, each catalogue row as shipped, 0 = the screen as before', () => {
  for (const [id, def, read0] of [['ui.menuDepthV1', MENU_DEPTH_V1, menuDepth], ['ui.cardDepthV1', CARD_DEPTH_V1, cardDepth]] as const) {
    it(`${id}: the catalogue row matches the shipped value; 0..2 on a step of 1`, () => {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k.def).toBe(def);
      expect([k.min, k.max, k.step]).toEqual([0, 2, 1]);
      expect(read0()).toBe(def);
      expect(k.label).not.toMatch(/['"&<>]/);
    });
    it(`${id}: each step reads as itself`, () => {
      for (const v of [0, 1, 2]) { at(id, v); expect(read0()).toBe(v); }
    });
  }
  it('the page-wide steps are the owner\'s call: both ship at 2 by his picks (owner 2026-12-01, round 2: the menu "Turn it on", was 1; the card photo "Turn it on (after a speed check)", was 0)', () => {
    expect(MENU_DEPTH_V1).toBe(2);
    expect(CARD_DEPTH_V1).toBe(2);
  });
});

describe('phase 9: each row\'s picture is its venue\'s, a file that ships and is credited', () => {
  const keys = FAMILIES.flatMap((f) => f.modes);
  it('every picture exists in public/ and is covered by the credits', () => {
    for (const k of keys) {
      const src = venueArtFor(k);
      if (!src) continue;
      expect(existsSync(`public${src}`), src).toBe(true);
      expect(credited(src), src).toBe(true);
    }
  });
  it('only pictures the Play page already shows: its hero (Flight Night) and the venue pictures of its strip', () => {
    const strip = new Set(['/backdrops/dunk.jpg', '/venues/dojo-card.jpg', '/venues/venicebeach.jpg', '/venues/tenniscourt.jpg', '/venues/skatepark.jpg',
      '/venues/mountainslope.jpg', '/venues/surfbreak.jpg', '/venues/links.jpg', '/venues/soccerstadium.jpg', '/venues/baseballpark.jpg']);
    for (const k of keys) { const s = venueArtFor(k); if (s) expect(strip.has(s), `${k} ${s}`).toBe(true); }
  });
  it('the hoops rows: Flight Night on the hero picture, the other four Venice rows each on a different band of the court picture', () => {
    const hoops = rowArts(FAMILIES[0].modes);
    expect(hoops[0]).toEqual({ src: '/backdrops/dunk.jpg', pos: ROW_ART_BANDS[0] });
    const venice = hoops.slice(1);
    expect(venice.every((a) => a?.src === '/venues/venicebeach.jpg')).toBe(true);
    expect(new Set(venice.map((a) => a?.pos)).size).toBe(venice.length);
  });
  it('19 of the 34 shelf rows have a venue picture; the other 15 keep the tinted tile (the owner\'s art list)', () => {
    const none = keys.filter((k) => !venueArtFor(k));
    expect(keys.length - none.length).toBe(19);
    expect(none.sort()).toEqual(['acting', 'aeroAces', 'brainBrawl', 'dance', 'duel', 'football', 'freerun', 'irl', 'mixedcombat', 'music', 'sprint', 'storyMode', 'velocityKart', 'volleyball', 'whoSceneIt'].filter((k) => keys.includes(k)).sort());
  });
});

describe('phase 9: the shelf at each step', () => {
  it('0: exactly today\'s row surface and family shadow, no picture', () => {
    expect(rowSurface(0)).toEqual({ className: 'bg-white/[0.02] hover:bg-white/[0.05]', style: { boxShadow: 'none' } });
    expect(familyShadow('var(--fel-highlight)', 0)).toBe('var(--fel-highlight)');
    at('ui.menuDepthV1', 0);
    const html = renderToStaticMarkup(createElement(PlayShelf));
    expect(html).not.toContain('data-row-art');
    expect(html).not.toContain('--fel-shadow-lift');
    expect(html).toContain('box-shadow:none');
  });
  it('1: the open family\'s rows carry their pictures and sit on the raised surface; a closed family draws none (no request)', () => {
    at('ui.menuDepthV1', 1);
    const html = renderToStaticMarkup(createElement(PlayShelf));
    const arts = [...html.matchAll(/data-row-art="([^"]+)"/g)].map((m) => m[1]);
    expect(arts).toEqual(rowArts(FAMILIES[0].modes).map((a) => a!.src));   // the hoops family is open on arrival; the others are not
    expect(html).toContain('var(--fel-elev-1)');
    expect(html).toContain('var(--fel-shadow-lift)');
  });
  it('the TabPage draws the backdrop wrapper only at 2, and only under a hero picture', () => {
    const page = (hero?: { image: string }) => renderToStaticMarkup(createElement(TabPage, { eyebrow: 'E', title: 'T', hero, children: 'x' }));
    at('ui.menuDepthV1', 1);
    const one = page({ image: '/backdrops/dunk.jpg' });
    at('ui.menuDepthV1', 2);
    expect(page({ image: '/backdrops/dunk.jpg' }).length).toBeGreaterThan(one.length);   // the wrapper (the layer itself arrives after mount)
    expect(page()).toBe(renderToStaticMarkup(createElement(TabPage, { eyebrow: 'E', title: 'T', children: 'x' })));
    at('ui.menuDepthV1', 0);
    expect(page({ image: '/backdrops/dunk.jpg' })).toBe(one);
  });
  it('the backdrop is the hero\'s own file, drawn after mount, never under reduced transparency or the Performance choice; its drift stops under reduced motion', () => {
    const src = read('components/shell/menu-backdrop.tsx');
    expect(src).toMatch(/readGraphicsChoice\(\) !== 'performance'/);
    expect(src).toMatch(/useEffect\(/);
    const css = read('app/theme.css');
    expect(css).toMatch(/prefers-reduced-transparency: reduce\) \{ \.fel-menu-backdrop \{ display: none !important; \}/);
    expect(css).toMatch(/html\[data-fel-motion="reduce"\] :is\(\.fel-menu-drift, \.fel-card-drift\) \{ animation: none !important; \}/);
    expect(css).toMatch(/html:not\(\[data-fel-motion="full"\]\) :is\(\.fel-menu-drift, \.fel-card-drift\) \{ animation: none !important; \}/);
    expect(MENU_BACKDROP.filter).toMatch(/brightness\(0\.4\d?\)/);   // dark enough that the text over it keeps its steps (the pictures)
  });
});

describe('phase 10: the cards at each step', () => {
  const card = () => renderToStaticMarkup(createElement(SplashCard, { modeId: 'dunk', title: 'FLIGHT NIGHT', phase: 'loading', onStart: () => {}, onRetry: () => {} }));
  it('0: the splash and the place card exactly as before (no layer, no attribute)', () => {
    at('ui.cardDepthV1', 0);
    for (const h of [card(), renderToStaticMarkup(createElement(PlaceLoadingCard, { place: 'venice' }))]) {
      expect(h).not.toContain('data-card-depth');
      expect(h).not.toContain('fel-card-drift');
      expect(h).not.toContain('data-card-picture');
    }
    expect(cardPicture('venice-court', 'drawn', 0)).toBe('drawn');
  });
  it('1: a picture layer and a vignette under the words; the same drawn art (no new picture); nothing moves while a game loads', () => {
    at('ui.cardDepthV1', 1);
    const splash = card(), place = renderToStaticMarkup(createElement(PlaceLoadingCard, { place: 'venice' }));
    expect(splash).toContain('data-card-depth="1"');
    expect(splash.indexOf('fel-card-drift')).toBeGreaterThan(-1);
    expect(splash.indexOf('fel-card-drift')).toBeLessThan(splash.indexOf('FLIGHT NIGHT'));
    expect(place).toContain('data-card-depth="1"');
    expect(place).toContain('data-card-picture');
    expect(place).not.toContain('fel-card-drift');   // the place card is up only while a place loads: held still
    expect(place.indexOf('data-card-picture')).toBeLessThan(place.indexOf('FINAL EVOLUTION'));
    // the drift runs only once READY is up (measured: a drifting layer during the load cost tennis 27 % of its time to READY)
    const css = read('app/theme.css');
    expect(css).toMatch(/\.fel-card-drift \{ transform: scale\(1\.1\); \}/);
    expect(css).toMatch(/\[data-splash-phase="ready"\] \.fel-card-drift \{ animation: fel-card-drift/);
    expect(cardPicture('venice-court', 'drawn', 1)).toBe('drawn');
    expect(CARD_VIGNETTE).toMatch(/^radial-gradient\(/);
  });
  it('2: the venue photograph where one ships (each a credited file), the drawn art elsewhere', () => {
    // dojo.jpg and musclebeachstage.jpg are texture sheets under a picture's name: no card may show them
    expect(Object.values(VENUE_PHOTO)).not.toContain('/venues/dojo.jpg');
    expect(Object.values(VENUE_PHOTO)).not.toContain('/venues/musclebeachstage.jpg');
    for (const [id, src] of Object.entries(VENUE_PHOTO)) {
      expect(existsSync(`public${src}`), src).toBe(true);
      expect(credited(src), src).toBe(true);
      expect(cardPicture(id, 'drawn', 2)).toBe(src);
    }
    expect(cardPicture('blossom-park', 'drawn', 2)).toBe('drawn');
    // a hoops court at Venice (1v1, 3v3: no art row of their own) takes the Venice photograph at 2, and only at 2
    expect(read('components/games/boot-splash.tsx')).toMatch(/cardPicture\(isCourt && loc === 'venice' && !picked \? 'venice-court' : v\.venue, art, depth\)/);
  });
  it('the panels are lifted by a rule keyed on the card\'s own attribute, and the end card\'s panel only from step 1', () => {
    expect(read('app/theme.css')).toMatch(/\[data-card-depth\] :is\(\[data-hoops-matchup\], \[data-controls-panel\]\) \{ box-shadow: var\(--fel-highlight\), var\(--fel-shadow-pop\); \}/);
    const end = read('components/games/end-screen/end-screen.tsx');
    expect(end).toMatch(/style=\{depth === 0\s*\? \{ fontSize: 'clamp\(15px, calc\(1vw \+ 0\.5vh\), 28px\)', background: 'linear-gradient\(160deg, rgba\(18,23,34,0\.9\), rgba\(8,10,16,0\.93\)\)' \}/);
    expect(END_PANEL_DEPTH.background).toContain('linear-gradient(160deg, rgba(18,23,34,0.9), rgba(8,10,16,0.93))');   // today's panel, lit
    expect(END_PANEL_DEPTH.shadow).toContain('var(--fel-highlight)');
  });
});
