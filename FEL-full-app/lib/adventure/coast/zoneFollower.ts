/**
 * THE PARTNER BESIDE YOU ON THE COAST YOU FLEW TO (lane/world-on, world.seams). The Coast's own page builds its host with the partner in it; the
 * city's host has none, and it is the one that plays when you come by air or by boat. So the partner joins that host when you arrive and leaves it
 * when you go: the same brain (partner/brain.ts, command "follow"), the same catch-up (PartnerKeeper), the same water's edge. Pure: no Babylon.
 *
 * It keeps out of the way while the partner you whistled for is with you (it is the same creature), while you ride, and once you have flown out of
 * its reach; when you are down again it comes running from a few metres behind. Nothing is written to a save.
 */
import type { AdventureActor, PartnerDef, Vec3 } from '@/lib/babylon/adventure/contracts';
import { neutralInput } from '@/lib/babylon/adventure/contracts';
import type { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { copyMoveInput, PartnerBrain } from '@/lib/babylon/adventure/partner/brain';
import { partnerGear } from '@/lib/babylon/adventure/partner/defs';
import { actorStatsFrom, deriveActorStats } from '@/lib/babylon/adventure/stats/derive';
import { surfaceY, walkable } from './zoneLayout';
import { besidePlayer, PartnerKeeper, ZONE_PARTNER_ID } from './zonePartner';
import { buildingTopAt } from './zoneTown';
import { WaterEdge } from './zoneWorld';

/** assumption: how far behind you it comes from (m): out of the picture, which looks past your shoulder from about 5 m. [TUNE] */
export const FOLLOWER_FROM_M = 8;
/** In the air it runs below you up to this far (m, along the ground or up), then it is let go until you are down. [TUNE] */
export const FOLLOWER_REACH_M = 24;

export interface FollowerFrame { dt: number; edgeOn: boolean; turnedBack: boolean; catchupM: number; stuckSec: number; /** the partner you whistled for is with you */ wing: boolean }

export class ZoneFollower {
  readonly actor: AdventureActor;
  private readonly brain = new PartnerBrain(0xa3);
  private readonly inp = neutralInput();
  private keeper = new PartnerKeeper();
  private edge: WaterEdge;
  private here = false;

  constructor(private readonly host: AdventureHost, def: PartnerDef) {
    const at = { pos: { x: 0, y: 0, z: 0 }, yaw: 0 };
    this.actor = host.makeBody(ZONE_PARTNER_ID, 'partner', 0, at, actorStatsFrom(deriveActorStats({
      level: host.save.player.level, band: null, attrs: def.attrs, element: def.element, gear: partnerGear(def),
    })));
    this.actor.radius = 0.5;   // as the host's own partner
    this.edge = new WaterEdge(at.pos);
  }

  /** It is in the world and to be drawn. */
  get on(): boolean { return this.here; }

  frame(f: FollowerFrame): boolean {
    const me = this.host.player, q = this.actor, rides = me.state === 'riding' || me.ridingId !== null;
    if (this.here) {
      const lost = !me.grounded && me.state !== 'ground' && Math.hypot(q.pos.x - me.pos.x, q.pos.y - me.pos.y, q.pos.z - me.pos.z) > FOLLOWER_REACH_M;
      if (f.wing || rides || lost) this.leave();
    } else if (!f.wing && !rides && me.grounded && walkable(me.pos.x, me.pos.z)) this.join();
    if (!this.here) return false;
    this.edge.hold(q, f.edgeOn);
    this.keeper.step(me, q, f.dt, { catchupM: f.catchupM, stuckSec: f.stuckSec, playerTurnedBack: f.turnedBack, reset: (id) => this.host.movement.reset(id) });
    return true;
  }

  private join(): void {
    const h = this.host, me = h.player, q = this.actor;
    if (h.world.actors.has(q.id)) return;   // a host with its own partner keeps it
    behind(me.pos, me.facingYaw, q.pos);
    q.vel.x = 0; q.vel.y = 0; q.vel.z = 0; q.facingYaw = me.facingYaw;
    q.state = 'ground'; q.stateSec = 0; q.grounded = true; q.wantsFlight = false; q.rail = null; q.impulse = null; q.lock = null; q.stunSec = 0;
    this.keeper = new PartnerKeeper(); this.edge = new WaterEdge(q.pos);
    h.addActor(q);
    h.inputs.set(q.id, this.inp);
    h.setInputSource(q.id, (out) => copyMoveInput(this.brain.think({ self: q, player: h.player, world: h.world, command: 'follow', playerDowned: false }, h.clock.stepSec), out));
    this.here = true;
  }

  /** Out of the world: you fly home, or it is let go. */
  leave(): void {
    if (!this.here) return;
    this.here = false;
    this.host.setInputSource(this.actor.id, null);
    this.host.despawn(this.actor.id);
  }
}

/** A few metres behind you where a person can stand and nothing is built; else beside you. */
function behind(p: Vec3, yaw: number, out: Vec3): void {
  for (const m of [FOLLOWER_FROM_M, FOLLOWER_FROM_M * 0.6]) {
    const x = p.x - Math.sin(yaw) * m, z = p.z - Math.cos(yaw) * m;
    if (walkable(x, z) && buildingTopAt(x, z) === null && Math.abs(surfaceY(x, z) - p.y) < 1.5) { out.x = x; out.z = z; out.y = surfaceY(x, z); return; }
  }
  besidePlayer(p, yaw, out);
}
