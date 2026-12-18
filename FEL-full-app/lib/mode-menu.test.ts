import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
// TEST CHANGED (screen-fixes, 2026-11-10): /modes reads the session on the server now (its sign-in hints are in the first
// draw, not after it), so the page is async: the session is stubbed (a signed-out visitor) and the page awaited. The
// assertions are unchanged.
vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => null) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
import ModesPage from '@/app/modes/page';
import { MODE_INFO } from './game-data';
import {
  HIDDEN_FROM_MODE_MENU,
  MODE_MENU_META,
  SUPPORT_SURFACES,
  missingModeMenuMetaKeys,
  modeMenuMetaFor,
  visibleModeEntries,
} from './mode-menu';
import { FAMILIES } from './nav/families';

describe('mode menu contract', () => {
  it('has copy and styling metadata for every visible mode tile', () => {
    expect(missingModeMenuMetaKeys()).toEqual([]);
  });

  it('keeps non-session support surfaces out of the game-mode grid', () => {
    const visible = new Set(visibleModeEntries().map(([key]) => key));
    for (const key of SUPPORT_SURFACES) {
      expect(visible.has(key), `${key} should be reachable elsewhere, not listed as a game mode`).toBe(false);
      expect(HIDDEN_FROM_MODE_MENU.has(key)).toBe(true);
    }
  });

  it('does not hide any mode that appears on the Play shelf', () => {
    const visible = new Set(visibleModeEntries().map(([key]) => key));
    const hiddenShelfModes = FAMILIES
      .flatMap((family) => family.modes)
      .filter((key) => !visible.has(key));
    expect(hiddenShelfModes).toEqual([]);
  });

  it('keeps revived standalone Carnival stops in the game-mode grid', () => {
    const visible = new Set(visibleModeEntries().map(([key]) => key));
    expect(visible.has('sprint'), 'Sprint is a revived standalone route as well as a Carnival stop').toBe(true);
    expect(HIDDEN_FROM_MODE_MENU.has('sprint')).toBe(false);
  });

  it('does not fall back for any visible mode', () => {
    for (const [key, info] of visibleModeEntries()) {
      const meta = modeMenuMetaFor(key);
      expect(MODE_MENU_META[key], `${key} (${info.name}) is missing explicit menu metadata`).toBeTruthy();
      expect(meta.color, `${key} color`).toMatch(/^#[0-9A-F]{6}$/i);
      expect(meta.desc.trim().length, `${key} description`).toBeGreaterThan(24);
      expect(meta.icon, `${key} icon`).toBeTruthy();
    }
  });

  it('story mode copy matches the linked map flow, not the parked standalone boss route', () => {
    const desc = modeMenuMetaFor('storyMode').desc;
    expect(desc).toMatch(/clear zone bosses/i);
    expect(desc).not.toMatch(/Glitch Boss/i);
  });

  it('only hides keys that exist in MODE_INFO', () => {
    const unknownHiddenKeys = [...HIDDEN_FROM_MODE_MENU].filter((key) => !(key in MODE_INFO));
    expect(unknownHiddenKeys).toEqual([]);
  });

  it('links every visible mode tile to a real app route', () => {
    for (const [key, info] of visibleModeEntries()) {
      const routePath = info.href.split('?')[0]?.replace(/^\/+/, '');
      expect(routePath, `${key} has a concrete href`).toBeTruthy();
      expect(
        existsSync(join(process.cwd(), 'app', routePath!, 'page.tsx')),
        `${key} (${info.name}) points at missing route ${info.href}`
      ).toBe(true);
    }
  });

  it('/modes is a real all-modes index, not a redirect back to Play', async () => {
    const html = renderToStaticMarkup(await ModesPage());
    expect(html).toContain('All live modes');
    expect(html).toContain('Brain Brawl');
    expect(html).toContain('Tiebreak Blitz');
    // IRON-PARADISE-OUT (#150): training stays unlisted. The catalogue reads visibleModeEntries(),
    // which already drops parked modes, so Iron Paradise must not reappear on /modes.
    expect(html).not.toContain('Sand Pit Circuit');   // LANG-PASS B3: the parked mode's new name (was Iron Paradise)
    expect(html).not.toContain('Iron Paradise');
    expect(html).toContain('Neuro-Mechanic Mirror');
    expect(html).not.toContain('Marketplace');
    expect(html).not.toContain('FEL Kitchens');
  });
});
