/**
 * HUB CHANGE QUEUE SWITCH (docs/HUB-CHANGE-QUEUE.md).
 *
 * Its own server-only switch, HUB_CHANGE_QUEUE_ENABLED, default '0'. Only the exact value '1' turns the page on,
 * the same rule Mini Control uses (HUB_MINI_CONTROL_ENABLED). Unset, empty, '0', 'true', 'on', ' 1' or anything
 * else is off, and any error while reading the environment is off too: it fails closed.
 *
 * Ships OFF. No existing switch is read or changed here. The value is read on the server only and is never exposed
 * through a NEXT_PUBLIC_ variable, so the address and the browser cannot turn the page on.
 */

export const HUB_CHANGE_QUEUE_ENV = 'HUB_CHANGE_QUEUE_ENABLED';

/** Ships off. */
export const HUB_CHANGE_QUEUE_DEFAULT = '0';

type Env = Record<string, string | undefined>;

/** True only when the server environment holds exactly '1'. */
export function changeQueueEnabled(env: Env = typeof process !== 'undefined' ? process.env : {}): boolean {
  try {
    return env[HUB_CHANGE_QUEUE_ENV] === '1';
  } catch {
    return false;
  }
}
