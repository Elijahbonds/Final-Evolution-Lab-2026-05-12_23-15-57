// lane/rewards-a (L7): the chapter pay pipe's pure rules, the earned-only looks, and the client staying quiet at 0.
// The once-per-account, refusal and switch-at-0 proofs on a real Postgres are scripts/probes/rewards-a/chapter-pay-pg.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHAPTER_PAY, CHAPTER_PAY_LC, CHAPTER_PAY_SEASON_XP, CHAPTER_PAY_XP, chapterAmounts, chapterMinMs, chapterPayKey, chapterPlausible } from './chapterPay';
import { ALL_EARNED_LOOKS, CHAPTER_LOOKS, FRIENDS_LADDER } from './earnedLooks';
import { SLOTS, allWearablesForSlot, getWearable, isPurchasableWearable, wearablesForSlot } from '@/lib/closet/wearable-catalog';
import { DAILY_XP_CAP } from '@/lib/economy-caps';

const MIN = 60_000;

describe('chapter pay: amounts (rw2) and the daily XP cap', () => {
  it('pays the owner amounts: 2,000 XP, 300 season XP, 100 Lab Credits', () => {
    expect([CHAPTER_PAY_XP, CHAPTER_PAY_SEASON_XP, CHAPTER_PAY_LC]).toEqual([2000, 300, 100]);
    expect(chapterAmounts(0)).toEqual({ xp: 2000, seasonXp: 300, lc: 100 });
  });
  it('cuts the XP to what is left of the day cap, never over it', () => {
    expect(chapterAmounts(DAILY_XP_CAP - 500).xp).toBe(500);
    expect(chapterAmounts(DAILY_XP_CAP).xp).toBe(0);
    expect(chapterAmounts(DAILY_XP_CAP + 9_000).xp).toBe(0);
  });
  it('one key per account per chapter', () => {
    expect(chapterPayKey('ch01', 'u1')).toBe('adventure:ch01:u1');
    expect(chapterPayKey('ch01', 'u1')).not.toBe(chapterPayKey('ch02', 'u1'));
  });
});

describe('chapter pay: plausibility (server time only)', () => {
  const now = Date.UTC(2026, 11, 18, 20);
  it('reads the checkpoints from the chapter files: 10 each, so 15 minutes', () => {
    expect(CHAPTER_PAY.ch01.checkpoints).toBe(10);
    expect(chapterMinMs(CHAPTER_PAY.ch01)).toBe(15 * MIN);
  });
  it('refuses a chapter the story does not have', () => {
    expect(chapterPlausible('ch99', now, now - 60 * MIN, true)).toEqual({ ok: false, reason: 'unknown_chapter' });
  });
  it('refuses a finish faster than the checkpoints allow, pays one at the floor', () => {
    expect(chapterPlausible('ch01', now, now - 14 * MIN, true)).toEqual({ ok: false, reason: 'too_fast' });
    expect(chapterPlausible('ch01', now, now - 15 * MIN, true)).toEqual({ ok: true });
  });
  it('refuses a chapter never started on the server', () => {
    expect(chapterPlausible('ch01', now, null, true)).toEqual({ ok: false, reason: 'not_started' });
  });
  it('refuses Chapter 2 before Chapter 1 is paid', () => {
    expect(chapterPlausible('ch02', now, now - 60 * MIN, false)).toEqual({ ok: false, reason: 'previous_chapter' });
    expect(chapterPlausible('ch02', now, now - 60 * MIN, true)).toEqual({ ok: true });
  });
});

describe('earned-only looks: worn, never sold', () => {
  it('every chapter that pays has its own look', () => {
    for (const c of Object.values(CHAPTER_PAY)) expect(c.look).toBe(CHAPTER_LOOKS[c.id]);
  });
  it('resolve in the closet, are never buyable and never in the coin store', () => {
    const store = SLOTS.flatMap((s) => wearablesForSlot(s).map((w) => w.itemId));
    const all = SLOTS.flatMap((s) => allWearablesForSlot(s).map((w) => w.itemId));
    for (const l of ALL_EARNED_LOOKS) {
      expect(getWearable(l.itemId)?.slot).toBe(l.slot);
      expect(isPurchasableWearable(l.itemId)).toBe(false);
      expect(store).not.toContain(l.itemId);
      expect(all).toContain(l.itemId);
    }
  });
  // 2026-12-25: the owner named Chapter 2's look ("Stormside Headband"), so it is no longer a placeholder; every other chapter and
  // friends look still must be. (Was: every chapter and friends look matches /^\[PLACEHOLDER\] /.)
  it('ids are unique; the chapter and friends looks stay placeholders until the owner names them (ch02 is named)', () => {
    const ids = ALL_EARNED_LOOKS.map((l) => l.itemId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of ALL_EARNED_LOOKS) {   // the training and closet looks were named by the owner 2026-12-22
      if (l.from === 'training' || l.from === 'closet') expect(l.name).not.toMatch(/\[/);
      else if (l.itemId === 'earned_ch02_headband') expect(l.name).toBe('Stormside Headband');
      else if (l.itemId === 'earned_ch01_wristband') expect(l.name).toBe('Stonerise Wristband');   // owner 2026-12-25 (decision card); was a placeholder
      else expect(l.name).toMatch(/^\[PLACEHOLDER\] /);
    }
    expect(FRIENDS_LADDER.map((r) => r.friends)).toEqual([1, 3, 5, 10]);
  });
});

describe('the story client sends nothing while rewards.chapterPay is 0', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); vi.doUnmock('./switches'); });
  it('no request at 0; one start a visit and a claim at 1', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_u: string, i: { body: string }) => { calls.push(i.body); return new Response('{}'); }));
    vi.doMock('./switches', async (orig) => ({ ...(await orig<typeof import('./switches')>()), chapterPayOn: () => false }));
    let c = await import('./chapterPayClient');
    c.chapterSeen('ch01'); c.chapterFinished('ch01'); c.claimFinished({ 'chapter.ch01.done': true });
    expect(calls).toEqual([]);
    vi.resetModules();
    vi.doMock('./switches', async (orig) => ({ ...(await orig<typeof import('./switches')>()), chapterPayOn: () => true }));
    c = await import('./chapterPayClient');
    c.chapterSeen('ch01'); c.chapterSeen('ch01'); c.chapterFinished('ch01'); c.claimFinished({ 'chapter.ch01.done': true, 'chapter.ch02.done': false });
    expect(calls.map((b) => JSON.parse(b))).toEqual([
      { chapterId: 'ch01', step: 'start' }, { chapterId: 'ch01', step: 'claim' }, { chapterId: 'ch01', step: 'claim' },
    ]);
  });
});
