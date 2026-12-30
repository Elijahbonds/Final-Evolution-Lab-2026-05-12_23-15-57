/**
 * RIDING IN THE ZONE, open-world pass phase 2 (lane/open-world-2, 2026-12-08; docs/COAST-ISLANDS-PLAN.md phase E: "Riding the
 * partner over the shallows and the sea between the islands"). The Adventure already has riding (lib/babylon/adventure/
 * movement/riding.ts: the fuse button beside a rideable partner mounts, on the mount it dismounts; the mount's body moves on
 * YOUR stick) and a flying mount's flight. The zone had it switched off (CoastZoneMode zoneMoveOnly cleared the press). This
 * file adds only the zone's own rules on top, and changes no movement number:
 *
 *   WHO CARRIES   `coast.rideRule` 0 = nobody (today). 1 = the Adventure's own rule: a creature carries you from its rideable
 *                 stage, and flies with you from its flyable stage. 2 = on the Coast ANY creature partner carries you (a
 *                 stage-0 creature and the loaned default too); it still flies only from its flyable stage.
 *   THE SEA       a ridden mount SWIMS: while you ride, water is a floor SWIM_DRAFT below the surface instead of a wall
 *                 (zoneWorld coastGroundY `swim`), so you ride straight across between the islands. On foot the sea is the
 *                 wall it was. The decks stay solid (a swimmer goes round the dock, not under it).
 *   GETTING OFF   only where a person can stand: over deep water the dismount press is dropped (you would be put back on the
 *                 shore you left, a long way off). The water's edge is not run on a ridden pair.
 *
 * Ships OFF (0): nobody has seen the rider on the mount in this zone yet, and the owner's eye is the judge of that.
 * Pure: plain actors, no Babylon.
 */

import type { AdventureActor, MoveInput, PartnerDef } from '@/lib/babylon/adventure/contracts';
import type { MountSpec } from '@/lib/babylon/adventure/movement/body';
import { mountReason, mountSpecFromPartner } from '@/lib/babylon/adventure/movement/riding';
import { DEFAULT_MOVEMENT } from '@/lib/babylon/adventure/movement/params';
import { inZoneAt, walkable } from './zoneLayout';

/** coast.rideRule: 0 = no riding (the zone before this pass); 1 = the Adventure's rule (the creature's stage decides);
 *  2 = any creature partner carries you on the Coast. */
export const COAST_RIDE_RULE = 0;

/** The partner as a mount under the zone's rule (rule 1 is exactly the Adventure's own spec). */
export function coastMountSpec(def: PartnerDef, rule: number): MountSpec {
  const base = mountSpecFromPartner(def);
  return rule >= 2 && def.kind === 'creature' ? { ...base, canRide: true } : base;
}

/** What the page offers: nothing, "Ride" (beside a partner that can carry you), "Get off", or riding over water too deep to
 *  stand in (no getting off here). */
export type RideUi = 'can' | 'riding' | 'sea' | null;

/** The presses the zone lets through for riding, read BEFORE zoneMoveOnly clears them. */
export interface RidePresses { fuse: boolean; ascendHeld: boolean; descendHeld: boolean }

/** One zone visit's riding rules: the input filter, the swim flag the world reads, what the page offers. */
export class ZoneRide {
  /** Is the player on the mount this frame (set after each host frame)? The world's ground reads it: a ridden mount swims. */
  swimming = false;
  constructor(readonly rule: number) {}

  get on(): boolean { return this.rule >= 1; }

  /** The host's mount spec for the partner, or undefined to leave the host's own (rule 0). */
  specOf(): ((def: PartnerDef) => MountSpec) | undefined {
    return this.on ? (def) => coastMountSpec(def, this.rule) : undefined;
  }

  /**
   * Put back the riding presses after zoneMoveOnly cleared them: the mount / dismount press (never a dismount over water you
   * cannot stand in), and up / down while you ride (a mount that cannot fly ignores them).
   */
  input(out: MoveInput, raw: RidePresses, me: Pick<AdventureActor, 'ridingId' | 'pos'>): MoveInput {
    if (!this.on) return out;
    const riding = !!me.ridingId;
    out.fuse = raw.fuse && (!riding || walkable(me.pos.x, me.pos.z));
    if (riding) { out.ascendHeld = raw.ascendHeld; out.descendHeld = raw.descendHeld; }
    return out;
  }

  /** After the host's frame: remember whether the player rides (the next frame's ground). Returns it. */
  after(me: Pick<AdventureActor, 'ridingId'>): boolean {
    this.swimming = this.on && !!me.ridingId;
    return this.swimming;
  }

  /**
   * THE ZONE'S AIR HAS SIDES (quality wave 16). A mount that flies (rule 1 or 2, from its flyable stage) is not stopped by the
   * sea's wall or the zone's edge on the ground: measured, a flight north from Gull Key crossed into the corner of the map that is
   * not zone, came down on the 2 m "wall" the world answers there, and walked about on it with nothing drawn and no way to get
   * off. So a ridden pair is kept inside the zone: the frame it is found outside, it is put back where it last was inside, at the
   * height it has, with its sideways speed stopped (it can still climb, sink and turn). Called after each host frame while
   * riding. Returns true when it turned the pair back.
   */
  private lastIn: { x: number; z: number } | null = null;
  turnedBack = 0;
  /** The zone's ground (the world's own groundY, the swim floor included). A pair that came DOWN outside (the sim lands it on the
   *  wall the world answers there, 2 m up) is put back on the ground where it is returned to, not left standing in the air. */
  groundAt: ((x: number, z: number) => number | null) | null = null;
  fence(me: Pick<AdventureActor, 'pos' | 'vel'>, mount: Pick<AdventureActor, 'pos' | 'vel'> & { state?: string }): boolean {
    if (!this.on) return false;
    const p = mount.pos;
    if (inZoneAt(p.x, p.z)) { (this.lastIn ??= { x: 0, z: 0 }).x = p.x; this.lastIn.z = p.z; return false; }
    if (!this.lastIn) return false;   // never seen inside (it cannot be mounted outside: the ground there is a wall)
    const dx = this.lastIn.x - p.x, dz = this.lastIn.z - p.z;
    for (const a of [mount, me]) { a.pos.x += dx; a.pos.z += dz; a.vel.x = 0; a.vel.z = 0; }
    if (mount.state !== 'flight' && this.groundAt) {
      const g = this.groundAt(mount.pos.x, mount.pos.z);
      if (g !== null && mount.pos.y > g) { const dy = g - mount.pos.y; mount.pos.y += dy; me.pos.y += dy; mount.vel.y = 0; me.vel.y = 0; }
    }
    this.turnedBack++;
    return true;
  }

  /** What the page should offer now. */
  ui(me: AdventureActor, partner: AdventureActor | null, def: PartnerDef | null): RideUi {
    if (!this.on || !partner || !def) return null;
    if (me.ridingId === partner.id) return walkable(me.pos.x, me.pos.z) ? 'riding' : 'sea';
    if (me.state !== 'ground' && me.state !== 'air') return null;
    return mountReason(me, partner, coastMountSpec(def, this.rule), DEFAULT_MOVEMENT.ride.mountReach, null) === 'ok' ? 'can' : null;
  }
}
