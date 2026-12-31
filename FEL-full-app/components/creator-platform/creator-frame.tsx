import Link from 'next/link';
import { PublicTopBar } from '@/components/public-chrome';
import { EXAMPLE_RATE_NOTE } from '@/lib/creator/creatorCatalog';
import { Title } from '@/components/ui/fel/title';
import { OneFaceSwitch } from '@/components/people/one-face-switch';
import { PersonFace } from '@/components/people/person-face';

/**
 * Shared chrome for /team, /media-kit and /work-with-us. Same look as the Press frame.
 * `ownerView` (owner 2026-12-26, "Hide the unfinished sections"): the red EXAMPLE bar and the footer's EXAMPLE line are the owner's
 * reminders, drawn for the signed-in admin only (lib/creator/publicSections.ts seesOwnerMarks). The public is shown neither, and
 * no EXAMPLE rate either (the pages hide those sections).
 */
export function CreatorFrame({
  signedIn,
  ownerView = false,
  title,
  lede,
  children,
}: {
  signedIn: boolean;
  ownerView?: boolean;
  title: React.ReactNode;
  lede: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#070707] pb-24 text-white">
      {signedIn ? null : <PublicTopBar />}
      {ownerView ? (
        <p className="bg-[#3a1214] px-4 py-2 text-center text-base leading-relaxed text-[#ffb4b4]" data-owner-note>
          {EXAMPLE_RATE_NOTE}
        </p>
      ) : null}
      <main className="mx-auto max-w-5xl px-4 py-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.22em] text-white/50">
              <Link href="/" className="inline-flex min-h-11 items-center hover:text-white/70">Final Evolution Lab</Link>
            </p>
            <Title>{title}</Title>
            <p className="mt-2 max-w-xl text-base text-white/60">{lede}</p>
          </div>
          <nav className="flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider">
            <Link href="/team" className="inline-flex min-h-11 items-center rounded-md border border-white/15 px-3 py-1.5 text-white/80 hover:border-[#F5C518]/70">Team</Link>
            <Link href="/media-kit" className="inline-flex min-h-11 items-center rounded-md border border-white/15 px-3 py-1.5 text-white/80 hover:border-[#F5C518]/70">Media kit</Link>
            <Link href="/work-with-us" className="inline-flex min-h-11 items-center rounded-md bg-[#F5C518] px-3 py-1.5 text-black hover:bg-[#ffd84a]">Work with us</Link>
          </nav>
        </header>
        {children}
        <footer className="mt-12 flex flex-wrap items-center gap-x-4 border-t border-white/10 pt-4 text-[12px] text-white/50">
          <Link href="/terms" className="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-white/70">Terms</Link>
          <Link href="/privacy" className="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-white/70">Privacy</Link>
          <Link href="/support" className="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-white/70">Support</Link>
          {ownerView ? <span data-owner-note>Profiles, rates and stats marked EXAMPLE are draft information.</span> : null}
        </footer>
      </main>
    </div>
  );
}

export function ExampleBadge({ label = 'EXAMPLE' }: { label?: string }) {
  return (
    <span className="ml-2 inline-block rounded border border-[#ff8b8b]/50 bg-[#3a1214] px-1.5 py-0.5 align-middle text-[12px] font-semibold uppercase tracking-wider text-[#ffb4b4]">
      {label}
    </span>
  );
}

function OldProfilePhoto({ name, photoUrl, size = 'md' }: { name: string; photoUrl: string | null; size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'h-40 w-40 text-[30px]' : 'h-20 w-20 text-[20px]';
  if (photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photoUrl} alt={name} className={`${box} rounded-2xl object-cover`} />;
  }
  const initials = name.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
  return (
    <div aria-label={`${name} (photo not uploaded)`} className={`${box} fel-heading flex items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#1b1b1b] to-[#0c0c0c] text-[#F5C518]`}>
      {initials}
    </div>
  );
}

/** lane/one-face: the shared face (its own colour; a picture that fails to load falls back to initials) while ui.oneFace is 1. */
export function ProfilePhoto({ name, photoUrl, size = 'md' }: { name: string; photoUrl: string | null; size?: 'md' | 'lg' }) {
  return (
    <OneFaceSwitch
      on={<PersonFace name={name} picture={photoUrl} size={size === 'lg' ? 'xl' : 'lg'} label={photoUrl ? name : `${name} (photo not uploaded)`} />}
      off={<OldProfilePhoto name={name} photoUrl={photoUrl} size={size} />}
    />
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[12px] font-semibold uppercase tracking-[0.2em] text-[#F5C518]">{children}</h2>;
}
