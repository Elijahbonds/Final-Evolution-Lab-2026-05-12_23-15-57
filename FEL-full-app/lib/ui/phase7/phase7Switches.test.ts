import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import {
  P7_PURPLE_GLASS,
  P7_READABLE_FLOOR,
  P7_FIRST60_ONBOARDING,
  P7_PLAIN_WORDS,
  P7_ME_AND_SHOP,
  P7_CLEAR_RESULTS_EMPTY,
  isP7PurpleGlassOn,
  isP7ReadableFloorOn,
  isP7First60On,
  isP7PlainWordsOn,
  isP7MeAndShopOn,
  isP7ClearResultsEmptyOn,
} from './switches';
import { phase7ModeAllowed } from './guard';
import { p7ReadableProps, p7GlassProps } from './readableFloor';
import {
  p7Copy,
  p7CurrencyUnit,
  p7FamilyBlurb,
  p7ArenaWonForfeit,
  p7ArenaExpiredForfeit,
  p7ArenaPosted,
  p7ArenaRivalAccepts,
  p7ArenaRefunded,
  p7ArenaWonNoShow,
  p7ArenaMissedNoRefund,
  p7ArenaOpponentWonNoShow,
  p7ArenaExpiredHelp,
  p7PrqHeading,
  P7_FAMILY_BLURBS,
} from './plainWords';

const SWITCH_IDS = [
  'ui.p7PurpleGlass',
  'ui.p7ReadableFloor',
  'ui.p7First60Onboarding',
  'ui.p7PlainWords',
  'ui.p7MeAndShop',
  'ui.p7ClearResultsEmpty',
] as const;

afterEach(() => {
  resetFeelForTests();
  delete process.env.FEL_P7_PURPLE_GLASS;
  delete process.env.FEL_P7_READABLE_FLOOR;
  delete process.env.FEL_P7_FIRST60_ONBOARDING;
  delete process.env.FEL_P7_PLAIN_WORDS;
  delete process.env.FEL_P7_ME_AND_SHOP;
  delete process.env.FEL_P7_CLEAR_RESULTS_EMPTY;
});

