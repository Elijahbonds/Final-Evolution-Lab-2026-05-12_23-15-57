/**
 * lib/marketing/referral-core.ts — PURE referral-code helpers, and (LANG-PASS B14) what a referral sign-up pays.
 *
 * No DB / network / server-only imports, so both the server module
 * (lib/marketing/referral.ts) and the unit tests import the SAME logic
 * (single source of truth — never fork a core).
 */
import { DEFAULT_REWARD_RULES, REASON, computeGrant } from '@/lib/wallet/reward-rules';

// Unambiguous alphabet (no 0/O/1/I) for share codes that read cleanly aloud.
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generate a random share code of the given length. */
export function generateReferralCode(len = 7, rnd: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[Math.floor(rnd() * CODE_ALPHABET.length)];
  return out;
}

/** Is a string a well-formed referral code? */
export function isValidReferralCode(code: string): boolean {
  return /^[A-Z2-9]{5,12}$/.test(code);
}

// ── LANG-PASS B14 (owner 2026-10-20: "Referral reward: cosmetics + Lab Credits (inside daily caps, no cash value)";
// confirmed 2026-12-17, "take every recommendation") ───────────────────────────────────────────────────────────────────
// The ?ref= sign-up paid the referrer REFERRAL_BONUS shards and its email said "shards", against that decision. It now pays
// Lab Credits (the REFERRAL_SIGNUP_LC reward rule, editable live) plus one cosmetic card, both to the referrer, both only
// when both accounts are verified adults (lib/marketing/referral.ts: the REFERRAL-AGE-GATE-2 check is unchanged). This is a server economy
// switch, not a feel knob (no client panel may move a payout): 1 = Lab Credits plus a cosmetic, 0 = the old shards.
export const REFERRAL_SIGNUP_PAYS_LC = 1;
/** The cosmetic a first paid referral unlocks: a catalog avatar card (lib/card-catalog.ts), owned through CardOwnership like
 *  a bought one, so the entitlements service (lib/entitlements.ts) shows it. Once per account: a second referral pays LC only.
 *  assumption: the Neon Visor, the first avatar cosmetic in the catalog; the owner may name another. */
export const REFERRAL_SIGNUP_COSMETIC = 'card_avatar_neon_visor';
export const REFERRAL_SIGNUP_COSMETIC_NAME = 'Neon Visor';
/** "Inside daily caps": at most this many referral sign-ups pay Lab Credits in a rolling 24 hours (the cosmetic is once anyway). */
export const REFERRAL_SIGNUP_DAILY_MAX = 5;

/** The amount the sign-up referral pays today, for the copy that says so (0 when it pays shards or the rule is off). */
function referralSignupLc(): number {
  if (REFERRAL_SIGNUP_PAYS_LC <= 0) return 0;
  try {
    const rule = DEFAULT_REWARD_RULES[REASON.REFERRAL_SIGNUP_LC];
    return rule && rule.active ? computeGrant(rule, {}) : 0;
  } catch {
    return 0; // a test that mocks the reward rules without this one: the copy says "Lab Credits" with no number
  }
}

/** The Lab Credits a paid referral sign-up adds today (the default rule; a live RewardRule row may differ), for the share copy. */
export const REFERRAL_SIGNUP_LC_AMOUNT = referralSignupLc();
