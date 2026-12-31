/**
 * COMING BACK TO THE STORY (lane/travel, world.seams step 5). Two things, both off with the switch:
 *   the title card   is for the first time and for a new chapter. In the middle of a chapter, or with all of them played, you walk straight in.
 *   the spot         in free roam you come back to where you stood, as the city does. A chapter in progress keeps its own checkpoints: nothing here
 *                    is read or written while one runs.
 * On the device only, a convenience beside the save: never in it, nothing of it is progress. Pure but for the storage.
 */
import type { StoryStartKind } from './progress';

export const STORY_POS_KEY = 'fel.story.pos';
/** How often the spot is written (s). [TUNE] */
export const STORY_POS_EVERY_S = 2;
export interface StoryPos { x: number; y: number; z: number; yaw: number }
interface StoreLike { getItem(k: string): string | null; setItem(k: string, v: string): void }
const local = (): StoreLike | null => { try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; } };

/** Walk straight in, without the title card? */
export const walksIn = (kind: StoryStartKind | null | undefined, on: boolean): boolean => on && (kind === 'continue' || kind === 'explore');

export function writeStoryPos(p: StoryPos, store: StoreLike | null = local()): void {
  const r = (v: number, k: number): number => Math.round(v * k) / k;
  try { store?.setItem(STORY_POS_KEY, JSON.stringify({ x: r(p.x, 10), y: r(p.y, 10), z: r(p.z, 10), yaw: r(p.yaw, 100) })); } catch { /* convenience only */ }
}
export function readStoryPos(store: StoreLike | null = local()): StoryPos | null {
  try {
    const v = JSON.parse(store?.getItem(STORY_POS_KEY) ?? 'null') as Partial<StoryPos> | null;
    return v && [v.x, v.y, v.z, v.yaw].every((n) => typeof n === 'number' && Number.isFinite(n)) ? { x: v.x!, y: v.y!, z: v.z!, yaw: v.yaw! } : null;
  } catch { return null; }
}

/** The spot, if you can still stand there: floor under it within a step of where your feet were, inside a world of the map that is open to you. */
export function standsStill(p: StoryPos | null, groundY: (x: number, z: number) => number | null, open: (x: number, z: number) => boolean): StoryPos | null {
  if (!p || !open(p.x, p.z)) return null;
  const y = groundY(p.x, p.z);
  return y !== null && Math.abs(y - p.y) <= 0.6 ? { ...p, y } : null;
}
