/**
 * QUALITY PASS 17: the win-condition DATA. Which foes have an aura and can be finished, and which arenas declare a ring.
 * Nothing here is read unless its switch is on (combat/winSwitches.ts). Pure data.
 *
 * WHAT IS NOT HERE STAYS AS IT WAS. A foe that is not in WIN_FOES has no aura, no posture meter and cannot be finished:
 * the story's own bodies (the light spirit, the hoop's rim, a chapter's boss) are not listed, so a story fight is decided
 * by health alone until a chapter's author lists them. An arena that is not in ARENA_RINGS has no ring. The Battle
 * Royale has its storm circle and is not given a ring.
 *
 * assumption: every number is a starting value nobody has felt.
 */

import type { RingDef } from './winConditions';

export interface WinFoe {
  /** The aura that must be broken before this foe's health moves (0 = none). */
  aura: number;
}

/** By `MonsterDef.id` / `BossDef.id`: the five yard archetypes and the placeholder boss. */
export const WIN_FOES: Readonly<Record<string, WinFoe>> = {
  brute: { aura: 40 },
  skitter: { aura: 0 },
  caster: { aura: 20 },
  flyer: { aura: 0 },
  swarm: { aura: 0 },
  'boss.placeholder': { aura: 120 },
};

export function winFoeOf(defId: string): WinFoe | null {
  return Object.prototype.hasOwnProperty.call(WIN_FOES, defId) ? WIN_FOES[defId] : null;
}

/**
 * The first ring: the test yard's boss arena (world/sandbox.ts: z 198..250, the boss at z 228). A disc 18 m across its
 * radius, clear of the arena's walls by 8 m, so a body pushed over its edge is still on the yard's floor. The yard lets
 * the PLAYER be rung out too (it is the try-out yard): they are put back 10 m inside the ring's south edge.
 */
export const YARD_BOSS_RING: RingDef = {
  id: 'yard.boss',
  shape: { kind: 'disc', x: 0, z: 224, r: 18 },
  foes: 'all',
  player: true,
  restart: { x: 0, y: 0, z: 216 },
};

/** By world id (SandboxSpec.id, a story world's id). No story world is listed: story arenas are decided by health. */
export const ARENA_RINGS: Readonly<Record<string, readonly RingDef[]>> = {
  sandbox: [YARD_BOSS_RING],
};

const NONE: readonly RingDef[] = [];
export function ringsFor(worldId: string): readonly RingDef[] {
  return Object.prototype.hasOwnProperty.call(ARENA_RINGS, worldId) ? ARENA_RINGS[worldId] : NONE;
}
