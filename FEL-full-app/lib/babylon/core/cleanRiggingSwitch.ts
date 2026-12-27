// cleanRiggingSwitch — Quality Phase 2 item #12 (lane/fel-quality-phase2-rigging):
// Clean left-hand ball hold, floor-dip grounding clamp, and joint-volume stability. One switch, off by default.
import { feel } from '@/lib/feel-panel/feel';

/** ui.cleanRigging: 1 = clean left-hand ball clearance, floor-dip clamp on standing/locomotion/jump clips, and joint-volume twist guards; 0 = today's rigging. */
export const CLEAN_RIGGING = 0;

export function cleanRiggingOn(): boolean {
  try { return feel('ui.cleanRigging', CLEAN_RIGGING) >= 0.5; } catch { return CLEAN_RIGGING >= 0.5; }
}
