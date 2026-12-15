/**
 * WORLDS COME BACK TO LIFE — what each world thins, hides and dims (lane/env-restore, 2026-12-14). The groups are matched by the names
 * the worlds' own builders give their meshes (measured on the rig: scripts/probes/env-restore/dump.mjs), so no other lane's file is
 * edited to take part. Every group is something that already exists in today's world; nothing is added.
 *
 *   Stonerise (World 1, Chapter 1)  people   the birds over the drops (art.world1Life), the warm motes round the party (desktop)
 *                                   glows    the lanterns along the way (the iron's lantern glow)
 *                                   bed      the wind
 *                                   signs    none to take: the arena's rims and its worn court lines are merged into the stone and the
 *                                            iron (one draw each), so they stay
 *   Venice                          people   the gulls, the watchers at the run (desktop crowd; a phone's few real bodies), the beach's
 *                                            strollers, cyclist and skater (desktop)
 *                                   signs    the shootaround (its shooters, rebounders, balls and the jogger; desktop): gone below 0.5,
 *                                            with its sounds
 *                                   glows    the park's lamp heads
 *                                   bed      the ocean; the far pickup games and the run's cheers scale with the people
 *                                            (the player's own footsteps never do)
 *                                   (the four hoops are the hub's doors and stay; their nets are part of the court kit's one mesh)
 *   The Sanctuary                   people   butterflies (two wings each), birds, motes in the light; the old tree's blossoms and the
 *                                            flower heads thin (the stems stay: a garden gone quiet, not bare)
 *                                   signs    the half court's painted lines (below 0.3) and its rim (below 0.25; the pole and the board
 *                                            stay, so nothing you walk into moves)
 *                                   glows    the shelter's paper lanterns
 *                                   bed      the breeze (art.sanctuarySound)
 *                                   (never touched: your partner and the residents — they are who you care for — the fruit, the
 *                                   basket, the play ball, any walk rule)
 *
 * THE HOOK FOR OTHER WORLDS (Lanternside's phase C7): `mountLife(scene, lights, spec)` with a `level()` from ./level.ts
 * (`lifeFromStory(worldId, story)` or `lifeFromFlags(flags, story)`), optional `weight()` (how much of the frame the place fills, e.g. by
 * the player's distance to a district) and the place's own groups. On the city, `HubExtension.life` (VeniceHubMode) replaces Venice's spec.
 */

import type { Scene } from '@babylonjs/core';
import type { LightRigHandle } from '@/lib/babylon/scene/LightRig';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { ADVENTURE_SAVE_KEY, deviceStorage } from '@/lib/babylon/adventure/save/deviceStore';
import { readAdventureSave } from '@/lib/babylon/adventure/save/save';
import { forcedLife, lifeSwitches, worldLife, type LifeWorld, type StoryProgressView } from './level';
import { mountWorldLife, type LifeBed, type LifeGroup, type WorldLife, type WorldLifeSpec } from './mount';

/**
 * The story's progress on this device, READ-ONLY: the raw device save parsed (the save module's own reader), nothing written — not even
 * the corrupt-copy backup the loader keeps (loadAdventureSave). Null when there is no save, no storage, or the document is refused.
 */
export function readDeviceStory(): StoryProgressView | null {
  try {
    const raw = deviceStorage()?.getItem(ADVENTURE_SAVE_KEY);
    if (!raw) return null;
    const r = readAdventureSave(raw, Date.now());
    return r.ok ? r.save.story : null;
  } catch { return null; }
}

/** A cue for the life around the player, at the life's people share (null: not played). The player's own footsteps never thin. */
export function lifeCue<O extends { volume: number }>(life: WorldLife | null | undefined, name: string, o: O): O | null {
  if (!life || name === 'thud') return o;
  const g = life.soundGain();
  if (g >= 1) return o;
  if (g <= 0.01) return null;
  return { ...o, volume: o.volume * g };
}

export const STONERISE_GROUPS: readonly LifeGroup[] = [
  { id: 'birds', match: /^w1art_birds$/, kind: 'people', thin: true, keep0: 0.2 },
];
export const STONERISE_GLOWS = /^w1art_iron_m$/;
export const STONERISE_PARTICLES = /^w1art_glints$/;

