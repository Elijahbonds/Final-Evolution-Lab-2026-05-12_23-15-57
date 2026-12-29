/**
 * TRAINING TARGETS (lane/open-fire; the owner's "making sure we can fire everything in the open world"). Part of `world.showMoves`
 * (on, owner 2026-12-29): a punching bag and two dummies on open ground in Venice, in the city's square and on the coast's beach, so a strike or a spell
 * has something to land on where nobody is a fighter. A hit is real (the combat's own hit test, its spark and its sound, the bag leans)
 * and it is all there is: a target never falls, never hits back, and gives nothing — no XP, no special meter, no bond.
 *
 * How it stays that way: a target is a body with no brain (combat.registerMonster is never called). After every step it is put back on
 * its spot with full health, and what a hit pays into the player's meters is taken out again. Pure; the picture is targetsView.ts.
 */
import type { AdventureActor, Vec3 } from '../contracts';
import { fightStateOf } from '../combat/fightState';
import { markPractice } from '../combat/practice';
import { createMonsterActor } from '../combat/monsters/defs';
import type { AdventureHost } from './AdventureHost';
import type { WorldSource } from './hostWorld';

export type TargetPlace = 'venice' | 'city' | 'coast';
export interface TargetSpot { kind: 'bag' | 'dummy'; x: number; z: number }

/** Beside each place's arrival, off its walks and out of its rings (targets.test.ts holds that against the layouts; scripts/probes/open-fire/clear-ground.mts against what is drawn). [TUNE] new */
export const TARGET_SPOTS: Readonly<Record<TargetPlace, readonly TargetSpot[]>> = {
  venice: [{ kind: 'bag', x: 17, z: -30 }, { kind: 'dummy', x: 21, z: -28 }, { kind: 'dummy', x: 25, z: -30 }],
  city: [{ kind: 'bag', x: 627, z: 50 }, { kind: 'dummy', x: 631, z: 47 }, { kind: 'dummy', x: 631, z: 53 }],
  coast: [{ kind: 'bag', x: 87, z: 8 }, { kind: 'dummy', x: 89, z: 4 }, { kind: 'dummy', x: 86, z: 0 }],
};
/** What stands round them: a bench (solid; `yaw` turns its long side), and where two people stop to watch, well back from every target. [TUNE] new */
export interface TrainingCorner { bench: { x: number; z: number; yaw: number }; watchers: readonly { x: number; z: number }[] }
export const TRAINING_CORNERS: Readonly<Record<TargetPlace, TrainingCorner>> = {
  venice: { bench: { x: 22, z: -34, yaw: 0 }, watchers: [{ x: 18.6, z: -34.6 }, { x: 17.6, z: -35 }] },
  city: { bench: { x: 627, z: 44.6, yaw: 0 }, watchers: [{ x: 624, z: 44 }, { x: 623, z: 44.5 }] },
  coast: { bench: { x: 91.5, z: 8.5, yaw: Math.PI / 2 }, watchers: [{ x: 92, z: 11.7 }, { x: 91.4, z: 12.7 }] },
};
export const BENCH = { long: 1.7, deep: 0.36, high: 0.46 } as const;
/** The steel frame over the bench: half its width, its depth and height, and the half-width of a post you cannot walk through. [TUNE] new */
export const FRAME = { half: 1.9, deep: 1.1, high: 2.5, post: 0.18 } as const;
/** The body the hit test sees, metres; and the half-width of the post you cannot walk through. [TUNE] new */
export const TARGET_BODY = { radius: 0.38, height: 1.8, solid: 0.5 } as const;
export const TARGET_HP = 100000;

/** The place's ground with the targets standing on it as solid posts, and the bench (you can stand on it) with its frame's four posts. */
export function withTargets(source: WorldSource, spots: readonly TargetSpot[], bench?: TrainingCorner['bench']): WorldSource {
  const base = source.groundY, h = TARGET_BODY.solid, c = Math.abs(Math.cos(bench?.yaw ?? 0)), s2 = Math.abs(Math.sin(bench?.yaw ?? 0));   // the yaws are quarter turns
  const bx = (BENCH.long * c + BENCH.deep * s2) / 2, bz = (BENCH.long * s2 + BENCH.deep * c) / 2;
  return {
    ...source,
    groundY: (x, z) => {
      const g = base(x, z);
      if (g === null) return g;
      for (const s of spots) if (Math.abs(x - s.x) < h && Math.abs(z - s.z) < h) return Math.max(g, (base(s.x, s.z) ?? g) + TARGET_BODY.height);
      if (bench && Math.abs(x - bench.x) < bx && Math.abs(z - bench.z) < bz) return Math.max(g, (base(bench.x, bench.z) ?? g) + BENCH.high);
      if (bench) for (const a of [-FRAME.half, FRAME.half]) for (const b of [-FRAME.deep / 2, FRAME.deep / 2]) if (Math.abs(x - bench.x - a * c - b * s2) < FRAME.post && Math.abs(z - bench.z - a * s2 - b * c) < FRAME.post) return Math.max(g, (base(bench.x, bench.z) ?? g) + FRAME.high);
      return g;
    },
  };
}

export class TrainingTargets {
  readonly bodies: { spot: TargetSpot; actor: AdventureActor; at: Vec3 }[] = [];
  private readonly off: () => void;

  constructor(private readonly host: AdventureHost, spots: readonly TargetSpot[], groundY: (x: number, z: number) => number | null) {
    spots.forEach((spot, i) => {
      const at = { x: spot.x, y: groundY(spot.x, spot.z) ?? 0, z: spot.z };
      const actor = createMonsterActor({ hp: TARGET_HP, poise: TARGET_HP, element: null, radius: TARGET_BODY.radius, height: TARGET_BODY.height, level: 1 }, `target.${i}`, at);
      const fs = fightStateOf(actor);
      fs.weight = 'heavy'; fs.hyperArmor = true;   // it is not lifted, thrown or launched
      markPractice(host.addActor(actor));
      this.bodies.push({ spot, actor, at });
    });
    this.off = host.onTick(() => this.settle());
  }

  /** After every step: back on its spot, whole again; and nothing earned. */
  private settle(): void {
    for (const { actor: a, at } of this.bodies) {
      a.pos.x = at.x; a.pos.y = at.y; a.pos.z = at.z; a.vel.x = a.vel.y = a.vel.z = 0;
      a.stats.hp.cur = a.stats.hp.max; a.stats.poise.cur = a.stats.poise.max; a.stunSec = 0; a.impulse = null;
      const fs = fightStateOf(a); fs.airSec = 0; fs.airLinks = 0;
    }
    const p = this.host.player, q = this.host.partnerActor;
    p.stats.special = 0; p.fusion.meter = 0;   // a full bond bar would also keep the RIDE button for a fuse that is shut here
    if (q) { q.stats.special = 0; q.fusion.meter = 0; }
  }

  dispose(): void { this.off(); }
}
