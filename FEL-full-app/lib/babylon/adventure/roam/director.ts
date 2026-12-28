/**
 * QUALITY PASS 18: the roaming director. It decides when a group turns up, runs each group through its states, and ends it.
 * Pure: it sees the world only through `RoamPort` (roam/mount.ts builds the port over the AdventureHost; a test builds a
 * small one), holds no clock of its own and draws no random number that is not seeded from the day.
 *
 * A GROUP'S LIFE
 *   resting     it stands where it turned up and notices nobody (a calm mind: it cannot start a fight).
 *   tell        a player has come within `noticeM` of one of its members: the HUD says so and the group waits `tellSec`.
 *               Step back and it rests again. This is the fair warning: no group ever starts a fight from nothing.
 *   roused      it fights, with the brains, tells and attack tokens the foes already have (combat/monsters/brain.ts).
 *   returning   the player walked past the leash (or went down, or a foe was carried past it): the group calms and walks
 *               back to where it stood, then rests. The player can always walk away; nothing follows for ever.
 *   restored    every member is restored: the reward is paid once, and after a beat the group is cleared away.
 * A resting or returning group the player is far from is taken out of the world (despawn). A group whose member the party
 * hits while it rests is roused at once: the party started that fight.
 *
 * THE BUDGET. One roaming group at a time. Never more live foes than `advRoam.maxLive` (a phone: at most
 * ROAM_MAX_LIVE_PHONE) and never more bodies in the scene than the plan's body budget; a group that will not fit is made
 * smaller, and one that cannot be made at all is not made.
 * THE DAY. Slots from roam/schedule.ts, spent in roam/ledger.ts at the first restored foe. No slot left = a quiet world.
 * COOLDOWNS. A quiet at the start of a visit, `advRoam.cooldownSec` after every group that was fought, and twice that for
 * the zone it stood in.
 */

import type { Element, Vec3 } from '../contracts';
import type { MonsterArchetype } from '../combat/monsters/defs';
import { encounterById, groupSizeFor, type RoamEncounterDef, type RoamZone } from './data';
import { roamerId } from './ids';
import type { LedgerStore } from './ledger';
import { memberSpots, pickPlace, type SafeSpot } from './place';
import { daySchedule, hash32, rngFrom } from './schedule';
import { ROAM, roamCooldownSec, roamEncountersOn, roamGroupsPerDay, roamMaxLive, roamSpawnMinM } from './switches';

/** As much of a body as the director reads. */
export interface RoamBody { pos: Readonly<Vec3>; stats: { hp: { cur: number } } }

export interface RoamPort {
  tSec(): number;
  playerPos(): Readonly<Vec3>;
  /** The player is on their feet. */
  playerUp(): boolean;
  playerLevel(): number;
  /** Where the camera looks (the player's input's camera yaw). */
  camYaw(): number;
  /** Bodies in the scene now (the body budget). */
  bodies(): number;
  groundY(x: number, z: number): number | null;
  clear(a: Vec3, b: Vec3): boolean;
  body(id: string): RoamBody | null;
  /** Put a foe in the world, CALM (it notices nobody). False = it could not be made. */
  spawn(id: string, kind: MonsterArchetype, element: Element | null, pos: Vec3, o: { hpMult: number }): boolean;
  despawn(id: string): void;
  /** The foe may notice and fight. */
  rouse(id: string): void;
  /** The foe stops and notices nobody. */
  calm(id: string): void;
  /** A calm foe's stick, world XZ (0, 0 = stand). */
  walk(id: string, x: number, z: number): void;
  /** XP to the player, through the bus event the story's rewards use. */
  grantXp(amount: number): void;
}

export type GroupState = 'resting' | 'tell' | 'roused' | 'returning' | 'restored';
export type GoneWhy = 'restored' | 'far' | 'story' | 'off' | 'left' | 'challenge' | 'dispose';

export interface RoamMember { id: string; kind: MonsterArchetype; home: Vec3; down: boolean; downAt: number; gone: boolean }

