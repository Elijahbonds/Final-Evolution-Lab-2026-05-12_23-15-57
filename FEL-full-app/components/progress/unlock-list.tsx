'use client';

// quality pass 5, item #49: every look that can be earned or bought, each with how, in plain words, under the closet. Behind
// progress.unlockWords (0 = nothing drawn). Words only: it buys nothing, grants nothing and reads nothing from the server.
import { UNLOCK_COPY, unlockablesBySource } from '@/lib/progress/unlockWords';
import { unlockWordsOn } from '@/lib/progress/switches';

export function UnlockList() {
  if (!unlockWordsOn()) return null;
  const groups = unlockablesBySource();
  return (
    <section className="mx-auto max-w-3xl px-4 pb-10 pt-2 text-white" data-testid="unlock-list">
      <h2 className="text-sm font-bold">{UNLOCK_COPY.title}</h2>
      <p className="mt-1 text-[14px] text-fel-white-70">{UNLOCK_COPY.about}</p>
      {groups.map((g) => (
        <details key={g.source} className="mt-3 rounded-xl border border-fel-wire-10 bg-white/[0.03]" data-unlock-group={g.source}>
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-[14px] font-semibold text-fel-white-90">{g.title} ({g.items.length})</summary>
          <ul className="grid gap-2 px-3 pb-3">
            {g.items.map((u) => (
              <li key={u.itemId} data-unlock-item={u.itemId} className="flex min-w-0 items-start gap-2 text-[14px] leading-snug">
                <span className="mt-1.5 block h-2 w-2 shrink-0 rounded-full" style={{ background: u.accent }} aria-hidden />
                <span className="min-w-0"><span className="font-semibold text-fel-white-90">{u.name}</span><span className="block text-fel-white-70">{u.how}</span></span>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  );
}
