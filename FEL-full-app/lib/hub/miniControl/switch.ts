/**
 * MINI CONTROL SWITCH (docs/HUB-MINI-CONTROL.md).
 *
 * Its own server-only switch, HUB_MINI_CONTROL_ENABLED, default '0'. Only the exact value '1' turns the page on,
 * the same rule the Problems & Improvements board uses (HUB_PROBLEM_BOARD_ENABLED). Unset, empty, '0', 'true',
 * 'on', ' 1' or anything else is off, and any error while reading the environment is off too: it fails closed.
 *
 * Ships OFF. No existing switch is read or changed here. The value is read on the server only and is never exposed
 * through a NEXT_PUBLIC_ variable, so the address and the browser cannot turn the page on.
 */

export const HUB_MINI_CONTROL_ENV = 'HUB_MINI_CONTROL_ENABLED';

/** Ships off. */
export const HUB_MINI_CONTROL_DEFAULT = '0';

/** True only when the server environment holds exactly '1'. */
export function miniControlEnabled(env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}): boolean {
  try {
    return env[HUB_MINI_CONTROL_ENV] === '1';
  } catch {
    return false;
  }
}
