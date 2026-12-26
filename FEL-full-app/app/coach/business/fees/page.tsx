import Link from 'next/link';
import { cookies } from 'next/headers';
import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { isCoachFeeCardEnabled } from '@/lib/flags';
import { FEE_CARD_COPY as C, FEE_CARD_LINK, FEE_CARD_TERMS_LINK, feeCardModel } from '@/lib/coach-business/feeCard';
import { feeCardBand } from '@/lib/coach-business/feeCardViewer';
import { Title } from '@/components/ui/fel/title';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Coach fee card — Final Evolution Lab', robots: { index: false, follow: false } };

const stop = (marker: string) => (
  <main className="mx-auto max-w-xl px-4 py-16 text-white" data-fee-card={marker}>{C.stop}</main>
);

/**
 * /coach/business/fees — PASSION-7 (lib/coach-business/feeCard.ts). COACH_FEE_CARD_ENABLED off (the default): a 404 before any session,
 * cookie or database read. On: a public, read-only card of the fees already coded for coach sales through Stripe Connect. It calls no
 * Stripe API, enables no checkout and shows no account or bank detail. A signed-in account that is not a verified adult, a session with
 * no user id, or a browser with an age-block cookie gets one stop line and no numbers; no birth year goes to the age step.
 */
export default async function CoachFeeCardPage() {
  if (!isCoachFeeCardEnabled()) notFound();
  const band = await feeCardBand(await getServerSession(authOptions), cookies());
  if (band === 'age_required') redirect(`/age?next=${encodeURIComponent(FEE_CARD_LINK.href)}`);
  if (band === 'minor' || band === 'no_user' || band === 'flagged') return stop(band);
  const m = feeCardModel();
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 text-white" data-fee-card={band}>
      <Title>{C.heading}</Title>
      <p className="mt-2 text-base text-fel-white-75">{C.lede}</p>
      {m.status ? <p className="mt-4 rounded-md border border-fel-wire-10 bg-fel-wash-5 px-4 py-3 text-base text-fel-white-85" role="status" data-fee-card-status>{m.status}</p> : null}

      <table className="mt-6 w-full text-left text-base" data-fee-card-table>
        <caption className="pb-2 text-left text-[12px] uppercase tracking-wider text-fel-white-60">{C.tableCaption}</caption>
        <thead>
          <tr className="border-b border-fel-wire-15 text-fel-white-70"><th scope="col" className="py-2 pr-4 font-semibold">Plan</th><th scope="col" className="py-2 font-semibold">{C.shareColumn}</th></tr>
        </thead>
        <tbody>
          {m.rows.map((r) => (
            <tr key={r.plan} className="border-b border-fel-wire-10" data-fee-row={r.plan}>
              <th scope="row" className="py-2 pr-4 font-bold">{r.title}</th>
              <td className="py-2 tabular-nums" data-fee-share={r.plan}>{r.fel}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-base text-fel-white-75" data-fee-card-pro>{m.proLine}</p>

      <h2 className="mt-8 text-xl font-bold">{C.stripeHeading}</h2>
      <p className="mt-2 text-base text-fel-white-75" data-fee-card-stripe>{m.stripeLine}</p>

      <h2 className="mt-8 text-xl font-bold">{C.exampleHeading}</h2>
      <p className="mt-2 text-base text-fel-white-75">{m.exampleTitle}</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {m.example.map((col) => (
          <dl key={col.plan} className="rounded-lg border border-fel-wire-10 p-4 text-base" data-fee-example={col.plan}>
            <p className="mb-2 font-bold">{col.title}</p>
            {col.rows.map((row) => (
              <div key={row.key} className="flex justify-between gap-4 py-0.5">
                <dt className="text-fel-white-70">{row.label}</dt>
                <dd className="tabular-nums" data-line={row.key}>{row.value}</dd>
              </div>
            ))}
          </dl>
        ))}
      </div>

      <p className="mt-8 text-base text-fel-white-75" data-fee-card-adults>{C.adults}</p>
      <p className="mt-2 text-base text-fel-white-75">{C.noPromise}</p>
      <p className="mt-2 text-base text-fel-white-75">{C.termsLead} <Link href={FEE_CARD_TERMS_LINK.href} className="underline">{C.termsLabel}</Link>.</p>
    </main>
  );
}
