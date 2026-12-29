/**
 * THE CAST TABLE (lane/magic-fx, 2026-12-28): which hand a spell leaves and when, for the effects. Pure data.
 *
 * The clip and the hand are the body's own (adventure/combat/fightLook.ts SPELL_POSE, lane/fight-moves), by the spell's shape. The release is the moment the sim
 * lets the spell go (its castSec): the body stretches its clip so that the release frame falls exactly there.
 */
import type { SpellDef } from '../contracts';
import { SPELL_POSE } from '../combat/fightLook';

export interface CastLook { /** The body clip, when there is one. */ readonly clip: string | null; /** Seconds from the press to the frame it leaves the hand. */ readonly releaseSec: number; /** The bone it leaves from; 'both' = between the two hands. */ readonly bone: 'RightHand' | 'LeftHand' | 'both' }

const made = new Map<string, CastLook>();
/** A spell's look, the same record each time. */
export function castLook(spell: Pick<SpellDef, 'id' | 'shape' | 'castSec'>): CastLook {
  let c = made.get(spell.id);
  if (!c || c.releaseSec !== spell.castSec) { const pose = SPELL_POSE[spell.shape]; c = { clip: pose.clip, releaseSec: spell.castSec, bone: pose.hand }; made.set(spell.id, c); }
  return c;
}
