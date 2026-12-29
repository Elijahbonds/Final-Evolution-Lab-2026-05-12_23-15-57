/**
 * THE FULL NAMES ON THE NAME TAGS (docs/AGENT-OFFICE-OPEN-WORLD-LINK-SPEC.md §1).
 *
 * Owner, 2026-12-28: "Give them name tags." The tag shows each agent's full real name, for example "Lead Assistant"
 * rather than the roster's short "Lead". The roster (fleet.ts) keeps its ids and short names, which other code keys
 * on; this map only changes what the tag reads. An agent with no entry keeps its roster name, and a lane worker keeps
 * the name git gave it.
 *
 * Pure: no Babylon.
 */

export const AGENT_DISPLAY_NAMES: Readonly<Record<string, string>> = Object.freeze({
  lead: 'Lead Assistant',
  pm: 'Project Manager',
});

/** The name the tag shows for an agent: its full name where one is mapped, otherwise the roster name. */
export function displayNameOf(def: { readonly id: string; readonly name: string }): string {
  const full = Object.prototype.hasOwnProperty.call(AGENT_DISPLAY_NAMES, def.id) ? AGENT_DISPLAY_NAMES[def.id] : undefined;
  return full && full.trim().length > 0 ? full : def.name;
}

/**
 * How long ago the agent's newest commit landed, short enough for the tag's corner: "now", "12m", "3h", "2d".
 * Empty when git has not seen the agent, so the corner stays blank rather than guessing.
 */
export function ageLabel(lastCommitMs: number | undefined, now: number): string {
  if (typeof lastCommitMs !== 'number' || !Number.isFinite(lastCommitMs)) return '';
  const sec = Math.max(0, (now - lastCommitMs) / 1000);
  if (sec < 60) return 'now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 48) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
}
