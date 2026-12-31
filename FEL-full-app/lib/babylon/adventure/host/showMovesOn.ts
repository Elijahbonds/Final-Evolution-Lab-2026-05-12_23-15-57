/** The switch of host/showMoves on its own, so a page can read it without the views (lane/open-fire). */
import { feel } from '@/lib/feel-panel/feel';
import { oneWorldOn } from '@/lib/adventure/world/oneWorld';   // lane/world-integrate

/** Venice, Lanternside and the coast: 1 = your moves play for show (owner 2026-12-29: "On everywhere"); 0 = no fights there, every fight press does nothing (as before). */
export const WORLD_SHOW_MOVES = 1;
export const showMovesOn = (): boolean => feel('world.showMoves', WORLD_SHOW_MOVES) >= 0.5 || oneWorldOn();
