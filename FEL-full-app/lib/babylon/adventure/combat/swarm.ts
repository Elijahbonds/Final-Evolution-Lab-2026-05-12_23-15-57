/**
 * lane/lock-swarm: how a crowd of enemies shares one player. Pure (no Babylon) and allocation-free per step: it tells each monster's brain
 * whether it may attack now and, when it may not, where to be instead. The brains still pick, wind up and strike as they always did.
 *
 * TURNS. A few hold a turn (tuning by the crowd's size and the tier); the longest wait goes next, and one already beside you or in the
 *   picture before one that is not. A turn ends with its attack; its owner steps back to a ring.
 * RINGS. The rest stand on a near and a far ring, each drifting toward the middle of the gap between its neighbours, so the crowd closes
 *   round instead of queueing; a feint now and then says "still here".
 * FAIR. No two attackers start on the same beat. One outside the picture shows itself first (`warning`: the edge arrow and a sound).
 * THE RUSH. Now and then all who wait are called in: a call you can see and hear, a staggered charge, then a breather. One wide strike on
 *   three bodies, or a leader's fall, scatters them.
 * ROOM. `roomPass` keeps bodies out of each other; the combat system runs it for every monster whether the crowd rules are on or not.
 * COST. A crowd is thought about every third step (`thinkEvery`), two crowds never on the same one; only the clock between two starts runs each step.
 */
import type { ActorId, AdventureActor, AdventureWorld, MoveInput } from '../contracts';
import { ATTACK_TOKENS, type MonsterBrain } from './monsters/brain';
import type { MonsterDef } from './monsters/defs';
import { ROOM, SWARM } from './swarmTuning';

export type SwarmRole = 'rusher' | 'thrower' | 'guard' | 'fighter';
export type SwarmCue = 'call' | 'scatter' | 'broken';

export interface SwarmMember {
  id: ActorId; actor: AdventureActor; def: MonsterDef; brain: MonsterBrain; order: number;
  role: SwarmRole; ang: number; dist: number;
  turn: boolean; turnSec: number; started: boolean; cool: number; waited: number;
  feintIn: number; feintSec: number; shaken: number; pressed: number; warn: number; seen: boolean; rushIn: number;
}

interface Crowd {
  targetId: ActorId; n: number; live: boolean;
  phase: 'turns' | 'call' | 'rush' | 'lull'; t: number; nextRush: number; since: number;
  /** Steps until it is thought about again, and the seconds since it last was. */ wait: number; dt: number;
  leaderId: ActorId | null; hadLeader: boolean;
}

