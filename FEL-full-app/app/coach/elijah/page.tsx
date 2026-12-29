import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { coachElijahPageOn } from '@/lib/group-sessions-8/flags';
import { COACH_ELIJAH_PROFILE } from '@/lib/group-sessions-8/coachProfile';
import CoachStorePage, { generateMetadata as coachStoreMetadata } from '@/app/coach/[slug]/page';
import { Title } from '@/components/ui/fel/title';

export const dynamic = 'force-dynamic';

// This folder is a fixed address, so Next serves it before app/coach/[slug]. A coach-store page can already live at the slug
// 'elijah': with the switch off (the default) that page answers here exactly as it did before this file existed.
const STORE_PARAMS = { params: { slug: 'elijah' } };

export async function generateMetadata(): Promise<Metadata> {
  if (!coachElijahPageOn()) return coachStoreMetadata(STORE_PARAMS);
  return {
    title: `${COACH_ELIJAH_PROFILE.name} — Coaching | Final Evolution Lab`,
    description: COACH_ELIJAH_PROFILE.headline,
    robots: { index: true, follow: true },
  };
}

export default function CoachElijahPage() {
  if (!coachElijahPageOn()) return CoachStorePage(STORE_PARAMS);

  return (
    <main className="min-h-screen bg-fel-bg px-4 py-12 text-white">
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-fel-cyan">Coach Profile</p>
        <Title className="mt-2">{COACH_ELIJAH_PROFILE.name}</Title>
        <p className="mt-3 text-base text-fel-white-85">{COACH_ELIJAH_PROFILE.headline}</p>
        <p className="mt-3 text-sm leading-relaxed text-fel-white-75">{COACH_ELIJAH_PROFILE.bio}</p>

        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          <Link
            href={COACH_ELIJAH_PROFILE.inPersonHref}
            className="flex min-h-[44px] items-center justify-center rounded-xl bg-fel-cyan px-4 py-3 text-sm font-bold text-fel-bg hover:opacity-90"
          >
            In-person groups
          </Link>
          <Link
            href={COACH_ELIJAH_PROFILE.onlineHref}
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-fel-gold/60 bg-fel-gold/10 px-4 py-3 text-sm font-bold text-fel-gold hover:bg-fel-gold/20"
          >
            Online groups (up to 8)
          </Link>
          <Link
            href={COACH_ELIJAH_PROFILE.oneOnOneHref}
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-fel-wire-20 bg-fel-wash-5 px-4 py-3 text-sm font-semibold text-white hover:bg-fel-wash-10"
          >
            1-on-1 coaching
          </Link>
        </div>

        <footer className="mt-10 border-t border-fel-wire-10 pt-5 text-xs text-fel-white-65">
          <p>{COACH_ELIJAH_PROFILE.adultsNotice}</p>
          <p className="mt-1">{COACH_ELIJAH_PROFILE.contact.line}</p>
        </footer>
      </div>
    </main>
  );
}
