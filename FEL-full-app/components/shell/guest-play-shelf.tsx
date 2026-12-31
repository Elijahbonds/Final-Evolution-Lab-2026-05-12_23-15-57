import Link from 'next/link';
import { Title } from '@/components/ui/fel';
import { t } from '@/lib/i18n';
import { v2GlassPageProps } from '@/lib/ui/visualV2Glass';
import { isP7PurpleGlassOn } from '@/lib/ui/phase7/switches';

export const FREE_GUEST_GAMES = [
  {
    titleKey: 'shell.guestShelf.quickTitle',
    summaryKey: 'shell.guestShelf.quickSummary',
    href: '/try',
  },
] as const;

export function GuestPlayShelf() {
  const glass = isP7PurpleGlassOn();
  const accent = glass ? 'text-fel-violet-text' : 'text-fel-cyan';   // the owner's pick of 2026-12-30: smoked glass, cyan and gold
  return (
    <main
      data-testid="p7-guest-play-shelf"
      {...(glass ? { 'data-fel-p7-glass': '1' } : {})}
      {...v2GlassPageProps('menu', '/play')}
      className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 bg-fel-bg px-5 py-10 text-white"
    >
      <header className="space-y-3">
        <p className={`text-xs font-semibold uppercase tracking-widest ${accent}`}>{t('shell.guestShelf.eyebrow')}</p>
        <Title className="text-3xl font-bold tracking-tight">{t('shell.guestShelf.heading')}</Title>
        <p className="text-[15px] text-fel-soft">
          {t('shell.guestShelf.subtitle')}
        </p>
        <div className="pt-2">
          <Link
            href="/try"
            data-testid="p7-guest-primary-cta"
            className={`${glass ? 'p7-glass-accent-btn bg-fel-violet text-white' : 'bg-fel-cyan text-black'} inline-flex min-h-[48px] items-center justify-center rounded-full px-7 py-3 text-base font-semibold`}
          >
            {t('shell.guestShelf.primaryCta')}
          </Link>
        </div>
      </header>

      <section aria-label={t('shell.guestShelf.sectionAria')} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {FREE_GUEST_GAMES.map((g) => (
          <Link
            key={g.href}
            href={g.href}
            className={`${glass ? 'p7-glass-card' : 'fel-surface rounded-2xl border border-fel-wire-15 bg-white/[0.04]'} flex min-h-[120px] flex-col justify-between p-4 transition hover:border-fel-wire-30`}
          >
            <div>
              <h2 className="text-base font-semibold text-white">{t(g.titleKey)}</h2>
              <p className="mt-1 text-[14px] text-fel-soft">{t(g.summaryKey)}</p>
            </div>
            <span className={`mt-3 text-sm font-semibold ${accent}`}>{t('shell.guestShelf.playLabel')}</span>
          </Link>
        ))}
      </section>

      <footer className="pt-2">
        <Link
          href="/login?next=/play"
          className="inline-flex min-h-[44px] items-center text-sm text-fel-soft underline underline-offset-4"
        >
          {t('shell.guestShelf.signInCta')}
        </Link>
      </footer>
    </main>
  );
}
