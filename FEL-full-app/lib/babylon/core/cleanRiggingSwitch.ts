// cleanRiggingSwitch — Quality Phase 2 item #12 (lane/fel-quality-phase2-rigging):
// Clean left-hand ball hold, floor-dip grounding clamp, and joint-volume stability. One switch, off by default.
import { feel } from '@/lib/feel-panel/feel';

/** ui.cleanRigging: 1 = clean left-hand ball clearance, floor-dip clamp on standing/locomotion/jump clips, and joint-volume twist guards; 0 = today's rigging. */
export const CLEAN_RIGGING = 1;

export function cleanRiggingOn(): boolean {
  try { return feel('ui.cleanRigging', CLEAN_RIGGING) >= 0.5; } catch { return CLEAN_RIGGING >= 0.5; }
}

/** The owner (2026-12-29): the Venice dunk and the Dunk Contest stay locked, "leave today's dunk as it is". No layer that moves a body is put on in these modes,
 *  whatever the switches say: every joint in a contest dunk is where it was before this lane. (assumption: the Dunk Duel is the same dunks, so it is locked too) */
export const LOCKED_DUNK_MODES: readonly string[] = ['dunk', 'dunkduel'];
export function dunkIsLocked(scene: { metadata?: unknown }): boolean {
  return LOCKED_DUNK_MODES.includes((scene.metadata as { felModeId?: string } | null | undefined)?.felModeId ?? '');
}

/** art.heroFloor (lane/feet-floor, 2026-12-28): 1 = a finished body (art.heroOne, art.castOne, art.ownerOne) stands on the soles of its own shoes in every move, and
 *  toes that point into the floor come up before the body is lifted; 0 = as before, the shoes 3 to 8 cm in the court. */
export const HERO_FLOOR = 1;
export function heroFloorOn(): boolean {
  try { return feel('art.heroFloor', HERO_FLOOR) >= 0.5; } catch { return HERO_FLOOR >= 0.5; }
}
