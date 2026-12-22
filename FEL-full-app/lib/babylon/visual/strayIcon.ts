/**
 * lib/babylon/visual/strayIcon.ts — NO STRAY BASKETBALL BESIDE A SKATER OR A FIGHTER (lane/fel-quality-phase1, quality plan #4).
 *
 * The player ring's glyph puck (visual/PlayerRing: a small billboard beside the feet) is the one thing that can draw a basketball next
 * to the player. Two ways it reached a mode that is not hoops:
 *   1. a CHOSEN icon (`?icon=basketball`, or the one remembered on this device) skipped the rule that keeps a basketball out of other
 *      sports (playerIcon.readPlayerIcon applied it to a derived icon only), so a skater's and a fighter's puck carried the ball;
 *   2. the ride modes (skate, kart, plane) hide the ring and its puck in play (`hideRingInPlay`), and then their own HUD switch
 *      (rideHud.setRingGlyph) turned the puck back on by itself: a badge floating beside the rider with no ring under it.
 * Knob `hud.strayIconFix`: 1 = a basketball is shown only in a hoops mode (another mode shows its own sport's glyph, as a derived icon
 * already did), and the puck is only ever shown while its ring is; 0 = both exactly as before.
 */
import { feel } from '@/lib/feel-panel/feel';

/** hud.strayIconFix: 1 = no basketball puck outside hoops, no puck without its ring; 0 = as before. */
export const HUD_STRAY_ICON_FIX = 0;
export const strayIconFixOn = (): boolean => feel('hud.strayIconFix', HUD_STRAY_ICON_FIX) >= 0.5;
