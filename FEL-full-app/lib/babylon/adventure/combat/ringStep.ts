/**
 * QUALITY PASS 17 (advWin.ringOut): the ring, stepped. Called by the combat system once per fixed step, after the hits of
 * the step have landed, and only with the switch on and an arena that declared a ring (combat/rings.ts).
 *
 * WHO IS IN THE RING. A body joins the fight the first time it stands inside the ring, with `RING.spawnSafeSec` of
 * protection. A body that WALKS out is not out: only a body that was pushed over the edge (a knockback inside the last
 * `KNOCKBACK.pushedSec`) is. A body that walks `RING.leaveM` past the edge has left the fight and can walk back in.
 *
 * THE TEETER (the grace at the edge). A pushed body that crosses the edge is CAUGHT there: its outward speed is taken
 * away and it teeters for `ringTeeterSec()`. A second push while it teeters sends it out. If no push comes, or it gets
 * `RING.safeInsetM` back inside, it has recovered. Protected bodies (just arrived, just put back, in i-frames) are not
 * caught and cannot be sent out. A body behind a walled stretch of the edge is held by the wall, not out.
 *
 * OUT. A foe: its health goes to zero and `ko` fires, so it leaves through the same door as any cleared foe (the light
 * burst, the host clearing it away, the yard's reset), with a result `{ how: 'ringOut' }`. The PLAYER, in a ring that
 * lets the player be rung out: a result `{ how: 'ringOut', to: 'restart' }`, and the round starts again at once: the
 * player is put back at the ring's restart spot (a warp A1 applies on its next step) with full health and stamina and the
 * arrival protection, and every foe still standing in the ring gets its health, aura and posture back. There is no
 * state in which the player is outside the ring and waiting: an out resolves in the step it happens.
 *
 * Writes only A2's fields: hp, stamina, stunSec, impulse, warp. Pure: no Babylon, no clock, no randomness.
 */

import type { AdventureActor, AdventureStepContext } from '../contracts';
import { requestPlanarVel } from './damage';
import { fightStateOf, type FightState } from './fightState';
import {
  RING, behindRingWall, ringOutBy, ringOutward, ringTakes, ringTeeterSec, winResultOn, type RingDef, type WinState,
} from './winConditions';

const outward = { x: 0, z: 0 };

/** Put a body's ring bookkeeping back to rest (a restart, a foe cleared away). */
export function clearRing(fs: FightState): void {
  fs.teeterSec = 0; fs.teeterPushes = 0; fs.pushedSec = 0; fs.pushedBy = null;
}

function sendOut(ctx: AdventureStepContext, win: WinState, ring: RingDef, a: AdventureActor, fs: FightState,
  restoreFoe: (foe: AdventureActor) => void): void {
  const by = fs.pushedBy;
  clearRing(fs);
  if (a.kind !== 'player') {
    a.stats.hp.cur = 0;
    fs.move = null; fs.airSec = 0; fs.ringId = null;
    if (winResultOn()) win.record({ id: a.id, how: 'ringOut', by, at: ctx.tSec, to: 'win' });
    ctx.bus.emit('ko', { actorId: a.id, byId: by });
    return;
  }
  // the player: the round starts again, now
  if (winResultOn()) win.record({ id: a.id, how: 'ringOut', by, at: ctx.tSec, to: 'restart' });
  a.warp = { x: ring.restart.x, y: ring.restart.y, z: ring.restart.z };
  requestPlanarVel(a, 0, 0);
  a.stunSec = 0;
  a.stats.hp.cur = a.stats.hp.max;
  a.stats.stamina.cur = a.stats.stamina.max;
  fs.move = null; fs.queue.clear(); fs.airSec = 0; fs.airLinks = 0;
  fs.posture = 0; fs.postureOpenSec = 0; fs.postureSafeSec = 0;
  fs.ringSafeSec = RING.spawnSafeSec;
  for (const o of ctx.world.actors.values()) {
    if (o === a || !(o.kind === 'monster' || o.kind === 'boss') || !(o.stats.hp.cur > 0)) continue;
    const ofs = fightStateOf(o);
    if (ofs.ringId !== ring.id) continue;
    clearRing(ofs);
    ofs.posture = 0; ofs.postureOpenSec = 0; ofs.postureSafeSec = 0; ofs.shield = ofs.shieldMax;
    ofs.ringSafeSec = RING.spawnSafeSec;
    restoreFoe(o);
  }
}

/**
 * Step one body against one ring. `restoreFoe` gives a foe its health back when the round restarts (the system knows a
 * boss's phase; this file does not).
 */
export function stepRing(ctx: AdventureStepContext, win: WinState, ring: RingDef, a: AdventureActor, fs: FightState, adt: number,
  restoreFoe: (foe: AdventureActor) => void): void {
  if (!(a.stats.hp.cur > 0) || !ringTakes(ring, a)) return;
  const out = ringOutBy(ring.shape, a.pos.x, a.pos.z);
  if (fs.ringId !== ring.id) {
    if (fs.ringId !== null || out > 0) return;   // in another ring, or not in this one yet
    fs.ringId = ring.id;
    fs.ringSafeSec = Math.max(fs.ringSafeSec, RING.spawnSafeSec);
    fs.teeterSec = 0; fs.teeterPushes = fs.pushes;
    return;
  }
  const safe = fs.ringSafeSec > 0 || a.iframeSec > 0;
  if (out > 0 && behindRingWall(ring, a.pos.x, a.pos.z)) { fs.teeterSec = 0; return; }   // a wall holds it
  if (fs.teeterSec > 0) {
    if (out <= -RING.safeInsetM) { fs.teeterSec = 0; fs.pushedSec = 0; return; }   // back inside: recovered
    if (fs.pushes > fs.teeterPushes && !safe) { sendOut(ctx, win, ring, a, fs, restoreFoe); return; }   // pushed again at the edge
    fs.teeterPushes = fs.pushes;
    fs.teeterSec = Math.max(0, fs.teeterSec - adt);
    if (fs.teeterSec === 0) fs.pushedSec = 0;                              // no push came: found their feet (the old push is spent)
    return;
  }
  if (out <= 0) return;
  if (fs.pushedSec > 0) {
    if (safe) return;
    // caught at the edge: the outward part of its speed is taken away, and the teeter starts
    const n = ringOutward(ring.shape, a.pos.x, a.pos.z, outward);
    const px = a.impulse ? a.impulse.x : 0, pz = a.impulse ? a.impulse.z : 0;
    const vx = a.vel.x + px, vz = a.vel.z + pz;
    const along = vx * n.x + vz * n.z;
    if (along > 0) requestPlanarVel(a, vx - along * n.x, vz - along * n.z);
    fs.teeterSec = ringTeeterSec();
    fs.teeterPushes = fs.pushes;
    if (!(fs.teeterSec > 0)) sendOut(ctx, win, ring, a, fs, restoreFoe);   // a teeter of zero: the edge is the end
    return;
  }
  if (out > RING.leaveM) fs.ringId = null;                                 // walked away: out of the fight, not out of the ring
}