const TAU = Math.PI * 2;
const wrap = (a: number): number => { let d = a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
const roleOf = (d: MonsterDef): SwarmRole => (d.keepAwayM > 0 ? 'thrower' : d.weight === 'heavy' ? 'guard' : d.retreatSec > 0 ? 'rusher' : 'fighter');

/** How many of a crowd of `n` may attack at once on a tier (0 = the Adventure). */
export function turnsFor(n: number, tier = 0): number {
  let base: number = SWARM.turns[0]; for (let i = 1; i < SWARM.turnsAt.length; i++) if (n >= SWARM.turnsAt[i]) base = SWARM.turns[i];
  return Math.max(1, base + Math.round(tier * SWARM.turnsPerTier));
}

/** Is a point in the picture, as the sim can know it: the eye sits behind the player along the view, the lens is `half` wide each side. */
export function inPicture(px: number, pz: number, viewYaw: number, x: number, z: number, half: number = SWARM.viewHalfRad): boolean {
  const ex = px - Math.sin(viewYaw) * SWARM.viewBackM, ez = pz - Math.cos(viewYaw) * SWARM.viewBackM;
  const fwd = (x - ex) * Math.sin(viewYaw) + (z - ez) * Math.cos(viewYaw);
  if (fwd < SWARM.viewNearM) return false;   // beside or under the eye: the lens looks over it
  return Math.abs(wrap(Math.atan2(x - ex, z - ez) - viewYaw)) <= half;
}

/** One body in the room pass: `input` is the stick its push is added to; `free` = it may be pushed now (not striking, not reeling, alive). */
export interface RoomBody { a: AdventureActor; input: MoveInput; free: boolean; px: number; pz: number }
const byLoad = (o: RoomBody): boolean => o.a.stats.hp.cur > 0;
/** Keep bodies out of each other: one pass over the pairs, a push added to the stick of each that is free. No query and no allocation. */
export function roomPass(l: readonly RoomBody[]): void {
  const n = l.length;
  for (let i = 0; i < n; i++) { l[i].px = 0; l[i].pz = 0; }
  for (let i = 0; i < n; i++) {
    const p = l[i], A = p.a; if (!byLoad(p)) continue;
    for (let j = i + 1; j < n; j++) {
      const q = l[j]; if (!p.free && !q.free) continue;
      const B = q.a, want = A.radius + B.radius + ROOM.gapM;
      let dx = A.pos.x - B.pos.x; if (dx > want || dx < -want) continue;
      let dz = A.pos.z - B.pos.z; const d2 = dx * dx + dz * dz;
      if (d2 >= want * want || !byLoad(q) || Math.abs(A.pos.y - B.pos.y) > (A.height + B.height) * 0.6) continue;
      let d = Math.sqrt(d2); const over = want - d;
      if (d < 1e-3) { dx = A.id < B.id ? 1 : -1; dz = 0; d = 1; }   // the very same spot: they part along x, one each way
      const k = (over * ROOM.push * 2) / (d * (A.radius + B.radius));   // times the OTHER's radius: the lighter one gives way
      if (p.free) { p.px += dx * k * B.radius; p.pz += dz * k * B.radius; }
      if (q.free) { q.px -= dx * k * A.radius; q.pz -= dz * k * A.radius; }
    }
  }
  for (let i = 0; i < n; i++) {
    const q = l[i]; if (q.px === 0 && q.pz === 0) continue;
    const m = q.input.move; m.x += q.px; m.y += q.pz;
    const len = Math.sqrt(m.x * m.x + m.y * m.y); if (len > 1) { m.x /= len; m.y /= len; }
  }
}

export class SwarmDirector {
  /** Set by the host: 0 = the Adventure, higher = a harder tier. */
  tier = 0;
  /** Half of the view across, radians: the view writes the real lens and screen shape here (an upright phone sees far less to the sides). */
  viewHalfRad: number = SWARM.viewHalfRad;
  /** Cues since the last drain (the view and the sound read them); a small ring, never grown. */
  private readonly cues: { kind: SwarmCue; targetId: ActorId }[] = [];
  private readonly members = new Map<ActorId, SwarmMember>();
  private readonly all: SwarmMember[] = [];    // the same, to walk without an iterator
  private readonly list: SwarmMember[] = [];   // one crowd's members in order round the target, reused
  private readonly crowds: Crowd[] = [];
  private order = 0;

  add(actor: AdventureActor, def: MonsterDef, brain: MonsterBrain): void {
    const k = this.order++, u = ((k * 0.618034) % 1);
    brain.tokenCap = ATTACK_TOKENS;
    this.remove(actor.id);
    const m: SwarmMember = { id: actor.id, actor, def, brain, order: k, role: roleOf(def), ang: 0, dist: 0, turn: false, turnSec: 0, started: false,
      cool: 0, waited: u, feintIn: SWARM.feintEverySec * (0.4 + u), feintSec: 0, shaken: 0, pressed: 0, warn: 0, seen: true, rushIn: 0 };
    this.members.set(actor.id, m); this.all.push(m);
  }
  remove(id: ActorId): void { const m = this.members.get(id); if (!m) return; this.members.delete(id); this.all.splice(this.all.indexOf(m), 1); }
  clear(): void { this.members.clear(); this.all.length = 0; this.crowds.length = 0; this.cues.length = 0; }
  drainCues(out: (kind: SwarmCue, targetId: ActorId) => void): void { for (const c of this.cues) out(c.kind, c.targetId); this.cues.length = 0; }
  private cue(kind: SwarmCue, targetId: ActorId): void { if (this.cues.length < 8) this.cues.push({ kind, targetId }); }

  memberOf(id: ActorId): Readonly<SwarmMember> | undefined { return this.members.get(id); }
  /** One about to strike from outside the picture (the edge arrow), 0..1 of its warning, or -1. */
  warning(id: ActorId): number { const m = this.members.get(id); return m && m.turn && !m.seen && m.warn > 0 ? Math.min(1, m.warn / SWARM.warnSec) : -1; }
  /** Being called to a rush right now: 0..1 through the call, or -1. */
  calling(id: ActorId): number {
    const m = this.members.get(id); if (!m) return -1;
    for (const c of this.crowds) if (c.live && c.phase === 'call' && c.targetId === m.brain.targetId) return Math.min(1, c.t / SWARM.rushCallSec);
    return -1;
  }
  isLeader(id: ActorId): boolean { for (const c of this.crowds) if (c.live && c.leaderId === id) return true; return false; }
  phaseOn(targetId: ActorId): Crowd['phase'] | null { for (const c of this.crowds) if (c.live && c.targetId === targetId) return c.phase; return null; }

  /** One strike of `by` landed on `n` bodies: three or more scatter the crowd round it. */
  crowdHit(by: AdventureActor, n: number): void {
    if (n < SWARM.crowdHit) return;
    let any = false;
    for (const m of this.all) {
      if (m.brain.attacking || Math.hypot(m.actor.pos.x - by.pos.x, m.actor.pos.z - by.pos.z) > SWARM.scatterM) continue;
      m.shaken = Math.max(m.shaken, SWARM.scatterSec); m.turn = false; any = true;
    }
    if (any) this.cue('scatter', by.id);
  }

  /** Off: every brain as it was built (it may attack whenever a token is free, and steers itself). */
  release(): void {
    if (this.crowds.length === 0) return;
    this.crowds.length = 0;
    for (const m of this.all) this.free(m);
  }
  private free(m: SwarmMember): void { const b = m.brain; b.mayAttack = true; b.holding = false; b.tokenCap = ATTACK_TOKENS; b.gate = null; b.speedMult = 1; m.turn = false; m.warn = 0; }

  /** Before the brains step. `viewYawOf` = the view's yaw for a person, null for anyone else (a partner has no screen). */
  step(world: AdventureWorld, dt: number, roles: boolean, viewYawOf: (id: ActorId) => number | null): void {
    for (const c of this.crowds) c.live = false;
    for (const m of this.all) {
      const id = m.brain.targetId;
      if (!id || !(m.actor.stats.hp.cur > 0)) { if (m.brain.gate || !m.brain.mayAttack) this.free(m); continue; }
      const c = this.crowdOf(id);
      if (c.live) continue;
      c.live = true; c.since += dt; c.dt += dt;
      if (--c.wait > 0) continue;
      c.wait = SWARM.thinkEvery; const d = c.dt; c.dt = 0;
      this.stepCrowd(c, world, d, roles, viewYawOf(id));
    }
    for (let i = this.crowds.length - 1; i >= 0; i--) if (!this.crowds[i].live) this.crowds.splice(i, 1);
  }

  private crowdOf(id: ActorId): Crowd {
    for (const c of this.crowds) if (c.targetId === id) return c;
    const c: Crowd = { targetId: id, n: 0, live: false, phase: 'turns', t: 0, nextRush: SWARM.rushFirstSec, since: 9, wait: 1 + (this.crowds.length % SWARM.thinkEvery), dt: 0, leaderId: null, hadLeader: false };
    this.crowds.push(c);
    return c;
  }

  private stepCrowd(c: Crowd, world: AdventureWorld, dt: number, roles: boolean, viewYaw: number | null): void {
    const T = world.actors.get(c.targetId), L = this.list;
    L.length = 0;
    if (!T) return;
    for (const m of this.all) if (m.brain.targetId === c.targetId && m.actor.stats.hp.cur > 0) {
      const dx = m.actor.pos.x - T.pos.x, dz = m.actor.pos.z - T.pos.z;
      m.dist = Math.sqrt(dx * dx + dz * dz); m.ang = Math.atan2(dx, dz);
      m.seen = viewYaw === null || inPicture(T.pos.x, T.pos.z, viewYaw, m.actor.pos.x, m.actor.pos.z, this.viewHalfRad);
      let i = L.length; L.push(m);
      while (i > 0 && L[i - 1].ang > m.ang) { L[i] = L[i - 1]; i--; }
      L[i] = m;
    }
    const n = c.n = L.length;
    c.t += dt;
    if (n < SWARM.minCrowd) { for (const m of L) this.free(m); c.phase = 'turns'; c.leaderId = null; return; }

    // the leader: the toughest of five or more; its fall shakes everyone
    if (roles) {
      const lead = c.leaderId ? world.actors.get(c.leaderId) : undefined;
      if (c.hadLeader && (!lead || !(lead.stats.hp.cur > 0))) {
        for (const m of L) { m.shaken = SWARM.brokenSec; m.turn = false; }
        c.leaderId = null; c.hadLeader = false; c.phase = 'lull'; c.t = -SWARM.brokenSec; c.nextRush = SWARM.rushEverySec; this.cue('broken', c.targetId);
      } else if (!c.hadLeader && !c.leaderId && n >= SWARM.leaderMin && c.phase === 'turns') {
        let best: SwarmMember | null = null;
        for (const m of L) if (!best || m.actor.stats.hp.max > best.actor.stats.hp.max || (m.actor.stats.hp.max === best.actor.stats.hp.max && m.order < best.order)) best = m;
        c.leaderId = best!.id; c.hadLeader = true;
      }
    } else { c.leaderId = null; c.hadLeader = false; }

    // turns: count, end, give
    let turns = 0, throwers = 0;
    for (const m of L) {
      m.shaken = Math.max(0, m.shaken - dt); m.cool = Math.max(0, m.cool - dt);
      if (m.turn) {
        m.turnSec += dt;
        if (m.brain.attacking) m.started = true;
        const over = m.started ? !m.brain.attack : m.turnSec > SWARM.turnMaxSec;
        if (over || m.shaken > 0 || (!m.started && m.actor.stunSec > 0)) this.endTurn(m);
      } else m.waited += dt;
      if (m.turn) { turns++; if (m.role === 'thrower') throwers++; }
    }
    const cap = turnsFor(n, this.tier), maxThrow = n >= 12 ? SWARM.throwers[1] : SWARM.throwers[0];
    // walked up to while it waits: it stands its ground, and after a moment it answers (one more than the turns allow)
    for (const m of L) {
      const near = !m.turn && m.role !== 'thrower' && m.shaken <= 0 && m.dist < SWARM.pressM + m.actor.radius;
      m.pressed = near ? m.pressed + dt : 0;
      if (m.pressed >= SWARM.pressSec && turns <= cap && m.actor.stunSec <= 0 && c.phase !== 'call') { this.giveTurn(m); turns++; }
    }
    this.phase(c, L, cap, roles);
    if (c.phase === 'turns') while (turns < cap) {
      let best: SwarmMember | null = null, bs = -Infinity;
      for (const m of L) {
        if (m.turn || m.cool > 0 || m.shaken > 0 || m.actor.stunSec > 0) continue;
        if (m.role === 'thrower' && throwers >= maxThrow) continue;
        const s = m.waited - m.dist * 0.2 + (m.seen ? 1.5 : 0) + (m.dist < 2.6 ? 1 : 0);
        if (s > bs) { bs = s; best = m; }
      }
      if (!best) break;
      this.giveTurn(best); turns++; if (best.role === 'thrower') throwers++;
    }

    // where everyone is to be
    let ring = 0;
    const back = c.phase === 'call' ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const m = L[i], b = m.brain;
      b.tokenCap = 99;   // the turns are the tokens now
      b.gate = c;        // and no two start on the same beat
      b.speedMult = n < SWARM.turnsAt[1] ? SWARM.smallPace : 1;
      if (m.turn) {
        if (m.rushIn > 0) { m.rushIn -= dt; b.mayAttack = false; b.holding = true; this.hold(m, T, m.ang, SWARM.ringM[0], 1); continue; }
        b.holding = false;
        // out of the picture: show itself first, once it is close enough to strike
        const close = m.dist <= (m.role === 'thrower' ? 16 : 3.4);
        m.warn = !m.seen && close ? m.warn + dt : m.seen ? 0 : m.warn;
        b.mayAttack = (m.seen || m.warn >= SWARM.warnSec);
        continue;
      }
      b.mayAttack = false; m.warn = 0;
      if (m.shaken > 0) { b.holding = true; this.hold(m, T, m.ang, SWARM.scatterToM + m.actor.radius, 1); continue; }
      if (m.role === 'thrower') {
        // its own distance; with roles a guard stands in front of it, so it has no need to run about
        b.holding = false; continue;
      }
      if (roles && m.role === 'guard') {
        let th: SwarmMember | null = null;
        for (const q of L) if (q.role === 'thrower' && (!th || Math.abs(wrap(q.ang - m.ang)) < Math.abs(wrap(th.ang - m.ang)))) th = q;
        if (th) { b.holding = true; this.hold(m, T, th.ang, Math.max(SWARM.ringM[0], th.dist - SWARM.guardFrontM), 0.8); continue; }
      }
      // toward the middle of the gap between its neighbours, plus a slow walk round
      const prev = L[(i + n - 1) % n], next = L[(i + 1) % n];
      let gapL = m.ang - prev.ang; if (gapL < 0) gapL += TAU; let gapR = next.ang - m.ang; if (gapR < 0) gapR += TAU;
      const side = m.order % 2 === 0 ? 1 : -1;
      const goal = m.ang + Math.max(-0.5, Math.min(0.5, (gapR - gapL) * 0.5)) + side * 0.16;
      let r = (ring++ < SWARM.firstRing && !(roles && m.role === 'rusher') ? SWARM.ringM[0] : SWARM.ringM[1]) + m.actor.radius + back;
      m.feintIn -= dt;
      if (m.feintIn <= 0 && c.phase === 'turns') { m.feintSec = SWARM.feintSec; m.feintIn = SWARM.feintEverySec + ((m.order * 0.618034 + c.t) % 1) * SWARM.feintSpreadSec; }
      let pace: number = SWARM.circle;
      if (m.feintSec > 0) { m.feintSec -= dt; r -= SWARM.feintInM; pace = 1; }
      if (m.pressed > 0) r = Math.min(r, m.dist);   // no running from someone who walks up
      b.holding = true; this.hold(m, T, goal, r, pace);
    }
  }

  /** The rush's clock: turns > the call > the charge > a breather > turns. */
  private phase(c: Crowd, L: SwarmMember[], cap: number, roles: boolean): void {
    if (c.phase === 'turns') {
      if (c.t >= c.nextRush && (!roles || c.leaderId !== null)) {
        let ready = 0; for (const m of L) if (!m.turn && m.shaken <= 0 && m.role !== 'thrower') ready++;
        if (ready >= SWARM.rushMin) { c.phase = 'call'; c.t = 0; this.cue('call', c.targetId); }
      }
    } else if (c.phase === 'call') {
      if (c.t >= SWARM.rushCallSec) {
        c.phase = 'rush'; c.t = 0;
        let k = 0; for (const m of L) if (m.turn) k++;
        const room = cap + SWARM.rushExtra; let slot = 0;
        for (const m of L) if (k < room && !m.turn && m.shaken <= 0 && m.role !== 'thrower' && m.actor.stunSec <= 0) { this.giveTurn(m); m.rushIn = slot++ * SWARM.rushStaggerSec; k++; }
      }
    } else if (c.phase === 'rush') {
      let on = false; for (const m of L) if (m.turn) { on = true; break; }
      if (!on || c.t >= SWARM.rushMaxSec) { c.phase = 'lull'; c.t = 0; }
    } else if (c.t >= SWARM.lullSec) { c.phase = 'turns'; c.t = 0; c.nextRush = SWARM.rushEverySec; }
  }

  private giveTurn(m: SwarmMember): void { m.turn = true; m.turnSec = 0; m.pressed = 0; m.started = false; m.warn = 0; m.rushIn = 0; m.feintSec = 0; }
  private endTurn(m: SwarmMember): void {
    m.turn = false; m.started = false; m.waited = 0; m.warn = 0; m.rushIn = 0;
    m.cool = SWARM.coolSec + ((m.order * 0.618034) % 1) * SWARM.coolSpreadSec;
  }

  private hold(m: SwarmMember, T: AdventureActor, ang: number, r: number, pace: number): void {
    m.brain.holdX = T.pos.x + Math.sin(ang) * r; m.brain.holdZ = T.pos.z + Math.cos(ang) * r; m.brain.holdPace = pace;
  }
}
