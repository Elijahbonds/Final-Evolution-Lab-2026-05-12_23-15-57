// THE SCORE BARS AS THEY WERE (quality plan phase 3, slice 8; owner, decision card 2026-12-29: "Same arrangement as the other 13
// modes"). Brain Brawl, the timing games and the Duel's plain HUD each wrote their top row by hand; with `ui.scoreBarsOne` at 1
// each draws it with the kit's HudTopBar. At 0 each host hands its own cells, in their old order, to this box, which is the old
// row class for class, so nothing moves. The three classes live here, not in the hosts, so the kit's scan (tv-hud/kit.scan.test.ts)
// still finds no hand-written bar in a host on the kit. Big Air and the sprint anchored a column, not a row: theirs stays in the host.
import type { ReactNode } from 'react';

export const SCORE_BAR_BEFORE = {
  /** Brain Brawl: 8 px gutters on a phone, the frame's 16 px from the sm breakpoint. */
  brainbrawl: 'absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-2 py-2 sm:px-4 sm:py-3',
  /** The timing games: spacing in px, so it does not grow with the phone's text size (GAME-HUD, 2026-11-12). */
  timing: 'absolute inset-x-0 top-0 flex items-start justify-between gap-[12px] px-[16px] py-3',
  /** The Duel's plain HUD (combat.bars2 and combat.supersDuel both 0): a bare box, two columns of plates and the round between. */
  duel: 'absolute inset-x-0 top-0 flex justify-between px-4 py-3',
} as const;

export function ScoreBarBefore({ host, children, ...data }: { host: keyof typeof SCORE_BAR_BEFORE; children: ReactNode; 'data-bb'?: string }) {
  return <div {...data} className={SCORE_BAR_BEFORE[host]}>{children}</div>;
}
