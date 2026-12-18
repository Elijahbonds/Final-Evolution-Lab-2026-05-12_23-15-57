/**
 * lib/marketing/referral.ts — viral referral loop (Phase 5).
 *
 * A registered athlete gets a stable share code (/?ref=CODE). When a lead who
 * arrived via that code converts to a registered account, the REFERRER earns
 * a reward exactly once (Lab Credits plus a cosmetic since LANG-PASS B14; shards before) (idempotent per referred user), the conversion is
 * recorded, and the referrer is emailed. All conversion work is best-effort:
 * a referral hiccup must NEVER fail a signup.
 *
 * This module talks to the DB + wallet, so it is server-only (not a pure core),
 * but the code-generation math is pure and unit-tested.
 */
import 'server-only';
import type { PrismaClient } from '@/lib/generated/prisma';
import { applyLc, grantServerReward, resolveRule } from '@/lib/wallet/wallet-service';
import { DEFAULT_REWARD_RULES, REASON, computeGrant } from '@/lib/wallet/reward-rules';
import { areBothReferralAdults } from '@/lib/marketing/referralAdult';
import { sendReferralRewardEmail } from '@/lib/marketing/email';
import { normalizeEmail } from '@/lib/marketing/funnel';
import {
  REFERRAL_SIGNUP_COSMETIC, REFERRAL_SIGNUP_COSMETIC_NAME, REFERRAL_SIGNUP_DAILY_MAX, REFERRAL_SIGNUP_PAYS_LC,
  generateReferralCode, isValidReferralCode,
} from '@/lib/marketing/referral-core';
import { isCoachReferralTrackingEnabled } from '@/lib/flags';
import { coachAttributionGate } from '@/lib/marketing/coachReferral';

export { generateReferralCode, isValidReferralCode };

// LANG-PASS B14: what the ?ref= sign-up pays (Lab Credits plus a cosmetic) is set in lib/marketing/referral-core.ts, pure, so the
// share cards can say the same numbers the payout uses.
/** The referrer's Lab Credits (inside the daily limit) and, the first time, the cosmetic. Throws only on a database error. */
async function payReferralLcAndCosmetic(
  prisma: PrismaClient, referrerId: string, referredUserId: string, code: string,
): Promise<{ lc: number; cosmetic: string | null }> {
  let lc = 0;
  const rule = (await resolveRule(prisma as never, REASON.REFERRAL_SIGNUP_LC).catch(() => null)) ?? DEFAULT_REWARD_RULES[REASON.REFERRAL_SIGNUP_LC];
  const amount = rule && rule.active && rule.currency === 'lc' ? computeGrant(rule, {}) : 0;
  if (amount > 0) {
    const paidToday = await prisma.walletLedgerEntry.count({
      where: { wallet: { playerId: referrerId }, reasonCode: REASON.REFERRAL_SIGNUP_LC, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
    });
    if (paidToday < REFERRAL_SIGNUP_DAILY_MAX) {
      // the same key the shard grant used, so a sign-up that was already paid in shards is never paid again
      const paid = await applyLc(prisma, {
        playerId: referrerId, delta: amount, reasonCode: REASON.REFERRAL_SIGNUP_LC, source: 'milestone',
        idempotencyKey: `referral:${referredUserId}`, metadata: { referredUserId, code },
      });
      lc = paid.replayed ? 0 : paid.delta;
    }
  }
  let cosmetic: string | null = null;
  try {
    await prisma.cardOwnership.create({ data: { userId: referrerId, cardKey: REFERRAL_SIGNUP_COSMETIC } });
    cosmetic = REFERRAL_SIGNUP_COSMETIC;
  } catch (e: any) {
    if (e?.code !== 'P2002') throw e; // P2002: already owned, so this referral pays Lab Credits only
  }
  return { lc, cosmetic };
}

/** Get or lazily create the caller's stable referral code. */
export async function ensureReferralCode(prisma: PrismaClient, userId: string): Promise<string> {
  const existing = await prisma.referralCode.findUnique({ where: { userId } });
  if (existing) return existing.code;
  // Retry a few times on the (astronomically rare) code collision.
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateReferralCode();
    try {
      const created = await prisma.referralCode.create({ data: { userId, code } });
      return created.code;
    } catch (e: any) {
      if (e?.code === 'P2002') {
        // Either the user got a code concurrently, or the code collided.
        const again = await prisma.referralCode.findUnique({ where: { userId } });
        if (again) return again.code;
        continue;
      }
      throw e;
    }
  }
  throw new Error('could not allocate referral code');
}

/** LANG-PASS B14: the Lab Credits sign-up referrals have paid this referrer (the ledger's REFERRAL_SIGNUP_LC rows). Best-effort: a
 *  failed read shows 0 and never fails the card. */
async function referralLcEarned(prisma: PrismaClient, userId: string): Promise<number> {
  try {
    const agg = await prisma.walletLedgerEntry.aggregate({
      where: { wallet: { playerId: userId }, reasonCode: REASON.REFERRAL_SIGNUP_LC, delta: { gt: 0 } },
      _sum: { delta: true },
    });
    return Number(agg._sum.delta ?? 0);
  } catch {
    return 0;
  }
}

