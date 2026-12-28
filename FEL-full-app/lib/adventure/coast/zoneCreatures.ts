/**
 * THE COAST'S CREATURES, phase B (lane/coast-b; docs/COAST-ISLANDS-PLAN.md): a few placeholder creatures that live in the
 * zone, so the creature log has something to log. They wander near home and never fight (fights are a later phase).
 *
 * Their bodies are the Adventure's shipped creature placeholder (lib/babylon/adventure/world/view.ts buildCreatureBody: an
 * element's colour, a capsule and a head, wings from stage 2), the same body a creature partner wears. Nothing new is drawn
 * or downloaded. Every name is [PLACEHOLDER]; every number [TUNE].
 *
 * Pure: no Babylon, no clock, no Math.random (the wander is a fixed sequence per creature, so a run replays).
 */

import type { Element } from '@/lib/babylon/adventure/contracts';
import { ISLANDS, hash01, mainlandShoreX, raisedAt, surfaceY, walkable } from './zoneLayout';

export interface CreatureDef {
  id: string;
  name: string;
  /** Where the log says it lives (one short line). */
  where: string;
  element: Element;
  /** 0 a hatchling, 1, 2 winged (the placeholder body's stages). */
  stage: number;
  home: readonly [x: number, z: number];
  /** How far from home it wanders (m). */
  wanderR: number;
  /** Walking speed (m/s). */
  speed: number;
  /** Lowest ground it stands on (m): above the waterline for land creatures, in the shallows for a shore one. */
  minY: number;
  /** How it takes to you (open-world pass, phase 6; only read while `coast.creatureAware` is on). */
  temper: Temper;
}

/**
 * How a creature takes to the player (open-world pass, phase 6):
 *   curious  it comes over to you and stops a couple of metres off
 *   shy      it stands and watches while you WALK up; RUN at it and it bolts, then settles
 *   still    it does not move for you; it turns to keep you in view
 * Whatever its temper, a creature you walk up to can be met (the log's 3 m): none of them makes a quest harder.
 */
export type Temper = 'curious' | 'shy' | 'still';
export type Mood = 'wander' | 'watch' | 'come' | 'flee';

/** coast.creatureAware: 1 = the creatures notice you (new, unseen); 0 = they wander as if you were not there, as shipped. */
export const COAST_CREATURE_AWARE = 0;
/** [TUNE], all unseen: how near you are noticed (m), how close a curious one comes (m), how near a run spooks a shy one (m),
 *  the speed that counts as running at it (m/s), how long it stays spooked (s), how much faster than its walk it bolts. */
export const AWARE = { noticeM: 9, keepM: 2.2, spookM: 11, runSpeed: 3.2, calmSec: 2.5, fleeBoost: 1.9 } as const;
/** The player, as the herd sees them. */
export interface Watched { x: number; z: number; /** ground speed, m/s */ speed: number }

const palmKey = ISLANDS[0], reefRock = ISLANDS[1];

export const ZONE_CREATURES: readonly CreatureDef[] = [
  { id: 'shellhopper', name: '[PLACEHOLDER] Shellhopper', where: 'The shallows below the Landing', element: 'water', stage: 0,
    home: [mainlandShoreX(12) + 2, 12], wanderR: 7, speed: 1.1, minY: -0.6, temper: 'curious' },
  { id: 'embergull', name: '[PLACEHOLDER] Ember Gull', where: 'The dunes above the beach', element: 'fire', stage: 2,
    home: [mainlandShoreX(-6) + 34, -6], wanderR: 12, speed: 1.6, minY: 0.4, temper: 'shy' },
  { id: 'palmglider', name: '[PLACEHOLDER] Palm Glider', where: 'Under the palms on Palm Key', element: 'wind', stage: 2,
    home: [palmKey.at[0] + 6, palmKey.at[1] + 4], wanderR: 14, speed: 1.8, minY: 0.4, temper: 'shy' },
  { id: 'reefstone', name: '[PLACEHOLDER] Reef Stone', where: 'Among the rocks of Reef Rock', element: 'earth', stage: 1,
    home: [reefRock.at[0], reefRock.at[1]], wanderR: 9, speed: 0.7, minY: 0.4, temper: 'still' },
];

export interface CreatureState { id: string; x: number; y: number; z: number; yaw: number; moving: boolean; /** what it is doing about you ('wander' = nothing) */ mood: Mood }

/** May this creature stand at (x, z)? Inside its wander circle, on ground a person could stand on, not too low for it. */
export function creatureCanStand(d: CreatureDef, x: number, z: number): boolean {
  return Math.hypot(x - d.home[0], z - d.home[1]) <= d.wanderR && walkable(x, z) && surfaceY(x, z) >= d.minY
    && !raisedAt(x, z, 0.4);   // lane/world-change: animals keep off raised stone and ice
}

interface Walker { def: CreatureDef; s: CreatureState; tx: number; tz: number; wait: number; n: number; seed: number; /** seconds of fright left */ spooked: number }

