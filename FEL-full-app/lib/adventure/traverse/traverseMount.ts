/**
 * THE TRAVERSAL KIT, MOUNTED ON THE OPEN WORLD'S HOST (quality pass 12): what the hub and the city call.
 *
 *   mountTraverse(host, world)   reads the four switches. All 0 (the shipped state): returns null and touches NOTHING — the host's
 *                                movement system keeps no kit, so the player moves exactly as before. Any on: builds the kit
 *                                (traverseHook) over the world (traverseWorld) with the knobs' numbers, read once, and hands it to
 *                                the host's movement system.
 *   traverseOf(host)             the mount, for the mode's per-frame calls (null with the switches off).
 *   .bindView(rider)             the player's body, so the kit can pose it (traverseLook) and float it on the board.
 *   .frame(dt)                   once per drawn frame, after the movement view's own sync.
 *   .input(out)                  the probe seam's scripted route run (dev and agent runs only); otherwise a no-op.
 *
 * No Babylon import: the body is handed in structurally (the city ride view's own pattern, cityRideView Rider).
 */

import type { MoveInput } from '@/lib/babylon/adventure/contracts';
import type { GroundPiece } from '@/lib/babylon/adventure/world/pieces';
import type { TraverseHook } from '@/lib/babylon/adventure/movement';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
import { createTraverseKit, type TraverseKit } from './traverseHook';
import { traverseClip, traverseClipFor } from './traverseLook';
import { CITY_ROUTES, RoutePilot, routeById, type PilotOut } from './traverseRoutes';
import { traverseAnyOn, traverseSwitches, traverseTune } from './traverseTune';
import { traverseWorldOf } from './traverseWorld';
// quality wave 10 (ledger pass 12): the wall-run, traverse.wallRun (0)
import { wallRunOn, wallRunTune } from './traverseWallRun';
// quality wave 13: the wall-run's pose (the free-runner's sprint while the feet are on the wall)
import { wallRunClipFor } from './traverseWallLook';
// quality wave 14: the grapple, traverse.grapple (0)
import { grappleClipFor, grappleOn, grappleTune } from './traverseGrapple';

/** The host, as much of it as the kit needs (lib/babylon/adventure/host AdventureHost). */
export interface TraverseHost {
  movement: {
    params: { ground: { stepUp: number }; air: { gravity: number; jumpSpeed: number } };
    setTraverse(hook: TraverseHook | null): void;
  };
  player: { pos: { x: number; y: number; z: number }; grounded: boolean };
}

/** The hub's or the city's world (HubWorld / CityWorld, with the rooms' hook when the city has rooms). */
export interface TraverseMountWorld {
  source: { groundY(x: number, z: number): number | null; bounds?: { minX: number; maxX: number; minZ: number; maxZ: number } | null };
  pieces: readonly GroundPiece[];
  index?: { at(x: number, z: number): readonly GroundPiece[] };
  rooms?: { readonly active: boolean };
}

/** The player's body as the kit may pose it. */
export interface TraverseRider {
  animator: { play(name: string, o?: { loop?: boolean; fadeSec?: number }): unknown; readonly currentGroup: unknown };
  /** The body's root: placed from the actor every frame BEFORE the kit's frame, so a float added here lasts one frame. */
  body: { position: { y: number }; getChildMeshes?(direct?: boolean): Array<{ name: string; setEnabled(on: boolean): void }> };
  /** The movement view's own clip (handed back when the kit lets go). */
  clip: () => string | null;
}

export interface TraverseMount {
  readonly kit: TraverseKit;
  input(out: MoveInput): void;
  bindView(rider: TraverseRider): void;
  frame(dt: number): void;
  /** Run a route by its id with the scripted player (the probe seam). False: no such route. */
  run(routeId: string): boolean;
  stats(): { move: string; charge: number; hover: boolean; lift: number; climbs: number; vaults: number; superJumps: number; airStops: number; route: string | null; leg: number };
  dispose(): void;
}

const mounts = new WeakMap<object, TraverseMount>();
export const traverseOf = (host: object): TraverseMount | null => mounts.get(host) ?? null;

/** The city board's mesh under the rider (cityRideView names it): shown through a glide the board's own view has let go of. */
const BOARD_MESH = 'city_ride_board';

