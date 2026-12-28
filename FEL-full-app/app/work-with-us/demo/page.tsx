import { redirect, notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { isB2bMirrorDemoEnabled } from '@/lib/flags';
import { inquiriesReady, type RawDb } from '@/lib/creator/inquiryStore';
import { B2B_DEMO_COPY as C, B2B_DEMO_LINK } from '@/lib/marketing/b2bDemo';
import { viewerBand } from '@/lib/marketing/b2bDemoViewer';
import { CreatorFrame, SectionTitle } from '@/components/creator-platform/creator-frame';
import { B2bDemoForm } from '@/components/marketing/b2b-demo-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Request a Mirror demo — Final Evolution Lab', robots: { index: false, follow: false } };

const stop = (marker: string) => (
  <main className="mx-auto max-w-xl px-4 py-16 text-white" data-b2b-demo={marker}>{C.adultsOnly}</main>
);

/**
 * /work-with-us/demo — PASSION-6 (lib/marketing/b2bDemo.ts). B2B_MIRROR_DEMO_ENABLED off (the default): a 404 before any session,
 * cookie or database read. On: a public form for adults. A signed-in account that is not a verified adult, or has no user id, gets
 * one stop line with no links; no birth year goes to the age step; a signed-out browser with an age-block cookie gets the stop
 * line. The form shows only while the existing inquiry table exists, the same honesty as /work-with-us.
 */
export default async function B2bDemoPage() {
  if (!isB2bMirrorDemoEnabled()) notFound();
  const band = await viewerBand(await getServerSession(authOptions), cookies());
  if (band === 'age_required') redirect(`/age?next=${encodeURIComponent(B2B_DEMO_LINK.href)}`);
  if (band === 'minor' || band === 'no_user' || band === 'flagged') return stop(band);
  const open = await inquiriesReady(prisma as unknown as RawDb);
  return (
    <div data-b2b-demo={band}>
      <CreatorFrame signedIn={band === 'adult'} title={<>Request a <span className="text-[#F5C518]">Mirror demo</span></>} lede={C.lede}>
        <section className="mt-8 rounded-2xl border border-fel-wire-10 bg-[#101010] p-5">
          <SectionTitle>{C.heading}</SectionTitle>
          {open ? (
            <>
              <B2bDemoForm />
              <p className="mt-4 text-[12px] text-fel-white-60">
                {C.retention} See the <Link href="/privacy" className="underline">privacy policy</Link>.
              </p>
            </>
          ) : (
            <p className="mt-4 rounded-md border border-fel-wire-10 bg-fel-wash-5 px-4 py-3 text-base text-fel-white-80" role="status" data-b2b-demo-unavailable>
              {C.unavailable} You can reach us through <Link href="/support" className="inline-flex min-h-11 items-center underline">Support</Link>.
            </p>
          )}
        </section>
      </CreatorFrame>
    </div>
  );
}
