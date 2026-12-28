// The small pieces the body screens share: the 60-to-99 bar, a rating's head, a card, a skeleton. Server-safe.
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { NUM, TYPE } from '@/lib/design/type';
import { RATING_MAX, RATING_MID, RATING_MIN } from '@/lib/prq-real/curve';

export const LINK = `${TYPE.small} fel-press inline-flex min-h-11 items-center font-bold text-fel-cyan underline-offset-4 hover:underline`;
export const QUIET = `${TYPE.small} fel-press inline-flex min-h-11 items-center rounded-full border border-fel-wire-15 px-4 text-fel-soft hover:text-white`;

const at = (v: number) => ((v - RATING_MIN) / (RATING_MAX - RATING_MIN)) * 100;

/** One measure, one hue. The tick is 75, the middle of the people compared with; Movement has no middle, so no tick. The number is
 *  always written beside it, so the bar itself is quiet to a screen reader. */
export function Bar({ value, middle = true, tall = false }: { value: number | null; middle?: boolean; tall?: boolean }) {
  return (
    <span aria-hidden data-prq-bar className={`relative block w-full rounded-full bg-fel-wash-10 ${tall ? 'h-3' : 'h-2'}`}>
      {value !== null && <span className="absolute inset-y-0 left-0 rounded-full bg-fel-cyan" style={{ width: `${Math.max(3, at(value))}%` }} />}
      {middle && <span className="absolute -inset-y-1 w-0.5 rounded-full bg-fel-text ring-2 ring-fel-bg" style={{ left: `${at(RATING_MID)}%` }} />}
    </span>
  );
}

/** A name on the left and its number on the right. Without a number the place stays empty: nothing pretends to be one. */
export function RowHead({ name, sub, rating }: { name: string; sub?: string | null; rating: number | null }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className={`${TYPE.heading} text-white`}>{name}</h2>
        {sub && <p className={`${TYPE.small} mt-0.5 text-fel-dim`}>{sub}</p>}
      </div>
      {rating !== null && <p className={`${NUM} text-[44px] leading-[0.8] text-white`}><span className="sr-only">Rating </span>{rating}</p>}
    </div>
  );
}

export const Panel = ({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) =>
  <section id={id} className={`fel-surface scroll-mt-20 p-4 md:p-5 ${className}`}>{children}</section>;

export const Loading = ({ rows = 3 }: { rows?: number }) => (
  <div role="status" aria-label="Loading your results" className="flex flex-col gap-3">
    {Array.from({ length: rows }, (_, i) => <span key={i} aria-hidden className={`fel-skeleton block w-full ${i ? 'h-28' : 'h-52'}`} />)}
  </div>
);

/** A fold with a mark that says it opens. The browser's own details: it works by keyboard and is read out without any help. */
export function Fold({ title, forWhat, heading = false, children }: { title: string; forWhat?: string; heading?: boolean; children: ReactNode }) {
  return (
    <details className="group">
      <summary className={`flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden ${heading ? `${TYPE.heading} min-h-14 text-white` : `${TYPE.small} min-h-11 font-bold text-fel-soft`}`}>
        <span>{title}{forWhat && <span className="sr-only"> for {forWhat}</span>}</span>
        <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-fel-dim transition-transform group-open:rotate-180" />
      </summary>
      {children}
    </details>
  );
}