describe('Phase 7 UI/UX switches & guards (T-P7-01, T-P7-02, T-P7-03, T-P7-04, T-P7-06)', () => {
  it('T-P7-01: five Phase 7 switches ship 1 (owner, 2026-12-30: turn those switches on), the purple glass 0, all six and register clean knobs', () => {
    expect(P7_PURPLE_GLASS).toBe(0);
    expect(P7_READABLE_FLOOR).toBe(1);
    expect(P7_FIRST60_ONBOARDING).toBe(1);
    expect(P7_PLAIN_WORDS).toBe(1);
    expect(P7_ME_AND_SHOP).toBe(1);
    expect(P7_CLEAR_RESULTS_EMPTY).toBe(1);

    expect(isP7PurpleGlassOn()).toBe(false);
    expect(isP7ReadableFloorOn()).toBe(true);
    expect(isP7First60On()).toBe(true);
    expect(isP7PlainWordsOn()).toBe(true);
    expect(isP7MeAndShopOn()).toBe(true);
    expect(isP7ClearResultsEmptyOn()).toBe(true);

    for (const id of SWITCH_IDS) {
      const k = FEEL_KNOB_BY_ID.get(id);
      expect(k, `knob ${id} must be registered`).toBeDefined();
      expect(k!.def).toBe(id === 'ui.p7PurpleGlass' ? 0 : 1);
      expect(k!.label).not.toMatch(/['<>&]/);
    }
  });

  it('T-P7-02: switching each ui.p7* knob ON activates its reader and props helpers', () => {
    setFeelUser(true);
    setFeelSession(null);

    setFeelOverride('ui.p7ReadableFloor', 0);
    expect(p7GlassProps()).toEqual({});
    expect(p7ReadableProps('onevone')).toEqual({});

    setFeelOverride('ui.p7PurpleGlass', 1);
    setFeelOverride('ui.p7ReadableFloor', 1);
    setFeelOverride('ui.p7First60Onboarding', 1);
    setFeelOverride('ui.p7PlainWords', 1);
    setFeelOverride('ui.p7MeAndShop', 1);
    setFeelOverride('ui.p7ClearResultsEmpty', 1);

    expect(isP7PurpleGlassOn()).toBe(true);
    expect(isP7ReadableFloorOn()).toBe(true);
    expect(isP7First60On()).toBe(true);
    expect(isP7PlainWordsOn()).toBe(true);
    expect(isP7MeAndShopOn()).toBe(true);
    expect(isP7ClearResultsEmptyOn()).toBe(true);

    expect(p7GlassProps()).toEqual({ 'data-fel-p7-glass': '1' });
    expect(p7ReadableProps('onevone')).toEqual({ 'data-fel-p7-readable': '1' });
  });

  it('T-P7-03: dunk, dunkduel, and karate endless are strictly blocked from Phase 7 hooks', () => {
    setFeelUser(true);
    setFeelSession(null);
    setFeelOverride('ui.p7ReadableFloor', 1);

    for (const blocked of ['dunk', 'dunkcontest', 'dunkduel', 'karate', 'karateendless', 'karate-endless', 'physics_arena', 'physics_arena_duel']) {
      expect(phase7ModeAllowed(blocked)).toBe(false);
      expect(p7ReadableProps(blocked)).toEqual({});
    }
    expect(phase7ModeAllowed(null, '/play/dunk')).toBe(false);
    expect(phase7ModeAllowed(null, '/play/dunkduel')).toBe(false);
    expect(phase7ModeAllowed(null, '/play/karate')).toBe(false);
    expect(phase7ModeAllowed(null, '/play/arena')).toBe(false);
    expect(phase7ModeAllowed('onevone', '/play/onevone')).toBe(true);
    expect(phase7ModeAllowed('arena', '/arena')).toBe(true);
  });

  it('T-P7-04: app/phase7-glass.css scopes all rules under data-fel-p7-* and never targets in-arena HUD', () => {
    const css = readFileSync(resolve(process.cwd(), 'app/phase7-glass.css'), 'utf8');
    expect(css).toContain("[data-fel-p7-glass='1']");
    expect(css).toContain("[data-fel-p7-readable='1']");
    expect(css).toContain('prefers-reduced-transparency: reduce');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain('pointer: coarse');
    expect(css).toContain('max(14px');
    expect(css).toContain('max(12px');
    expect(css).toContain('min-width: 24px');
    expect(css).toContain('min-height: 24px');
    expect(css).not.toMatch(/\.tv-hud\s*\{/);
    expect(css).not.toMatch(/hud-zones\s*\{/);
  });

  it('T-P7-06: plainWords returns legacy when OFF and plain everyday wording when ON, with zero forbidden copy', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('ui.p7PlainWords', 0);
    expect(p7CurrencyUnit()).toBe('LC');
    expect(p7ArenaWonForfeit()).toBe('Won by forfeit');
    expect(p7ArenaExpiredForfeit()).toBe('Expired — forfeited');
    expect(p7FamilyBlurb('hoops', 'Dunk contests, ones, threes, the arc.')).toBe('Dunk contests, ones, threes, the arc.');

    setFeelUser(true);
    setFeelSession(null);
    setFeelOverride('ui.p7PlainWords', 1);

    expect(p7Copy('plain', 'legacy')).toBe('plain');
    expect(p7CurrencyUnit()).toBe('Lab Credits');
    expect(p7ArenaWonForfeit()).toBe('Won (no-show win)');
    expect(p7ArenaExpiredForfeit()).toBe('Expired — missed deadline');
    expect(p7ArenaPosted(50)).toContain('50 Lab Credits entry');
    expect(p7ArenaRivalAccepts('Rival', 50)).toContain('50 Lab Credits entry');
    expect(p7ArenaRefunded(50)).toContain('50 Lab Credits entry');
    expect(p7ArenaWonNoShow('Sam')).toContain('no-show win');
    expect(p7ArenaMissedNoRefund(50)).toContain('not refunded');
    expect(p7ArenaOpponentWonNoShow('Sam')).toContain('no-show win');
    expect(p7ArenaExpiredHelp()).toContain('no-show win');
    expect(p7PrqHeading()).toContain('performance score');

    const allPlain = [
      ...Object.values(P7_FAMILY_BLURBS),
      p7ArenaWonForfeit(),
      p7ArenaExpiredForfeit(),
      p7ArenaPosted(50),
      p7ArenaRivalAccepts('Rival', 50),
      p7ArenaRefunded(50),
      p7ArenaWonNoShow('Sam'),
      p7ArenaMissedNoRefund(50),
      p7ArenaOpponentWonNoShow('Sam'),
      p7ArenaExpiredHelp(),
      p7PrqHeading(),
    ].join(' ');

    expect(allPlain).not.toMatch(/\b(forfeit|forfeited|stake|pot|rake)\b/i);
    expect(allPlain).not.toMatch(/\b(coming soon|under construction|lorem ipsum|todo)\b/i);
    expect(allPlain).not.toMatch(/\binches\b/i);
  });
});
