// The new builder's switch (lane/builder-bar, 2026-12-25), with no Babylon in it: the page reads it before it decides what to load.
import { feel } from '../../feel-panel/feel';

/** art.builderBar: 1 = the new builder (starting faces and a mix, skin marks, tattoos that sit in the skin, the closer camera and light); 0 = today's, exactly.
 *  Only what the editor OFFERS hangs on it. A look made with it is drawn the same everywhere, switch or no switch: what you see is what you play. */
export const BUILDER_BAR = 0;
export function readBuilderBar(): boolean {
  let u: number | null = null;
  try { const q = new URLSearchParams(window.location.search).get('art.builderBar'); if (q) u = Number(q); } catch { /* no window */ }
  return (u !== null && Number.isFinite(u) ? u : feel('art.builderBar', BUILDER_BAR)) >= 0.5;
}
