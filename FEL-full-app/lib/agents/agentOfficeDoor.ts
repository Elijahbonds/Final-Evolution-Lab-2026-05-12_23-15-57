/**
 * THE AGENT OFFICE DOOR: the doorway between the open world and the agent office
 * (docs/AGENT-OFFICE-OPEN-WORLD-LINK-SPEC.md §3).
 *
 * Owner, 2026-12-28: "Have it connected to our open world."
 *
 * Modelled on the city's service doors (cityServices.ts, cityServiceLinks.ts: a doorway, a walk-up ring, a card that
 * opens the real page, a way back) and the Coast's door (coast/door.ts: hrefs carrying ?from= and ?spot=).
 *
 * ITS OWN SWITCH, OFF BY DEFAULT. The open-world spec's switch (world.openWorld / WORLD_OPEN_WORLD_ENABLED) was never
 * built, so this link has its own, AGENT_OFFICE_DOOR_ENABLED (only the exact value '1' on the server turns it on).
 * With it off nothing is built. No existing switch is read or changed here.
 *
 * The office keeps its own owner gate (yardAccess.ts): the door only leads to the page, and the page still answers 404
 * to anyone who is not the owner.
 *
 * Pure: no Babylon, no DOM.
 */

import { yardGate, yardHeart, PATH_Z, HUB_MAX_X } from './yardLayout';

export const AGENT_OFFICE_DOOR_ENV = 'AGENT_OFFICE_DOOR_ENABLED';
/** Ships off. */
export const AGENT_OFFICE_DOOR = 0;

export const AGENT_OFFICE_ROUTE = '/owner/agent-yard';
/** Where the way back leads: the Venice hub prototype the yard is built into, on its dev route. */
/** Where the way back leads: the office page itself, which builds the hub the yard stands in, with the doorway on. */
export const OPEN_WORLD_ROUTE = '/owner/agent-yard';
export const AGENT_OFFICE_DOOR_SPOT = 'agent-office-door';

/** The server switch: only the exact value '1' turns the doorway on. Read on the server page only. */
export function agentOfficeDoorEnvOn(env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}): boolean {
  try {
    return env[AGENT_OFFICE_DOOR_ENV] === '1';
  } catch {
    return false;
  }
}

/** Is the doorway on? Only the boolean the server page passes down turns it on. The address cannot. */
export function agentOfficeDoorOn(opts: { enabled?: boolean } = {}): boolean {
  return opts?.enabled === true;
}

export interface OfficeDoorway {
  readonly id: string;
  readonly name: string;
  /** The doorway's base, hub metres. */
  readonly at: readonly [number, number];
  /** The walk-up ring's centre, on the town side of the doorway. */
  readonly ring: readonly [number, number];
  /** Where the way back lands, outside the ring. */
  readonly back: readonly [number, number];
  readonly ringR: number;
}

/** The doorway stands at the yard's gate, where the path leaves the hub, facing west toward the town. */
export function officeDoorway(): OfficeDoorway {
  const g = yardGate();
  return {
    id: AGENT_OFFICE_DOOR_SPOT,
    name: 'Agent Office',
    at: [g.pos.x, PATH_Z],
    ring: [g.pos.x - 3, PATH_Z],
    back: [g.pos.x - 8, PATH_Z],
    ringR: 2.5,
  };
}

/** True when a walker at (x, z) stands in the doorway's walk-up ring. */
export function inDoorRing(x: number, z: number, d: OfficeDoorway = officeDoorway()): boolean {
  return Math.hypot(x - d.ring[0], z - d.ring[1]) <= d.ringR;
}

/** Limits on the incoming link values. The only doorway spot is the agent office door. */
export const OFFICE_FROM_MAX = 16;
export const OFFICE_SPOT_MAX = 32;

export function isAllowedOfficeSpot(spot: unknown): spot is string {
  return typeof spot === 'string' && spot.length > 0 && spot.length <= OFFICE_SPOT_MAX && spot === AGENT_OFFICE_DOOR_SPOT;
}

/**
 * The doorway link values in an address, or null when any of them is too long or not one this doorway writes.
 * An address with no spot (an older link) is read as the agent office door.
 */
export function officeLinkQuery(search: string): { readonly from: 'world' | 'agent-office'; readonly spot: string } | null {
  try {
    const q = new URLSearchParams(search);
    const froms = q.getAll('from'), spots = q.getAll('spot');
    if (froms.length !== 1 || spots.length > 1) return null;
    const from = froms[0];
    if (from.length > OFFICE_FROM_MAX || (from !== 'world' && from !== 'agent-office')) return null;
    const spot = spots.length ? spots[0] : AGENT_OFFICE_DOOR_SPOT;
    if (spot.length > OFFICE_SPOT_MAX || !isAllowedOfficeSpot(spot)) return null;
    return { from, spot };
  } catch {
    return null;
  }
}

/** The page the doorway opens: the office, told where the walker came from so the way back can land them there. */
export function officeEntryHref(spot: string = AGENT_OFFICE_DOOR_SPOT): string {
  const s = isAllowedOfficeSpot(spot) ? spot : AGENT_OFFICE_DOOR_SPOT;
  return `${AGENT_OFFICE_ROUTE}?${new URLSearchParams({ from: 'world', spot: s }).toString()}`;
}

/** The way back out of the office, landing beside the doorway. The server switch alone decides whether a doorway is there. */
export function officeExitHref(spot: string = AGENT_OFFICE_DOOR_SPOT): string {
  const s = isAllowedOfficeSpot(spot) ? spot : AGENT_OFFICE_DOOR_SPOT;
  return `${OPEN_WORLD_ROUTE}?${new URLSearchParams({ from: 'agent-office', spot: s }).toString()}`;
}

/** True when the office was opened through the doorway. */
export function cameFromWorld(search: string): boolean {
  return officeLinkQuery(search)?.from === 'world';
}

export type XZ = readonly [number, number];

/**
 * An agent's route from its station out through the doorway: the station, the aisle south to the path, along the path
 * to the gate, and out to the town side of the doorway. The way back is the same points reversed.
 */
export function officeRouteFor(station: XZ, d: OfficeDoorway = officeDoorway()): XZ[] {
  const pts: XZ[] = [station, [station[0], PATH_Z], [HUB_MAX_X, PATH_Z], d.at, d.back];
  // drop repeated points so a station already on the path does not make a zero-length step
  return pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
}

export function officeReturnRouteFor(station: XZ, d: OfficeDoorway = officeDoorway()): XZ[] {
  return officeRouteFor(station, d).slice().reverse();
}

/** The length of a route in metres. */
export function routeLength(pts: readonly XZ[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return n;
}

/** Where the ranks are, for a camera or a walker heading in. */
export function officeHeart(): { x: number; z: number } {
  return yardHeart();
}
