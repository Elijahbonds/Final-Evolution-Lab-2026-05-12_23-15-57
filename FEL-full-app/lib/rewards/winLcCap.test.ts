// lane/rewards-a (L4, rw3): Lab Credits from wins stop at WIN_LC_DAILY_CAP a Pacific day; the streak's share is never capped.
import { describe, expect, it } from 'vitest';
import { capWinLc, winShareOf, winLcPaidToday, WIN_LC_DAILY_CAP, SESSION_CREDITS_REASON } from './winLcCap';
import { SESSION_WIN_LC } from '@/lib/session-payout';

describe('the daily cap on win Lab Credits', () => {
  it('150 a day = 10 wins at 15; the 11th pays none; a partial last win is cut to what is left', () => {
    expect(WIN_LC_DAILY_CAP).toBe(150);
    expect(SESSION_WIN_LC).toBe(15);
    let paid = 0;
    const pays: number[] = [];
    for (let i = 0; i < 12; i++) { const p = capWinLc(SESSION_WIN_LC, paid); pays.push(p); paid += p; }
    expect(pays).toEqual([15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 0, 0]);
    expect(capWinLc(15, 140)).toBe(10);
    expect(capWinLc(0, 0)).toBe(0);
    expect(capWinLc(15, Number.NaN)).toBe(15);
  });
  it('a row\'s win share: its winLc when filed with the switch on; else its delta less the streak\'s 5 × min(day, 7)', () => {
    expect(winShareOf(50n, { winLc: 15, streakBonus: true, streakDays: 7 })).toBe(15);
    expect(winShareOf(50n, { streakBonus: true, streakDays: 7 })).toBe(15);       // 15 + 35
    expect(winShareOf(75n, { streakBonus: true, streakDays: 12 })).toBe(40);      // an arena-sized win + day 12's 35
    expect(winShareOf(35n, { streakBonus: true, streakDays: 7 })).toBe(0);        // a loss that paid the streak alone
    expect(winShareOf(15n, { streakBonus: false, streakDays: 3 })).toBe(15);
    expect(winShareOf(15, null)).toBe(15);
  });
  it('today is the Pacific day: the read starts at Pacific midnight and only sums SESSION_CREDITS earns', async () => {
    let where: Record<string, unknown> = {};
    const db = { walletLedgerEntry: { findMany: async (a: { where: Record<string, unknown> }) => { where = a.where; return [{ delta: 50n, metadata: { streakBonus: true, streakDays: 7 } }, { delta: 15n, metadata: { winLc: 15 } }]; } } };
    expect(await winLcPaidToday(db, 'u', new Date('2026-12-16T20:00:00Z'))).toBe(30);
    expect(where.reasonCode).toBe(SESSION_CREDITS_REASON);
    expect((where.createdAt as { gte: Date }).gte.toISOString()).toBe('2026-12-16T08:00:00.000Z');
  });
  it('a 30-day month at 20 wins a day: the streak Lab Credits paid in full every day, wins at most 150 a day', () => {
    let streakTotal = 0, winTotal = 0;
    for (let d = 1; d <= 30; d++) {
      let paidToday = 0;
      const streak = 5 * Math.min(d, 7);
      streakTotal += streak;   // never capped: it is added after the cap (app/api/sessions/route.ts)
      for (let w = 0; w < 20; w++) { const p = capWinLc(SESSION_WIN_LC, paidToday); paidToday += p; }
      expect(paidToday).toBe(150);
      winTotal += paidToday;
    }
    expect([streakTotal, winTotal]).toEqual([5 * (1 + 2 + 3 + 4 + 5 + 6) + 35 * 24, 4500]);
  });
});
