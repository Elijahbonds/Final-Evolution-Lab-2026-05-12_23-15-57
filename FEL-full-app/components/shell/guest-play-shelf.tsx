import Link from 'next/link';
import { isP7PurpleGlassOn } from '@/lib/ui/phase7/switches';

export const FREE_GUEST_GAMES = [
  {
    title: 'Free Quick Game',
    summary: 'Jump straight into a free playable session right now — no account needed.',
    href: '/try',
  },
] as const;

export function GuestPlayShelf() {
  const glass = isP7PurpleGlassOn();
  return (
    <main
      data-testid="p7-guest-play-shelf"
      {...(glass ? { 'data-fel-p7-glass': '1' } : {})}
      className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 bg-fel-bg px-5 py-10 text-white"
    >
      <header className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-fel-violet-text">Play Free</p>
        <h1 className="text-3xl font-bold tracking-tight">Pick a game and play now</h1>
        <p className="text-[15px] text-fel-soft">
          Start playing right away with no account required. Sign in later if you want to save scores and progress.
        </p>
        <div className="pt-2">
          <Link
            href="/try"
            data-testid="p7-guest-primary-cta"
            className="p7-glass-accent-btn inline-flex min-h-[48px] items-center justify-center rounded-full bg-fel-violet px-7 py-3 text-base font-semibold text-white"
          >
            Play a free game now
          </Link>
        </div>
      </header>

      <section aria-label="Free games" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {FREE_GUEST_GAMES.map((g) => (
          <Link
            key={g.href}
            href={g.href}
            className={`${glass ? 'p7-glass-card' : 'rounded-2xl border border-fel-wire-15 bg-white/[0.04]'} flex min-h-[120px] flex-col justify-between p-4 transition hover:border-fel-wire-30`}
          >
            <div>
              <h2 className="text-base font-semibold text-white">{g.title}</h2>
              <p className="mt-1 text-[14px] text-fel-soft">{g.summary}</p>
            </div>
            <span className="mt-3 text-sm font-semibold text-fel-violet-text">Play</span>
          </Link>
        ))}
      </section>

      <footer className="pt-2">
        <Link
          href="/login?next=/play"
          className="inline-flex min-h-[44px] items-center text-sm text-fel-soft underline underline-offset-4"
        >
          Sign in to save progress
        </Link>
      </footer>
    </main>
  );
}