/** The zone's creatures, wandering. `step` moves them; `near` reports who is within a distance of a point. */
export class CreatureHerd {
  readonly walkers: Walker[];
  /** `aware`: the creatures notice the player passed to `step` (coast.creatureAware). */
  constructor(defs: readonly CreatureDef[] = ZONE_CREATURES, private readonly aware = false) {
    this.walkers = defs.map((def, i) => {
      const y = surfaceY(def.home[0], def.home[1]);
      const w: Walker = { def, s: { id: def.id, x: def.home[0], y, z: def.home[1], yaw: 0, moving: false, mood: 'wander' }, tx: def.home[0], tz: def.home[1], wait: 1 + i * 0.4, n: 0, seed: 101 + i * 17, spooked: 0 };
      return w;
    });
  }

  get states(): CreatureState[] { return this.walkers.map((w) => w.s); }

  /** The next wander point: a fixed sequence of tries inside the circle; home when none fits. */
  private pick(w: Walker): void {
    for (let k = 0; k < 12; k++) {
      w.n++;
      const a = hash01(w.seed, w.n, 1) * Math.PI * 2, r = Math.sqrt(hash01(w.seed, w.n, 2)) * w.def.wanderR;
      const x = w.def.home[0] + Math.cos(a) * r, z = w.def.home[1] + Math.sin(a) * r;
      if (creatureCanStand(w.def, x, z)) { w.tx = x; w.tz = z; return; }
    }
    w.tx = w.def.home[0]; w.tz = w.def.home[1];
  }

  /** One step toward (or, `sign` −1, away from) a point at `speed`, trying a few headings round the straight line; false when
   *  there is nowhere to go (the circle's edge, the water). */
  private go(w: Walker, px: number, pz: number, sign: 1 | -1, speed: number, dt: number): boolean {
    const s = w.s, base = Math.atan2((px - s.x) * sign, (pz - s.z) * sign);
    for (const off of [0, 0.7, -0.7, 1.4, -1.4]) {
      const a = base + off, nx = s.x + Math.sin(a) * speed * dt, nz = s.z + Math.cos(a) * speed * dt;
      if (!creatureCanStand(w.def, nx, nz)) continue;
      s.x = nx; s.z = nz; s.y = surfaceY(nx, nz); s.yaw = a; s.moving = true;
      return true;
    }
    return false;
  }

  /** What a creature does about the player this step; true = it has acted, and does not wander. */
  private mind(w: Walker, p: Watched, dt: number): boolean {
    const s = w.s, d = Math.hypot(p.x - s.x, p.z - s.z), face = Math.atan2(p.x - s.x, p.z - s.z);
    if (w.def.temper === 'shy') {
      if (d < AWARE.spookM && p.speed >= AWARE.runSpeed) w.spooked = AWARE.calmSec;
      if (w.spooked > 0) {
        w.spooked -= dt; s.mood = 'flee';
        if (!this.go(w, p.x, p.z, -1, w.def.speed * AWARE.fleeBoost, dt)) { s.moving = false; s.yaw = face; }   // cornered: it turns to face you
        return true;
      }
    }
    if (d >= AWARE.noticeM) return false;
    if (w.def.temper === 'curious' && d > AWARE.keepM) {
      s.mood = 'come';
      if (!this.go(w, p.x, p.z, 1, w.def.speed, dt)) { s.moving = false; s.yaw = face; }
      return true;
    }
    s.mood = 'watch'; s.moving = false; s.yaw = face;
    return true;
  }

  step(dt: number, player?: Watched | null): void {
    for (const w of this.walkers) {
      const s = w.s;
      if (this.aware && player) {
        const was = s.mood;
        if (this.mind(w, player, dt)) continue;
        // you have gone (or it has calmed): back to the wander, from where it stands
        if (was !== 'wander') { s.mood = 'wander'; w.wait = 0.6; }
      }
      if (w.wait > 0) { w.wait -= dt; s.moving = false; if (w.wait <= 0) this.pick(w); continue; }
      const dx = w.tx - s.x, dz = w.tz - s.z, d = Math.hypot(dx, dz);
      if (d < 0.2) { w.wait = 1.5 + hash01(w.seed, w.n, 3) * 3; s.moving = false; continue; }
      const k = Math.min(1, (w.def.speed * dt) / d);
      const nx = s.x + dx * k, nz = s.z + dz * k;
      if (!creatureCanStand(w.def, nx, nz)) { w.wait = 0.5; s.moving = false; continue; }
      s.x = nx; s.z = nz; s.y = surfaceY(nx, nz); s.yaw = Math.atan2(dx, dz); s.moving = true;
    }
  }

  /** The creatures within `r` metres of (x, z), on the ground plane. */
  near(x: number, z: number, r: number): CreatureState[] {
    const out: CreatureState[] = [];
    for (const w of this.walkers) if (Math.hypot(w.s.x - x, w.s.z - z) <= r) out.push(w.s);
    return out;
  }
}

/** coast.creaturesOn: 1 = the zone's creatures wander and can be logged (new); 0 = an empty zone, as in phase A. */
export const COAST_CREATURES_ON = 1;
/** coast.logSeenM: a creature this close is SEEN, and goes in the log (m). */
export const COAST_LOG_SEEN_M = 16;
/** coast.logMeetM: walk up this close and you have MET it (m). */
export const COAST_LOG_MEET_M = 3;
