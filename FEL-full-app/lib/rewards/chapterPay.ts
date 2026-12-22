/**
 * lib/rewards/chapterPay.ts — the story chapter pay pipe (lane/rewards-a, L7; rewards plan R21; owner 2026-12-17 rw2:
 * "pays once per chapter per account: 2,000 XP + 300 season XP + 100 Lab Credits + one chapter cosmetic").
 *
 * Off twice: the env flag ADVENTURE_CHAPTER_PAY_ENABLED (the route is a 404 without it) and the knob rewards.chapterPay
 * (lib/rewards/switches.ts). At 0 the route pays nothing and writes nothing.
 *
 * ONCE PER ACCOUNT PER CHAPTER. The Lab Credits ledger row is the record: its idempotency key `adventure:<chapterId>:<userId>`
 * is unique in WalletLedgerEntry, and the claim runs under the player's row lock (lockPlayerForDailyCap), checks that key
 * first and pays nothing when it is there. No new table: the start stamp is a zero-delta ledger row too (the drill's and the
 * training day's precedent, "the ledger row is the record").
 *
 * PLAUSIBILITY (server time only; the client sends nothing but the chapter id):
 *   - the chapter must be one the story has (CHAPTER_PAY table below);
 *   - a later chapter needs the chapter before it paid first;
 *   - the chapter must have been started on the server (`markChapterStart`, called when its first beat plays) at least
 *     checkpoints x CHAPTER_CHECKPOINT_MIN_SECONDS ago. Chapter 1 alone may fall back to the account's creation time
 *     (the plan's "Chapter 1 retroactive on first claim": players who finished it before this pipe have no start stamp).
 *   A refusal pays nothing and says why.
 *
 * INSIDE THE CAPS. The 2,000 XP is cut to what is left of the day's 50,000 XP cap (DAILY_XP_CAP), never over it.
 */

import ch01 from '@/lib/adventure/story/chapters/01-first-gate.json';
import ch02 from '@/lib/adventure/story/chapters/02-stormside.json';
import { DAILY_XP_CAP } from '@/lib/economy-caps';
import { CHAPTER_LOOKS, type EarnedLook } from './earnedLooks';
import { chapterPayOn } from './switches';

/** rw2 amounts (owner 2026-12-17, the recommended option). */
export const CHAPTER_PAY_XP = 2_000;
export const CHAPTER_PAY_SEASON_XP = 300;
export const CHAPTER_PAY_LC = 100;
/** assumption: 90 seconds a checkpoint is the floor for a real run (Chapter 1 has 10 checkpoints and takes 30 to 60 minutes,
 *  so the floor is 15 minutes, a quarter of the slowest and half of the quickest). */
export const CHAPTER_CHECKPOINT_MIN_SECONDS = 90;

export const CHAPTER_PAY_REASON = 'ADVENTURE_CHAPTER';
export const CHAPTER_START_REASON = 'ADVENTURE_CHAPTER_START';
export const chapterPayKey = (chapterId: string, userId: string): string => `adventure:${chapterId}:${userId}`;
export const chapterStartKey = (chapterId: string, userId: string): string => `adventure-start:${chapterId}:${userId}`;

export interface PayableChapter {
  id: string;
  number: number;
  checkpoints: number;
  prev: string | null;
  look: EarnedLook;
}

type ChapterJson = { id: string; number: number; beats: Array<{ checkpoint?: unknown }> };
function payable(c: ChapterJson, prev: string | null): PayableChapter {
  return { id: c.id, number: c.number, checkpoints: c.beats.filter((b) => !!b.checkpoint).length, prev, look: CHAPTER_LOOKS[c.id] };
}

/** The chapters that pay, in order. Chapter 2 is here so its pay works the day the owner opens it (story.ch2); until then
 *  no client reaches its end. */
export const CHAPTER_PAY: Readonly<Record<string, PayableChapter>> = {
  ch01: payable(ch01 as ChapterJson, null),
  ch02: payable(ch02 as ChapterJson, 'ch01'),
};