/** Referral stats for the caller's profile UI. */
export async function getReferralStats(prisma: PrismaClient, userId: string) {
  const rc = await prisma.referralCode.findUnique({
    where: { userId },
    include: { _count: { select: { conversions: true } } },
  });
  if (!rc) return { code: null as string | null, clicks: 0, signups: 0, conversions: 0, shardsEarned: 0, lcEarned: 0 };
  const agg = await prisma.referralConversion.aggregate({
    where: { referrerId: userId },
    _sum: { shardsAwarded: true },
  });
  return {
    code: rc.code,
    clicks: rc.clicks,
    signups: rc.signups,
    conversions: rc._count.conversions,
    shardsEarned: agg._sum.shardsAwarded ?? 0,
    lcEarned: await referralLcEarned(prisma, userId),
  };
}

/**
 * Convert a referral when a new user registers. Resolves the referrer either
 * from an explicit code (signup ?ref=) or from a previously-captured lead row
 * for this email. Grants the referrer shards ONCE (idempotent per referred
 * user). Fully best-effort — returns silently on any miss or error.
 */
export async function convertReferralOnSignup(
  prisma: PrismaClient,
  args: { referredUserId: string; email: string; refCode?: string | null }
): Promise<{ converted: boolean; shards: number; lc?: number; cosmetic?: string | null }> {
  try {
    const email = normalizeEmail(args.email);
    const lead = await prisma.marketingLead.findUnique({ where: { email } });
    const code = (args.refCode || lead?.referredByCode || '').toUpperCase();

    // Always advance the lead lifecycle to converted if we have one.
    if (lead && lead.stage !== 'converted') {
      await prisma.marketingLead.update({
        where: { email },
        data: { stage: 'converted', convertedUserId: args.referredUserId },
      }).catch(() => {});
    }

    if (!code || !isValidReferralCode(code)) return { converted: false, shards: 0 };
    const rc = await prisma.referralCode.findUnique({ where: { code } });
    if (!rc) return { converted: false, shards: 0 };
    if (rc.userId === args.referredUserId) return { converted: false, shards: 0 }; // no self-referral

    // PASSION-4 (COACH_REFERRAL_TRACKING_ENABLED, default off: this block never runs): only a verified adult refers and only a
    // verified adult is attributed; a lead-matched code must be inside the window. Any refusal stores and grants nothing.
    if (isCoachReferralTrackingEnabled()) {
      const gate = await coachAttributionGate(prisma, {
        referrerId: rc.userId,
        referredId: args.referredUserId,
        via: args.refCode ? 'code' : 'lead',
        leadSeenAt: lead?.lastSeenAt ?? null,
      });
      if (!gate.ok) return { converted: false, shards: 0 };
    }

    // Idempotent: one conversion per referred user (unique constraint).
    const already = await prisma.referralConversion.findUnique({ where: { referredUserId: args.referredUserId } });
    if (already) return { converted: true, shards: already.shardsAwarded };

    // REFERRAL-AGE-GATE-2 (no flag): attribution and the REFERRAL_BONUS shards need BOTH the referrer and the new user to be
    // verified adults (User.dobYear from the database, strict 18+ rule). A minor, an unknown age or a failed age read on either
    // side stores no conversion, counts no signup, pays no shards and sends no email. The lead row above still moves to
    // `converted`: that is the lead's lifecycle, not attribution.
    if (!(await areBothReferralAdults(prisma, rc.userId, args.referredUserId))) return { converted: false, shards: 0 };

    // LANG-PASS B14: Lab Credits plus a cosmetic; REFERRAL_SIGNUP_PAYS_LC = 0 restores the shards exactly as before.
    let shards = 0;
    let reward: { lc: number; cosmetic: string | null } | null = null;
    if (REFERRAL_SIGNUP_PAYS_LC > 0) {
      reward = await payReferralLcAndCosmetic(prisma, rc.userId, args.referredUserId, code);
    } else {
      const grant = await grantServerReward(prisma, {
        playerId: rc.userId,
        reasonCode: REASON.REFERRAL_BONUS,
        idempotencyKey: `referral:${args.referredUserId}`,
        metadata: { referredUserId: args.referredUserId, code },
      });
      shards = grant.granted.shards;
    }

    await prisma.referralConversion.create({
      data: {
        codeId: rc.id,
        referrerId: rc.userId,
        referredUserId: args.referredUserId,
        shardsAwarded: shards,
      },
    }).catch(() => {});
    await prisma.referralCode.update({ where: { id: rc.id }, data: { signups: { increment: 1 } } }).catch(() => {});

    // Email the referrer their reward (best-effort).
    const referrer = await prisma.user.findUnique({ where: { id: rc.userId }, select: { email: true, name: true } });
    if (referrer?.email) {
      // nothing to tell when the daily limit held the LC back and the cosmetic was already owned
      if (reward) { if (reward.lc > 0 || reward.cosmetic) void sendReferralRewardEmail(referrer.email, referrer.name ?? 'Athlete', { lc: reward.lc, cosmetic: reward.cosmetic ? REFERRAL_SIGNUP_COSMETIC_NAME : null }); }
      else void sendReferralRewardEmail(referrer.email, referrer.name ?? 'Athlete', shards);
    }

    return reward ? { converted: true, shards, lc: reward.lc, cosmetic: reward.cosmetic } : { converted: true, shards };
  } catch (err) {
    console.error('convertReferralOnSignup failed', err);
    return { converted: false, shards: 0 };
  }
}