export function mountTraverse(host: TraverseHost, world: TraverseMountWorld): TraverseMount | null {
  const wallRun = wallRunOn(), grapple = grappleOn();
  if (!traverseAnyOn(traverseSwitches()) && !wallRun && !grapple) return null;
  const p = host.movement.params;
  const tune = traverseTune({ stepUp: p.ground.stepUp, gravity: p.air.gravity, jumpSpeed: p.air.jumpSpeed });
  const boardRidden = (): boolean => rideUi.getSnapshot().ride === 'board';
  const kit = createTraverseKit({ world: traverseWorldOf(world), tune, hoverAsk: boardRidden, enabled: () => !world.rooms?.active, wallRun: wallRun ? wallRunTune({ gravity: p.air.gravity, airStepM: tune.airStepM }) : null, grapple: grapple ? grappleTune({ stepUp: p.ground.stepUp }) : null });
  host.movement.setTraverse(kit);

  let rider: TraverseRider | null = null;
  const want = traverseClip();
  let played: unknown = null, playedName = '', posing = false, boardForced = false;
  let pilot: RoutePilot | null = null;
  const pout: PilotOut = { moveX: 0, moveZ: 0, jump: false, jumpHeld: false, dashHeld: false };
  const sees = {
    get pos() { return host.player.pos; }, get grounded() { return host.player.grounded; },
    get charge() { return kit.state.charge; }, chargeFull: tune.superChargeSec,
    groundY: (x: number, z: number) => world.source.groundY(x, z),
  };
  const board = (): { setEnabled(on: boolean): void } | null => rider?.body.getChildMeshes?.(true).find((m) => m.name === BOARD_MESH) ?? null;

  const mount: TraverseMount = {
    kit,
    input(out) {
      if (!pilot) return;
      // a probe's scripted route: the stick in world space (camYaw 0), JUMP and DASH as the pilot presses them. 1/60: the host's step.
      pilot.step(1 / 60, sees, pout);
      out.camYaw = 0; out.move.x = pout.moveX; out.move.y = pout.moveZ;
      out.jump = pout.jump; out.jumpHeld = pout.jumpHeld; out.dash = false; out.dashHeld = pout.dashHeld;
      if (pilot.done) pilot = null;
    },
    bindView(r) { rider = r; },
    frame() {
      if (!rider) return;
      const s = kit.state;
      // the board's own view steps off at a ledge (the ground is not flat there): through the glide the kit keeps the stance
      const glide = s.hover && !boardRidden();
      const c = traverseClipFor(s, glide, want) ?? wallRunClipFor(kit.wallRun, want);
      // (the line above is pinned by wave 13's test; the grapple's pose joins after it: the three are never on at once)
      const pose = c ?? grappleClipFor(kit.grapple, want);
      if (pose) {
        if (!posing || pose.clip !== playedName || rider.animator.currentGroup !== played) {
          played = rider.animator.play(pose.clip, { loop: pose.loop, fadeSec: pose.fadeSec }) ?? null;
          playedName = pose.clip; posing = true;
        }
      } else if (posing) {
        rider.animator.play(rider.clip() ?? 'idle_stand', { loop: true, fadeSec: 0.15 });
        posing = false; played = null; playedName = '';
      }
      if (glide !== boardForced) { board()?.setEnabled(glide); boardForced = glide; }
      if (s.lift > 0) rider.body.position.y += s.lift;
    },
    run(routeId) {
      const r = routeById(routeId);
      pilot = r ? new RoutePilot(r) : null;
      return !!r;
    },
    stats: () => {
      const s = kit.state;
      return { move: s.move, charge: s.charge, hover: s.hover, lift: s.lift, climbs: s.climbs, vaults: s.vaults, superJumps: s.superJumps, airStops: kit.airStops, route: pilot?.route.id ?? null, leg: pilot?.leg ?? 0 };
    },
    dispose() {
      host.movement.setTraverse(null);
      if (boardForced) board()?.setEnabled(false);
      if (posing && rider) rider.animator.play(rider.clip() ?? 'idle_stand', { loop: true, fadeSec: 0.15 });
      rider = null; pilot = null;
      if (typeof window !== 'undefined' && (window as unknown as { __TRAVERSE__?: unknown }).__TRAVERSE__ === seam) delete (window as unknown as { __TRAVERSE__?: unknown }).__TRAVERSE__;
      mounts.delete(host);
    },
  };
  // PROBES ONLY (dev, or an agent run on a loopback host): the routes, a scripted run of one, what the kit is doing
  const seam = devOrAgentHooks() && typeof window !== 'undefined'
    ? { routes: () => CITY_ROUTES.map((r) => ({ id: r.id, name: r.name, start: r.start, needs: r.needs })), run: (id: string) => mount.run(id), stop: () => { pilot = null; }, state: () => mount.stats() }
    : null;
  if (seam) (window as unknown as { __TRAVERSE__?: unknown }).__TRAVERSE__ = seam;
  mounts.set(host, mount);
  return mount;
}

/** Take the kit off a host (the hub closing). Safe when none was mounted. */
export function unmountTraverse(host: object): void { mounts.get(host)?.dispose(); }
