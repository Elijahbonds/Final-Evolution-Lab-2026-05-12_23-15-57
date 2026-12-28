import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BUILD_STORE_CATALOG,
  BUILD_STORE_COPY,
  BUILD_STORE_PALETTE,
  getStaffPicks,
  sanitizeCatalogNote,
} from '@/lib/build-store-v1/catalog';
import { MODE_INFO } from '@/lib/game-data';
import { PROFILES, readPad } from '@/lib/input/profiles';
import {
  computeAdaptiveInternalScale,
  cycleStoreZone,
  detectGamepadGlyphSet,
  heldStoreActions,
  PERFORMANCE_BUDGET,
  snapSpinAngle,
  STANDARD_BUTTON_MAP,
} from '@/lib/build-store-v1/controller';

describe('FEL Build Store V1 catalog, copy hygiene & static safety (C-8, C-9, C-10, N-2, N-4)', () => {
  it('holds 8 first-party FEL boxes, 3 Staff Picks, and excludes Venice dunk / KarateEndlessMode', () => {
    expect(BUILD_STORE_CATALOG.length).toBe(8);
    expect(getStaffPicks().length).toBe(3);
    for (const box of BUILD_STORE_CATALOG) {
      expect(box.playPath.startsWith('/play/')).toBe(true);
      expect(box.playPath).not.toContain('/play/dunk');
      expect(box.playPath).not.toBe('/play/karate');
      expect(box.entryKind).toBe('fel_native');
    }
  });

  it('enforces cyan/gold dark palette lock and zero forbidden trademarks or hardware names in UI strings (N-2)', () => {
    expect(BUILD_STORE_PALETTE.cyan).toBe('#00E5FF');
    expect(BUILD_STORE_PALETTE.gold).toBe('#FFD700');
    const serialized = JSON.stringify({ BUILD_STORE_COPY, BUILD_STORE_CATALOG }).toLowerCase();
    for (const forbidden of [
      'playstation',
      'dualsense',
      'steam',
      'moonlight',
      'blockbuster',
      'nba 2k',
      'nintendo',
      'xbox',
      'granada',
      '818',
    ]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it('sanitizes catalog notes against URLs, markup, and excessive length (N-4)', () => {
    expect(sanitizeCatalogNote('Try the night line first.')).toBe('Try the night line first.');
    expect(sanitizeCatalogNote('Check https://evil.example now')).toBe('');
    expect(sanitizeCatalogNote('Visit evil.com today')).toBe('');
    expect(sanitizeCatalogNote('<b>Bold</b>')).toBe('bBold/b');
    expect(sanitizeCatalogNote('x'.repeat(120)).length).toBe(80);
  });

  it('contains zero dangerous primitives or V1.2/Section 6 runtime triggers in UI component (C-8, C-9, C-10)', () => {
    const uiSrc = readFileSync(
      join(process.cwd(), 'components/build-store-v1/build-store-room.tsx'),
      'utf8',
    );
    for (const banned of [
      'dangerouslySetInnerHTML',
      'eval(',
      'new Function',
      '<iframe',
      'externalLauncherUrl',
      'localLaunchProtocol',
      'repCarryoverFloor',
      'rentalPriceUsd',
      'buyPriceUsd',
    ]) {
      expect(uiSrc).not.toContain(banned);
    }
  });
});

describe('FEL Build Store V1 controller & performance budget (Section 2)', () => {
  it('maps W3C standard buttons, cycles zones, snaps spin angles, and adapts handheld scale', () => {
    expect(STANDARD_BUTTON_MAP[0]).toBe('primary');
    expect(STANDARD_BUTTON_MAP[1]).toBe('back');
    expect(STANDARD_BUTTON_MAP[2]).toBe('secondary');
    expect(STANDARD_BUTTON_MAP[3]).toBe('aux');
    expect(STANDARD_BUTTON_MAP[9]).toBe('menu');

    expect(cycleStoreZone('staff_picks', 1)).toBe('aisle');
    expect(cycleStoreZone('staff_picks', -1)).toBe('house_shelf');
    expect(snapSpinAngle(45)).toBe(0);
    expect(snapSpinAngle(170)).toBe(180);

    expect(detectGamepadGlyphSet(null).primary).toBe('Enter');
    expect(detectGamepadGlyphSet('054c-0ce6 Wireless Controller').primary).toBe('●');
    expect(detectGamepadGlyphSet('Standard Gamepad').primary).toBe('A');

    expect(PERFORMANCE_BUDGET.maxDrawCalls).toBeLessThanOrEqual(30);
    expect(PERFORMANCE_BUDGET.handheldMaxDpr).toBeLessThanOrEqual(1.25);
    expect(computeAdaptiveInternalScale(1.0, 40, 2500)).toBe(0.9);
    expect(computeAdaptiveInternalScale(1.0, 16, 2500)).toBe(1.0);
  });
});

describe('landing pass: a box opens the game on its label, and a pad is read through the input layer', () => {
  it('every box goes to the game of that name (Storm Duel is the karate-vs mode, listed elsewhere as Rival Rounds)', () => {
    const href = new Map(Object.values(MODE_INFO).map((m) => [m.name, m.href]));
    href.set('Storm Duel', MODE_INFO.karateVersus.href);
    for (const box of BUILD_STORE_CATALOG) expect(box.playPath, box.title).toBe(href.get(box.title));
  });

  it('the same button means the same action whatever the controller', () => {
    for (const profile of PROFILES) {
      const buttons = Array.from({ length: 20 }, () => ({ pressed: false, value: 0 }));
      const axes = Array.from({ length: 10 }, () => 2); // off every stick and hat range
      const m = profile.mapping;
      buttons[m.buttons.A] = { pressed: true, value: 1 };
      expect(heldStoreActions(readPad({ axes, buttons }, profile)), profile.id).toContain('primary');
      buttons[m.buttons.A] = { pressed: false, value: 0 };
      buttons[m.buttons.B] = { pressed: true, value: 1 };
      expect(heldStoreActions(readPad({ axes, buttons }, profile)), profile.id).toContain('back');
    }
  });

  it('Tab stays the browser\'s, so the store is no keyboard trap', () => {
    const uiSrc = readFileSync(join(process.cwd(), 'components/build-store-v1/build-store-room.tsx'), 'utf8');
    expect(uiSrc).not.toMatch(/e\.key === 'Tab'/);
    expect(detectGamepadGlyphSet(null).menu).toBe('M');
  });
});
