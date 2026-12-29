'use client';
// "What to do next" on the Profile: one card, one button, or nothing at all (lib/prq-real/nextMove.ts decides). The button is a quiet one: the page's
// one gold button is the week card.
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { TYPE } from '@/lib/design/type';
import type { BodyNav } from '@/lib/prq-real/nav';
import { nextMove, type Doors } from '@/lib/prq-real/nextMove';
import { readSaved } from '@/lib/program-ask/device';
import { deviceStorage } from '@/lib/signature/deviceProgress';
import { useBody, type BodySource, type BodyWho } from './use-body';

export function NextMoveCard({ who, nav, doors, source }: { who: BodyWho; nav: BodyNav; doors: Doors; source?: BodySource }) {
  const b = useBody(who, source);
  // an account that did not answer may hold tests this phone does not know, so nothing is guessed from half of them
  if (b.reach === 'loading') return <span aria-hidden className="fel-skeleton mt-6 block h-44 w-full md:h-28" />;
  const m = b.reach === 'ok' ? nextMove({ prq: b.prq, next: b.next, doors, planHere: readSaved(deviceStorage()) !== null, nav, now: b.now }) : null;
  if (!m) return null;
  return (
    <section aria-labelledby="next-move-h" data-next-move={m.kind} className="fel-surface mt-6 flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:p-5">
      <div className="min-w-0">
        <p className={`${TYPE.label} text-fel-dim`}>What to do next</p>
        <h2 id="next-move-h" className={`${TYPE.heading} mt-1 text-white`}>{m.title}</h2>
        <p className={`${TYPE.small} mt-1 text-fel-soft`}>{m.line}</p>
      </div>
      <Link href={m.href} className="fel-press inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-fel-wire-15 bg-fel-wash-10 px-5 text-[16px] font-bold text-white">
        {m.cta} <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </section>
  );
}
