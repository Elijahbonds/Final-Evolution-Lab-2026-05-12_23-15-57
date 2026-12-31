// THE MESSAGE PILL ON AN UPRIGHT PHONE (lane/touch-fix-1, 2026-12-31). JuiceKit's callout ("THEY HAVE IT — STAY IN FRONT", "NO BALL TO PASS")
// stands at 50 % / 68 % of the stage. On a phone held upright that is the touch deck's top button: the pill lay over BLOCK / POST UP. The
// hoops' upright layout already has a place for lines that come and go, the line slot under the score (lib/ui/hudZones.ts), above the rim
// and the bodies. The pill stands right under that slot at its fullest: placed by what the slot showed at that moment, a line that came a
// moment later slid under the pill, and with no line at all the pill lay on the score strip (both seen in the real page). The buttons do not move. 1v1 and 3v3 only, and only
// while the upright deck is drawn; a phone on its side, a pad, the keys and a TV keep their spot.
import { hudZonesUpright, ZONES_QUERY } from '@/lib/ui/hudZones';
import type { CalloutSpot } from '../premium/juiceStyles';

/** Where the line slot ends at its fullest (a call, the MC's two lines and the meter: 200 px down the real page's stage), the air under it,
 *  and half of a pill of two lines. */
export const PILL_SLOT_FULL_PX = 200, PILL_GAP_PX = 6, PILL_HALF_PX = 21;

/** Pure: the pill's middle, % of the stage. `linesBottom`: where the slot's lines end, px from the stage's top (null = it is empty). */
export function uprightPillSpot(stageH: number, linesBottom: number | null): CalloutSpot {
  const top = Math.max(PILL_SLOT_FULL_PX, linesBottom ?? 0) + PILL_GAP_PX;
  return { left: 50, top: +(((top + PILL_HALF_PX) / stageH) * 100).toFixed(2) };
}

/** Where the pill stands on this screen now; null = the usual spot. */
export function uprightCalloutSpot(canvas: HTMLElement | null): CalloutSpot | null {
  if (!canvas || typeof window === 'undefined' || typeof document === 'undefined' || typeof window.matchMedia !== 'function') return null;
  if (!hudZonesUpright() || !window.matchMedia(ZONES_QUERY).matches || !document.querySelector('[data-touch-deck]')) return null;
  const stage = canvas.getBoundingClientRect();
  if (!(stage.height > 0)) return null;
  const lines = document.querySelector('[data-hoops-zone="line"]')?.getBoundingClientRect();
  return uprightPillSpot(stage.height, lines && lines.height > 0 ? lines.bottom - stage.top : null);
}
