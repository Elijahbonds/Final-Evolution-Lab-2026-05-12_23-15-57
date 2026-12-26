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

/** ui.menuDepthV1: 0 = today; 1 = rows with their venue's picture, lifted; 2 = + the hero behind the list (owner's call: 2, owner
 *  2026-12-01, round 2, play list picture behind the list: "Turn it on"; was 1). */
export const MENU_DEPTH_V1 = 2;
export const menuDepth = (): 0 | 1 | 2 => step(feel('ui.menuDepthV1', MENU_DEPTH_V1));

/** ui.cardDepthV1: 0 = today; 1 = the loading and end cards in layers; 2 = + the venue's photograph on the loading card (owner's call:
 *  2, owner 2026-12-01, round 2, "Start card uses the court's real photo": "Turn it on (after a speed check)"; was 0. The check, phone
 *  tier, 3 runs a side on two production builds: time to READY 1v1 32.8 -> 31.6 s median, tennis 21.4 -> 22.2 s, football (no photo,
 *  the knob draws the same picture there) 25.1 -> 27.4 s; the card's first frame unchanged; see docs/FEEL-PANEL.md owner-calls-2). */
export const CARD_DEPTH_V1 = 2;
export const cardDepth = (): 0 | 1 | 2 => step(feel('ui.cardDepthV1', CARD_DEPTH_V1));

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

// ── phase 9, step 2: the hero picture behind the list (components/shell/menu-backdrop.tsx) ──────────────────────────────
/** The layer's own look (the numbers in one place, for the test and the owner): how dark, how soft, which band of the picture. */
export const MENU_BACKDROP = {
  /** CSS filter on the picture: blurred far past recognition of any edge, then dimmed so every text step keeps its contrast */
  filter: 'blur(28px) brightness(0.42) saturate(1.15)',
  /** the band of the hero picture behind the list: its foot (the court, on /play), which is where the hero leaves off */
  position: '50% 88%',
  /** the ink over it: solid at the hero's foot (the hero's own scrim ends there), lightest a little way down, solid again below */
  veil: 'linear-gradient(180deg, #050505 0%, rgba(5,5,5,0.3) 16%, rgba(5,5,5,0.5) 55%, #050505 100%)',
  /** how far down the page it reaches */
  height: 'min(160svh, 1500px)',
} as const;

// ── phase 10: the loading card's photograph (step 2) ────────────────────────────────────────────────────────────────────
/** venueThumbs ids → the venue's photograph in public/venues (step 2 only). The courts with no photograph keep the drawn art. */
export const VENUE_PHOTO: Readonly<Record<string, string>> = {
  'venice-court': '/venues/venicebeach.jpg',
  'tennis-court': '/venues/tenniscourt.jpg',
  'skatepark': '/venues/skatepark.jpg',
  'mountain-slope': '/venues/mountainslope.jpg',
  'surf-break': '/venues/surfbreak.jpg',
  'coastal-links': '/venues/links.jpg',
  'ballpark': '/venues/baseballpark.jpg',
  'fc-stadium': '/venues/soccerstadium.jpg',
  'shimogamo-dojo': '/venues/dojo-card.jpg',   // was dojo.jpg, which is a scrambled texture sheet, not a photograph (the start card of every dojo mode showed it)
};

/** The picture layer of a loading card: the venue photograph at step 2 where one ships, else the drawn art (today's). */
export function cardPicture(venueId: string, drawnArt: string | null, depth: 0 | 1 | 2): string | null {
  if (depth === 2 && VENUE_PHOTO[venueId]) return VENUE_PHOTO[venueId];
  return drawnArt;
}

/** The loading card's vignette (step 1 up): the edges fall to the ink, so the panel reads as a layer above the picture. */
export const CARD_VIGNETTE = 'radial-gradient(120% 85% at 50% 38%, transparent 45%, rgba(5,6,10,0.55) 80%, rgba(5,6,10,0.85) 100%)';

/** The end card's panel from step 1: today's gradient with light from above, the shipped top highlight, a deeper soft drop. */
export const END_PANEL_DEPTH = {
  background: 'linear-gradient(180deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0) 34%), linear-gradient(160deg, rgba(18,23,34,0.9), rgba(8,10,16,0.93))',
  shadow: 'var(--fel-highlight), 0 1px 0 rgba(255,255,255,0.04), 0 34px 80px -18px rgba(0,0,0,0.85), 0 12px 28px -10px rgba(0,0,0,0.6)',
} as const;
