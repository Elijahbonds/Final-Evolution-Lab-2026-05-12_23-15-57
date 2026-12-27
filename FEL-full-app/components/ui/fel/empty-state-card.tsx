import { PrimaryCta } from '@/components/ui/fel/primary-cta';
import { isP7PurpleGlassOn } from '@/lib/ui/phase7/switches';

export interface EmptyStateCardProps {
  title: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  testId?: string;
}

export function EmptyStateCard({ title, body, ctaLabel, ctaHref, testId }: EmptyStateCardProps) {
  const glass = isP7PurpleGlassOn();
  const isAnchor = ctaHref.startsWith('#');
  return (
    <section
      data-testid={testId ?? 'p7-empty-state'}
      className={`${glass ? 'p7-glass-card' : 'fel-surface rounded-2xl border border-fel-wire-10 bg-white/[0.04]'} p-6 text-left`}
    >
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      <p className="mt-2 text-[14px] leading-relaxed text-fel-soft">{body}</p>
      <div className="mt-5">
        {isAnchor ? (
          <a
            href={ctaHref}
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black"
          >
            {ctaLabel}
          </a>
        ) : (
          <PrimaryCta href={ctaHref}>{ctaLabel}</PrimaryCta>
        )}
      </div>
    </section>
  );
}
