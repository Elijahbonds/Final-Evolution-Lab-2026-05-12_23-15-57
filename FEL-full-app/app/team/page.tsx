import Link from 'next/link';
import {
  PUBLIC_PAGE_COPY, TEAM_BOOK_OPEN, approvedProfiles, coachStoreBookHref, publicProfileSpecialty,
} from '@/lib/creator/creatorCatalog';
import { bookHrefWhenStoreOpen } from '@/lib/creator/coachStoreLink';
import { CreatorFrame, ProfilePhoto, SectionTitle } from '@/components/creator-platform/creator-frame';
import { currentViewer } from '@/lib/creator/creatorViewer';
import { teamPageLede } from '@/lib/creator/teamCopy';
import { isCoachStoreEnabled } from '@/lib/flags';
import { PublicCopy } from '@/components/public-copy/owner-copy';
import { seesOwnerMarks } from '@/lib/creator/publicSections';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Team — Final Evolution Lab' };

export default async function TeamPage() {
  const viewer = await currentViewer();
  const profiles = approvedProfiles();
  const coachStoreOpen = isCoachStoreEnabled();
  const ownerView = seesOwnerMarks(viewer);   // owner 2026-12-26: the open blanks are the admin's to see, not the public's

  return (
    <CreatorFrame
      signedIn={viewer.signedIn}
      ownerView={ownerView}
      title={<>Final Evolution <span className="text-[#F5C518]">Team</span></>}
      lede={teamPageLede(coachStoreOpen)}
    >
      {/* ONB-05: Appendix B as approved (2026-10-20). Its booking sentence is said only while the coach store is open
          (the lede above already says what to do while it is closed). */}
      <PublicCopy ownerView={ownerView} parts={[PUBLIC_PAGE_COPY.team.lede, ' ', ...PUBLIC_PAGE_COPY.team.body, ...(coachStoreOpen ? [' ', TEAM_BOOK_OPEN] : [])]}
        className="mt-6 max-w-2xl text-base leading-relaxed text-white/75" />
      <section className="mt-8">
        <SectionTitle>Profiles</SectionTitle>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {profiles.map((profile) => {
            const bookHref = bookHrefWhenStoreOpen(coachStoreBookHref(profile), coachStoreOpen);
            return (
              <div
                key={profile.slug}
                className="flex flex-col gap-3 rounded-2xl border border-fel-wire-10 bg-[#101010] p-4 hover:border-fel-wire-30"
              >
                <Link href={`/team/${profile.slug}`} className="flex gap-4">
                  <ProfilePhoto name={profile.name} photoUrl={profile.photoUrl} />
                  <div className="min-w-0">
                    <p className="fel-heading text-[20px] text-white">{profile.name}</p>
                    <p className="text-xs text-fel-white-50">{publicProfileSpecialty(profile)}</p>
                  </div>
                </Link>
                {bookHref ? (
                  <Link
                    href={bookHref}
                    className="self-start rounded-md bg-[#F5C518] px-3 py-1.5 text-xs font-semibold text-black hover:bg-[#ffd84a]"
                  >
                    Book
                  </Link>
                ) : null}
              </div>
            );
          })}
        </div>
        {profiles.length === 0 ? <p className="mt-3 text-sm text-fel-white-50">No profiles are published yet.</p> : null}
      </section>
    </CreatorFrame>
  );
}
