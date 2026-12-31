// inGameKit — one look for the screens INSIDE a game (docs/QUALITY-PLAN.md phase 3: "in-game screens"; owner 2026-12-26: "making sure
// everything looks quality vs boo boo vibe coded game").
//
// WHAT WAS MEASURED (scripts/probes/quality-p3/inventory.mts and states.mts, 2026-12-26, before this file): the 21 game hosts are all
// on the shared TV HUD pieces (components/games/tv-hud), and still wrote the score bar's row 13 different ways; the pause was drawn
// with three faces on one screen (the console face for the headline, the typewriter face for the button table, and the reading face
// for every how-to line longer than 12 words, so the list changed face line by line), had no way out but "tap to resume", and its
// controls list ran off the bottom of a phone held either way; the countdown was in a fourth place's face.
//
// THE KIT (components/games/tv-hud/kit.tsx) is the same pieces the hosts already draw with, plus the parts that were missing:
//   HudTopBar     the score / clock bar: one row, three ways to fill it (split, wrap, stack). No look change: each host keeps its row.
//   HudButton     the one in-game button (primary = the app's one cyan; secondary; quiet), 48 px tall.
//   HudSheet      the one in-game sheet: scrim, card, the mode's name in the mode's colour (the start card's language), a title.
//   HudCountdown  the one countdown number, in the HUD's face; GO! in the mode's colour.
//
// Knob `ui.inGameKit` (0 = every screen exactly as before): 1 = in the modes listed here the pause is the kit's sheet (Resume /
// Restart / Quit to games, the controls under them in one face, nothing cut off) and the countdown is the kit's. The list is the
// migration list: a mode joins it when its before / after pictures have been looked at (basketball first). A mode outside the list
// keeps its screens whatever the switch says. It shipped at 0; ON since the owner's answer of 2026-12-26 ("Yes, on for the
// four"), after Restart and Quit were tapped and the sheet pictured in real play. 0 still draws the old screens exactly.
import { feel } from '@/lib/feel-panel/feel';

/** ui.inGameKit: 1 = the kit's pause sheet and countdown in IN_GAME_KIT_MODES; 0 = as before. */
export const IN_GAME_KIT = 1;
export const inGameKitOn = (): boolean => feel('ui.inGameKit', IN_GAME_KIT) >= 0.5;

/** The hosts' mode ids (what each hands BootSplash) whose in-game screens are on the kit. The four hoops modes first (1v1, 3v3,
 *  3-Point, the Dunk); then, each after its pause was pictured in real play with Restart and Quit tapped (2026-12-27), hosts whose
 *  score bar was already the kit's: the dunk duel, football, the kart, the dogfight, the three boards and the carnival.
 *  2026-12-29, two more, each after the reason it was held back was fixed and its pause pictured in real play: Spot the Scene (its stage is 232 px tall on an upright phone, shorter than
 *  the sheet, so there the sheet covers the screen; the host has no BootSplash and draws the shared sheet itself), the free run
 *  (the rig answered Havok's file with an empty object, so it never started there; it does now).
 *  NOT here: the karate run. "Leave Karate Endless exactly as it is; don't touch it" (owner, 2026-12-29): it keeps the pause it has. */
export const IN_GAME_KIT_MODES: ReadonlySet<string> = new Set([
  'onevone', 'threevthree', 'threepoint', 'dunk',
  'dunkduel', 'football', 'velocitykart', 'aeroaces', 'skateboard', 'snowboard_slalom', 'surf', 'carnival',
  'who_scene_it', 'freerun',
]);

/** Whether this mode's pause and countdown are the kit's. Pure but for the default read. */
export function inGameKitFor(modeId: string, on: boolean = inGameKitOn()): boolean { return on && IN_GAME_KIT_MODES.has(modeId); }

// ── the end screen's actions (docs/QUALITY-PLAN.md 7.3 slice 11, Q18; owner, decision card 2026-12-29: "One main action, two others,
// rest under "More"") ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// Knob `ui.endActionsMore`. 1 (shipped): the end card's tray is ONE main action (Play again; on a Game Night the next stop or the
// results, in gold), two others (All modes, Home; from a story run, Archive map), and a "More" button that opens a sheet with the
// rest (Challenge a friend, Share proof, anything a lane added, the way back to Venice / the city / the coast). All in the kit's
// button, 48 px, with the pad's focus ring. 0: the tray exactly as it was (up to six pills in two rows).
/** ui.endActionsMore: 1 = one main action, two others, the rest under More; 0 = the tray as before. */
export const END_ACTIONS_MORE = 1;
export const endActionsMoreOn = (): boolean => feel('ui.endActionsMore', END_ACTIONS_MORE) >= 0.5;

// ── THE LAST FIVE SCORE BARS (quality plan phase 3, slice 8; owner, decision card 2026-12-29: "Same arrangement as the other 13
// modes") ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Knob `ui.scoreBarsOne`. 1 (shipped): Big Air, the sprint, Brain Brawl, the timing games and the Duel's plain HUD draw their top
// row with the kit's HudTopBar, the score at the left end and the clock or the round at the right end, as the other 13 hosts do.
// 0: each as it was (Big Air and the sprint a column at the top-left; the other three their hand-written rows,
// components/games/score-bars-before.tsx). Words and numbers are the same either way.
/** ui.scoreBarsOne: 1 = the five on the one arrangement; 0 = each as before. */
export const SCORE_BARS_ONE = 1;
export const scoreBarsOneOn = (): boolean => feel('ui.scoreBarsOne', SCORE_BARS_ONE) >= 0.5;
