// playPhoneSet — the skatepark, the kart course and the carnival's trick gauntlet on a phone, drawn by a few meshes (lane/play-fixes, 2026-12-23).
//
// football-perf's two tools (footballPhoneSet.ts) for the three modes that stood over their phone rows over a whole game (docs/FEEL-PANEL.md,
// "play-fixes"): sideways the park drew 181 active meshes against 98, the course 146 against 80, the gauntlet 82 and the fair between events 80 against 71. Nothing here is a
// feel number and nothing leaves the picture: the pieces keep their shadows, rays and collisions and only stop being drawn one by one
// (scene/staticSetMerge). The board, the karts and the events' balls are shadow movers from the start, so none is baked as scenery and re-draws
// every still caster when it first moves: the gauntlet's board did, one frame after the stage's own bake (313 draws in a frame against 255).
import { TimingTools } from '@babylonjs/core/Misc/timingTools';
import type { AbstractMesh, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { SET_PREFIX, mountStaticSet, type StaticSetHandle } from '../scene/staticSetMerge';
import { OCCLUDER_MAX_RADIUS_M, OCCLUDER_MIN_RADIUS_M } from '../core/OccluderFade';
import { GLOW_MATERIAL, GLOW_MESH } from '../scene/EmissiveGlow';
import { markShadowMover } from '../scene/ShadowCache';

/** perf.playPhoneSet: 1 = on the PHONE tier the park's, the course's, the gauntlet's and the fair's still set is merged and their boards, karts and balls are shadow movers; 0 = as before. */
export const PLAY_PHONE_SET = 1;
export const playPhoneSetOn = (scene: Scene): boolean =>
  (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile' && feel('perf.playPhoneSet', PLAY_PHONE_SET) >= 0.5;

/** The still pieces by name, as rideWorlds, skatePlaza, KartTrack, VenueKit, venueStructureBuild, carnivalFx and VenueProps build them. */
const PARK = /^(rail|bowl|ramp|funbox|stair|dh_lane|wall_|park_|plaza_|vs_|barrier|fence)/;
const COURSE = /^(venue_ground|wall_|race_world_ground|vs_|obs(_|$)|plant_|grass_|kart_(ramp|gantry|chev|check|finish|column|road))/;
const FAIR = /^(vs_|lpost|podium|plant_|carn_(booth|awning|sign|tent|court_wheel_legs|marquee_frame))/;
/** The kit models' masters (VenueProps: thin-instanced, `<file>_primitiveN`, `<file>(Clone)`). */
const KIT = /(\(Clone\)|_primitive\d*)(_\d+)?$/;
/** `cells`: what the camera can fade (core/OccluderFade) is merged a quarter of the ground at a time. One faded piece puts its whole mesh back
 *  to being drawn a piece at a time, and with the park as one mesh that was 115 active against 98 for a second as the camera passed a rail. */
export const PLAY_SETS = { skateboard: { own: PARK, cells: true }, velocitykart: { own: COURSE, cells: false }, gauntlet: { own: PARK, cells: true }, fair: { own: FAIR, cells: false } } as const;
export type PlaySet = keyof typeof PLAY_SETS;
/** Moved, shown or hidden in play: never merged, and never baked as still shadow casters. */
const MOVERS = /^(deck_|board$|boostPad|kart_body|kart_wheel|kart_exhaust|boostTrail|balloon|banana|missile|mine|shield|rail_patrol|carn_s?ball|reticle|coin$)/;
/** Never merged: a decal, a person's part, a scanned shell (its overlapping triangles round differently once baked). */
const LEFT_ALONE = /^(fel_|player_|acc_|Kit|Body|Hair|__)|(^|_)Mesh(_\d+)?$/;

/** The candidates. staticSetMerge judges each: only what is solid, still and plain is taken. */
export function playSetPieces(scene: Scene, which: PlaySet): AbstractMesh[] {
  const { own } = PLAY_SETS[which];
  return scene.meshes.filter((m) => !LEFT_ALONE.test(m.name) && !MOVERS.test(m.name) && !GLOW_MESH.test(m.name) && !(m.material && GLOW_MATERIAL.test(m.material.name))
    && (own.test(m.name) || (KIT.test(m.name) && (m as { hasThinInstances?: boolean }).hasThinInstances === true)));
}
/** Which merge a piece goes to: 0 (never faded: thin copies, the very small and the very large), or 1-4, the quarter it stands in. */
export function playSetCell(m: AbstractMesh): number {
  const b = m.getBoundingInfo().boundingSphere;
  if ((m as { hasThinInstances?: boolean }).hasThinInstances || b.radiusWorld < OCCLUDER_MIN_RADIUS_M || b.radiusWorld > OCCLUDER_MAX_RADIUS_M) return 0;
  return 1 + (b.centerWorld.x >= 0 ? 1 : 0) + (b.centerWorld.z >= 0 ? 2 : 0);
}

/** On a phone: count these modes' moving pieces as shadow movers, the ones there now and the ones built later. Null when off. */
export function mountPlayShadowMovers(scene: Scene): { dispose(): void } | null {
  if (!playPhoneSetOn(scene)) return null;
  const moves = (m: AbstractMesh): boolean => MOVERS.test(m.name) || m.billboardMode !== 0;   // what faces the camera turns with it
  for (const m of scene.meshes) if (moves(m)) markShadowMover(m);
  const born = scene.onNewMeshAddedObservable.add((m) => { if (moves(m)) markShadowMover(m); });
  return { dispose: () => { scene.onNewMeshAddedObservable.remove(born); } };
}

type Stats = ReturnType<StaticSetHandle['stats']>;
const NONE: Stats = { batches: 0, on: 0, pieces: 0, looks: 0, why: [], left: [] };
const sum = (a: Stats, b: Stats): Stats => ({ batches: a.batches + b.batches, on: a.on + b.on, pieces: a.pieces + b.pieces, looks: a.looks + b.looks, why: [...a.why, ...b.why], left: [...a.left, ...b.left] });

export interface PlaySetHandle extends StaticSetHandle {
  /** Merge now and compile the merged meshes while this stage is the one that is up (a parked stage's paints are frozen with the fog of its own
   *  load; compiled later, under the fair's fog, the merged mesh no longer matched them and stood down). Gives up quietly after `ms`. */
  ready(ms?: number): Promise<void>;
}
/** Mount both once the mode's world stands, merging again when its late dressing (the kit models) has landed. Null when off. */
export function mountPlayPhoneSet(scene: Scene, which: PlaySet, dressing: Promise<unknown> | null = null): PlaySetHandle | null {
  const movers = mountPlayShadowMovers(scene);
  if (!movers) return null;
  const sets = (PLAY_SETS[which].cells ? [0, 1, 2, 3, 4] : [-1]).map((c) =>
    mountStaticSet(scene, c < 0 ? which : `${which}${c}`, () => playSetPieces(scene, which).filter((m) => c < 0 || playSetCell(m) === c)));
  let gone = false;
  const go = (): void => { if (!gone && !scene.isDisposed) for (const s of sets) s.add(); };
  const later = (): void => TimingTools.SetImmediate(go);   // a task later, as football's: LightRig gives the last-built pieces their shadow receiving in a task of its own
  void (dressing ?? Promise.resolve()).then(later, later);
  const handle: PlaySetHandle = {
    add: () => sets.reduce((n, s) => n + s.add(), 0),
    hold: (off) => { for (const s of sets) s.hold(off); },
    stats: () => sets.map((s) => s.stats()).reduce(sum, NONE),
    async ready(ms = 3000) {
      await new Promise<void>((r) => { setTimeout(r, 0); });
      go();
      const mine = scene.meshes.filter((m) => m.name.startsWith(`${SET_PREFIX}${which}`));
      for (let t = 0; t < ms && !gone && !scene.isDisposed && !mine.every((m) => m.isDisposed() || m.isReady(true)); t += 25) await new Promise<void>((r) => { setTimeout(r, 25); });
    },
    dispose() { gone = true; all.delete(handle); movers.dispose(); for (const s of sets) s.dispose(); },
  };
  // the A/B probe's seam: every set standing in this scene (the carnival has two, the fair's and the gauntlet's) as one
  const sc = scene as unknown as { __felPlaySets?: Set<PlaySetHandle>; __felPlaySet?: unknown }, all = (sc.__felPlaySets ??= new Set());
  all.add(handle);
  sc.__felPlaySet = { hold: (off: boolean) => { for (const h of all) h.hold(off); }, stats: () => [...all].map((h) => h.stats()).reduce(sum, NONE) };
  return handle;
}