export const chapterMinMs = (c: PayableChapter): number => c.checkpoints * CHAPTER_CHECKPOINT_MIN_SECONDS * 1000;

export type ChapterRefusal = 'unknown_chapter' | 'previous_chapter' | 'not_started' | 'too_fast';

/** Pure: may this claim pay? `startAt` is the server's start stamp (or, for Chapter 1 only, the account's creation). */
export function chapterPlausible(chapterId: string, nowMs: number, startAt: number | null, prevPaid: boolean): { ok: true } | { ok: false; reason: ChapterRefusal } {
  const c = CHAPTER_PAY[chapterId];
  if (!c) return { ok: false, reason: 'unknown_chapter' };
  if (c.prev && !prevPaid) return { ok: false, reason: 'previous_chapter' };
  if (startAt == null || !Number.isFinite(startAt)) return { ok: false, reason: 'not_started' };
  if (nowMs - startAt < chapterMinMs(c)) return { ok: false, reason: 'too_fast' };
  return { ok: true };
}

/** What a paid claim gives, the XP cut to the day's cap headroom. */
export function chapterAmounts(earnedXpToday: number): { xp: number; seasonXp: number; lc: number } {
  return { xp: Math.max(0, Math.min(CHAPTER_PAY_XP, DAILY_XP_CAP - Math.max(0, earnedXpToday))), seasonXp: CHAPTER_PAY_SEASON_XP, lc: CHAPTER_PAY_LC };
}

// ── server ───────────────────────────────────────────────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export interface ChapterPayDeps {
  /** The switch (rewards.chapterPay). Defaults to the knob; the probe passes its own to show that 0 writes nothing. */
  on?: () => boolean;
  /** Make sure the player row exists (the lock reads it). */
  readProfile: (userId: string) => Promise<unknown>;
  wallet: (tx: Db, userId: string) => Promise<{ id: string; lc?: bigint | number | null } | null>;
  earnedXpToday: (tx: Db, userId: string, now: Date) => Promise<number>;
  lock: (tx: Db, userId: string) => Promise<void>;
  applyLc: (tx: Db, a: { playerId: string; delta: number; reasonCode: string; source: 'milestone'; idempotencyKey: string; metadata: Record<string, unknown> }) => Promise<unknown>;
  seasonXp: (tx: Db, userId: string, xp: number) => Promise<{ events?: unknown[] } | null>;
  /** After the commit: book the season tier-ups the season XP reached (idempotent on their own keys). */
  bookTierUps?: (userId: string, r: unknown) => Promise<void>;
}

export type ClaimResult =
  | { paid: true; chapterId: string; xp: number; seasonXp: number; lc: number; look: string }
  | { paid: false; chapterId: string; reason: ChapterRefusal | 'already' | 'off' };

async function ledgerRow(tx: Db, key: string): Promise<{ createdAt: Date } | null> {
  return tx.walletLedgerEntry.findUnique({ where: { idempotencyKey: key }, select: { createdAt: true } });
}

/** Stamp the chapter's start on the server (first beat). Idempotent: the first stamp stands. */
export async function markChapterStart(db: Db, userId: string, chapterId: string, now: Date, deps: Pick<ChapterPayDeps, 'wallet' | 'on'>): Promise<{ started: boolean; at: string | null; reason?: 'unknown_chapter' | 'off' }> {
  if (!(deps.on ?? chapterPayOn)()) return { started: false, at: null, reason: 'off' };
  if (!CHAPTER_PAY[chapterId]) return { started: false, at: null, reason: 'unknown_chapter' };
  const key = chapterStartKey(chapterId, userId);
  const prior = await ledgerRow(db, key);
  if (prior) return { started: false, at: new Date(prior.createdAt).toISOString() };
  const wallet = await deps.wallet(db, userId);
  if (!wallet) return { started: false, at: null };
  try {
    await db.walletLedgerEntry.create({
      data: {
        walletId: wallet.id, currency: 'lc', delta: BigInt(0), balanceAfter: BigInt(Number(wallet.lc ?? 0)),
        reasonCode: CHAPTER_START_REASON, source: 'gameplay', idempotencyKey: key, metadata: { chapterId }, createdAt: now,
      },
    });
    return { started: true, at: now.toISOString() };
  } catch (e) {
    if ((e as { code?: string })?.code === 'P2002') {
      const won = await ledgerRow(db, key);
      return { started: false, at: won ? new Date(won.createdAt).toISOString() : null };
    }
    throw e;
  }
}

