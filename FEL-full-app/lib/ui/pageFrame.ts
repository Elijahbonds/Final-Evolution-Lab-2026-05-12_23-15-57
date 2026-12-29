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

// ── Q22: the 12-column desktop frame ────────────────────────────────────────────────────────────────────────────────────
// Measured 2026-12-29 at 1440 x 900: the three tab pages are one 1080 px column (75 % of the screen; the top bar above them is
// 1200), and every block is a full-width row, so Train's three lists are 1040 px rows one under the other with one short line each.
// Knob `ui.deskGrid`. 1: from 1280 px up the tab frame is as wide as the top bar (1200) and is a 12-column grid. A block takes
// all 12 unless its page gives it a span (`desk` on TabPage): Train's Measure list is two columns of rows, and Program and
// Learn take 6 each, side by side; Profile's stats and badges, and squad and highlights, take 6 each. Under 1280 px nothing changes. 0: the frame as before.
/** ui.deskGrid: 1 = a 1200 px, 12-column tab frame from 1280 px up; 0 = the 1080 px column as before. */
export const DESK_GRID = 0;
export const deskGridOn = (): boolean => feel('ui.deskGrid', DESK_GRID) >= 0.5;

/** The frame's classes when the grid is on (written out whole: Tailwind only makes a class it can read in the source). */
export const DESK_FRAME = 'xl:max-w-[1200px] xl:grid xl:grid-cols-12 xl:items-start xl:gap-x-6 xl:[&>*]:col-span-12';
export const DESK_HERO = 'xl:max-w-[1200px]';
/** Each page's spans. A block is named by what it already carries (its id or its heading's id), so no page gains an attribute. */
export const DESK_SPANS = {
  train: 'xl:[&>section[aria-labelledby=train-measure]>ul]:grid xl:[&>section[aria-labelledby=train-measure]>ul]:grid-cols-2 xl:[&>section[aria-labelledby=train-measure]>ul]:gap-x-2 xl:[&>section[aria-labelledby=train-program]]:col-span-6 xl:[&>section[aria-labelledby=train-learn]]:col-span-6',
  profile: 'xl:[&>#stats]:col-span-6 xl:[&>#badges]:col-span-6 xl:[&>#squad]:col-span-6 xl:[&>#highlights]:col-span-6',
  play: '',
} as const;

// ── Q16: text sizes on the type scale ───────────────────────────────────────────────────────────────────────────────────
// The type scale (lib/design/type.ts) is 12, 14, 16, 20, 30 / 36 and 44 / 64 px. Measured 2026-12-29 on the pages outside games,
// developer pages and the studio tools: 345 uses of ten sizes that are not on it (13 px 134 times, 12.5 px 81, 15 px 36,
// 13.5 px 33, 18 px 26, 22 px 16, 21 px 9, 19 px 5, 17 px 4, 14.5 px 1).
// Knob `ui.typeSnap`. 1: on those pages each of the ten is drawn at the nearest size of the scale (a tie goes up, and nothing
// goes under 12). It is done in one place, app/theme.css, under html[data-fel-type-snap] (components/shell/type-snap.tsx sets
// it), so the owner can look at the whole app both ways before 345 class names are rewritten. 0: every size as written.
/** ui.typeSnap: 1 = off-scale text sizes drawn at the nearest scale size on pages outside games; 0 = as written. */
export const TYPE_SNAP = 0;
export const typeSnapOn = (): boolean => feel('ui.typeSnap', TYPE_SNAP) >= 0.5;
/** off-scale px → the scale's px. app/theme.css carries one rule per row (tests/quality/type-snap.test.ts holds the two together). */
export const TYPE_SNAP_PX: Readonly<Record<string, number>> = {
  '12.5': 12, '13': 14, '13.5': 14, '14.5': 14, '15': 16, '17': 16, '18': 20, '19': 20, '21': 20, '22': 20,
};
/** Where the snap may apply: never inside a game, a place you walk around, a developer page or a studio tool. Pure. */
export function typeSnapPath(pathname: string | null | undefined): boolean {
  const p = pathname ?? '';
  if (/^\/play\/.+/.test(p)) return false;                       // a running game or a 3D place (the Play tab itself is /play)
  if (/^\/(dev|studio|screen|controller|host|join)(\/|$)/.test(p)) return false;   // tools, the TV stage and the phone pad
  return true;
}

// ── Q16: the typewriter face only where figures line up ─────────────────────────────────────────────────────────────────
// Measured 2026-12-29 on the pages outside games and tools (lib/design/monoScope.ts): 513 uses of `font-mono` in 158 files.
// Each was read by what its element holds (scripts/probes/quality-p6/mono-read.mts) and sorted into lib/design/mono-allow.json:
//   figures   a number, a time, a code, a field or a table: the allow-list, these keep the typewriter face;
//   words     literal words and nothing else (a label, a kicker, a caption): these carry the marker class `fel-face-app`;
//   unsorted  a value from a variable that reads as words, a class this file does not spell out, or a held file (money,
//             consent, a tool, a game page): left exactly as they are, to be read next.
// Knob `ui.monoWords`. 1: on pages outside games, places and tools (typeSnapPath, the same gate as the sizes) every marked
// piece of text is drawn in the app's text face; its size, weight, case and spacing do not change. It is one rule in
// app/theme.css under html[data-fel-mono-words] (components/shell/mono-words.tsx sets it). 0: the marker class has no rule
// that applies, so every face is as written.
/** ui.monoWords: 1 = label words leave the typewriter face for the app's text face on pages outside games; 0 = as written. */
export const MONO_WORDS = 0;
export const monoWordsOn = (): boolean => feel('ui.monoWords', MONO_WORDS) >= 0.5;
/** The marker class a "words" use carries beside `font-mono`. It has no rule of its own. */
export const MONO_WORDS_MARK = 'fel-face-app';

// ── Q15: hand-made buttons on the kit ───────────────────────────────────────────────────────────────────────────────────
// Measured 2026-12-29 (scripts/probes/quality-p6/button-read.mts): 1,165 hand-made <button> elements in 284 page files outside
// running games and tools; 377 of them are "plain" (one class string, words inside, not a toggle, a tab, a tile or an icon),
// in files that are not money, legal, consent or age pages (lib/ui/kitButtonScope.ts).
// Knob `ui.kitButtons`. A plain button that has been moved is written <KitButton kit="primary | secondary | quiet" ...> with
// every attribute, its handler and its label exactly as they were (components/ui/fel/kit-button.tsx). 1: it draws the kit's
// look for its kind: the primary pill, the chip, or a quiet text button; where it sits (margins, width) is kept. 0: it renders
// <button> with exactly the attributes it was written with, so the markup is the markup of before.
/** ui.kitButtons: 1 = moved buttons draw the kit's three looks; 0 = each exactly as it was written. */
export const KIT_BUTTONS = 0;
export const kitButtonsOn = (): boolean => feel('ui.kitButtons', KIT_BUTTONS) >= 0.5;
