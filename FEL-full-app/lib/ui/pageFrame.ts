// pageFrame — the switches of the quality plan's page work (docs/QUALITY-PLAN.md Q20, Q21, Q22; phases 1 and 2).
// Each is a look change on pages a player already knows, so each SHIPS 0 and 0 is the page exactly as it was (the same markup:
// tests/quality/page-frame.test.tsx renders both and compares). The owner turns one on after looking at its pictures.
import { feel } from '@/lib/feel-panel/feel';

// ── Q21: the Profile's first screen ─────────────────────────────────────────────────────────────────────────────────────
// Knob `ui.profileFirst`. 1: the Profile opens on the athlete, this week's four numbers and ONE next step; the four long blocks
// under them (stats, badges, squad, highlights) are tabs, one shown at a time; who can see the profile stays in view under the
// tabs. 0: every block one under the other, as before (4.3 phone screens for a new account, measured 2026-12-29).
/** ui.profileFirst: 1 = athlete, this week, one next step, the rest in tabs; 0 = the long page as before. */
export const PROFILE_FIRST = 0;
export const profileFirstOn = (): boolean => feel('ui.profileFirst', PROFILE_FIRST) >= 0.5;

// ── Q20: one back control, one rule ─────────────────────────────────────────────────────────────────────────────────────
// Measured 2026-12-29: 17 pages outside games draw their own way back, in 6 looks (a bordered pill at the right of the title in
// two border colours, a plain line above the title at 13, 14 and 16 px, a spaced capital line at the right, a chip with an icon),
// and the kit's back control (PageHeader `back`) is used by 4.
// Knob `ui.backOne`. 1: those 17 draw the kit's control: an arrow and the name of the room one level up, top-left, above the
// title. 0: each as it was.
/** ui.backOne: 1 = the kit's back control on every page that has a way back; 0 = each page's own, as before. */
export const BACK_ONE = 0;
export const backOneOn = (): boolean => feel('ui.backOne', BACK_ONE) >= 0.5;

export interface BackTo { href: string; label: string }
/** For a TabPage: `{...backSlot(to, <the old link>)}`. On: the frame's `back`. Off: the old link in `aside`, as before. */
export function backSlot<T>(to: BackTo, old: T, on: boolean = backOneOn()): { back: BackTo } | { aside: T } {
  return on ? { back: to } : { aside: old };
}
