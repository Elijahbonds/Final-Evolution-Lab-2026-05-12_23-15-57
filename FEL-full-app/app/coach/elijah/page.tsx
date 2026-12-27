import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { coachElijahPageOn } from '@/lib/group-sessions-8/flags';
import { COACH_ELIJAH_PROFILE } from '@/lib/group-sessions-8/coachProfile';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  const enabled = coachElijahPageOn();
  return {
    title: `${COACH_ELIJAH_PROFILE.name} — Coaching | Final Evolution Lab`,
    description: COACH_ELIJAH_PROFILE.headline,
    robots: enabled ? { index: true, follow: true } : { index: false, follow: false },
  };
}

export default function CoachElijahPage() {
  if (!coachElijahPageOn()) notFound();

  return (
    <main className="min-h-screen bg-[#0A0E17] px-4 py-12 text-white">
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#00E5FF]">Coach Profile</p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{COACH_ELIJAH_PROFILE.name}</h1>
        <p className="mt-3 text-base text-white/85">{COACH_ELIJAH_PROFILE.headline}</p>
        <p className="mt-3 text-sm leading-relaxed text-white/75">{COACH_ELIJAH_PROFILE.bio}</p>

        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          <Link
            href={COACH_ELIJAH_PROFILE.inPersonHref}
            className="flex min-h-[44px] items-center justify-center rounded-xl bg-[#00E5FF] px-4 py-3 text-sm font-bold text-[#0A0E17] hover:opacity-90"
          >
            In-person groups
          </Link>
          <Link
            href={COACH_ELIJAH_PROFILE.onlineHref}
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#FFD700]/60 bg-[#FFD700]/10 px-4 py-3 text-sm font-bold text-[#FFD700] hover:bg-[#FFD700]/20"
          >
            Online groups (up to 8)
          </Link>
          <Link
            href={COACH_ELIJAH_PROFILE.oneOnOneHref}
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-sm font-semibold text-white hover:bg-white/10"
          >
            1-on-1 coaching
          </Link>
        </div>

        <footer className="mt-10 border-t border-white/10 pt-5 text-xs text-white/65">
          <p>{COACH_ELIJAH_PROFILE.adultsNotice}</p>
          <p className="mt-1">{COACH_ELIJAH_PROFILE.contact.line}</p>
        </footer>
      </div>
    </main>
  );
}
