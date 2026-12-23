// playPhoneSet — the skatepark, the kart course and the carnival's trick gauntlet on a phone, drawn by a few meshes (lane/play-fixes, 2026-12-23).
//
// football-perf's two tools (footballPhoneSet.ts) for the three modes that stood over their phone rows over a whole game (docs/FEEL-PANEL.md,
// "play-fixes"): sideways the park drew 181 active meshes against 98, the course 146 against 80, the gauntlet 82 against 71. Nothing here is a
// feel number and nothing leaves the picture: the pieces keep their shadows, rays and collisions and only stop being drawn one by one
// (scene/staticSetMerge). The board, the karts and the events' balls are shadow movers from the start, so none is baked as scenery and re-draws
// every still caster when it first moves: the gauntlet's board did, one frame after the stage's own bake (313 draws in a frame against 255).
import { TimingTools } from '@babylonjs/core/Misc/timingTools';
import type { AbstractMesh, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { mountStaticSet, type StaticSetHandle } from '../scene/staticSetMerge';
import { GLOW_MATERIAL, GLOW_MESH } from '../scene/EmissiveGlow';
import { markShadowMover } from '../scene/ShadowCache';

/** perf.playPhoneSet: 1 = on the PHONE tier the park's, the course's and the gauntlet's still set is merged and their boards, karts and balls are shadow movers; 0 = as before. */
export const PLAY_PHONE_SET = 0;
export const playPhoneSetOn = (scene: Scene): boolean =>
  (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile' && feel('perf.playPhoneSet', PLAY_PHONE_SET) >= 0.5;

/** The still pieces by name, as rideWorlds, skatePlaza, KartTrack, VenueKit, venueStructureBuild and VenueProps build them. */
const PARK = /^(rail|bowl|ramp|funbox|stair|dh_lane|wall_|park_|plaza_|vs_|barrier|fence)/;
const COURSE = /^(venue_ground|wall_|race_world_ground|vs_|obs$|kart_(ramp|gantry|chev|check|finish|column|road))/;
/** The kit models' masters (VenueProps: thin-instanced, `<file>_primitiveN`, `<file>(Clone)`). */
const KIT = /(\(Clone\)|_primitive\d*)(_\d+)?$/;
export const PLAY_SETS = { skateboard: PARK, velocitykart: COURSE, gauntlet: PARK } as const;
export type PlaySet = keyof typeof PLAY_SETS;
/** Moved, shown or hidden in play: never merged, and never baked as still shadow casters. */
const MOVERS = /^(deck_|kart_body|kart_wheel|kart_exhaust|boostTrail|balloon|banana|missile|mine|shield|rail_patrol|carn_s?ball|reticle|coin$)/;
/** Never merged: a decal, a person's part, a scanned shell (its overlapping triangles round differently once baked). */
const LEFT_ALONE = /^(fel_|player_|acc_|Kit|Body|Hair|__)|(^|_)Mesh(_\d+)?$/;

/** The candidates. staticSetMerge judges each: only what is solid, still and plain is taken. */
export function playSetPieces(scene: Scene, which: PlaySet): AbstractMesh[] {
  const own = PLAY_SETS[which];
  return scene.meshes.filter((m) => !LEFT_ALONE.test(m.name) && !MOVERS.test(m.name) && !GLOW_MESH.test(m.name) && !(m.material && GLOW_MATERIAL.test(m.material.name))
    && (own.test(m.name) || (KIT.test(m.name) && (m as { hasThinInstances?: boolean }).hasThinInstances === true)));
}

/** On a phone: count these modes' moving pieces as shadow movers, the ones there now and the ones built later. Null when off. */
export function mountPlayShadowMovers(scene: Scene): { dispose(): void } | null {
  if (!playPhoneSetOn(scene)) return null;
  for (const m of scene.meshes) if (MOVERS.test(m.name)) markShadowMover(m);
  const born = scene.onNewMeshAddedObservable.add((m) => { if (MOVERS.test(m.name)) markShadowMover(m); });
  return { dispose: () => { scene.onNewMeshAddedObservable.remove(born); } };
}

/** Mount both once the mode's world stands, merging again when its late dressing (the kit models) has landed. Null when off. */
export function mountPlayPhoneSet(scene: Scene, which: PlaySet, dressing: Promise<unknown> | null = null): StaticSetHandle | null {
  const movers = mountPlayShadowMovers(scene);
  if (!movers) return null;
  const set = mountStaticSet(scene, which, () => playSetPieces(scene, which));
  (scene as unknown as { __felPlaySet?: unknown }).__felPlaySet = set;   // the A/B probe's seam
  let gone = false;
  const go = (): void => { if (!gone && !scene.isDisposed) set.add(); };
  const later = (): void => TimingTools.SetImmediate(go);   // a task later, as football's: LightRig gives the last-built pieces their shadow receiving in a task of its own
  void (dressing ?? Promise.resolve()).then(later, later);
  return { ...set, dispose() { gone = true; movers.dispose(); set.dispose(); } };
}
