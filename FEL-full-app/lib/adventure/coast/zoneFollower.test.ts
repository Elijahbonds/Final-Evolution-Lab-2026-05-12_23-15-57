// lane/world-on: the partner that joins the city's host when you arrive on the Coast, on the real host and the real Coast ground. No Babylon.
import { describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { FOLLOWER_FROM_M, ZoneFollower } from './zoneFollower';
import { walkable } from './zoneLayout';
import { COAST_PARTNER_CATCHUP_M, COAST_PARTNER_STUCK_SEC, ZONE_PARTNER_ID, zonePartner } from './zonePartner';
import { buildCoastWorld } from './zoneWorld';

function arrive() {
  const world = buildCoastWorld(), host = new AdventureHost({ world: world.source, save: emptyAdventureSave(0), playerSpawn: world.spawn, band: null });
  const f = new ZoneFollower(host, zonePartner(emptyAdventureSave(0)).partner!);
  let stick = 0, to: [number, number] = [0, 0], wing = false;
  host.setInputSource(host.playerId, (out) => { const p = host.player.pos; out.camYaw = Math.atan2(to[0] - p.x, to[1] - p.z); out.move.x = 0; out.move.y = stick; });
  const gap = () => Math.hypot(f.actor.pos.x - host.player.pos.x, f.actor.pos.z - host.player.pos.z);
  const run = (sec: number) => { let far = 0, deep = 0; for (let i = 0; i < sec * 30; i++) { host.frame(1 / 30); f.frame({ dt: 1 / 30, edgeOn: true, turnedBack: false, catchupM: COAST_PARTNER_CATCHUP_M, stuckSec: COAST_PARTNER_STUCK_SEC, wing }); if (f.on) { far = Math.max(far, gap()); if (!walkable(f.actor.pos.x, f.actor.pos.z)) deep++; } } return { far, deep }; };
  return { host, f, gap, run, go(x: number, z: number, k = 1) { to = [x, z]; stick = k; }, stop() { stick = 0; }, whistle(v: boolean) { wing = v; } };
}

describe('the partner on the Coast you flew to', () => {
  it('is nowhere before you are there, comes from behind you, and stands by you', () => {
    const w = arrive();
    expect(w.host.world.actors.has(ZONE_PARTNER_ID)).toBe(false);
    w.run(1 / 30); expect(w.f.on).toBe(true); expect(w.gap()).toBeGreaterThan(1); expect(w.gap()).toBeLessThan(FOLLOWER_FROM_M + 1);
    w.run(4); expect(w.gap()).toBeLessThan(4);
  });
  it('keeps up on a run over the beach, never in deep water', () => {
    const w = arrive(), p = w.host.player.pos, x0 = p.x, z0 = p.z; w.run(3);
    w.go(x0 + 60, z0); const r = w.run(9);
    expect(Math.hypot(p.x - x0, p.z - z0)).toBeGreaterThan(15); expect(r.far).toBeLessThan(COAST_PARTNER_CATCHUP_M + 1); expect(r.deep).toBe(0);
  });
  it('is let go while the one you whistled for is here, and in the plane; it comes back after', () => {
    const w = arrive(); w.run(1);
    w.whistle(true); w.run(0.1); expect(w.f.on).toBe(false); expect(w.host.world.actors.has(ZONE_PARTNER_ID)).toBe(false);
    w.whistle(false); w.run(0.1); expect(w.f.on).toBe(true);
    w.host.player.state = 'riding'; w.f.frame({ dt: 1 / 30, edgeOn: true, turnedBack: false, catchupM: 24, stuckSec: 1, wing: false }); expect(w.f.on).toBe(false);
  });
  it('leaves nothing behind when you fly home, ten times over', () => {
    const w = arrive();
    for (let i = 0; i < 10; i++) { w.run(0.2); expect(w.f.on).toBe(true); w.f.leave(); w.f.leave(); expect(w.host.world.actors.size).toBe(1); expect(w.host.inputs.has(ZONE_PARTNER_ID)).toBe(false); }
    w.run(0); w.host.frame(0.1); expect(w.host.errors).toEqual([]);
  });
});
