// pauseSheet — one shared pause menu (lane/fel-quality-phase1, quality plan #6; the 2026-11-03 ease-of-use audit found no shared
// pause / quit menu: a paused game offered only "tap to resume", and the way out was a small corner link or the browser's back).
//
// Knob `ui.pauseSheet`: 1 = in the modes listed here a paused game shows one sheet with three plain choices, Resume / Restart /
// Quit to games (components/games/pause-sheet.tsx, drawn by BootSplash where it drew the tap-to-resume layer); 0 = the tap-to-resume
// layer everywhere, as before. Resume is the same START press the layer sent. Restart and Quit come from the page's shell (GameShell).
// The first modes: 1v1, the karate duels, the kart and the three boards. NOT the endless karate run (`karate`: another owner's), and
// not the dunk. A mode outside the list keeps the layer whatever the switch says.
import { feel } from '@/lib/feel-panel/feel';

/** ui.pauseSheet: 1 = the shared pause sheet in PAUSE_SHEET_MODES; 0 = tap to resume, as before. */
export const PAUSE_SHEET = 0;
export const pauseSheetOn = (): boolean => feel('ui.pauseSheet', PAUSE_SHEET) >= 0.5;

/** The hosts' mode ids (what each hands BootSplash): 1v1; Storm Duel, the weapon duel, the showdown, Ring's Edge; the kart; the boards. */
export const PAUSE_SHEET_MODES: ReadonlySet<string> = new Set([
  'onevone',
  'karate_vs', 'duel', 'showdown', 'mixedcombat',
  'velocitykart',
  'skateboard', 'snowboard_slalom', 'surf',
]);

/** Whether this mode's pause is the sheet. Pure but for the default read. */
export function pauseSheetFor(modeId: string, on: boolean = pauseSheetOn()): boolean { return on && PAUSE_SHEET_MODES.has(modeId); }

/** The sheet's words: plain, no brand or console names. */
export const PAUSE_SHEET_COPY = { title: 'Paused', resume: 'Resume', restart: 'Restart', quit: 'Quit to games' } as const;
/** Where Quit goes when no shell says otherwise: the games shelf. */
export const PAUSE_QUIT_HREF = '/play';
