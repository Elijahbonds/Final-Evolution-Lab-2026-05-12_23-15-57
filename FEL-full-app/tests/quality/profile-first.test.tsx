// THE PROFILE'S FIRST SCREEN (docs/QUALITY-PLAN.md Q21; switch ui.profileFirst, ships 0).
//   0  the page exactly as it was: the markup of the profile body, the progress header and the tab hero is pinned by a
//      fingerprint taken from the code BEFORE this switch existed (commit 27a9b0f08), for a new account and a measured one;
//   1  the athlete, this week and ONE next step; stats, badges, squad and highlights are tabs with one shown; who can see the
//      profile is outside the tabs, always in view.
import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { assembleProfile, type ProfileRows } from '@/lib/profile-v2/assemble';
import { ProfileBody, nextStep } from '@/components/profile-v2/profile-body';
import { tabFromHash } from '@/components/profile-v2/profile-tabs';
import { HeroHeader } from '@/components/ui/fel/hero-header';
import { PROFILE_FIRST, profileFirstOn } from '@/lib/ui/pageFrame';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const NOW = new Date('2026-12-29T12:00:00Z');
const day = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
const empty: ProfileRows = {
  user: { name: 'New', dobYear: 1995, createdAt: day(0) }, profile: { xp: 0, streakDays: 0, avatarKey: null, cosmeticAssetId: null },
  optIn: null, prqEntries: [], mastery: [], jumpScans: [], mirrorSessions: [], bests: [], recentScores: [], playedAt: [], matches: [],
  links: { count: 0, opened: 0, attempted: 0, beaten: 0 }, card: null, coaches: [], credentials: [], triumphs: [],
};
const streak: ProfileRows = { ...empty, profile: { ...empty.profile, xp: 1200, streakDays: 4 }, playedAt: [day(0), day(1), day(2), day(3)] };
const body = (rows: ProfileRows) => renderToStaticMarkup(createElement(ProfileBody, { data: assembleProfile('u1', rows, NOW) }));
const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const on = (v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride('ui.profileFirst', v); };
afterEach(() => { setFeelOverride('ui.profileFirst', 0); setFeelUser(false); });

describe('ui.profileFirst ships 0, and 0 is the page as it was', () => {
  it('the switch is registered at 0 and reads 0', () => {
    expect(PROFILE_FIRST).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.profileFirst')?.def).toBe(PROFILE_FIRST);
    expect(profileFirstOn()).toBe(false);
  });

  it('off: the body is the markup the old code drew (fingerprints taken at 27a9b0f08)', () => {
    expect(sha(body(empty))).toBe('f2c0f73409f75634');
    expect(sha(body(streak))).toBe('375015c6ed041908');
  });

  it('off: no tabs, no next-step card, and the five blocks one under the other', () => {
    const h = body(empty);
    expect(h).not.toMatch(/data-profile-tabs|data-profile-next|role="tab/);
    expect([...h.matchAll(/<section id="(\w+)"/g)].map((m) => m[1])).toEqual(['stats', 'badges', 'squad', 'highlights', 'privacy']);
  });

  it('the hero without `snug` is the hero as it was (fingerprint taken at 27a9b0f08)', () => {
    const hero = (extra: Record<string, unknown>) => renderToStaticMarkup(createElement(HeroHeader, { eyebrow: 'Profile', title: 'Athlete', line: 'Your week.', ...extra }));
    expect(sha(hero({}))).toBe('d6e7a6ecaf0c89a3');
    expect(hero({ snug: false })).toBe(hero({}));
    expect(hero({ snug: true })).not.toBe(hero({}));
    expect(hero({ snug: true })).toContain('md:min-h-[440px]');   // a tablet and a computer keep the tall hero
  });
});

describe('ui.profileFirst 1: athlete, this week, one next step, the rest in tabs', () => {
  it('one next step, taken from the first number with nothing yet, in that tile\'s own words', () => {
    on(1);
    const data = assembleProfile('u1', empty, NOW);
    const n = nextStep(data.tiles);
    const first = data.tiles.find((t) => t.value === null && t.empty?.href)!;
    expect(n).toEqual({ text: first.empty!.text, href: first.empty!.href, cta: first.empty!.cta });
    const h = body(empty);
    expect((h.match(/data-profile-next="true"/g) ?? []).length).toBe(1);
    expect(h).toContain('Next step');
    // it comes before this week's tiles in the page, beside the athlete
    expect(h.indexOf('data-profile-next="true"')).toBeLessThan(h.indexOf('id="week-h"'));
  });

  it('with every number measured the next step is the week card', () => {
    const full = [{ key: 'jump', label: 'Jump', value: '24.0', unit: 'in', compare: null, vsLine: null, source: 'account', empty: null }] as never;
    expect(nextStep(full).href).toBe('/profile/week');
  });

  it('four tabs, the first shown, the other three in the page and hidden', () => {
    on(1);
    const h = body(empty);
    expect([...h.matchAll(/role="tab" id="profile-tab-(\w+)"/g)].map((m) => m[1])).toEqual(['stats', 'badges', 'squad', 'highlights']);
    const panels = [...h.matchAll(/<div role="tabpanel" data-profile-panel="(\w+)" aria-labelledby="profile-tab-\w+"( hidden="")?/g)].map((m) => [m[1], !!m[2]]);
    expect(panels).toEqual([['stats', false], ['badges', true], ['squad', true], ['highlights', true]]);
    // every block is still in the page: nothing was removed
    expect([...h.matchAll(/<section id="(\w+)"/g)].map((m) => m[1])).toEqual(['stats', 'badges', 'squad', 'highlights', 'privacy']);
  });

  it('who can see the profile is outside the tabs, never hidden', () => {
    on(1);
    const h = body(empty);
    const lastPanelEnd = h.lastIndexOf('data-profile-panel="highlights"');
    const privacy = h.indexOf('<section id="privacy"');
    expect(privacy).toBeGreaterThan(lastPanelEnd);
    const tabsBlock = h.slice(h.indexOf('data-profile-tabs'), privacy);
    expect(tabsBlock).not.toContain('Who can see your profile');
  });

  it('a link to /profile#badges picks that tab; an unknown fragment picks none', () => {
    const ids = ['stats', 'badges', 'squad', 'highlights'];
    expect(tabFromHash('#badges', ids)).toBe('badges');
    expect(tabFromHash('#stats', ids)).toBe('stats');
    expect(tabFromHash('#privacy', ids)).toBeNull();
    expect(tabFromHash('', ids)).toBeNull();
  });
});
