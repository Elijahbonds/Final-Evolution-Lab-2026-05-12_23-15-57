/**
 * PARKOUR ROUTES IN THE CITY, AS DATA (quality pass 12), and a scripted player that runs one with the stick, JUMP and DASH only.
 *
 * A route is a start and a list of legs; each leg names where it ends, how high the ground is there, and what the player does to
 * get there. The pilot presses what a player would: the stick at the leg's end, JUMP at a face or an edge, DASH held to charge.
 * It reads the ground ahead the way a player reads the screen; it never moves the body itself. traverseRoutes.test.ts runs every
 * route through the real movement sim with the kit on, and the dev probe seam (window.__TRAVERSE__.run) runs one in the game.
 *
 * The routes stand on what the city already has (cityBlocks): the container yard's boxes (2.6 m and 5.2 m stacks, 4 m apart),
 * a yard shed (5 m) and the Map Stone on the square (1 m). Every coordinate is read from the built city, not drawn by eye:
 * `assumption:` these are the first lines found that the kit's default numbers can run, not lines anyone has played.
 */

export type RouteHow =
  | 'run'     // the stick only
  | 'climb'   // JUMP at the face ahead (a standing climb, or a jump and a catch)
  | 'leap'    // JUMP at the edge ahead (a gap; a higher far side is caught and climbed)
  | 'super'   // stand, hold DASH to a full charge, JUMP, steer in
  | 'vault'   // JUMP at the low obstacle ahead, at a run
  | 'drop';   // run off the edge

export interface RouteLeg { to: readonly [x: number, z: number]; y: number; how: RouteHow }
export type RouteNeed = 'climb' | 'vault' | 'superJump';
export interface ParkourRoute {
  id: string;
  name: string;
  /** The city district it stands in (cityLayout). */
  district: string;
  start: readonly [x: number, z: number];
  legs: readonly RouteLeg[];
  /** The switches it cannot be run without. */
  needs: readonly RouteNeed[];
}

export const CITY_ROUTES: readonly ParkourRoute[] = [
  {
    id: 'yard.containers', name: 'Container Line', district: 'harbor', start: [33, 476], needs: ['climb'],
    legs: [
      { to: [41, 476], y: 2.6, how: 'climb' },    // up the west end of the first box (a jump and a catch: 2.6 m)
      { to: [59, 476], y: 2.6, how: 'leap' },     // the 4 m gap to the second
      { to: [77, 476], y: 2.6, how: 'leap' },     // and the third
      { to: [87.5, 476], y: 2.6, how: 'run' },
      { to: [93, 476], y: 0, how: 'drop' },
    ],
  },
  {
    id: 'yard.stack', name: 'The Stack', district: 'harbor', start: [225, 460], needs: ['climb'],
    legs: [
      { to: [233, 460], y: 2.6, how: 'climb' },
      { to: [251, 460], y: 2.6, how: 'leap' },
      { to: [269, 460], y: 5.2, how: 'leap' },    // the gap, then the double stack's face: caught and climbed
      { to: [279.5, 460], y: 5.2, how: 'run' },
      { to: [285, 460], y: 0, how: 'drop' },      // 5.2 m down
    ],
  },
  {
    id: 'yard.shed', name: 'Shed Roof', district: 'yard', start: [548, 435], needs: ['superJump', 'climb'],
    legs: [
      { to: [554.2, 435], y: 0, how: 'run' },     // to the foot of the shed's west wall
      { to: [557, 435], y: 5, how: 'super' },     // a full charge, then the edge is caught
      { to: [595.5, 435], y: 5, how: 'run' },     // the length of the roof
      { to: [601, 435], y: 0, how: 'drop' },
    ],
  },
  {
    id: 'square.stone', name: 'Map Stone Vault', district: 'crossroads', start: [608, 30], needs: ['vault'],
    legs: [
      { to: [608, 37.5], y: 0, how: 'run' },
      { to: [608, 42.5], y: 0, how: 'vault' },    // over the stone, north to south
      { to: [608, 47], y: 0, how: 'run' },
    ],
  },
];

