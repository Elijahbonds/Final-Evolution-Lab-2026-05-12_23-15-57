// The muscle layer's switch (lane/muscle-view, 2026-12-24), with no Babylon in it: the page reads it before it decides to load anything.
import { feel } from '../feel-panel/feel';

/** art.muscleLayer: 1 = the Muscles tab plays the exercise and the skin fades to the muscles; 0 = today's coloured body, and nothing of the layer loads. */
export const MUSCLE_LAYER = 0;
export function readMuscleLayer(): boolean {
  let u: number | null = null;
  try { const q = new URLSearchParams(window.location.search).get('art.muscleLayer'); if (q) u = Number(q); } catch { /* no window */ }
  return (u !== null && Number.isFinite(u) ? u : feel('art.muscleLayer', MUSCLE_LAYER)) >= 0.5;
}
