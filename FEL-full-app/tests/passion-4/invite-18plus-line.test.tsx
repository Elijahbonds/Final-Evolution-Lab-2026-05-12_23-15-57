// PASSION-4 follow-up (before flag-on): the invite UI states "Invites are for adults 18+" wherever a referral
// invite is offered. Copy only: no gate, route or flag change. New tests only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReferralCard } from '@/components/marketing/referral-card';
import { CoachReferralCard } from '@/components/marketing/coach-referral-card';
import { REFERRAL_COPY } from '@/lib/marketing/coachReferralCore';

const LINE = 'Invites are for adults 18+';

const VIEW = { code: 'ABCDEFGH23', path: '/?ref=ABCDEFGH23', clicks: 3, signups: 1, pending: 2, windowDays: 30 };
const EMPTY = { ...VIEW, code: null, path: null };

const h = vi.hoisted(() => ({
  session: { user: { id: 'u1' } } as null | { user: { id?: string } },
  dob: null as number | null,
  code: null as null | string,
}));
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}));
vi.mock('@/lib/db', () => ({
  prisma: {
    user: { findUnique: async () => ({ dobYear: h.dob }) },
    referralCode: {
      findUnique: async () => (h.code ? { code: h.code, clicks: 4, signups: 1 } : null),
      create: async () => { throw new Error('a page view must not write'); },
    },
    marketingLead: { count: async () => 2 },
  },
}));

import Page from '@/app/profile/referrals/page';

const ORIGINAL = process.env.COACH_REFERRAL_TRACKING_ENABLED;
const Y = new Date().getFullYear();

beforeEach(() => {
  delete process.env.COACH_REFERRAL_TRACKING_ENABLED;
  h.session = { user: { id: 'u1' } };
  h.dob = Y - 30;
  h.code = null;
});
afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.COACH_REFERRAL_TRACKING_ENABLED;
  else process.env.COACH_REFERRAL_TRACKING_ENABLED = ORIGINAL;
});

describe('invite UI: "Invites are for adults 18+" wherever invites are offered', () => {
  it('is the one shared line in the referral copy', () => {
    expect(REFERRAL_COPY.inviteAdults).toBe(LINE);
  });

  it('shows on the profile Invite card (ReferralCard), with or without a generated link in view', () => {
    const html = renderToStaticMarkup(createElement(ReferralCard));
    expect(html).toContain(LINE);
    expect(html).toContain('data-invite-adults');
    expect(html).toContain('Invite');
  });

  it.each([
    ['with a link to copy', VIEW],
    ['with no link yet, offering Get my link', EMPTY],
  ])('shows on the coach referral card %s', (_n, initial) => {
    const html = renderToStaticMarkup(createElement(CoachReferralCard, { initial }));
    expect(html).toContain(LINE);
    expect(html).toContain('data-invite-adults');
  });

  it('shows on /profile/referrals when the switch is on and an adult is offered the card (with or without a link)', async () => {
    process.env.COACH_REFERRAL_TRACKING_ENABLED = '1';
    const noLink = renderToStaticMarkup(await Page());
    expect(noLink).toContain('data-coach-referral="open"');
    expect(noLink).toContain(LINE);
    h.code = 'ABCDEFGH23';
    const withLink = renderToStaticMarkup(await Page());
    expect(withLink).toContain('data-referral-copy');
    expect(withLink).toContain(LINE);
  });

  it('does not change the default-off switch: /profile/referrals is still a 404', async () => {
    await expect(Page()).rejects.toThrow('NEXT_NOT_FOUND');
  });
});
