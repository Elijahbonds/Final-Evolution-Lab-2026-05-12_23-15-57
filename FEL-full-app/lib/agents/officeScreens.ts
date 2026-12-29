/**
 * lib/agents/officeScreens.ts — WHAT THE OFFICE'S BIG DISPLAYS SHOW, and where they hang. Pure; no Babylon.
 *
 * Owner, 2026-12-29: "Put the agent bodies at their desks, with their live screens shown on the office's big
 * displays."
 *
 * The bodies already stand at their desks (docs/AGENT-OFFICE-OPEN-WORLD-LINK-SPEC.md). What is new is the wall: a
 * bank of large panels at the office's north end, facing back down the ranks, so the room can be read from inside
 * the 3D view instead of only from the HTML readout beside it.
 *
 * WHAT A "LIVE SCREEN" CAN HONESTLY BE HERE. Nothing in this repository watches an agent's terminal, and the yard
 * gets no new reach — git is the only signal, as it has been since the first pass. So a screen shows what git knows
 * that agent is doing: its branch, what its newest commit said, how far it sits from the integration lane, and how
 * long ago that was. That is the agent's work, which is the thing the owner asked to see; it is not a video feed,
 * and this file does not pretend otherwise.
 *
 * WHO GETS A PANEL. Only agents with something live — working, blocked, or waiting on review — most urgent first.
 * Not the whole roster: a wall of 27 panels is unreadable, and most of the roster is offline at any moment. An
 * office where nobody is working therefore shows a DARK WALL, which is the honest picture and the same rule the
 * bodies follow: being watched is not being seen.
 */

import { STATE_URGENCY } from './yardSort';
import type { AgentState } from './agentState';

/**
 * How many panels the wall has: two across, two down.
 *
 * [TUNE] It was 3x2 of 9x5 m panels, and a screenshot from the default camera settled it: the yard is 100 m deep and
 * only 32 m wide, so the camera sits about 100 m from the north wall while three columns can never be wider than
 * ~9.5 m each. They read as postage stamps lost among the name tags — present, but not "big displays".
 * Four larger panels beat six unreadable ones, and they cost LESS texture memory than the six did.
 */
export const SCREEN_COLS = 2;
export const SCREEN_ROWS = 2;
export const MAX_SCREENS = SCREEN_COLS * SCREEN_ROWS;

/** Panel size and spacing, in metres. [TUNE] Sized to the yard's 32 m width: 2 x 14 m + a gap just fits. */
export const SCREEN_W = 14;
export const SCREEN_H = 8;
export const SCREEN_GAP = 1.4;
/**
 * The bottom of the lowest row. [TUNE] Raised from 3.4 to 6: at 3.4 the lower row sat behind the back ranks and was
 * read through a crowd of bodies and name tags. A stadium screen is high for the same reason.
 */
export const SCREEN_SILL_Y = 6;

/** The states that have anything to put on a screen. Idle and offline do not: there is no work to show. */
export const LIVE_STATES: readonly AgentState[] = Object.freeze(['blocked', 'review', 'working']);

/** The least a row needs for the wall to use it. The readout's rows carry more; this is all this file reads. */
export interface ScreenRow {
  readonly id: string;
  readonly name: string;
  readonly state: AgentState;
  readonly line: string;
  readonly age: string;
  readonly branch?: string;
}

export interface ScreenSlot {
  readonly col: number;
  readonly row: number;
  /** Centre of the panel, in world metres. z is the wall's own plane. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * Where the panels hang, left to right then top to bottom, centred on `centreX` against the wall at `wallZ`.
 *
 * Row 0 is the TOP row, because the first panel should be the one the eye lands on and the wall is read downwards.
 */
export function screenSlots(centreX: number, wallZ: number): ScreenSlot[] {
  const out: ScreenSlot[] = [];
  const spanX = SCREEN_COLS * SCREEN_W + (SCREEN_COLS - 1) * SCREEN_GAP;
  const x0 = centreX - spanX / 2 + SCREEN_W / 2;
  // the top row sits highest, so row 0 gets the largest y
  const yTop = SCREEN_SILL_Y + SCREEN_H / 2 + (SCREEN_ROWS - 1) * (SCREEN_H + SCREEN_GAP);
  for (let row = 0; row < SCREEN_ROWS; row += 1) {
    for (let col = 0; col < SCREEN_COLS; col += 1) {
      out.push({
        col,
        row,
        x: x0 + col * (SCREEN_W + SCREEN_GAP),
        y: yTop - row * (SCREEN_H + SCREEN_GAP),
        z: wallZ,
      });
    }
  }
  return out;
}

/** Is there anything to put on a screen for this agent? */
export function hasLiveScreen(row: ScreenRow): boolean {
  return LIVE_STATES.includes(row.state);
}

/**
 * Which agents the wall shows: the live ones, most urgent first, capped at the number of panels.
 *
 * Ties break by the order given, which is the roster order the yard already stands them in — so the wall does not
 * reshuffle between refreshes for agents that are equally urgent.
 */
export function pickScreenRows(rows: readonly ScreenRow[], cap: number = MAX_SCREENS): ScreenRow[] {
  if (cap <= 0) return [];
  return rows
    .map((row, i) => ({ row, i }))
    .filter((x) => hasLiveScreen(x.row))
    .sort((a, b) => (STATE_URGENCY[a.row.state] - STATE_URGENCY[b.row.state]) || (a.i - b.i))
    .slice(0, cap)
    .map((x) => x.row);
}

/**
 * The lines one panel draws, longest-lived first: who it is, what branch it is on, and what git last saw it do.
 *
 * The age goes on its own line rather than in a corner: a panel is read from across the room, and the corner trick
 * the name tags use needs the reader close enough to notice a corner.
 */
export function screenLinesOf(row: ScreenRow): string[] {
  const out = [row.name];
  if (row.branch) out.push(row.branch);
  out.push(row.line);
  if (row.age) out.push(`last commit ${row.age} ago`);
  return out;
}

/** What the wall says when nobody is working. Stated, never blank: a blank wall could be a broken wall. */
export const WALL_IDLE_WORDS = 'no agent is working right now';

/** A one-line summary for the wall's own header. */
export function wallHeadline(shown: number, live: number): string {
  if (live === 0) return WALL_IDLE_WORDS;
  if (live <= shown) return `${live} working`;
  return `${shown} of ${live} working — the most urgent fill the wall`;
}
