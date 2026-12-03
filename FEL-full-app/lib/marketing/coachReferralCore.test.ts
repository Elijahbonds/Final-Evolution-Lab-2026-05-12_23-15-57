// PASSION-4: the coach referral link's pure rules (lib/marketing/coachReferralCore.ts), its switch (lib/flags.ts), and the
// source-text bans: no money, no tracking tools, no raw IP, no weak randomness in the new files.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isCoachReferralTrackingEnabled } from '@/lib/flags';
import {
  COACH_REFERRAL_WINDOW_DAYS, COACH_REFERRALS_HREF, REFERRAL_COPY, attributionDecision, mayRefer, referralPath, sameOrigin,
} from './coachReferralCore';

const ORIGINAL = process.env.COACH_REFERRAL_TRACKING_ENABLED;
afterEach(() => { if (ORIGINAL === undefined) delete process.env.COACH_REFERRAL_TRACKING_ENABLED; else process.env.COACH_REFERRAL_TRACKING_ENABLED = ORIGINAL; });

const NOW = new Date(2026, 11, 2);
const Y = NOW.getFullYear();
const DAY = 86_400_000;
const base = { referrerId: 'a', referredId: 'b', referrerDobYear: Y - 30, referredDobYear: Y - 25, via: 'code' as const, now: NOW };

describe('PASSION-4: COACH_REFERRAL_TRACKING_ENABLED', () => {
  it('is off unset and for every falsy spelling; on only for 1/true/on/yes', () => {
    delete process.env.COACH_REFERRAL_TRACKING_ENABLED;
    expect(isCoachReferralTrackingEnabled()).toBe(false);
    for (const v of ['', '0', 'false', 'off', 'no', 'enabled']) { process.env.COACH_REFERRAL_TRACKING_ENABLED = v; expect(isCoachReferralTrackingEnabled(), v).toBe(false); }
    for (const v of ['1', 'true', ' ON ', 'yes']) { process.env.COACH_REFERRAL_TRACKING_ENABLED = v; expect(isCoachReferralTrackingEnabled(), v).toBe(true); }
  });
});

describe('PASSION-4: who may refer and who may be attributed', () => {
  it('only a verified adult (more than 18 by year) may refer; unknown, junk and exactly-18-by-year are no', () => {
    expect(mayRefer(Y - 30, NOW)).toBe(true);
    expect(mayRefer(Y - 19, NOW)).toBe(true);
    expect(mayRefer(Y - 18, NOW)).toBe(false);
    expect(mayRefer(Y - 15, NOW)).toBe(false);
    expect(mayRefer(Y - 10, NOW)).toBe(false);
    for (const bad of [null, undefined, NaN, 1850, Y + 1, 1999.5, '1990' as unknown as number]) expect(mayRefer(bad, NOW), String(bad)).toBe(false);
  });

  it('two adults: attributed', () => { expect(attributionDecision(base)).toEqual({ ok: true }); });

  it('a minor referrer is refused, whatever the referred person is', () => {
    for (const y of [Y - 18, Y - 16, Y - 12, null, undefined]) expect(attributionDecision({ ...base, referrerDobYear: y })).toEqual({ ok: false, reason: 'referrer_not_adult' });
  });

  it('a minor (or unknown-age) who signs up through a link is never attributed to anyone', () => {
    for (const y of [Y - 18, Y - 16, Y - 14, null, undefined]) expect(attributionDecision({ ...base, referredDobYear: y })).toEqual({ ok: false, reason: 'referred_not_adult' });
  });

  it('self-referral and empty ids are refused', () => {
    expect(attributionDecision({ ...base, referredId: 'a' })).toEqual({ ok: false, reason: 'self' });
    expect(attributionDecision({ ...base, referrerId: '' })).toEqual({ ok: false, reason: 'self' });
  });

  it('the window applies only to a lead-matched code: inside counts, outside and unknown do not; a code in the sign-up needs none', () => {
    const w = COACH_REFERRAL_WINDOW_DAYS;
    expect(w).toBe(30);
    expect(attributionDecision({ ...base, via: 'lead', leadSeenAt: new Date(NOW.getTime() - (w - 1) * DAY) })).toEqual({ ok: true });
    expect(attributionDecision({ ...base, via: 'lead', leadSeenAt: new Date(NOW.getTime() - (w + 1) * DAY) })).toEqual({ ok: false, reason: 'window_expired' });
    expect(attributionDecision({ ...base, via: 'lead', leadSeenAt: null })).toEqual({ ok: false, reason: 'window_expired' });
    expect(attributionDecision({ ...base, via: 'lead', leadSeenAt: new Date('nope') })).toEqual({ ok: false, reason: 'window_expired' });
    expect(attributionDecision({ ...base, via: 'code', leadSeenAt: new Date(NOW.getTime() - 400 * DAY) })).toEqual({ ok: true });
  });
});

