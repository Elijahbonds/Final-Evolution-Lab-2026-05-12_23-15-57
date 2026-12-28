/**
 * QUALITY PASS 18: a roaming foe's id says what it is (`roamer.<group>.<kind>.<n>`), so a view can dress it without holding
 * anything of the roaming state. Pure, and nothing else of the pass is imported here.
 */

import type { MonsterArchetype } from '../combat/monsters/defs';

const KINDS: readonly MonsterArchetype[] = ['brute', 'skitter', 'caster', 'flyer', 'swarm'];

export const roamerId = (group: number, kind: MonsterArchetype, n: number): string => `roamer.${group}.${kind}.${n}`;

/** The kind of body a roaming foe wears, or null when the id is not a roaming foe's. */
export function roamKindOf(id: string): MonsterArchetype | null {
  if (!id.startsWith('roamer.')) return null;
  const kind = id.split('.')[2] as MonsterArchetype;
  return KINDS.includes(kind) ? kind : null;
}
