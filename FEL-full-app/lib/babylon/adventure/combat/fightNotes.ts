/**
 * FIGHT NOTES (lane/fight-moves, 2026-12-28): what the picture of a fight has to be told that is not on the actor: who a swing was thrown at and
 * where a caster keeps its record; and the way a swinging body faces. Apart from fightLook.ts because movement/index.ts reads `swingYaw`, and a
 * simulation file may not reach Babylon even through another file (movement/purity.test.ts): this one imports the fight record and nothing more.
 */

import { feel } from '@/lib/feel-panel/feel';
import type { AdventureActor, SpellShape } from '../contracts';
import { fightStateOf } from './fightState';

/** Knob `combat.fightBodyV1`: 1 = the fight is on the body (a repair, ships on); 0 = the movement clips only, as before 2026-12-28. */
export const FIGHT_BODY_V1 = 1;
export const fightBodyOn = (): boolean => feel('combat.fightBodyV1', FIGHT_BODY_V1) >= 0.5;

/** Knob `combat.faceFoeV1` (coordinator, 2026-12-28; new feel, on, so it can be switched off): 1 = a standing fighter with no lock turns to who it
 *  swings at, and a press kept inside a string goes to the foe the stick points at; 0 = it swings the way it stood, and the kept press goes to the
 *  nearest, as before. */
export const FACE_FOE_V1 = 1;
export const faceFoeOn = (): boolean => feel('combat.faceFoeV1', FACE_FOE_V1) >= 0.5;

/** What a caster is doing, as magic/cast.ts keeps it (CasterState fits). */
export interface CastRead { casting: { shape: SpellShape; castSec: number } | null; castT: number; holding: unknown; casts: number }
const casters = new WeakMap<AdventureActor, CastRead>();
/** magic/index.ts tells the look where a caster's record is (one line, once a body). */
export function noteCaster(a: AdventureActor, c: CastRead): void { if (casters.get(a) !== c) casters.set(a, c); }
export const castReadOf = (a: AdventureActor): CastRead | null => casters.get(a) ?? null;
const swungAt = new WeakMap<AdventureActor, AdventureActor | null>();
/** combat/index.ts tells the look who a swing was thrown at (one line, once a swing): the body turns to them. */
export function noteTarget(a: AdventureActor, t: AdventureActor | null): void { swungAt.set(a, t); }
export const targetOf = (a: AdventureActor): AdventureActor | null => swungAt.get(a) ?? null;
/** The way a standing body with no lock faces while it swings: at who it swings at (it used to hit them side-on or with its back). The
 *  movement system writes it (it owns the facing); null = leave it. */
export function swingYaw(a: AdventureActor): number | null {
  if (!faceFoeOn() || a.lock?.hard || !fightStateOf(a).move) return null;
  const t = targetOf(a);
  return t ? Math.atan2(t.pos.x - a.pos.x, t.pos.z - a.pos.z) : null;
}