/** Pay a finished chapter once, or say why not. */
export async function claimChapterPay(db: Db, userId: string, chapterId: string, now: Date, deps: ChapterPayDeps): Promise<ClaimResult> {
  if (!(deps.on ?? chapterPayOn)()) return { paid: false, chapterId, reason: 'off' };   // switch at 0: nothing read, nothing written
  const c = CHAPTER_PAY[chapterId];
  if (!c) return { paid: false, chapterId, reason: 'unknown_chapter' };
  await deps.readProfile(userId);
  let season: unknown = null;
  let out: ClaimResult;
  try {
    out = await db.$transaction(async (tx: Db) => {
      await deps.lock(tx, userId);
      if (await ledgerRow(tx, chapterPayKey(chapterId, userId))) return { paid: false, chapterId, reason: 'already' } as const;
      const start = await ledgerRow(tx, chapterStartKey(chapterId, userId));
      let startAt = start ? new Date(start.createdAt).getTime() : null;
      if (startAt == null && !c.prev) {
        const u = await tx.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
        startAt = u?.createdAt ? new Date(u.createdAt).getTime() : null;
      }
      const prevPaid = c.prev ? !!(await ledgerRow(tx, chapterPayKey(c.prev, userId))) : true;
      const ok = chapterPlausible(chapterId, now.getTime(), startAt, prevPaid);
      if (!ok.ok) return { paid: false, chapterId, reason: ok.reason } as const;
      const amt = chapterAmounts(await deps.earnedXpToday(tx, userId, now));
      await deps.applyLc(tx, {
        playerId: userId, delta: amt.lc, reasonCode: CHAPTER_PAY_REASON, source: 'milestone', idempotencyKey: chapterPayKey(chapterId, userId),
        metadata: { chapterId, xp: amt.xp, seasonXp: amt.seasonXp, look: c.look.itemId },
      });
      if (amt.xp > 0) await tx.playerProfile.update({ where: { userId }, data: { xp: { increment: amt.xp } } });
      await tx.ownedWearable.createMany({ data: [{ userId, itemId: c.look.itemId }], skipDuplicates: true });
      season = await deps.seasonXp(tx, userId, amt.seasonXp);
      return { paid: true, chapterId, xp: amt.xp, seasonXp: amt.seasonXp, lc: amt.lc, look: c.look.itemId } as const;
    });
  } catch (e) {
    // two claims at once: the row lock makes the second wait and then see the key; a lost race on the key itself lands here
    if ((e as { code?: string })?.code === 'P2002') return { paid: false, chapterId, reason: 'already' };
    throw e;
  }
  if (out.paid && season && deps.bookTierUps) await deps.bookTierUps(userId, season).catch((e) => console.warn('[chapter-pay] TIER_UP_BOOK_FAILED', e));
  return out;
}

/** XP a ledger reason paid since `since` (its rows carry `metadata.xp`): the chapter's and the training day's XP, which the
 *  daily cap counts next to the games' (lib/training-day/deps.ts, lib/rewards/chapterPayDeps.ts). */
export async function ledgerXpSince(db: Db, userId: string, since: Date, reasons: string[]): Promise<number> {
  const rows: Array<{ metadata: unknown }> = await db.walletLedgerEntry.findMany({
    where: { wallet: { playerId: userId }, reasonCode: { in: reasons }, createdAt: { gte: since } }, select: { metadata: true }, take: 50,
  }).catch(() => []);
  let xp = 0;
  for (const r of rows) {
    const v = r.metadata && typeof r.metadata === 'object' ? (r.metadata as { xp?: unknown }).xp : 0;
    if (typeof v === 'number' && Number.isFinite(v)) xp += v;
  }
  return xp;
}
