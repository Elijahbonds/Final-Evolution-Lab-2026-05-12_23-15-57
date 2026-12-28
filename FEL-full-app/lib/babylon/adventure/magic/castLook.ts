/**
 * THE CAST TABLE (lane/magic-fx, 2026-12-28): which hand a spell leaves and when, for the effects. Pure data.
 *
 * A STAND-IN. The Adventure's hero plays no cast clip yet; the fight-moves lane is wiring them (adventure/combat/fightLook.ts) with a table of the clip, its
 * release frame and the hand. When it lands, `castLook` reads that table and this one goes; nothing in view.ts changes. Until then the release is the moment the
 * sim lets the spell go (its castSec), and the hand is the right one, held where the body holds it.
 */
import type { SpellDef } from '../contracts';

export interface CastLook { /** The body clip, when there is one. */ readonly clip: string | null; /** Seconds from the press to the frame it leaves the hand. */ readonly releaseSec: number; /** The bone it leaves from; 'both' = between the two hands. */ readonly bone: 'RightHand' | 'LeftHand' | 'both' }

const BONE: Readonly<Record<string, CastLook['bone']>> = { 'partner.surge': 'both', 'partner.burst': 'both', 'mind.barrier': 'both', 'mind.slowTime': 'both', 'mind.telekinesis': 'RightHand' };

const made = new Map<string, CastLook>();
/** A spell's look, the same record each time. */
export function castLook(spell: Pick<SpellDef, 'id' | 'castSec'>): CastLook {
  let c = made.get(spell.id); if (!c || c.releaseSec !== spell.castSec) { c = { clip: null, releaseSec: spell.castSec, bone: BONE[spell.id] ?? 'RightHand' }; made.set(spell.id, c); } return c;
}
