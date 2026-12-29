import Link from 'next/link';
import { Title } from '@/components/ui/fel/title';
import { p7GlassProps } from '@/lib/ui/phase7/readableFloor';

const RECOVERY_LINKS = [
  {
    href: '/try',
    label: 'Play now',
    detail: 'Try a dunk session, no account needed.',
    tone: 'border-fel-cyan/60 bg-fel-cyan/15 text-fel-cyan',
  },
  {
    href: '/play',
    label: 'Game shelf',
    detail: 'Pick from every game.',
    tone: 'border-fel-gold/50 bg-fel-gold/10 text-fel-gold',
  },
  {
    href: '/support',
    label: 'Support',
    detail: 'Tell us about a broken link.',
    tone: 'border-fel-wire-15 bg-white/[0.06] text-white',
  },
];

export default function NotFound() {
  return (
    <main
      data-testid="fel-not-found"
      {...p7GlassProps()}
      className="flex min-h-[calc(100vh-5rem)] items-center justify-center bg-fel-bg px-4 py-16 text-white"
    >
      <section className="w-full max-w-3xl rounded-[2rem] border border-fel-wire-10 bg-white/[0.04] p-6 text-center shadow-2xl shadow-fel-cyan/10 sm:p-10">
        <p className="font-mono fel-face-app text-xs font-bold uppercase tracking-[0.35em] text-fel-cyan">
          Page not found
        </p>
        <Title kind="hero" className="mt-4">
          WE CAN&apos;T FIND THAT PAGE
        </Title>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-fel-white-60 sm:text-base">
          That link doesn&apos;t go anywhere now. Nothing you were doing is lost. Pick a place to carry on.
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {RECOVERY_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-2xl border p-4 text-left transition-transform hover:-translate-y-0.5 ${link.tone}`}
            >
              <span className="fel-heading text-lg font-black uppercase">{link.label}</span>
              <span className="mt-2 block text-xs leading-5 text-fel-white-55">{link.detail}</span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
