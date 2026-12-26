import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { notFound } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isCoachStorefrontEnabled } from '@/lib/flags';
import { slugOk } from '@/lib/coach-business/profile';
import { readDobYear } from '@/lib/privacy/scanSaveGate';
import { brandingFor } from '@/lib/coach/brandingServer';
import { formsForCoach } from '@/lib/coach/checkins/store';
import { activePackagesFor, businessReady } from '@/lib/coach-business/store';
import { rawDb } from '@/lib/coach-business/server';
import { STOREFRONT_COPY as C, storefrontCheckins, storefrontOffers, storefrontViewer } from '@/lib/coach/storefront';
import { BrandMark } from '@/components/coach/brand-bar';
import { Title } from '@/components/ui/fel/title';

export const dynamic = 'force-dynamic';

// PASSION-2: the coach storefront shell (lib/coach/storefront.ts says what it shows to whom). COACH_STOREFRONT_ENABLED off
// (the default): a 404 before any session or database read. It never shows a price, a Book / Apply / 1:1 button or any
// checkout, and it does not read or change COACH_STORE_ENABLED, COACH_MARKETPLACE_ENABLED or any payments switch.
// Not indexed while Cyber reviews it.
// Cyber (2026-12-02): the slug is checked against the coach-slug rule (slugOk, the one the slug creator uses) before any read,
// and the instructor read is an explicit allowlist: only the fields this page renders (plus userId and published, which it
// uses and never renders). Never the hours, time zone, address, card id or any other column. Do not widen it.
export const metadata: Metadata = { title: 'Coach · Final Evolution', robots: { index: false, follow: false } };

export default async function CoachStorefrontPage({ params }: { params: { slug: string } }) {
  if (!isCoachStorefrontEnabled()) notFound();
  if (typeof params.slug !== 'string' || !slugOk(params.slug)) notFound(); // before any session or database read; never echoed
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id ?? null;
  const viewer = storefrontViewer(userId ? await readDobYear(prisma, userId, 'coach_storefront') : null, !!userId);
  if (viewer === 'blocked') {
    return <main className="mx-auto max-w-xl px-4 py-16 text-white" data-storefront-blocked>{C.blocked}</main>;
  }

  const instructor = await prisma.instructor
    .findUnique({ where: { slug: params.slug }, select: { userId: true, published: true, displayName: true, headline: true, bio: true, specialties: true } })
    .catch(() => null);
  if (!instructor || !instructor.published) notFound();

  const db = rawDb();
  const coachId = instructor.userId;
  const brand = (await brandingFor(db, [coachId]).catch(() => new Map())).get(coachId) ?? null;
  const packages = viewer === 'adult'
    ? await businessReady(db).then((ok) => (ok ? activePackagesFor(db, [coachId]) : [])).catch(() => [])
    : [];
  const forms = (await formsForCoach(db, coachId).catch(() => null)) ?? [];
  const offers = storefrontOffers(viewer, packages);
  const checkins = storefrontCheckins(viewer, forms);
  const specialties = instructor.specialties ?? [];

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 text-white" data-storefront={viewer}>
      {brand && (brand.name || brand.logoUrl) && (
        <div className="pb-4" style={brand.accent ? { borderTop: `3px solid ${brand.accent}`, paddingTop: 12 } : undefined} data-coach-brand>
          <BrandMark b={brand} size={40} />
        </div>
      )}
      <Title>{instructor.displayName}</Title>
      {instructor.headline && <p className="mt-2 text-base text-fel-white-80">{instructor.headline}</p>}
      {instructor.bio && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-fel-white-70">{instructor.bio}</p>}
      {specialties.length > 0 && (
        <section className="mt-6" data-storefront-specialties>
          <h2 className="text-sm font-bold uppercase tracking-wide text-fel-white-80">{C.specialties}</h2>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">{specialties.map((s) => <li key={s} className="rounded-full border border-fel-wire-15 px-3 py-1 text-fel-white-80">{s}</li>)}</ul>
        </section>
      )}
      {offers.length > 0 && (
        <section className="mt-8" data-storefront-offers>
          <h2 className="text-sm font-bold uppercase tracking-wide text-fel-white-80">{C.offersHeading}</h2>
          <p className="mt-1 text-xs text-fel-white-50">{C.offersAdult}</p>
          <ul className="mt-3 space-y-3">
            {offers.map((o) => (
              <li key={o.id} className="rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-4" data-storefront-offer={o.id}>
                <p className="text-xs font-semibold uppercase tracking-wider text-fel-white-50">{o.kindLabel}</p>
                <p className="mt-1 text-base font-bold">{o.title}</p>
                {o.summary && <p className="mt-1 text-sm text-fel-white-70">{o.summary}</p>}
                <ul className="mt-2 list-disc pl-5 text-sm text-fel-white-70">{o.includes.map((x) => <li key={x}>{x}</li>)}</ul>
              </li>
            ))}
          </ul>
        </section>
      )}
      {checkins.length > 0 && (
        <section className="mt-8" data-storefront-checkins>
          <h2 className="text-sm font-bold uppercase tracking-wide text-fel-white-80">{C.checkinsHeading}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {checkins.map((c) => (
              <li key={c.id} className="text-fel-white-75" data-storefront-checkin={c.id}>
                <span className="font-bold text-white">{c.title}</span> · {c.cadenceLabel} · {c.questions} question{c.questions === 1 ? '' : 's'}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
