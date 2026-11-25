// depthScreens — the menus and the cards in layers (depth-screens, phases 9 and 10 of docs/DEPTH-PASS-AUDIT.md, finding 6; owner
// 2026-11-25: "Let's do a 10 phase pass improving how things look. Adding depth, detail." … "Meaning visually."). Layout, words and
// rules do not change: tests pin the words and the off values.
//
// WHAT WAS MEASURED (scripts/probes/depth-audit/depth-walk.mts, before this file): /play is flat dark rows on black — the game rows a
// tinted icon and a name, no artwork; the hero photo stops hard above the list (d0-portrait-play.jpg). The hoops loading card is a
// flat panel over the procedural venue gradient (d0-portrait-onevone-a-loading.jpg); the end card a flat dark slab.
//
// Two knobs (lib/feel-panel/knobs.ts), each with three steps. 0 = the screen exactly as before. The pages here are not /play/<mode>
// playtest runs, so the feel panel's overrides never reach the menus (lib/feel-panel/sessionGate.ts): these are the shipped values,
// changed by a commit; the tests pin every step.
//   `ui.menuDepthV1`  1 = the finish, from what the page already has: each game row carries its venue's picture (the same files the
//                     page's venue strip shows: no new art, no new request once the strip has loaded), the rows lifted on the shipped
//                     elevation tokens (--fel-elev-1, --fel-highlight, --fel-shadow-lift). 2 = and the tab's hero picture carries on
//                     behind the list, dimmed and blurred, with a slow scroll parallax (none under reduced motion, no layer under
//                     reduced transparency or the Performance graphics choice): a page-wide mood, the owner's call.
//   `ui.cardDepthV1`  1 = the loading cards in layers (the venue art drifting slowly behind, a vignette, the panels lifted), the end
//                     card's panel lifted the same way. 2 = and the loading card's picture is the venue's photograph where the repo
//                     ships one (public/venues): a look change, the owner's call.
import { feel } from '@/lib/feel-panel/feel';
import { MODE_INFO, VENUES } from '@/lib/game-data';

/** ui.menuDepthV1: 0 = today; 1 = rows with their venue's picture, lifted; 2 = + the hero behind the list (owner's call). */
export const MENU_DEPTH_V1 = 0;
export const menuDepth = (): 0 | 1 | 2 => step(feel('ui.menuDepthV1', MENU_DEPTH_V1));

function step(v: number): 0 | 1 | 2 {
  return v >= 1.5 ? 2 : v >= 0.5 ? 1 : 0;
}

// ── phase 9: a game row's picture ───────────────────────────────────────────────────────────────────────────────────────
export interface RowArt {
  /** a public/ picture that already ships and is credited (lib/credits/credits.ts covers venues/ and backdrops/) */
  src: string;
  /** CSS background-position: which band of the picture shows in the row */
  pos: string;
}

/** Flight Night shows the /play hero's own picture (the Venice court at golden hour: the page has it already). */
const ROW_ART_OVERRIDE: Readonly<Record<string, string>> = { dunkContest: '/backdrops/dunk.jpg' };

/** Rows in one family that share a picture each show a different band of it, so five Venice rows are not five copies. */
export const ROW_ART_BANDS = ['50% 62%', '50% 88%', '50% 30%', '50% 100%', '50% 12%'] as const;

/** The picture of a mode's venue (MODE_INFO venue → VENUES image), or null where the venue has none (15 of the 34 shelf rows: the art list). */
export function venueArtFor(modeKey: string): string | null {
  const over = ROW_ART_OVERRIDE[modeKey];
  if (over) return over;
  const venue = (MODE_INFO as Record<string, { venue?: string } | undefined>)[modeKey]?.venue;
  if (!venue) return null;
  return VENUES.find((v) => v.name === venue && v.image)?.image ?? null;
}

/** One family's rows, in order: each row's picture and band (the n-th row on the same picture takes the n-th band). */
export function rowArts(modeKeys: readonly string[]): (RowArt | null)[] {
  const seen = new Map<string, number>();
  return modeKeys.map((k) => {
    const src = venueArtFor(k);
    if (!src) return null;
    const n = seen.get(src) ?? 0;
    seen.set(src, n + 1);
    return { src, pos: ROW_ART_BANDS[n % ROW_ART_BANDS.length] };
  });
}

/** A game row's surface at each step (0: exactly today's classes and inline style). */
export function rowSurface(depth: 0 | 1 | 2): { className: string; style: Record<string, string> } {
  if (depth === 0) return { className: 'bg-white/[0.02] hover:bg-white/[0.05]', style: { boxShadow: 'none' } };
  return {
    className: '',
    // 1: the shipped raised surface (opaque: the text ladder is measured on it); 2: the shipped overlay surface, so the picture
    // behind the list shows through the rows faintly (no backdrop-filter: the picture is blurred already)
    style: { background: depth === 2 ? 'var(--fel-elev-2)' : 'var(--fel-elev-1)', boxShadow: 'var(--fel-highlight), var(--fel-shadow-lift)' },
  };
}

/** A family bubble's shadow: today's, plus the shipped lift from step 1. */
export function familyShadow(today: string, depth: 0 | 1 | 2): string {
  return depth === 0 ? today : `${today}, var(--fel-shadow-lift)`;
}
