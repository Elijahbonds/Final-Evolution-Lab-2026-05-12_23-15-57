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
 * built, so this link has its own: world.agentOfficeDoor, server twin AGENT_OFFICE_DOOR_ENABLED (only '1' is on).
 * With it off nothing is built. No existing switch is read or changed here.
 *
 * The office keeps its own owner gate (yardAccess.ts): the door only leads to the page, and the page still answers 404
 * to anyone who is not the owner.
 *
 * Pure: no Babylon, no DOM beyond reading the address when there is one.
 */

import { yardGate, yardHeart, PATH_Z, HUB_MAX_X } from './yardLayout';

export const AGENT_OFFICE_DOOR_KNOB = 'world.agentOfficeDoor';
export const AGENT_OFFICE_DOOR_ENV = 'AGENT_OFFICE_DOOR_ENABLED';
/** Ships off. */
export const AGENT_OFFICE_DOOR = 0;

export const AGENT_OFFICE_ROUTE = '/owner/agent-yard';
/** Where the way back leads: the Venice hub prototype the yard is built into, on its dev route. */
/** Where the way back leads: the office page itself, which builds the hub the yard stands in, with the doorway on. */
export const OPEN_WORLD_ROUTE = '/owner/agent-yard';
export const AGENT_OFFICE_DOOR_SPOT = 'agent-office-door';

/** The server twin: only '1' (or 'true') is on. */
export function agentOfficeDoorEnvOn(env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}): boolean {
  const v = (env[AGENT_OFFICE_DOOR_ENV] ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
}

/**
 * Is the doorway on? The address's ?world.agentOfficeDoor= wins, then the server twin, then the shipped default (off).
 * `knob` lets a caller hand in the feel panel's value.
 */
export function agentOfficeDoorOn(opts: { search?: string; env?: Record<string, string | undefined>; knob?: number } = {}): boolean {
  try {
    const s = opts.search ?? (typeof window !== 'undefined' ? window.location.search : '');
    const q = new URLSearchParams(s).get(AGENT_OFFICE_DOOR_KNOB);
    if (q !== null && q !== '' && Number.isFinite(Number(q))) return Number(q) >= 0.5;
  } catch { /* no address to read */ }
  if (agentOfficeDoorEnvOn(opts.env)) return true;
  return (opts.knob ?? AGENT_OFFICE_DOOR) >= 0.5;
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

/** The page the doorway opens: the office, told where the walker came from so the way back can land them there. */
export function officeEntryHref(spot: string = AGENT_OFFICE_DOOR_SPOT): string {
  return `${AGENT_OFFICE_ROUTE}?${new URLSearchParams({ from: 'world', spot }).toString()}`;
}

/** The way back out of the office, landing beside the doorway. */
export function officeExitHref(spot: string = AGENT_OFFICE_DOOR_SPOT): string {
  return `${OPEN_WORLD_ROUTE}?${new URLSearchParams({ from: 'agent-office', spot, 'world.agentOfficeDoor': '1' }).toString()}`;
}

/** True when the office was opened through the doorway. */
export function cameFromWorld(search: string): boolean {
  try { return new URLSearchParams(search).get('from') === 'world'; } catch { return false; }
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
