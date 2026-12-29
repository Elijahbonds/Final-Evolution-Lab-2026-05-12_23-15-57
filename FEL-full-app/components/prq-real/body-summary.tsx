'use client';
// The body rating on the Profile tab, in its two small forms: the card where the old PRQ ring was, and six rows above Stats. Both lead to the
// full page. They share one request (use-body.ts).
import Link from 'next/link';
import { NUM, TYPE } from '@/lib/design/type';
import type { BodyNav } from '@/lib/prq-real/nav';
import { moreWords, NEXT_ORDER, nextWords, resultWords } from '@/lib/prq-real/screen';
import { RATING_NAME } from '@/lib/prq-real/score';
import { Bar, LINK } from './bits';
import { useBody, type BodySource, type BodyWho } from './use-body';

type Props = { who: BodyWho; nav: BodyNav; source?: BodySource };

export function BodyBadge({ who, nav, source }: Props) {
  const b = useBody(who, source), tried = b.prq.ratings.filter((r) => r.state !== 'untested').length;
  return (
    <Link href={nav.home} className="fel-press flex flex-col items-center gap-2 text-center lg:flex-row lg:gap-5 lg:text-left">
      <span className={`${NUM} text-[88px] leading-[0.8] text-white`}>{b.reach === 'loading' ? <span aria-hidden className="text-fel-quiet">–</span> : b.who === 'adult' ? b.prq.overall ?? <span aria-hidden className="text-fel-quiet">–</span> : tried}</span>
      <span className="flex flex-col gap-1">
        <span className={`${TYPE.label} text-fel-dim`}>Body rating</span>
        <span className={`${TYPE.small} text-fel-soft`}>{b.reach === 'loading' ? 'Loading' : b.who === 'adult' ? moreWords(b.prq.rated) : 'of 6 tested'}</span>
        <span className={`${TYPE.small} font-bold text-fel-cyan`}>See it</span>
      </span>
    </Link>
  );
}

/** `noNext`: the page already says what to do next (next-move.tsx). */
export function BodyRows({ who, nav, source, noNext = false }: Props & { noNext?: boolean }) {
  const b = useBody(who, source);
  if (b.reach === 'loading') return <span aria-hidden className="fel-skeleton block h-44 w-full" />;
  return (
    <div className="fel-surface p-4 md:p-5">
      <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
        {NEXT_ORDER.map((id) => {
          const r = b.prq.ratings.find((x) => x.id === id)!, t = r.tests[0];
          return (
            <li key={id} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3">
              <span className={`${TYPE.small} font-bold text-white`}>{RATING_NAME[id]}</span>
              {b.who === 'adult' ? <Bar value={r.rating} middle={id !== 'movement'} /> : <span />}
              {r.rating !== null
                ? <span className={`${NUM} w-8 text-right text-[22px] leading-none text-white`}>{r.rating}</span>
                : <span className={`${TYPE.small} text-right text-fel-dim`}>{t ? resultWords(t.test, t.counted.v) : r.checks?.length ? `${r.checks.length} of 3 checks` : 'Not tested'}</span>}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 flex flex-wrap items-center gap-x-5">
        <Link href={nav.home} className={LINK}>Open your body rating</Link>
        {!noNext && b.next && <span className={`${TYPE.small} text-fel-dim`}>{nextWords(b.next, b.now)}</span>}
      </p>
    </div>
  );
}