export interface RoamGroup {
  id: number;
  def: RoamEncounterDef;
  zoneId: string | null;
  /** Where the group stands, and where its leash is measured from. */
  anchor: Vec3;
  members: RoamMember[];
  state: GroupState;
  /** When the state began. */
  since: number;
  /** A foe of it has been restored. */
  touched: boolean;
  /** A challenge's group: no day slot, no reward of its own, never taken away for distance, and its tell cannot be stepped back from. */
  challenge: boolean;
  restUntil: number;
  xpPaid: number;
}

export type RoamEvent =
  | { kind: 'spawned'; group: RoamGroup }
  | { kind: 'tell'; group: RoamGroup }
  | { kind: 'steppedBack'; group: RoamGroup }
  | { kind: 'roused'; group: RoamGroup }
  | { kind: 'calmed'; group: RoamGroup }
  | { kind: 'restored'; group: RoamGroup; xp: number }
  | { kind: 'gone'; group: RoamGroup; why: GoneWhy };

export interface RoamDirectorOptions {
  port: RoamPort;
  /** The day's key for the schedule (the world, or the worlds, this director roams). */
  worldKey: string;
  zones: readonly RoamZone[];
  safe: readonly SafeSpot[];
  ledger: LedgerStore;
  /** The player's day (roam/ledger.ts dayOf). */
  day: () => number;
  phone: boolean;
  /** Players taking part: 1, or 2 and more. Default 1. */
  players?: () => number;
  /** True while a story beat owns the world: every group is taken away and none turns up. */
  blocked?: () => boolean;
  /** Is roaming on (default: the advRoam.encounters switch)? A challenge's groups do not ask. */
  on?: () => boolean;
  emit?: (e: RoamEvent) => void;
}

const planar = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

export class RoamDirector {
  /** Set by the challenge runner while a challenge runs: no roaming group turns up. */
  hold = false;
  /** Counters for the tests and the probe. */
  spawned = 0;
  foesSpawned = 0;
  private readonly live = new Map<number, RoamGroup>();
  private readonly zoneRestUntil = new Map<string, number>();
  private quietUntil: number;
  private seq = 0;
  private tickN = 0;
  private attempt = 0;
  private readonly o: RoamDirectorOptions;

  constructor(o: RoamDirectorOptions) {
    this.o = o;
    this.quietUntil = o.port.tSec() + ROAM.firstQuietSec;
  }

  groups(): RoamGroup[] { return [...this.live.values()]; }
  group(id: number): RoamGroup | null { return this.live.get(id) ?? null; }
  /** Roaming foes still up, across every group. */
  liveFoes(): number {
    let n = 0;
    for (const g of this.live.values()) for (const m of g.members) if (!m.gone && !m.down) n++;
    return n;
  }
  /** Room for this many more foes now: the live budget and the scene's body budget, whichever is tighter. */
  room(): number {
    const cap = this.o.phone ? ROAM.bodyCapPhone : ROAM.bodyCapDesktop;
    return Math.max(0, Math.min(roamMaxLive(this.o.phone) - this.liveFoes(), cap - this.o.port.bodies()));
  }
  private players(): number { return Math.max(1, this.o.players?.() ?? 1); }
  private emit(e: RoamEvent): void { this.o.emit?.(e); }

  /** One step of the host's events stage. */
  tick(): void {
    this.tickN++;
    const t = this.o.port.tSec();
    if (this.o.blocked?.()) { if (this.live.size) this.clearAll('story'); return; }
    for (const g of [...this.live.values()]) this.stepGroup(g, t);
    const on = this.o.on ? this.o.on() : roamEncountersOn();
    if (!on) { this.clearAll('off', false); return; }
    if (!this.hold && this.tickN % ROAM.spawnEveryTicks === 0) this.trySpawn(t);
  }

  /** Take groups out of the world quietly. `challenges` false leaves a challenge's groups alone. */
  clearAll(why: GoneWhy, challenges = true): void {
    for (const g of [...this.live.values()]) if (challenges || !g.challenge) this.remove(g, why);
  }

  /** The party hit a foe: a group that was not fighting is roused at once (the party started it), if the player is inside its leash. */
  noteDamage(targetId: string): void {
    for (const g of this.live.values()) {
      if (g.state === 'roused' || g.state === 'restored' || !g.members.some((m) => m.id === targetId)) continue;
      if (planar(this.o.port.playerPos(), g.anchor) > ROAM.leashM) return;
      this.rouse(g, this.o.port.tSec());
      return;
    }
  }

