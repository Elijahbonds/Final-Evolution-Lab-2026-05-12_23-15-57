/**
 * Quality pass 16: what a skill node may change. Every modifier is a MULTIPLIER on a number the magic code already has
 * (magic/index.ts and magic/spells.ts); 1 is "as before". There is no new stat here and no flat bonus.
 *
 *   cooldown        a cast's cooldown (SpellDef.cooldownSec)
 *   castTime        a cast's charge time (SpellDef.castSec)
 *   energyCost      what a cast takes from the energy pool (SpellDef.energyCost)
 *   power           a cast's strength before damage.ts's level, element and caps (HitSpec.mult)
 *   boltSpeed       a bolt's flight speed (BOLT_SPEED)
 *   boltSize        a bolt's radius (BOLT_RADIUS)
 *   range           a bolt's or cone's reach and a nova's radius (SpellDef.rangeM / radiusM)
 *   stagger         how long a cast's touch leaves a foe off balance (HitSpec.staggerSec; the only status a cast leaves today)
 *   knockback       how far a cast pushes (HitSpec.knockbackM)
 *   shieldStrength  the barrier's strength (FightState.barrierHp)
 *   shieldTime      how long the barrier stays (BARRIER_SEC)
 *   insightTime     how long foresight stays (FORESIGHT_SEC)
 *   focusDrain      slow-time's energy per second (SpellDef.channelPerSec)
 *   liftDrain       a telekinesis hold's energy per second (SpellDef.channelPerSec)
 *
 * THE BANDS. A fully bought tree keeps every value inside `SKILL_BANDS` (trees.test.ts proves it for all 8), and the resolver
 * clamps to the same bands as a backstop, so no tree and no hand-edited save can push a cast outside them. `assumption:` every
 * band is the agent's guess at "modest": nothing here has been played.
 *
 * Pure: no imports.
 */

export const SKILL_STATS = [
  'cooldown', 'castTime', 'energyCost', 'power', 'boltSpeed', 'boltSize', 'range', 'stagger', 'knockback',
  'shieldStrength', 'shieldTime', 'insightTime', 'focusDrain', 'liftDrain',
] as const;
export type SkillStat = (typeof SKILL_STATS)[number];

/** One multiplier per stat. */
export type SkillMods = Readonly<Record<SkillStat, number>>;

/** "As before": every multiplier exactly 1. Frozen and shared: the resolver returns THIS object when the switch is off. */
export const IDENTITY_MODS: SkillMods = Object.freeze({
  cooldown: 1, castTime: 1, energyCost: 1, power: 1, boltSpeed: 1, boltSize: 1, range: 1, stagger: 1, knockback: 1,
  shieldStrength: 1, shieldTime: 1, insightTime: 1, focusDrain: 1, liftDrain: 1,
});

/** The stated band of each multiplier: the lowest and highest a whole tree may reach. `assumption:` every number. */
export const SKILL_BANDS: Readonly<Record<SkillStat, { min: number; max: number }>> = Object.freeze({
  cooldown: { min: 0.75, max: 1 },
  castTime: { min: 0.75, max: 1 },
  energyCost: { min: 0.8, max: 1 },
  power: { min: 1, max: 1.15 },
  boltSpeed: { min: 1, max: 1.25 },
  boltSize: { min: 1, max: 1.25 },
  range: { min: 1, max: 1.25 },
  stagger: { min: 1, max: 1.25 },
  knockback: { min: 1, max: 1.25 },
  shieldStrength: { min: 1, max: 1.25 },
  shieldTime: { min: 1, max: 1.25 },
  insightTime: { min: 1, max: 1.25 },
  focusDrain: { min: 0.8, max: 1 },
  liftDrain: { min: 0.8, max: 1 },
});

/** One node's change to one stat. */
export interface SkillEffect { stat: SkillStat; mult: number }

/** True when a value sits inside its band (with a hair of float slack). */
export function inBand(stat: SkillStat, v: number): boolean {
  const b = SKILL_BANDS[stat];
  return Number.isFinite(v) && v >= b.min - 1e-9 && v <= b.max + 1e-9;
}

/** The product of a list of effects, each stat clamped into its band. No effects = a copy of the identity. */
export function combineEffects(effects: readonly SkillEffect[]): SkillMods {
  const out: Record<SkillStat, number> = { ...IDENTITY_MODS };
  for (const e of effects) {
    if (!(e.stat in out) || !Number.isFinite(e.mult) || e.mult <= 0) continue;
    out[e.stat] *= e.mult;
  }
  for (const s of SKILL_STATS) {
    const b = SKILL_BANDS[s];
    out[s] = Math.max(b.min, Math.min(b.max, out[s]));
  }
  return Object.freeze(out);
}

/** The product WITHOUT the clamp: what the data itself adds up to (the bounds test reads this, so the clamp cannot hide a bad tree). */
export function rawProduct(effects: readonly SkillEffect[]): Record<SkillStat, number> {
  const out: Record<SkillStat, number> = { ...IDENTITY_MODS };
  for (const e of effects) out[e.stat] *= e.mult;
  return out;
}
