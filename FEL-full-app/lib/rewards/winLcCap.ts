/**
 * lib/rewards/winLcCap.ts — rw3 (owner 2026-12-17, "a daily cap on Lab Credits from wins", as recommended; rewards plan G14 / R24):
 * the Lab Credits a won session pays (SESSION_WIN_LC, 15) stop at WIN_LC_DAILY_CAP a Pacific day. The streak's Lab Credits are never
 * capped here, and nothing else a session pays moves. Behind rewards.winLcCap (lib/rewards/switches.ts).
 *
 * The day is the wallet's (Pacific, lib/wallet/dailyKey.ts). What was paid today is read from the session's own ledger rows
 * (reason SESSION_CREDITS) under the profile row lock the sessions route already holds (lockPlayerForDailyCap), so two finishes at
 * once cannot both read the same headroom. A row filed with the switch on carries `winLc` (the win's share); an older row's win
 * share is its delta less the streak's share (5 × min(day, 7) when its metadata says the streak was paid).
 */
import { ptDayBounds } from '@/lib/wallet/dailyKey';
import { STREAK_CAP_DAYS, STREAK_LC_PER_DAY } from '@/lib/session-payout';

/** Lab Credits from wins a Pacific day: 10 wins at 15. assumption: (new) the plan's example number (R24 "e.g. 150 a Pacific day");
 *  the owner approved the cap as recommended, so 150 is flagged for the owner's eye. */
export const WIN_LC_DAILY_CAP = 150;

/** The reason code the sessions route files its Lab Credits under (app/api/sessions/route.ts). */
export const SESSION_CREDITS_REASON = 'SESSION_CREDITS';

/** What this win may still pay today. */
export function capWinLc(win: number, paidToday: number, cap: number = WIN_LC_DAILY_CAP): number {
  if (!Number.isFinite(win) || win <= 0) return 0;
  const left = Math.max(0, cap - Math.max(0, Number.isFinite(paidToday) ? paidToday : 0));
  return Math.min(Math.round(win), left);
}

/** The win's share of one SESSION_CREDITS ledger row. */
export function winShareOf(delta: number | bigint, metadata: unknown): number {
  const m = (metadata && typeof metadata === 'object' ? metadata : {}) as { winLc?: unknown; streakBonus?: unknown; streakDays?: unknown };
  if (typeof m.winLc === 'number' && Number.isFinite(m.winLc)) return Math.max(0, m.winLc);
  const d = Number(delta);
  if (!Number.isFinite(d) || d <= 0) return 0;
  const days = typeof m.streakDays === 'number' && Number.isFinite(m.streakDays) ? m.streakDays : 0;
  const streak = m.streakBonus === true ? STREAK_LC_PER_DAY * Math.min(Math.max(0, days), STREAK_CAP_DAYS) : 0;
  return Math.max(0, d - streak);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

/** Lab Credits from wins already paid this Pacific day. Call under the profile row lock. */
export async function winLcPaidToday(db: Db, userId: string, now: Date): Promise<number> {
  const rows: Array<{ delta: bigint | number; metadata: unknown }> = await db.walletLedgerEntry.findMany({
    where: { wallet: { playerId: userId }, reasonCode: SESSION_CREDITS_REASON, delta: { gt: 0 }, createdAt: { gte: ptDayBounds(now).start } },
    select: { delta: true, metadata: true },
    take: 500,
  });
  return rows.reduce((sum, r) => sum + winShareOf(r.delta, r.metadata), 0);
}

/** The end card's line when the cap held a win's Lab Credits back. */
export const WIN_LC_CAP_NOTE = 'Lab Credits from wins are done for today. Your XP and streak still count, and wins pay again tomorrow.';
