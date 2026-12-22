// hudSafeZones — a mode's bottom HUD lines clear of the touch deck (lane/fel-quality-phase1, quality plan #3: "clear HUD safe zones").
//
// THE FAULT: on an upright phone the touch deck (lib/babylon/ui/TouchOverlay.tsx, z-30) owns the bottom of the stage: the move stick and
// d-pad on the left (about 176 x 148 px), the diamond and the right stick on the right (148 x 252 px, more with BOOST). On a 390 px
// screen the two columns leave about 42 px between them, so every bottom-anchored HUD line or gauge a mode draws (its control hint at
// `bottom-14`/`bottom-16`, the boost gauge at `bottom-24`/`bottom-28`, a cue at `bottom-[22%]`) is drawn UNDER the thumbs' controls.
// The Venice Lines goal list was moved by hand (922362bbb); this is the same rule for every mode, in one place.
//
// THE RULE (knob `ui.hudSafeZones`, 1 = on; 0 = every screen exactly as before): while the upright deck is drawn, the two shared
// bottom pieces (tv-hud HudLine and BoostGauge) move up by the deck's height, keeping their own spacing from each other. The deck
// measures itself and publishes the shift as a CSS variable on <html>; one CSS rule (drawn by the deck) moves the two pieces. A stage with
// no room above the deck (a 16:10 stage on a phone is shorter than the deck itself) is left as it was: `hudSafeShift` answers 0.
// A phone on its side, a desktop and a pad in hand have no upright deck, so nothing moves there.
// NEVER the dunk: a mode whose id starts `dunk` publishes nothing (its screen belongs to another lane).
// `translate` (the CSS property) is used, not `transform`, so a piece's own transform (a centring -translate-x-1/2) is untouched.
import { feel } from '@/lib/feel-panel/feel';

/** ui.hudSafeZones: 1 = bottom HUD lines and gauges sit above the upright touch deck; 0 = as before. */
export const HUD_SAFE_ZONES = 0;
export const hudSafeZonesOn = (): boolean => feel('ui.hudSafeZones', HUD_SAFE_ZONES) >= 0.5;

/** On <html> while an upright deck has published its shift. */
export const HUD_SAFE_ATTR = 'data-fel-deck-safe';
/** The shift (px), on <html>. */
export const HUD_SAFE_VAR = '--fel-deck-shift';
/** The two shared bottom pieces, picked out by what they already carry (tv-hud's HudLine, the BoostGauge) when their placing class is a
 *  `bottom-…` one. Nothing is added to either component: tv-hud is presentation only and imports no rule (tv-hud.test.tsx holds it). */
export const HUD_SAFE_PIECES = ['[data-hud-line][class*=" bottom-"]', '[data-testid="boost-gauge"][class*=" bottom-"]'] as const;
/** Kept between the top of the deck's own footprint and the stage's top before anything is moved (px): room for a line or two. */
export const HUD_SAFE_HEADROOM_PX = 96;
export const HUD_SAFE_CSS = `${HUD_SAFE_PIECES.map((p) => `html[${HUD_SAFE_ATTR}] ${p}`).join(',')}{translate:0 calc(-1 * var(${HUD_SAFE_VAR}, 0px))}`;

/** The modes the rule may touch: every mode but the dunk's. Pure. */
export function hudSafeMode(modeId: string): boolean { return !/^dunk/i.test(modeId); }

/** Pure: how far the bottom pieces move up (px) for a deck whose top stands `deckTopPx` above the stage's visible foot, in a stage with
 *  `stageH` visible. 0 when the deck is not there, or when moving the pieces by the deck's height would leave them no room. */
export function hudSafeShift(deckTopPx: number, stageH: number, headroom: number = HUD_SAFE_HEADROOM_PX): number {
  if (!(deckTopPx > 0) || !(stageH > 0)) return 0;
  return stageH - 2 * deckTopPx >= headroom ? Math.round(deckTopPx) : 0;
}

/** Pure: whether a piece placed by `className` is one the rule moves (the CSS above, as a test can ask it). */
export function hudSafeMoves(className: string | undefined): boolean { return !!className && / bottom-/.test(` ${className}`); }