/** The shootaround (desktop): the court-life bodies stand at the scene's top level (CharacterPipeline.spawnNpc) and its balls. */
export const VENICE_SHOOTAROUND_AT = 0.5;
export const VENICE_GROUPS: readonly LifeGroup[] = [
  { id: 'gulls', match: /^venice_gulls$/, kind: 'people', thin: true, keep0: 0.34 },
  { id: 'watchers', match: /^__crowd_venice/, kind: 'people', thin: true },
  { id: 'locals', match: /^venice_local_(stroll_\d+|cyclist|skater)$/, kind: 'people', nodes: true },
  { id: 'shootaround', match: /^(__root___c\d+|venice_life_ball_.+)$/, kind: 'sign', showAt: VENICE_SHOOTAROUND_AT, topLevel: true, nodes: true },
];
export const VENICE_GLOWS = /^venice_lamp_mat$/;

export const SANCTUARY_GROUPS: readonly LifeGroup[] = [
  { id: 'butterflies', match: /^sanct_art_wings$/, kind: 'people', thin: true, per: 2 },
  { id: 'birds', match: /^sanct_art_birds$/, kind: 'people', thin: true, keep0: 0.34 },
  { id: 'motes', match: /^sanct_art_motes$/, kind: 'people', thin: true, keep0: 0.2 },
  { id: 'blossoms', match: /^sanct_art_tree_blooms$/, kind: 'people', thin: true, keep0: 0.3 },
  { id: 'flowers', match: /^sanct_art_heads$/, kind: 'people', thin: true, keep0: 0.4 },
  { id: 'lines', match: /^sanct_(key_[lrf]|arc)$/, kind: 'sign', showAt: 0.3 },
  { id: 'rim', match: /^sanct_rim$/, kind: 'sign', showAt: 0.25 },
];
export const SANCTUARY_GLOWS = /^sanct_art_lantern$/;

/** The sound kit's bed as a LifeBed: scaled only while a bed plays that nothing else drives (a stadium bed follows the momentum). */
export interface BedKit { ambientKind(): string | null; bedFollowsMomentum(): boolean; setAmbientLevel(level01: number): void }
export function kitBed(kit: BedKit): LifeBed {
  return {
    free: () => { const k = kit.ambientKind(); return !!k && k !== 'none' && !kit.bedFollowsMomentum(); },
    setLevel: (v) => kit.setAmbientLevel(v),
  };
}

/** Whether a world's life is mounted at all this load: the switch on, or a forced preview level. Off = nothing built, nothing read. */
export function lifeWanted(search?: string): boolean { return forcedLife(search) !== null || lifeSwitches().on; }

/** The target level for a world: the forced preview level, else the story under the switches. */
export function targetLife(world: LifeWorld, story: () => StoryProgressView | null): () => number {
  const forced = forcedLife();
  if (forced !== null) return () => forced;
  const sw = lifeSwitches();
  return () => worldLife(world, story(), sw);
}

/** Mount a world's life (the hook), publish the probe seam, and hand it back. */
export function mountLife(scene: Scene, lights: LightRigHandle | null | undefined, spec: WorldLifeSpec): WorldLife {
  const life = mountWorldLife(scene, lights, spec);
  ((scene.metadata ??= {}) as { felWorldLife?: WorldLife }).felWorldLife = life;
  if (typeof window !== 'undefined' && devOrAgentHooks()) (window as unknown as { __FEL_WORLD_LIFE__?: WorldLife }).__FEL_WORLD_LIFE__ = life;
  if (typeof console !== 'undefined') console.info(`[FEL-LIFE] ${spec.id}: mounted, target ${spec.level().toFixed(2)}`);
  return life;
}

/** Unpublish a world's probe seam (only its own). */
export function unmountLife(scene: Scene | null, life: WorldLife | null): void {
  if (!life) return;
  life.dispose();
  const md = scene?.metadata as { felWorldLife?: WorldLife } | null | undefined;
  if (md?.felWorldLife === life) delete md.felWorldLife;
  if (typeof window !== 'undefined') {
    const w = window as unknown as { __FEL_WORLD_LIFE__?: WorldLife };
    if (w.__FEL_WORLD_LIFE__ === life) delete w.__FEL_WORLD_LIFE__;
  }
}