  // ── the spawner ──

  private trySpawn(t: number): void {
    if (t < this.quietUntil) return;
    for (const g of this.live.values()) if (!g.challenge) return;   // one roaming group at a time
    const day = this.o.day(), perDay = roamGroupsPerDay();
    const led = this.o.ledger.of(day);
    if (led.slots >= perDay) return;                                // the day's groups are done: a quiet world
    const slot = daySchedule(day, this.o.worldKey, this.o.zones, perDay)[led.slots];
    const zone = slot ? this.o.zones.find((z) => z.id === slot.zoneId) : undefined;
    if (!slot || !zone || t < (this.zoneRestUntil.get(zone.id) ?? -Infinity)) return;
    const port = this.o.port, level = port.playerLevel(), room = this.room();
    // the scheduled group, or (when the player is under its level) the first of the zone's groups they are ready for
    let def = encounterById(slot.encounterId);
    if (!def || level < def.minLevel) def = zone.encounters.map(encounterById).find((d): d is RoamEncounterDef => !!d && level >= d.minLevel) ?? null;
    if (!def) return;
    const size = groupSizeFor(def, level, this.players(), room);
    if (size < 1) return;
    const at = pickPlace(zone, {
      rng: rngFrom(hash32(slot.seed, this.attempt++)), player: port.playerPos(), camYaw: port.camYaw(),
      minM: roamSpawnMinM(), maxM: ROAM.despawnM - 20, safe: this.o.safe, world: port,
    });
    if (!at) return;
    this.spawnGroup(def, at, { size, zoneId: zone.id });
  }

  /**
   * Put a group in the world, resting. A challenge's group (`challenge: true`) goes straight to its tell, which cannot be
   * stepped back from. Returns null when not one member could be made.
   */
  spawnGroup(def: RoamEncounterDef, at: Vec3, o: { size: number; zoneId?: string | null; challenge?: boolean; hpMult?: number; leashFrom?: Vec3 }): RoamGroup | null {
    const port = this.o.port, t = port.tSec(), id = ++this.seq;
    const size = Math.max(0, Math.min(o.size, def.fill.length));
    const spots = memberSpots(at, size, port, (id % 8) * 0.7);
    const members: RoamMember[] = [];
    for (let i = 0; i < size; i++) {
      const kind = def.fill[i], mid = roamerId(id, kind, i);
      if (!port.spawn(mid, kind, def.element, spots[i], { hpMult: o.hpMult ?? 1 })) continue;
      members.push({ id: mid, kind, home: spots[i], down: false, downAt: 0, gone: false });
    }
    if (!members.length) return null;
    const g: RoamGroup = {
      id, def, zoneId: o.zoneId ?? null, anchor: o.leashFrom ?? { x: at.x, y: at.y, z: at.z }, members,
      state: o.challenge ? 'tell' : 'resting', since: t, touched: false, challenge: !!o.challenge, restUntil: t, xpPaid: 0,
    };
    this.live.set(id, g);
    this.spawned++;
    this.foesSpawned += members.length;
    this.emit({ kind: 'spawned', group: g });
    if (g.challenge) this.emit({ kind: 'tell', group: g });
    return g;
  }

  // ── a group's step ──