describe('PASSION-4: codes and the one write', () => {
  it('a path is built only from a well-formed code', () => {
    expect(referralPath('ABCDEFGH23')).toBe('/?ref=ABCDEFGH23');
    for (const bad of ['', 'abc', 'ABCD', 'A'.repeat(13), 'ABC DEF', 'ABC/../X', '<img>', 'ABCDE0O1I', null, undefined, 7, {}]) expect(referralPath(bad), String(bad)).toBeNull();
  });
  it('the write must be same-origin when the browser says where it came from', () => {
    expect(sameOrigin(null, 'fel.test')).toBe(true);
    expect(sameOrigin('https://fel.test', 'fel.test')).toBe(true);
    expect(sameOrigin('https://evil.test', 'fel.test')).toBe(false);
    expect(sameOrigin('https://fel.test.evil.test', 'fel.test')).toBe(false);
    expect(sameOrigin('not a url', 'fel.test')).toBe(false);
    expect(sameOrigin('https://fel.test', null)).toBe(false);
  });
  it('the page is link data for the reachability scan', () => { expect(COACH_REFERRALS_HREF).toBe('/profile/referrals'); });
});

describe('PASSION-4: copy rules', () => {
  const all = Object.values(REFERRAL_COPY).join('\n');
  const HONEST = 'Friends who sign up with your link are counted here. An in-game thank-you of shards and Lab Credits may apply. There is no cash payout.';
  it('is honest about the in-game thank-you: shards and Lab Credits may apply, and there is no cash payout (Cyber C2)', () => {
    expect(REFERRAL_COPY.tracking).toBe(HONEST);
    expect(REFERRAL_COPY.tracking).toMatch(/shards and Lab Credits/);
    expect(REFERRAL_COPY.tracking).toMatch(/no cash payout/);
    expect(REFERRAL_COPY.tracking).not.toMatch(/does not pay anything/);
  });
  it('the rest of the copy has no money, income or clinical words; "shards" and "payout" appear only in the honest line', () => {
    const rest = all.split(HONEST).join('');
    expect(rest).not.toMatch(/\bearn|income|commission|payout|paid|\bpay\b|\$|%|reward|shards?|bonus|free money|coming soon|\bTBD\b/i);
    expect(all).not.toMatch(/diagnos|clinical|injur|treat|\bpain\b|medical|therap/i);
  });
  it('names none of the barred outside brands', () => {
    for (const b of ['SMF', 'AMFS', 'MSAN', 'SOXE'].map((x) => [...x].reverse().join(''))) expect(all).not.toMatch(new RegExp(`\\b${b}\\b`, 'i'));
  });
  it('is for adults', () => { expect(REFERRAL_COPY.adultsOnly).toMatch(/adults \(18 and over\)/); });
});

describe('PASSION-4: the new files hold no money path, tracker, raw IP or weak randomness', () => {
  const ROOT = join(__dirname, '..', '..');
  const files = ['lib/marketing/coachReferralCore.ts', 'lib/marketing/coachReferral.ts', 'app/api/coach/referral/route.ts', 'app/profile/referrals/page.tsx', 'components/marketing/coach-referral-card.tsx'];
  const HONEST_LINE = 'Friends who sign up with your link are counted here. An in-game thank-you of shards and Lab Credits may apply. There is no cash payout.';
  const src = files.map((f) => [f, readFileSync(join(ROOT, f), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n').split(HONEST_LINE).join('')] as const);
  it.each(src)('%s', (_f, code) => {
    expect(code).not.toMatch(/Math\.random|x-forwarded|cf-connecting|remoteAddress|ipHash|\bgtag\b|\bfbq\b|pixel|analytics|<script|<img|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|cookies\(/i);
    expect(code).not.toMatch(/stripe|payout|commission|referralTree|LEVEL_RATES|grantServerReward|applyLc|shards|\bearn/i);
    expect(code).not.toMatch(/https?:\/\//);
    expect(code).not.toMatch(/\.(update|updateMany|delete|deleteMany|upsert)\(|\$executeRaw|\$queryRaw/);
  });
});
