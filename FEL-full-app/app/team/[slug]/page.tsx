import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  approvedServices,
  coachStoreBookHref,
  getApprovedProfile,
  publicProfileBio,
  publicServiceDescription,
  publicServiceName,
  publicProfileSpecialty,
} from '@/lib/creator/creatorCatalog';
import { bookHrefWhenStoreOpen } from '@/lib/creator/coachStoreLink';
import { currentViewer } from '@/lib/creator/creatorViewer';
import { CreatorFrame, ProfilePhoto, SectionTitle } from '@/components/creator-platform/creator-frame';
import { linePending, seesOwnerMarks } from '@/lib/creator/publicSections';

export const dynamic = 'force-dynamic';

export function generateMetadata({ params }: { params: { slug: string } }) {
  const profile = getApprovedProfile(params.slug);
  return { title: profile ? `${profile.name} — Final Evolution Team` : 'Team' };
}

export default async function TeamProfilePage({ params }: { params: { slug: string } }) {
  // Unknown and unapproved slugs are the same 404.
  const profile = getApprovedProfile(params.slug);
  if (!profile) notFound();

  const viewer = await currentViewer();
  const ownerView = seesOwnerMarks(viewer);   // owner 2026-12-26: the frame's EXAMPLE bar and a bio still "pending confirmation" are the admin's to see
  const bioShown = ownerView || !linePending(profile.bio);
  const services = approvedServices(profile);
  // "Book" goes to the existing coach store page (adults-only: sign-in, 18+ and the store terms are checked there).
  const bookHref = bookHrefWhenStoreOpen(coachStoreBookHref(profile));

  return (
    <CreatorFrame signedIn={viewer.signedIn} ownerView={ownerView} title={profile.name} lede={publicProfileSpecialty(profile)}>
      <p className="mt-6 text-xs text-fel-white-50">
        <Link href="/team" className="inline-flex min-h-11 min-w-11 items-center hover:text-white">Team</Link>
        <span> / {profile.name}</span>
      </p>

      <section className="mt-4 grid gap-6 md:grid-cols-[180px_1fr]">
        <ProfilePhoto name={profile.name} photoUrl={profile.photoUrl} size="lg" />
        <div>
          {bioShown ? <SectionTitle>Bio</SectionTitle> : null}
          {bioShown ? <p className="mt-2 text-sm text-fel-white-70">{publicProfileBio(profile)}</p> : null}
          <div className="mt-4 flex flex-wrap gap-3">
            {bookHref ? (
              <Link
                href={bookHref}
                className="inline-flex min-h-11 items-center rounded-md bg-[#F5C518] px-4 py-2 text-sm font-semibold text-black hover:bg-[#ffd84a]"
              >
                Book
              </Link>
            ) : null}
            <Link
              href={`/work-with-us?profile=${profile.slug}`}
              className="inline-flex min-h-11 items-center rounded-md border border-fel-wire-15 px-4 py-2 text-sm font-semibold text-fel-white-80 hover:border-white/40"
            >
              Request a quote
            </Link>
            <Link href="/media-kit" className="inline-flex min-h-11 items-center rounded-md border border-fel-wire-15 px-4 py-2 text-sm font-semibold text-fel-white-80 hover:border-white/40">
              Media kit
            </Link>
          </div>
        </div>
      </section>

      {profile.reels.length > 0 || profile.socials.length > 0 ? (
        <section className="mt-10 grid gap-6 md:grid-cols-2">
          {profile.reels.length > 0 ? (
            <div>
              <SectionTitle>Reels</SectionTitle>
              <ul className="mt-2 space-y-1 text-sm">
                {profile.reels.map((r) => (
                  <li key={r.href}><a className="inline-flex min-h-11 items-center text-[#F5C518] hover:underline" href={r.href} target="_blank" rel="noopener noreferrer">{r.label}</a></li>
                ))}
              </ul>
            </div>
          ) : null}
          {profile.socials.length > 0 ? (
            <div>
              <SectionTitle>Links</SectionTitle>
              <ul className="mt-2 space-y-1 text-sm">
                {profile.socials.map((s) => (
                  <li key={s.href}>
                    {s.href.startsWith('/') ? (
                      <Link className="inline-flex min-h-11 items-center text-[#F5C518] hover:underline" href={s.href}>{s.label}</Link>
                    ) : (
                      <a className="inline-flex min-h-11 items-center text-[#F5C518] hover:underline" href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="mt-10">
        <SectionTitle>Services</SectionTitle>
        <p className="mt-1 text-base text-fel-white-50">Prices and times are set in the coach store. Booking there is for adults (18+).</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {services.map((s) => (
            <div key={s.id} className="rounded-xl border border-fel-wire-10 bg-[#141414] p-4">
              <p className="text-sm font-semibold text-white">{publicServiceName(s)}</p>
              <p className="mt-1 text-xs text-fel-white-50">{s.durationMinutes} min · {publicServiceDescription(s)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {bookHref ? (
                  <Link
                    href={bookHref}
                    className="inline-flex min-h-11 items-center rounded-md bg-[#F5C518] px-3 py-1.5 text-xs font-semibold text-black hover:bg-[#ffd84a]"
                  >
                    Book
                  </Link>
                ) : null}
                <Link
                  href={`/work-with-us?profile=${profile.slug}`}
                  className="inline-flex min-h-11 items-center rounded-md border border-fel-wire-15 px-3 py-1.5 text-xs font-semibold text-fel-white-80 hover:border-white/40"
                >
                  Request a quote
                </Link>
              </div>
            </div>
          ))}
          {services.length === 0 ? <p className="text-sm text-fel-white-50">No services are listed yet.</p> : null}
        </div>
      </section>
    </CreatorFrame>
  );
}
