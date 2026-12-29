/**
 * WHO MAY SEE THE AGENT YARD (docs/AGENT-YARD.md). Server-only: this reads the session.
 *
 * Owner, 2026-12-28: the yard should be reachable in a real build, not only in `next dev`. That is an exposure
 * change, so it is gated twice and fails closed on both:
 *
 *   1. AGENT_YARD_ENABLED must be on. Unset is off, so deploying this code changes nothing until the owner turns
 *      it on deliberately. (`next dev` skips this: a local dev server is the owner's own machine.)
 *   2. The caller must be an admin — `requireAdmin()`, the same role gate /coach/admin and /api/admin use. It is
 *      the strictest identity this app has.
 *
 * A refusal is a 404, never a 403. The yard shows branch names, commit subjects and lane state: a 403 would confirm
 * to anyone asking that there is something here to find, and there is no reason to tell them.
 */
import { requireAdmin } from '@/lib/admin/requireAdmin';

/** True only on a local `next dev` server, where the owner is the only person who can reach the port. */
export function isLocalDev(): boolean {
  return process.env.NODE_ENV === 'development';
}

/** The flag. Unset = off, so a deploy of this code shows the yard to nobody until the owner says so. */
export function isAgentYardEnabled(): boolean {
  const v = (process.env.AGENT_YARD_ENABLED ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}

/**
 * The gate itself. Returns true when this caller may see the yard, false otherwise — and the caller answers a 404
 * either way, so the two refusals are indistinguishable from outside.
 */
/**
 * ON only for an exact yes, the same spellings `isAgentYardEnabled` takes and the same ones lib/flags.ts takes.
 * Anything else — unset, "0", "false", "" — is OFF. (That function keeps its own copy rather than being rewritten
 * under the tests that already hold it; this is the shape they pin.)
 */
function envOn(raw: string | undefined): boolean {
  const v = (raw ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}

/**
 * THE NEW YARD INTERACTIONS — clicking a body to focus it, and re-ordering the readout. Default OFF.
 *
 * Owner, 2026-12-29: "Build new features switched OFF by default." So this is its own switch, separate from
 * AGENT_YARD_ENABLED, which decides whether the yard exists at all outside a dev server. With this unset the yard
 * behaves exactly as it did: the readout is in roster order, there is no sort control, and NO pointer handler is
 * installed on the scene at all — the feature is absent, not merely hidden.
 */
export function isYardInteractEnabled(): boolean {
  return envOn(process.env.AGENT_YARD_INTERACT_ENABLED);
}

/**
 * THE CHANGE LOG — what moved in the yard while you were watching it. Default OFF, and its own switch again, so
 * the owner can take the log without the click-to-focus or the other way round.
 *
 * With this unset the yard records nothing and shows no log; the panel keeps only the one-line "last change" it
 * always had. Nothing is written anywhere in either case: the log lives in the page and dies with it.
 */
export function isYardLogEnabled(): boolean {
  return envOn(process.env.AGENT_YARD_LOG_ENABLED);
}

/**
 * BRANCHES NO BODY IS SHOWING. Default OFF, its own switch again.
 *
 * `offline` is the one word in the yard that can be wrong: "nothing landed" and "something landed where I am not
 * looking" draw the identical empty desk. With this on, the survey also works out which recent branches no body
 * accounts for, so the two can be told apart. With it off the survey does not compute it and does not send it.
 */
export function isYardUnclaimedEnabled(): boolean {
  return envOn(process.env.AGENT_YARD_UNCLAIMED_ENABLED);
}

/**
 * HOW FRESH ANY OF THIS IS. Default OFF, its own switch.
 *
 * On, the survey also reports when the clone last fetched, so the panel can say an AGE instead of a wall-clock read
 * time and can tell apart a current read of an old clone — the case where every other signal in the yard is green
 * and all of the facts are about the past.
 */
export function isYardFreshnessEnabled(): boolean {
  return envOn(process.env.AGENT_YARD_FRESHNESS_ENABLED);
}

/**
 * REACHING A BODY WITHOUT A MOUSE. Default OFF, its own switch.
 *
 * On, `j`/`k` move a cursor through the readout in whatever order it is sorted, Enter walks the camera to the agent
 * under it, Escape returns to the whole yard, and each move is announced in a live region. Not the arrow keys: both
 * cameras in this scene already bind those (lib/babylon/agents/agentKeys.ts).
 */
export function isYardKeysEnabled(): boolean {
  return envOn(process.env.AGENT_YARD_KEYS_ENABLED);
}

export async function requireYardOwner(): Promise<boolean> {
  if (isLocalDev()) return true;
  if (!isAgentYardEnabled()) return false;
  return (await requireAdmin()) !== null;
}

/**
 * The office's big displays (lib/agents/officeScreens.ts). DEFAULT OFF.
 *
 * Exact '1', and the .env.example entry is '0' — the convention the owner named for this switch and the one the
 * office doorway already uses (AGENT_OFFICE_DOOR_ENABLED), rather than this file's own envOn(). Kept deliberately
 * different so an office switch reads like the other office switch and not like the yard's five.
 */
export function isOfficeScreensEnabled(): boolean {
  return process.env.AGENT_OFFICE_SCREENS_ENABLED === '1';
}
