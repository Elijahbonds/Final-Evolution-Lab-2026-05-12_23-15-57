// components/binjgb/homebrew-shelf.tsx — BINJGB-SHELF-1: the Homebrew Shelf page body. The SERVER decides every branch
// (lib/binjgb/gate.ts): an age prompt for an unknown age; otherwise the shelf, with the load-your-own picker only when
// `picker` is true (both flags on AND a verified adult). With picker false the picker is not in the HTML at all.
//
// v1 has zero titles (OQ-10), so the shelf says "No games on the shelf." — real copy, not "coming soon".
// Credits are text only and one tap away (G5). No console names anywhere (OQ-11).
//
// F2 (Cyber build review dcbbec16): every link here is a plain <a href>, never next/link, so entering and leaving the
// shelf are full page loads (its header policies are per document); ShelfNavGuard does the same for the app chrome.
import type { ShelfTitle } from '@/lib/binjgb/manifest';
import { AGE_PROMPT_COPY, SHELF_COPY } from '@/lib/binjgb/copy';
import { DeleteSaves } from './delete-saves';
import { LocalPlayerLazy } from './local-player-lazy';
import { ShelfNavGuard } from './shelf-nav-guard';
import { Title } from '@/components/ui/fel/title';

export interface HomebrewShelfProps {
  titles: readonly ShelfTitle[];
  agePrompt: boolean;
  picker: boolean;
}

export function HomebrewShelf({ titles, agePrompt, picker }: HomebrewShelfProps) {
  return (
    <main className="mx-auto max-w-[700px] px-4 py-8" data-gb-shelf>
      <ShelfNavGuard />
      <Title>{SHELF_COPY.title}</Title>
      {agePrompt ? (
        <div className="mt-4 fel-card rounded-xl p-5 text-sm text-fel-white-75" data-gb-age-prompt>
          <p>{AGE_PROMPT_COPY.message}</p>
          <a href={AGE_PROMPT_COPY.href} className="mt-3 inline-block font-bold text-fel-cyan hover:underline">{AGE_PROMPT_COPY.action}</a>
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-fel-white-60">{SHELF_COPY.subtitle}</p>
          {titles.length === 0 ? (
            <p className="mt-6 text-sm text-fel-white-70" data-gb-empty>{SHELF_COPY.empty}</p>
          ) : (
            <ul className="mt-6 space-y-2">
              {titles.map((t) => (
                <li key={t.slug}>
                  <a href={`/play/gb-shelf/${t.slug}`} className="block rounded-xl border border-fel-wire-10 px-4 py-3 text-sm text-fel-white-80 hover:bg-white/[0.04]">{t.title}</a>
                </li>
              ))}
            </ul>
          )}
          {picker ? <LocalPlayerLazy /> : null}
          <div className="mt-6"><DeleteSaves /></div>
        </>
      )}
      <nav className="mt-8 flex gap-4 text-sm">
        <a href="/credits" className="text-fel-cyan hover:underline">{SHELF_COPY.credits}</a>
        <a href="/play" className="text-fel-white-60 hover:text-white">{SHELF_COPY.back}</a>
      </nav>
    </main>
  );
}
