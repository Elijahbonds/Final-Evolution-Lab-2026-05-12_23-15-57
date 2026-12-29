// THE ONE PAGE FRAME (docs/QUALITY-PLAN.md Q1, 2026-12-26). Page titles came in 70 hand-made styles across 126 files.
// There are three now, and every page-level <h1> in the app is drawn here:
//   hero    the full-bleed opening of a tab or the landing (HeroHeader draws it)     TYPE.display
//   page    a page's own title                                                        TYPE.title
//   sheet   a title inside a bar, a sheet, a card or a tool                           TYPE.heading
// A title is white. The page's colour belongs to the eyebrow above it, never to the title.
// components/ui/fel/title.scan.test.ts fails on a raw <h1> anywhere else in app/, components/ or lib/.
import Link from 'next/link';
import type { HTMLAttributes, ReactNode } from 'react';
import { TYPE, lineSize } from '@/lib/design/type';

export type TitleKind = 'hero' | 'page' | 'sheet';

/** The class of each title. Layout (margin, truncation, a flex row for an icon) is the caller's; size, face and colour are not. */
export const TITLE_CLASS: Record<TitleKind, string> = {
  hero: `${TYPE.display} text-white`,
  page: `${TYPE.title} text-white`,
  sheet: `${TYPE.heading} text-white`,
};

/** A page-level title. `className` is for layout only: a margin, `truncate`, `flex items-center gap-2`. */
export function Title({
  kind = 'page', className, children, ...rest
}: { kind?: TitleKind; className?: string; children: ReactNode } & Omit<HTMLAttributes<HTMLHeadingElement>, 'className' | 'children'>) {
  return <h1 data-fel-title={kind} className={className ? `${TITLE_CLASS[kind]} ${className}` : TITLE_CLASS[kind]} {...rest}>{children}</h1>;
}

/** THE ONE BACK CONTROL (Q20): an arrow and the name of the room one level up, at the top-left of the page, above the title.
 *  PageHeader draws it for `back`; a page with its own frame draws it directly. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={`${TYPE.label} fel-press -ml-1 inline-flex min-h-11 items-center self-start px-1 text-fel-soft hover:text-white`}>
      <span aria-hidden className="mr-1">←</span>{label}
    </Link>
  );
}

/**
 * The page header: an optional way back, the eyebrow, the title, one short line, and a slot at the right.
 * components/shell/tab-page.tsx draws its compact form with this; a page with its own frame uses it directly.
 */
export function PageHeader({
  eyebrow, title, lede, ledeClass, aside, back, kind = 'page', className = 'mb-8',
}: {
  eyebrow?: string; title: ReactNode; lede?: string; aside?: ReactNode;
  /** the lede's size class; by default lineSize(lede): a line over 12 words is body size */
  ledeClass?: string;
  /** up one level: the room this page belongs to */
  back?: { href: string; label: string };
  kind?: Exclude<TitleKind, 'hero'>; className?: string;
}) {
  return (
    <header data-fel-page-header className={`flex flex-wrap items-end justify-between gap-4 ${className}`}>
      <div className="flex min-w-0 flex-col gap-2">
        {back && <BackLink href={back.href} label={back.label} />}
        {eyebrow && <p className={`${TYPE.label} text-fel-cyan`}>{eyebrow}</p>}
        <Title kind={kind}>{title}</Title>
        {lede && <p className={`${ledeClass ?? lineSize(lede)} max-w-lg text-fel-soft`}>{lede}</p>}
      </div>
      {aside}
    </header>
  );
}
