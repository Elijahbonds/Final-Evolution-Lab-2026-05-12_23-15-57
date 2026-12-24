// The muscle layer's switch (lane/muscle-view, 2026-12-24), with no Babylon in it: the page reads it before it decides to load anything.
import { feel } from '../feel-panel/feel';

/** art.muscleLayer: 1 = the Muscles tab plays the exercise and the skin fades to the muscles; 0 = today's coloured body, and nothing of the layer loads. */
export const MUSCLE_LAYER = 0;
export function readMuscleLayer(): boolean {
  let u: number | null = null;
  try { const q = new URLSearchParams(window.location.search).get('art.muscleLayer'); if (q) u = Number(q); } catch { /* no window */ }
  return (u !== null && Number.isFinite(u) ? u : feel('art.muscleLayer', MUSCLE_LAYER)) >= 0.5;
}

/** Muscles the layer does not draw: the breathing muscle lies inside the ribs, and the foot stays the person's own shoe. An exercise whose
 *  main muscles are only these (23 of 5,026: breathing and small foot drills) keeps today's coloured view, which marks the area. */
export const NOT_DRAWN: readonly string[] = ['diaphragm', 'foot'];
export function layerShows(primary: readonly string[]): boolean { return primary.some((k) => !NOT_DRAWN.includes(k)); }