export const routeById = (id: string): ParkourRoute | null => CITY_ROUTES.find((r) => r.id === id) ?? null;

// ── the scripted player ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** What the pilot reads each step. */
export interface PilotSees {
  pos: { x: number; y: number; z: number };
  grounded: boolean;
  /** The kit's charge so far and a full one (s). */
  charge: number; chargeFull: number;
  groundY(x: number, z: number): number | null;
}
/** What it presses: the stick in world space (+x east, +z south: the input's camYaw is 0), JUMP this step, JUMP held (through the
 *  air: a full jump, never the short hop), DASH held. */
export interface PilotOut { moveX: number; moveZ: number; jump: boolean; jumpHeld: boolean; dashHeld: boolean }

/** A leg is reached within this of its end (m), standing within this of its height (m). */
export const PILOT_ARRIVE_M = 0.9;
export const PILOT_LEVEL_M = 0.3;
/** How far ahead the pilot reads a face, and an edge (m). */
const SEE_FACE_M = 0.6, SEE_EDGE_M = 0.7;
/** A face is ground more than this above the feet; an edge is ground more than this below (the sim's step up and down). */
const FACE_M = 0.45, EDGE_M = 0.6;

export class RoutePilot {
  /** The leg being run (legs.length: finished). */
  leg = 0;
  /** Seconds on this leg, and on the whole route. */
  legSec = 0;
  sec = 0;
  private jumpWas = false;
  constructor(readonly route: ParkourRoute) {}
  get done(): boolean { return this.leg >= this.route.legs.length; }

  step(dt: number, me: PilotSees, out: PilotOut): PilotOut {
    out.moveX = 0; out.moveZ = 0; out.jump = false; out.jumpHeld = false; out.dashHeld = false;
    if (this.done) return out;
    this.sec += dt; this.legSec += dt;
    let L = this.route.legs[this.leg];
    const there = (): boolean => me.grounded && Math.hypot(L.to[0] - me.pos.x, L.to[1] - me.pos.z) <= PILOT_ARRIVE_M && Math.abs(me.pos.y - L.y) <= PILOT_LEVEL_M;
    while (there()) {
      this.leg++; this.legSec = 0;
      if (this.done) return out;
      L = this.route.legs[this.leg];
    }
    const dx = L.to[0] - me.pos.x, dz = L.to[1] - me.pos.z, d = Math.hypot(dx, dz) || 1;
    const ux = dx / d, uz = dz / d;
    let press = false;
    if (L.how === 'super' && me.grounded && Math.abs(me.pos.y - L.y) > PILOT_LEVEL_M) {
      // stand and charge; at a full charge, jump with the stick in
      if (me.charge < me.chargeFull - 1e-6) { out.dashHeld = true; this.jumpWas = false; return out; }
      out.dashHeld = true; press = true;
    } else {
      out.moveX = ux; out.moveZ = uz;
      if (me.grounded && (L.how === 'climb' || L.how === 'vault' || L.how === 'leap' || L.how === 'super')) {
        const here = me.pos.y;
        const face = me.groundY(me.pos.x + ux * SEE_FACE_M, me.pos.z + uz * SEE_FACE_M);
        const edge = me.groundY(me.pos.x + ux * SEE_EDGE_M, me.pos.z + uz * SEE_EDGE_M);
        if (L.how !== 'leap' && face !== null && face - here > FACE_M) press = true;
        if (L.how === 'leap' && (edge === null || here - edge > EDGE_M || (face !== null && face - here > FACE_M))) press = true;
      }
    }
    // a press is an edge: never two steps running
    out.jump = press && !this.jumpWas;
    out.jumpHeld = press || !me.grounded;
    this.jumpWas = press;
    return out;
  }
}
