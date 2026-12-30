// stylizedShadingSwitch — Quality Phase 2 item #11 (lane/fel-quality-phase2-shading):
// Option B stylized shading on skin, hair and fabric for builder and coach bodies. One switch, off by default.
import { feel } from '@/lib/feel-panel/feel';

/** ui.stylizedShading: 1 = smooth skin shadow shapes, soft hair highlights, matte fabric and subtle rim separation; 0 = today's shading. */
export const STYLIZED_SHADING = 0;   // 1 -> 0 (2026-12-29): on the football field and the duel stage a skin still moved past the limit

export function stylizedShadingOn(): boolean {
  try { return feel('ui.stylizedShading', STYLIZED_SHADING) >= 0.5; } catch { return STYLIZED_SHADING >= 0.5; }
}
