/**
 * PROBLEMS & IMPROVEMENTS BOARD SWITCH (docs/HUB-PROBLEM-BOARD.md).
 *
 * Its own server-only switch, HUB_PROBLEM_BOARD_ENABLED. Only the exact value '1' turns the board on, the same rule
 * the agent office doorway uses (AGENT_OFFICE_DOOR_ENABLED). Unset, empty, 'true', 'on', ' 1' or anything else is
 * off, and any error while reading the environment is off too: the board fails closed.
 *
 * Ships OFF. No existing switch is read or changed here. The value is read on the server only and is never exposed
 * through a NEXT_PUBLIC_ variable, so the address and the browser cannot turn the board on.
 */

export const HUB_PROBLEM_BOARD_ENV = 'HUB_PROBLEM_BOARD_ENABLED';

/** Ships off. */
export const HUB_PROBLEM_BOARD_DEFAULT = 0;

/** True only when the server environment holds exactly '1'. */
export function problemBoardEnabled(env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}): boolean {
  try {
    return env[HUB_PROBLEM_BOARD_ENV] === '1';
  } catch {
    return false;
  }
}
