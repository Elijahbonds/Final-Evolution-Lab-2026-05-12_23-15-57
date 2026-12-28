/**
 * TRAINING TARGETS (lane/open-fire; the owner's "making sure we can fire everything in the open world"). Part of `world.showMoves`, 0 as
 * shipped: a punching bag and two dummies on open ground in Venice, in the city's square and on the coast's beach, so a strike or a spell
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
/** The body the hit test sees, metres; and the half-width of the post you cannot walk through. [TUNE] new */
export const TARGET_BODY = { radius: 0.38, height: 1.8, solid: 0.5 } as const;
export const TARGET_HP = 100000;

/** The place's ground with the targets standing on it as solid posts. */
export function withTargets(source: WorldSource, spots: readonly TargetSpot[]): WorldSource {
  const base = source.groundY, h = TARGET_BODY.solid;
  return {
    ...source,
    groundY: (x, z) => {
      const g = base(x, z);
      if (g === null) return g;
      for (const s of spots) if (Math.abs(x - s.x) < h && Math.abs(z - s.z) < h) return Math.max(g, (base(s.x, s.z) ?? g) + TARGET_BODY.height);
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
