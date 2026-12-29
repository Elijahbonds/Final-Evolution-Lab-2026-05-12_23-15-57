import Link from 'next/link';
import { formatUsd } from '@/lib/books/bookCatalog';
import {
  AUDIENCE_STATS,
  MEDIA_KIT,
  PUBLIC_PAGE_COPY,
  mediaKitProfile,
  publicMediaKitHighlight,
  publicMediaKitPackageDetail,
  publicProfileBio,
} from '@/lib/creator/creatorCatalog';
import { currentViewer } from '@/lib/creator/creatorViewer';
import { CreatorFrame, ExampleBadge, ProfilePhoto, SectionTitle } from '@/components/creator-platform/creator-frame';
import { PublicCopy } from '@/components/public-copy/owner-copy';
import { mediaKitShown, seesOwnerMarks } from '@/lib/creator/publicSections';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Media kit — Final Evolution Lab' };

export default async function MediaKitPage() {
  const viewer = await currentViewer();
  const profile = mediaKitProfile();
  const audience = AUDIENCE_STATS;
  // owner 2026-12-26 ("Hide the unfinished sections"): a section whose content is still an EXAMPLE, unconfirmed or "pending confirmation"
  // is drawn for the signed-in admin only. The public's page is the finished sections; each comes back when its blank is filled.
  const ownerView = seesOwnerMarks(viewer);
  const shown = mediaKitShown(MEDIA_KIT, profile, ownerView);

  return (
    <CreatorFrame
      signedIn={viewer.signedIn}
      ownerView={ownerView}
      title={<>Media <span className="text-[#F5C518]">kit</span></>}
      lede={PUBLIC_PAGE_COPY.mediaKit.lede}
    >
      {/* ONB-05: Appendix B as approved (2026-10-20); [OWNER: …] marks a blank the owner still fills (drawn for the admin only). */}
      <PublicCopy ownerView={ownerView} parts={PUBLIC_PAGE_COPY.mediaKit.body} className="mt-6 max-w-2xl text-base leading-relaxed text-white/75" />
      <section className="mt-8 grid gap-6 md:grid-cols-[180px_1fr]">
        {profile ? <ProfilePhoto name={profile.name} photoUrl={profile.photoUrl} size="lg" /> : null}
        <div>
          {shown.bio ? <SectionTitle>Bio</SectionTitle> : null}
          <p className="fel-heading mt-1 text-3xl text-white">{profile?.name ?? 'Final Evolution Lab'}</p>
          {shown.bio ? <p className="mt-2 text-sm text-fel-white-70">{publicProfileBio(profile)}</p> : null}
          <Link href="/work-with-us?source=media-kit" className="mt-4 inline-flex min-h-11 items-center rounded-md bg-[#F5C518] px-4 py-2 text-sm font-semibold text-black hover:bg-[#ffd84a]">
            Inquire
          </Link>
        </div>
      </section>

      {shown.highlights ? (
      <section className="mt-10" data-kit-section="highlights">
        <SectionTitle>Highlights</SectionTitle>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-fel-white-70">
          {MEDIA_KIT.highlights.map((h) => <li key={h}>{publicMediaKitHighlight(h)}</li>)}
        </ul>
      </section>
      ) : null}

      {/* TRY-AGE-PLACEHOLDER-1 (live audit 2026-11-02): fixture audience numbers are never shown publicly; the section renders
          only once AUDIENCE_STATS carries real numbers (isExample false). */}
      {!audience.isExample && (
      <section className="mt-10" data-kit-section="audience">
        <div className="flex items-center">
          <SectionTitle>Audience</SectionTitle>
          {audience.isExample ? <ExampleBadge label="Example data" /> : null}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {audience.stats.map((s) => (
            <div key={s.label} className="rounded-xl border border-fel-wire-10 bg-[#141414] p-4">
              <p className="text-[12px] uppercase tracking-wider text-fel-white-50">{s.label}</p>
              <p className="fel-heading mt-1 text-3xl text-white">{s.value}</p>
            </div>
          ))}
        </div>
        {audience.isExample ? (
          <p className="mt-2 text-[12px] text-fel-white-50">Fixture numbers, not real stats.</p>
        ) : null}
      </section>
      )}

      {shown.partners ? (
      <section className="mt-10" data-kit-section="partners">
        <div className="flex items-center">
          <SectionTitle>Past partners</SectionTitle>
          {MEDIA_KIT.partnersConfirmed ? null : <ExampleBadge label="Unconfirmed" />}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {MEDIA_KIT.pastPartners.map((name) => (
            <span key={name} className="rounded-md border border-fel-wire-10 bg-fel-wash-5 px-3 py-1.5 text-xs text-fel-white-80">{name}</span>
          ))}
        </div>
      </section>
      ) : null}

      {shown.packages.length > 0 ? (
      <section className="mt-10" data-kit-section="packages">
        <SectionTitle>Packages and rates</SectionTitle>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {shown.packages.map((p) => (
            <div key={p.id} className="rounded-xl border border-fel-wire-10 bg-[#141414] p-4">
              <p className="text-sm font-semibold text-white">{p.name}</p>
              <p className="mt-1 text-xs text-fel-white-50">{publicMediaKitPackageDetail(p)}</p>
              <p className="mt-2 text-sm text-white">
                From {formatUsd(p.priceCents)}
                {p.priceIsExample ? <ExampleBadge /> : null}
              </p>
            </div>
          ))}
        </div>
        <Link href="/work-with-us?source=media-kit" className="mt-4 inline-flex min-h-11 items-center rounded-md bg-[#F5C518] px-4 py-2 text-sm font-semibold text-black hover:bg-[#ffd84a]">
          Inquire
        </Link>
      </section>
      ) : null}
    </CreatorFrame>
  );
}