  private stepGroup(g: RoamGroup, t: number): void {
    const port = this.o.port, player = port.playerPos();
    let up = 0, nearest = Infinity, strayed = false;
    for (const m of g.members) {
      if (m.gone) continue;
      const b = port.body(m.id);
      if (!b) { m.gone = true; continue; }
      if (b.pos.y < ROAM.fallY) { port.despawn(m.id); m.gone = true; continue; }
      if (!(b.stats.hp.cur > 0)) {
        if (!m.down) { m.down = true; m.downAt = t; this.touch(g); }
        else if (t - m.downAt >= ROAM.clearAwaySec && g.state !== 'restored') { port.despawn(m.id); m.gone = true; }
        continue;
      }
      up++;
      nearest = Math.min(nearest, planar(b.pos, player));
      if (planar(b.pos, g.anchor) > ROAM.leashM + ROAM.leashSlackM) strayed = true;
    }
    if (g.state === 'restored') { if (t - g.since >= ROAM.clearAwaySec) this.remove(g, 'restored'); return; }
    if (up === 0) {
      if (!g.members.some((m) => m.down)) { this.remove(g, 'left'); return; }   // every member left the world unrestored
      g.state = 'restored'; g.since = t;
      const xp = this.pay(g);
      this.emit({ kind: 'restored', group: g, xp });
      return;
    }
    const dAnchor = planar(player, g.anchor);
    switch (g.state) {
      case 'resting':
        if (!g.challenge && dAnchor > ROAM.despawnM) { this.remove(g, 'far'); return; }
        if (port.playerUp() && nearest <= ROAM.noticeM && t >= g.restUntil) { g.state = 'tell'; g.since = t; this.emit({ kind: 'tell', group: g }); }
        return;
      case 'tell':
        if (!g.challenge && nearest > ROAM.noticeM + ROAM.tellBackoffM) { g.state = 'resting'; g.since = t; this.emit({ kind: 'steppedBack', group: g }); }
        else if (t - g.since >= ROAM.tellSec) this.rouse(g, t);
        return;
      case 'roused':
        if (!port.playerUp() || dAnchor > ROAM.leashM || strayed) {
          for (const m of g.members) if (!m.gone && !m.down) port.calm(m.id);
          g.state = 'returning'; g.since = t;
          this.emit({ kind: 'calmed', group: g });
        }
        return;
      case 'returning': {
        if (!g.challenge && dAnchor > ROAM.despawnM) { this.remove(g, 'far'); return; }
        let home = true;
        for (const m of g.members) {
          if (m.gone || m.down) continue;
          const b = port.body(m.id);
          if (!b) continue;
          const dx = m.home.x - b.pos.x, dz = m.home.z - b.pos.z, d = Math.hypot(dx, dz);
          if (d <= ROAM.homeM) port.walk(m.id, 0, 0);
          else { home = false; port.walk(m.id, dx / d, dz / d); }
        }
        if (home || t - g.since >= ROAM.returnMaxSec) {
          for (const m of g.members) if (!m.gone && !m.down) port.walk(m.id, 0, 0);
          g.state = 'resting'; g.since = t; g.restUntil = t + 2;
        }
        return;
      }
    }
  }

  private rouse(g: RoamGroup, t: number): void {
    for (const m of g.members) if (!m.gone && !m.down) this.o.port.rouse(m.id);
    g.state = 'roused'; g.since = t;
    this.emit({ kind: 'roused', group: g });
  }

  /** The first restored foe of a roaming group spends the day's slot (kept at once, so a reload cannot hand it back). */
  private touch(g: RoamGroup): void {
    if (g.touched) return;
    g.touched = true;
    if (g.challenge) return;
    const led = this.o.ledger.of(this.o.day());
    led.slots++;
    this.o.ledger.keep();
  }

  /** The restore reward: once a group, and never more groups a day than the day has slots. */
  private pay(g: RoamGroup): number {
    if (g.challenge || g.xpPaid > 0) return 0;
    const led = this.o.ledger.of(this.o.day());
    if (led.paid >= roamGroupsPerDay() || !(g.def.xp > 0)) return 0;
    led.paid++; led.xp += g.def.xp;
    this.o.ledger.keep();
    g.xpPaid = g.def.xp;
    this.o.port.grantXp(g.def.xp);
    return g.def.xp;
  }

  remove(g: RoamGroup, why: GoneWhy): void {
    if (!this.live.delete(g.id)) return;
    for (const m of g.members) if (!m.gone) { this.o.port.despawn(m.id); m.gone = true; }
    if (!g.challenge) {
      const t = this.o.port.tSec(), cd = roamCooldownSec();
      // a group that was fought earns the world its full quiet; one that only came and went, a short one
      this.quietUntil = Math.max(this.quietUntil, t + (g.touched ? cd : ROAM.firstQuietSec));
      if (g.touched && g.zoneId) this.zoneRestUntil.set(g.zoneId, t + cd * 2);
    }
    this.emit({ kind: 'gone', group: g, why });
  }

  dispose(): void { this.clearAll('dispose'); }
}
