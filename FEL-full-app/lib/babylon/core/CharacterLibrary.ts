// CharacterLibrary — the ONLY way modes create humanoids. Baked-clip GLBs,
// cached containers, per-spawn animator + tint/scale variance (mob variety).

import '@babylonjs/loaders/glTF';                       // REQUIRED for .glb — without it .glb loads fail
import {
  Color3, PBRMaterial, SceneLoader, StandardMaterial, Vector3,
} from '@babylonjs/core';
import type {
  AbstractMesh, AssetContainer, Scene, Skeleton, TransformNode,
} from '@babylonjs/core';
import { CharacterAnimator } from '../anim/CharacterAnimator';
import { sanitizeImportedGroups, neverBindPose } from '../anim/importSanitizer';
import { registerAuthoredClips } from '../anim/authored';
import { CLIP_ALIASES } from '../anim/clipAliases';
import { registerMirroredClips, DANCE_ALIASES, SPAWN_MIRROR_BASES } from '../anim/mirrored-clips';
import { installSafePlay } from '../anim/clipRegistry';
import { resolveIdentity, applyIdentity, applyProportions, tintGuestKit, whitenGi, type PlayerIdentity } from './playerIdentity';
import { SkinningGuard } from '../anim/SkinningGuard';
import { gateContainerRig } from '../anim/rigNormalize';
import { solveArmsDown } from '../anim/restPose';           // M69: E25 finish
import { applyRestPoseToSkeleton } from '../anim/restPoseApply';
import { snapToGround } from './groundSnap';                // M69: feet-on-court
import { PROCEDURAL_CHARACTERS } from '../characters/CharacterProvider';
import { spawnProceduralAthlete } from '../characters/ProceduralAthlete';
import { rosterUrlFor, normalizeHeroUrl, DEFAULT_HERO_URL, takeRivalRotation } from './athleteRoster';
import { KIT_BODY_URL, bodyUrlForTier } from './heroBody';
import { bodyFileForTier, lodFileFor } from './autoLod';
import { faceMorphLoadUrl, kitOfFaceMorphCopy } from './faceMorphSwitch';
import { lookNeedsFaceCopy } from './faceMorphs';
import { stampSilhouette } from './heightSilhouette';
import { kitOfSilhouetteCopy } from './heightSilhouetteSwitch';
import { clothingFabricOn, fabricLoadUrl, phoneFullBodiesOn, withoutFabric } from './clothingFabricSwitch';
import { anatomicalSculptLoadUrl, anatomicalSculptOn, sourceOfAnatomicalSculptCopy, withoutAnatomicalSculpt } from './anatomicalSculptSwitch';
import { mountStylizedShading, type StylizedShadingHandle } from './stylizedShading';
import { phoneLightTry } from './phoneLightTry';
import { mountCleanRigging, type CleanRiggingHandle } from './cleanRigging';
import { faceMorphsIn, movesLocked, heroFloorOn } from './cleanRiggingSwitch';
import { mountMuscleDeformation, type MuscleDeformationHandle } from './muscleDeformation';
import { isStandardFrame, playContextOf } from './playFrame';
import { mountAutoLodDistance } from './autoLodDistance';
import { mountClothSway } from './clothSway';
import { mountClothArms } from './clothArms';   // lane/cloth-bar: art.clothArms
import { clothGiOn, standsOn } from './clothTailored';   // lane/cloth-bar: art.clothGi
import { useSelfHostedKtx2 } from './ktx2Decoder';
import { loadGarmentSets, prefetchGarmentSets } from './kitGarmentSet';
import { demoModelFlags, isCoachHairName, type PlayerBodyContext } from './demoModels';
import { signedOutVisitor } from './visitor';
import { installOpponentMotion, HERO_CAPTURE } from '../anim/opponentMotion';
import { cleanerFor, swapsClips } from '../anim/cleanClips';   // lane/motion-bar
import { readyOwnMoves } from '../anim/ownMoves';   // lane/motion-bar
import { MoveVersions } from '../anim/moveVersions';   // lane/motion-bar
import { applyInertialBlend } from '../anim/inertialize';   // GAMEPLAY-CLEAN P6
import { installStyleMotion } from '../anim/styleMotion';
import { pickedVocab } from '../combat/styleVocab';
/** The modes a picked fighting style's moves play in (The Hundred + the versus fights). */
/** lane/cloth-bar: the karate cast is listed as `karate_vs` while the match calls itself `karate-vs`, so it drew from everybody. With the gi on it draws from its cast (they have one); off, as before. */
const castMode = (modeId: string | undefined): string | null => (clothGiOn(modeId) ? 'karate_vs' : modeId ?? null);
const STYLE_FIGHT_MODES: ReadonlySet<string> = new Set(['karate', 'karate_vs', 'mixedcombat', 'duel', 'showdown']);
import { applySkinShading } from './skinShading';
import { applySkinOthers } from './skinOthers';
import { bodyFor, isHeroOneUrl, placeOf, readHeroOne, type BodyAnswer } from './playerBody';   // lane/hero-closet: which body a player wears, one answer for every door
import { dressHeroOne, isDressed, scalpAsMade } from './heroOneDress';
import { bringClothes } from './finishedClothes';   // lane/closet-clothes
import { canPaint } from './heroOnePaint';
import { canFor, ownsCut } from './heroOneWho';
import { capHeroMaps } from '../scene/heroMapCap';   // lane/swap-in (art.heroMaps)
import { finishHeroOne, steadyShapes, isFinishedBody, markFinished } from './heroOne';   // lane/hero-one (art.heroOne)
import { castOneUrl, hideUnderBody, isCastOneUrl, readCastOne } from './castOne';   // lane/cast-one (art.castOne)
import { isOwnerOneUrl, ownerOneScales } from './ownerOne';   // lane/owner-one (art.ownerOne)
import { readRivalsOne, readStoryOne, storyOneHere, shadeLook, RIVAL_CAN, rivalIdentity, rivalOneKey, rivalOneUrl } from './rivalsOne';   // lane/cast-24 (art.rivalsOne)
import { installRigExtras, readRigExtras, rigFileFor } from '../anim/rigExtras';   // lane/rig-bar
import { softenSkinEdge } from './skinEdge';   // lane/cast-one: finished bodies only
import { attachAccessories, lookFor, bakedLook, type AccessorySet } from './accessories';
import { ownMaterials } from './mirrorLook';   // models-q: a second body in the player's own look
import { optOutAccessories, playerWearsOwnAccessories } from './playerAccessories';
import { fitForName, wearFit } from './fits';
import { applyNpcVariety } from './npcVariety';   // lane/variety-presentation: builds, shoes and one more piece for the court's NPCs
import { syncShape } from '../creator/shape/renderShape';   // (the Creator's own shape renderer, for the NPC builds)
import { applyKit } from './kit';
import { attachContactShadow } from '../visual/contactShadow';
import { applyHairStyle, DEFAULT_HAIR_STYLE, HAIR_KEY_TO_STYLE, hideKitCoachHair } from './hairStyles';
import { defaultFace } from '../../closet/wearable-catalog';
import { mountSecondaryMotion, type SecondaryMotionHandle } from '../anim/SecondaryMotion';
import { mountFootPlanting } from '../anim/FootPlanting';
import { mountBodyMerge, type BodyMergeHandle } from './bodyMerge';
import { guardSharedSkinning } from './sharedSkinGuard';   // lane/models-p (F11)
import { mountArtPlayers, type ArtPlayersHandle } from './artPlayersMount';
import { isOn, readFaceRig } from './artPlayers';   // players-cc0
import { prefetchFaceRig } from './faceRig';   // art-p1 (2026-12-04): eyes, hair flow, brows
import type { QualityTier } from '../scene/QualityTier';

// art-pipeline: Babylon's KTX2 decoder from this site, never its CDN (the body LOD files' maps; owner 2026-12-04)
useSelfHostedKtx2();

// M28 dance: make dance clip ids resolvable and pre-build mirrored variants once.
Object.assign(CLIP_ALIASES, DANCE_ALIASES);

export interface SpawnedCharacter {
  id: string;
  root: TransformNode;
  meshes: AbstractMesh[];
  skeleton: Skeleton;
  animator: CharacterAnimator;
  /** Phase 2 "alive" layer (breathing, weight shift, head look-at). GLB path
   *  only; modes call `secondary?.setLookTarget(() => ball.position)`. */
  secondary?: SecondaryMotionHandle;
  /** Present only on a `deferHeroCapture` player spawn: builds the player's captured hoops / fight / dunk clips and routes
   *  plays through them (what spawn otherwise does itself). Idempotent; call before the first clip a capture can replace. */
  installHeroCapture?: () => void;
  dispose(): void;
}

export interface SpawnOpts {
  position?: Vector3;
  yawRad?: number;
  tint?: string;            // hex — mob/team variety
  /** The roster pick's seed when it should not be the tint (2026-10-16: a 3v3 team shares one jersey tint, so its three
   *  bodies hashed to ONE person; each body passes its own seed and the team still wears one colour). Default: the tint. */
  rosterSeed?: string;
  /** Who this is, for the accessory deal: a rival's name gets their signature, anything else gets a look it keeps. */
  name?: string;
  /** An explicit accessory set (implies accessories on). */
  look?: AccessorySet;
  /** Opt IN to the accessory layer. Off by default until its rig-relative sizing lands — see the note at the call. */
  accessories?: boolean;
  accent?: string;          // M110 — override kit accent (procedural path)
  skinTone?: string;        // M110 — override skin tone (procedural path)
  hairColor?: string;       // M110 — override hair colour (procedural path)
  shoeColor?: string;       // M110 — override shoe colour (procedural path)
  scale?: number;           // 0.92–1.08 for mob variance
  startClip?: string;       // default 'idle_stand'
  modeId?: string;          // M42: tags [FEL-ANIM] MISSING CLIP warnings with the calling mode
  identity?: boolean;       // default true — set false when the CALLER applies identity (CharacterPipeline.spawnPlayer), or everything skins twice
  /** EVERYONE-BODY-MOCAP-OPPONENTS (2026-09-14): who this body is. Omit and the library decides (see decideRole): a
   *  tinted spawn is an opponent; an untinted hero spawn is the PLAYER unless the scene already has a live, enabled
   *  player — then it is an opponent. Pass it only where that rule cannot see the intent (a preview that spawns the
   *  next body before disposing the last). */
  role?: 'player' | 'opponent';
  /** DEMO-SPEED (2026-10-27): leave the player's captured clips (HERO_CAPTURE) unbuilt at spawn and hand the caller
   *  `installHeroCapture` instead. For the library stage, whose idle and exercise loops no capture replaces: building the
   *  captures was ~0.4 s of the spawn on the phone profile, before the first frame of a squat that never plays one. */
  deferHeroCapture?: boolean;
  /** lane/improve-hoops phase 3: build only the clips this filter passes (the authored clips and the captures). For a body that only
   *  ever plays a few (an onlooker: visual/onlookerClips.ts). Omitted: every clip in the scene's scope, as before. */
  clipFilter?: (name: string) => boolean;
  /** lane/perf-carry (coast_zone phone row): on the phone tier this body loads its LOD set by autoLod's rule (a roster body: LOD2,
   *  its KTX2 maps) whatever `perf.autoLod` says. For a background body only (the Coast's townsfolk, `coast.townsfolkLod`); a body
   *  with no set, or any other tier, loads as before. Omitted: as before. */
  phoneLod?: boolean;
  /** lane/fight-b (perf.hordeBakedBody): do not mount the body merge (bodyMerge.ts); the caller draws this body its own way (combat/hordeBody).
   *  Omitted: as before. */
  noMerge?: boolean;
  /** lane/models-q (Chapter 2's shadow rival, a mirror of you): this body wears THE PLAYER'S OWN LOOK, a second time: their file (the
   *  one resolveIdentity names), their Closet identity, their accessories, on its own copy of every material (mirrorLook.ts), so nothing
   *  done to it reaches the player's. It is still an opponent (its motion; never counted as the player), and never a roster body. Only
   *  a hero spawn; do not pass a tint with it. Omitted: as before. */
  playerLook?: boolean;
  /** lane/hero-closet (a preview: the Closet, the Creator, the venue Studio's cast): the player's look as it is being edited, not the saved one. It decides the body
   *  (playerBody.ts) and a finished body is put on wearing it; on today's body the caller applies it, as before (`wear`). With DEFAULT_HERO_URL. */
  wears?: PlayerIdentity;
  /** lane/hero-closet: the player on TODAY'S body even where the finished one stands: for what is placed on that body's own skin (the Muscles tab,
   *  the Closet's paint and parts tools). Omitted, or art.heroOne at 0: as before. */
  todayBody?: boolean;
  /** lane/skin-true (ui.skinOthers): one of the crowd, nobody you play with or against: the skin of before. */
  onlooker?: boolean;
}

/** DEMO-MODELS-1 v2: the spawn's body context (demoModels.PlayerBodyContext), said by the scene, never by the URL. Only a scene the
 *  harness stamped for /try's known-guest dunk mount (ModeHarness `felTryDunkGuest`), with the host's signed-out word still
 *  standing, is the /try dunk demo; every other scene — the exercise and anatomy stages build their own and never stamp it — is
 *  'other', so setting 4 cannot reach them. */
export function playerBodyContextOf(scene: Scene): PlayerBodyContext {
  const md = scene.metadata as { felTryDunkGuest?: unknown; felModeId?: unknown } | undefined;
  return md?.felTryDunkGuest === true && md.felModeId === 'dunk' && signedOutVisitor() ? 'tryDunkGuest' : 'other';
}

// ── WHO IS THE PLAYER (EVERYONE-BODY-MOCAP-OPPONENTS, 2026-09-14) ───────────────────────────────────────────────────
// The owner saw two of himself in a dunk duel: P2 spawned untinted on the hero URL and got the hero's own file. The rule
// used to live in each mode (pass a tint or get a clone); it lives here now. Per scene, the live player bodies; a body
// that is disposed, or hidden (the carnival hides its hub host while an event spawns its own player), no longer counts.
const livePlayers = new WeakMap<Scene, Set<TransformNode>>();
const opponentSeq = new WeakMap<Scene, number>();
/** The roster bodies standing in each scene (one person per body; see spawn). */
const dealtBodies = new WeakMap<Scene, Set<string>>();
/** One rival rotation per scene, i.e. per match (asset-polish 2026-10-05): taken the first time the scene spawns an
 *  opponent and held for the rest of it, so every body in this match is consistent and the NEXT match is shifted. */
const sceneRotation = new WeakMap<Scene, number>();
function rotationFor(scene: Scene): number {
  let r = sceneRotation.get(scene);
  if (r === undefined) { r = takeRivalRotation(); sceneRotation.set(scene, r); }
  return r;
}
/** Count `root` as a live player body in `scene` until it is disposed or hidden. */
export function trackPlayerBody(scene: Scene, root: TransformNode): void {
  let set = livePlayers.get(scene); if (!set) { set = new Set(); livePlayers.set(scene, set); } set.add(root);
}
function hasLivePlayer(scene: Scene): boolean {
  const set = livePlayers.get(scene); if (!set) return false;
  for (const r of set) { if (r.isDisposed()) { set.delete(r); continue; } if (r.isEnabled()) return true; }
  return false;
}
export function decideRole(scene: Scene, heroRequest: boolean, opts: Pick<SpawnOpts, 'role' | 'tint'>): 'player' | 'opponent' {
  if (opts.role) return opts.role;
  if (opts.tint) return 'opponent';
  return heroRequest && hasLivePlayer(scene) ? 'opponent' : 'player';
}

// M30 fix: instantiateModelsToScene's rename suffixes AnimationGroup names too
// (guard -> guard_c58), which broke EVERY alias lookup in EVERY mode. We strip
// this suffix off the groups post-instantiation so aliases resolve again.
const SUFFIX = /_c\d+$/;
// Keyed by SCENE, then URL. An AssetContainer belongs to the scene that loaded
// it; a cache keyed by URL alone handed a container from a DISPOSED scene to
// the next one — the shipping hosts mount twice under React's dev double-mount
// and any player who leaves a mode and comes back does the same — and the
// second spawn died on a disposed root ("Cannot read properties of undefined
// (reading 'getChildMeshes')", threepoint on /play, retried five times) or
// produced a rig whose bones never moved (the "char_120" skinning stall).
// A WeakMap lets a disposed scene's containers go with it.
const containers = new WeakMap<Scene, Map<string, Promise<AssetContainer>>>();
function containersFor(scene: Scene): Map<string, Promise<AssetContainer>> {
  let m = containers.get(scene);
  if (!m) {
    m = new Map(); containers.set(scene, m);
    // OOM-HYGIENE (2026-09-07): a container's meshes, geometry, textures and clips sit OUTSIDE the scene's arrays, so
    // scene.dispose() never frees them — they lived exactly as long as the Scene object, and anything that kept a
    // disposed scene reachable (a mode's last spawn, Babylon's floating-origin holder) kept the whole GLB with it.
    scene.onDisposeObservable.addOnce(() => { releaseContainers(m!); containers.delete(scene); });
  }
  return m;
}
function releaseContainers(m: Map<string, Promise<AssetContainer>>): void {
  for (const p of m.values()) void p.then((c) => { try { c.dispose(); } catch { /* a container from a lost context */ } }, () => undefined);
  m.clear();
}
let spawnCounter = 0;

/** '/models/elijah-hero.glb' → { rootUrl: '/models/', filename: 'elijah-hero.glb' }.
 *  Babylon rejects a leading-slash filename with an empty rootUrl
 *  ("BJS - Wrong sceneFilename parameter") — the live dunk crash. Split it. */
function splitUrl(url: string): { rootUrl: string; filename: string } {
  const i = url.lastIndexOf('/');
  if (i < 0) return { rootUrl: './', filename: url };
  return { rootUrl: url.slice(0, i + 1), filename: url.slice(i + 1) };
}

/** DEMO-SPEED (2026-10-27): a User Timing mark (the GLB's load and parse, on a phone's profile); never throws. */
function userMark(name: string, url: string): void { try { performance.mark(name, { detail: url }); } catch { /* no User Timing */ } }

/** lane/art-on: the sculpted copies of the players' bodies were saved without the mark that says their skin takes the photographed skin maps, so a player's tone
 *  was painted flat over the wrong photograph. The layout is the source body's own (same points, same UVs), so the mark is put back as the file loads. */
function markSculptSkin(container: AssetContainer): void {
  for (const m of container.materials) if (m.name === 'skin') m.metadata = { ...(m.metadata ?? {}), gltf: { ...(m.metadata?.gltf ?? {}), extras: { ...(m.metadata?.gltf?.extras ?? {}), felSkinUV: 'makehuman', felOwnRelief: true } } };
}

const COACH_HAIR_ROUGH = 0.78;
/** lane/art-on: the face-morph copy carries the coach's hairstyle (three 1024 maps, about 17 MB) beside the kit's own. On a phone in a match it is taken out of
 *  the loaded body when the player does not wear it: nobody can put it on until the next scene. When he does, the maps nobody will see go instead: the kit's
 *  own six hairstyles' colours, and the coach hair's two surface maps (its roughness is even: 0.78 through the map), so that this look too stays inside the phone rows. */
async function dropCoachHair(container: AssetContainer): Promise<void> {
  const id = await resolveIdentity().catch(() => null);
  if (id?.creator?.hair?.coachCoily === true) {
    for (const m of container.meshes) { const mat = m.material instanceof PBRMaterial ? m.material : null, coach = isCoachHairName(m.name); if (!mat || !(coach || /^Hair_/.test(m.name))) continue;
      if (coach) { mat.bumpTexture?.dispose(); mat.bumpTexture = null; mat.metallicTexture?.dispose(); mat.metallicTexture = null; mat.metallic = 0; mat.roughness = COACH_HAIR_ROUGH; }
      else { mat.albedoTexture?.dispose(); mat.albedoTexture = null; } }
    return;
  }
  for (const m of container.meshes.filter((x) => isCoachHairName(x.name))) m.dispose(false, true);
}

async function loadContainer(scene: Scene, asked: string): Promise<AssetContainer> {
  const url = rigFileFor(asked, readRigExtras(scene));   // lane/rig-bar (anim.rigExtras, 0 = the file asked for)
  const cache = containersFor(scene);
  let p = cache.get(url);
  if (!p) {
    const { rootUrl, filename } = splitUrl(url);
    userMark('fel-char:load', url);
    prefetchGarmentSets(url);   // kit-tight: the garment sets travel with the body, not after it (kitGarmentSet.ts)
    p = SceneLoader.LoadAssetContainerAsync(rootUrl, filename, scene)
      .then((container) => {
        userMark('fel-char:loaded', url);
        // GATE 0: normalize mixamorig-prefixed bones + reject non-conformant
        // rigs AT LOAD, before any spawn can freeze at bind pose. Runs once
        // per cached container; unprefixed rigs pass through untouched.
        gateContainerRig(container, url);
        // lane/kit-mac-jobs: the Blender-made garments (one-piece short, new jerseys) go into a kit body's container before any
        // spawn is cloned from it, when their knobs are on (kitGarmentSet.ts); off, nothing is fetched. Never throws.
        if (sourceOfAnatomicalSculptCopy(url)?.includes('/fel-kit-')) markSculptSkin(container);
        const light = kitOfFaceMorphCopy(url) && lightBodies(scene);   // lane/art-on
        return Promise.all([loadGarmentSets(container, url), light ? dropCoachHair(container) : null]).then(() => container);
      })
      .catch((e) => {
        cache.delete(url);                               // allow retry after a failure
        throw new Error(`[FEL-CHAR] failed to load "${url}": ${e?.message ?? e}`);
      });
    cache.set(url, p);
  }
  return p;
}

/** Pass 4 phase 9 (2026-09-04): the mobile tier's hero file. Same nodes, skin, joints, weights, morphs and clips as
 *  fel-hero.glb — only the textures differ: skin at 1024², every other map (six hair styles, two jerseys, two shoes,
 *  shorts, eyes) at 512² (`scripts/avatar/import-mpfb.mts <in> <out> --textures-only`). Measured before this: the
 *  desktop file's fifteen maps were 96 MB of GPU memory in EVERY mode that spawns the untinted hero, on both tiers
 *  (the probe's old scene.textures basis could not see them); the mobile file is 24 MB. Only the player bodies
 *  are swapped (the scan and, since DEMO-SPEED-2, the kit bodies: heroBody bodyUrlForTier) — any other file loads as
 *  asked, and the desktop tier's look is untouched. */
// Ship Pass 6: the scan's decimated bake (54k verts, 1K textures); DEMO-SPEED-2 (2026-10-28): the kit bodies' phone files
// (skin 1024², the rest 512²). The files and the one rule live in heroBody.ts (bodyUrlForTier), so the library stage's early
// fetch asks for the same file; DEFAULT_HERO_URL is SCAN_BODY_URL (heroBody.test holds both spellings).
function tierOf(scene: Scene): QualityTier { return (scene.metadata?.felTier as QualityTier | undefined) ?? 'desktop'; }
// lane/art-pipeline (art plan phase 2, `perf.autoLod`): on the phone tier a body with a built LOD set loads its LOD1 (the player) or
// LOD2 (everyone else) instead (autoLod.ts bodyFileForTier); every other body, tier and the knob off: bodyUrlForTier as before.
function heroUrlForTier(url: string, scene: Scene, role: 'player' | 'opponent' = 'player', phoneLod = false): string {
  // lane/perf-carry (coast_zone phone row): a background body that asks for it (SpawnOpts.phoneLod) takes autoLod's phone rule
  // whatever perf.autoLod says; every other body: bodyFileForTier exactly as before
  if (phoneLod) return lodFileFor(url, bodyUrlForTier(url, tierOf(scene)), role, tierOf(scene), 1);
  // models-p (perf.autoLodRows): the scene's mode rides along, so the rule can be on in the modes whose phone rows were measured to hold.
  return bodyFileForTier(url, tierOf(scene), role, (scene.metadata?.felModeId as string | undefined) ?? null);
}
/** The hero for this scene's tier, falling back to the requested file if the tier's variant will not load — a
 *  texture variant can never brick a spawn (the roster's rule). */
async function loadHero(scene: Scene, url: string, role: 'player' | 'opponent' = 'player', phoneLod = false): Promise<{ container: AssetContainer; url: string }> {
  const picked = heroUrlForTier(url, scene, role, phoneLod);
  // Quality Phase 2 face morphs: with ui.closetFaceMorphs on, a kit body loads its face-morph copy, and a kit LOD file the
  // face-morph copy of that same LOD level; off, the file as picked.
  // lane/art-on (ui.phoneFullBodies 0): on a phone outside the builder, only for a player whose look uses it (the look is already read by now: spawn asked which body).
  const light = lightBodies(scene);
  const look = light && faceMorphsIn(scene) && role === 'player' ? await resolveIdentity().catch(() => null) : null;
  // the owner's lock on the contest, the Physics Arena and Karate Endless (cleanRiggingSwitch.movesLocked): the body as it is today, not its sculpted copy, whose resting joints are up to 0.002 mm off
  const own = (u: string): string => (movesLocked(scene) ? withoutAnatomicalSculpt(u) : u);
  const tiered = own(faceMorphLoadUrl(picked, light ? lookNeedsFaceCopy(look) : faceMorphsIn(scene)));
  // Quality Phase 2 height silhouette: ranked and standard-frame scenes keep the body file they load today.
  const silSource = kitOfSilhouetteCopy(tiered);
  if (silSource && isStandardFrame(playContextOf(scene.metadata))) {
    // Quality Phase 2 clothing fabric: the plain body, in its fabric copy while ui.clothingFabric is on.
    const plain = own(anatomicalSculptLoadUrl(fabricLoadUrl(silSource)));
    try { return { container: await loadContainer(scene, plain), url: plain }; }
    catch (e) { console.warn(`[FEL-CHAR] body "${plain}" unavailable, using "${picked}": ${(e as Error)?.message ?? e}`); }
    if (plain !== silSource) {
      try { return { container: await loadContainer(scene, silSource), url: silSource }; }
      catch (e) { console.warn(`[FEL-CHAR] body "${silSource}" unavailable, using "${picked}": ${(e as Error)?.message ?? e}`); }
    }
    // Quality Phase 2 clothing fabric (Cyber N-1): if the plain body will not load, fall back to non-silhouette picked/url
    // (or silSource if both were direct .silhouette URLs), stripping .fabric when off — never load a .silhouette copy in ranked/standard-frame.
    const fallbacks = [picked, url, silSource]
      .map((u) => (anatomicalSculptOn() ? u : withoutAnatomicalSculpt(u)))
      .map((u) => (clothingFabricOn() ? u : withoutFabric(u)))
      .filter((u, i, all) => all.indexOf(u) === i && !kitOfSilhouetteCopy(u));
    for (let i = 0; i < fallbacks.length; i++) {
      const f = fallbacks[i];
      if (i === fallbacks.length - 1) return { container: await loadContainer(scene, f), url: f };
      try { return { container: await loadContainer(scene, f), url: f }; }
      catch (e) { console.warn(`[FEL-CHAR] tier hero "${f}" unavailable, using "${url}": ${(e as Error)?.message ?? e}`); }
    }
    return { container: await loadContainer(scene, silSource), url: silSource };
  }
  if (tiered !== picked) {
    try { return { container: await loadContainer(scene, tiered), url: tiered }; }
    catch (e) { console.warn(`[FEL-CHAR] face-morph body "${tiered}" unavailable, using "${picked}": ${(e as Error)?.message ?? e}`); }
    const unfabric = withoutFabric(withoutAnatomicalSculpt(tiered));
    if (clothingFabricOn() && unfabric !== tiered && unfabric !== picked) {
      try { return { container: await loadContainer(scene, unfabric), url: unfabric }; }
      catch (e) { console.warn(`[FEL-CHAR] body "${unfabric}" unavailable, using "${picked}": ${(e as Error)?.message ?? e}`); }
    }
    const unsil = kitOfSilhouetteCopy(tiered);
    if (unsil && unsil !== picked) {
      try { return { container: await loadContainer(scene, unsil), url: unsil }; }
      catch (e) { console.warn(`[FEL-CHAR] body "${unsil}" unavailable, using "${picked}": ${(e as Error)?.message ?? e}`); }
    }
    if (picked !== url) {
      try { return { container: await loadContainer(scene, picked), url: picked }; }
      catch (e) { console.warn(`[FEL-CHAR] tier hero "${picked}" unavailable, using "${url}": ${(e as Error)?.message ?? e}`); }
    }
    return { container: await loadContainer(scene, url), url };
  }
  if (tiered !== url) {
    try { return { container: await loadContainer(scene, tiered), url: tiered }; }
    catch (e) { console.warn(`[FEL-CHAR] tier hero "${tiered}" unavailable, using "${url}": ${(e as Error)?.message ?? e}`); }
  }
  return { container: await loadContainer(scene, url), url };
}

/** lane/hero-closet: the looks the finished body turned down in a scene (a hair style its head will not take): never asked twice. */
const heroRefused = new WeakMap<Scene, Set<string>>();
const refuse = (scene: Scene, id: PlayerIdentity): void => { const s = heroRefused.get(scene) ?? new Set<string>(); s.add(id.face.hairStyle); heroRefused.set(scene, s); };
/** A match or a hub, where the look a player came in with stays on. The profile and the workouts call themselves 'library'; the Closet and the Creator name nothing. */
/** lane/art-on: a phone's scene whose player is not being edited right now: a match, a workout, a lesson, the profile. In the Closet and the creator every slider must have its morph. */
const lightBodies = (scene: Scene): boolean => !phoneFullBodiesOn() && tierOf(scene) === 'mobile' && !/^(closet|creator)$/.test(String((scene.metadata as { felPlace?: unknown } | null)?.felPlace ?? ''));
const isModeScene = (scene: Scene): boolean => { const id = scene.metadata?.felModeId as unknown; return typeof id === 'string' && id !== 'library'; };
/** lane/cast-24: opponents whose finished body could not be dressed in this scene: they play in today's. */
const rivalRefused = new WeakMap<Scene, Set<string>>();
/** The device's size for the finished body: a small stage whose scene names no tier says it in `felHeroTier` (the Creator), so a phone gets the phone's file. */
const heroTierOf = (scene: Scene): string => { const t = (scene.metadata as { felHeroTier?: unknown } | null)?.felHeroTier; return typeof t === 'string' ? t : tierOf(scene); };
/** playerBody.bodyFor, with everything this scene and device add to the question. */
function answerFor(scene: Scene, id: PlayerIdentity | null, o: { live?: boolean; today?: boolean; /** art.heroOne and art.ownerOne as this one body reads them */ on?: number; own?: number } = {}): BodyAnswer {
  return bodyFor({
    id, place: placeOf(scene), tier: heroTierOf(scene), context: playerBodyContextOf(scene), flags: demoModelFlags(), live: o.live,
    paint: canPaint(scene.getEngine() as { isWebGPU?: boolean }), today: o.today || (!!id && id.body !== 'scan' && !!heroRefused.get(scene)?.has(id.face.hairStyle)),
    ...(o.on === undefined ? {} : { on: o.on }), ...(o.own === undefined ? {} : { own: o.own }),
  });
}

export const CharacterLibrary = {
  /** Preload an asset (hero, enemy, defender…) into the cache. */
  async load(scene: Scene, url: string): Promise<void> {
    // M105: procedural path needs no GLB fetch — preloading is a no-op.
    if (PROCEDURAL_CHARACTERS) return;
    await loadHero(scene, normalizeHeroUrl(url));
  },

  /** Which body this look would stand in, in this scene (a preview asks before it draws an edit: another file = another body). */
  bodyFor(scene: Scene, id: PlayerIdentity, o: { today?: boolean } = {}): BodyAnswer { return answerFor(scene, id, { live: true, today: o.today }); },

  /** Put a look on a body that already stands (a preview, on every edit). False: this body cannot show it, so ask `bodyFor` again and spawn. */
  wear(scene: Scene, spawned: SpawnedCharacter, id: PlayerIdentity): boolean {
    if (!isFinishedBody(spawned.root)) { applyIdentity(spawned, id); return true; }
    if (!isDressed(spawned.root)) return true;   // as made: nothing was chosen
    try { dressHeroOne(spawned, id, scene, heroTierOf(scene)); return true; }
    catch (e) { console.warn(`[FEL-CHAR] the finished body cannot wear this look: ${(e as Error)?.message ?? e}`); refuse(scene, id); return false; }
  },

  /** Instantiate a character with its own animator + authored clips. */
  async spawn(scene: Scene, url: string, opts: SpawnOpts = {}): Promise<SpawnedCharacter> {
    url = normalizeHeroUrl(url);
    const asked = url;
    if (isOn(readFaceRig())) void prefetchFaceRig();   // players-cc0: the face rig's pack travels with the body (art.faceRig; off: nothing)
    const heroRequest = url === DEFAULT_HERO_URL;
    const mirror = opts.playerLook === true && heroRequest;   // models-q: the player's look on a second body
    const role = mirror ? opts.role ?? 'opponent' : decideRole(scene, heroRequest, opts);
    // Ship pass 3 rollout flag: the dev harness and the Closet can point the DEFAULT hero at a candidate body.
    const override = (scene.metadata as { felHeroOverride?: string } | undefined)?.felHeroOverride;
    // DEMO-MODELS-1: the file to fall back to if the player's file will not load (null: none, as before)
    let playerFallback: string | null = null;
    let heroLook: PlayerIdentity | null = null;   // lane/hero-closet: the look the finished body is to wear
    if (override && heroRequest && (role === 'player' || mirror)) url = override;
    else if (heroRequest && (role === 'player' || mirror)) {
      // THE PLAYER'S BODY: the scan for the owner's account, otherwise the kit body their creator chose (heroBody.ts).
      // The server decides; a guest or a failed request plays the male kit body — never the owner's scan.
      // DEMO-MODELS-1: the demo-model server settings (demoModels.ts) may put the coach body here instead; with every one off
      // the plan is urlForHeroBody(kind) with no fallback, exactly as before.
      // THE ONE ANSWER (lane/hero-closet, playerBody.ts): the same question every door asks. A second body in the player's look (mirror) and an
      // opponent wear today's. A preview hands in the look being edited (`wears`); a scan owner's still reads the account, for the demo settings.
      const id = opts.wears && opts.wears.body !== 'scan' ? opts.wears : await resolveIdentity().catch(() => null).then((r) => opts.wears ?? r);
      // lane/rivals-one (art.storyOne, 0 = never): the shadow rival, your own look a second time, in the finished body; never the owner's own scan body
      const shade = mirror && !opts.todayBody && storyOneHere((scene.metadata?.felModeId as string | undefined) ?? null, readStoryOne());
      const body = shade ? answerFor(scene, id, { on: 3, own: 0 }) : answerFor(scene, id, { live: !!opts.wears, today: role !== 'player' || mirror || opts.todayBody });
      url = body.url; playerFallback = body.fallback;
      if (body.finished && shade && id) heroLook = shadeLook(id); else if (body.finished && body.wear === 'dress') heroLook = id;
      // lane/swap-in (art.heroMaps): on a computer the maps nobody can read whole go up smaller; in a match, more so for a player whose own haircut hides the made one
      if (body.finished && heroTierOf(scene) !== 'mobile') capHeroMaps(scene.getEngine(), !!heroLook && !opts.wears && isModeScene(scene) && !ownsCut(canFor(heroLook.body), heroLook.face.hairStyle, heroLook.creator?.hair?.picked));
      if (body.finished || body.why.length) console.info(`[FEL-HERO] ${body.finished ? body.wear : `today's body: ${body.why.join('; ')}`}`);
      // lane/cast-one (art.castOne, 0 = never): the finished woman on the live 1v1 player, a preview; today's body if her file will not load
      const cast = role === 'player' && !mirror && !opts.wears && !opts.todayBody && !body.finished ? castOneUrl((scene.metadata?.felModeId as string | undefined) ?? null, heroTierOf(scene), readCastOne()) : null;
      if (cast) { playerFallback = body.url; url = cast; }
    }
    // M105 (Path A): the Meshy hero GLB is visually broken. When
    // PROCEDURAL_CHARACTERS is on, bypass the GLB entirely and spawn a clean,
    // assetless, cel-shaded procedural athlete satisfying the same contract.
    if (PROCEDURAL_CHARACTERS) {
      const spawned = await spawnProceduralAthlete(scene, opts);
      // THE SAVED LOOK, ONE PIPE: a spawn that chose NO colors of its own
      // wears the player's Closet identity (proportions + skin + wardrobe) —
      // the same applyIdentity CharacterPipeline.spawnPlayer uses, now at the
      // layer every mode actually calls. Explicit tint/skinTone always wins
      // (rivals and NPCs keep their authored look). Identity applies only
      // when a logged-in player's closet answered (custom) — guests and dev
      // drivers get the unchanged default. Measured gap this closes: the
      // Closet saved, the rig accepted, and bare-spawned heroes played
      // anonymous.
      if (opts.tint == null && opts.skinTone == null && opts.identity !== false) {
        try {
          const id = await resolveIdentity();
          if (id.custom) applyIdentity(spawned, id);
        } catch (e) { console.error('[FEL-IDENTITY] hero identity failed', e); }
      }
      return spawned;
    }
    // ROSTER (anti-clone): a tinted spawn on the shared hero URL is a
    // rival/NPC by convention in every mode — give it a distinct baked body
    // from the athlete roster. Kit color is baked into the roster GLB, so the
    // runtime tint is skipped when a swap happens. Any roster load failure
    // falls back to the requested URL; the roster can never brick a spawn.
    // An untinted OPPONENT on the hero URL seeds the roster pick by its order in the scene, so a dunk duel's P2 and a
    // three-point field of rivals are distinct bodies — and none of them is the player's.
    let rosterSeed = opts.rosterSeed ?? opts.tint;
    if (!rosterSeed && role === 'opponent' && heroRequest && !mirror) {
      const n = opponentSeq.get(scene) ?? 0; opponentSeq.set(scene, n + 1);
      rosterSeed = `opponent-${n}`;
    }
    const pickRoster = (step: number) => rosterUrlFor(heroRequest ? DEFAULT_HERO_URL : url, rosterSeed, castMode(scene.metadata?.felModeId as string | undefined), rotationFor(scene) + step);   // phase 7: the mode's cast
    let rosterUrl = role === 'opponent' && !mirror ? pickRoster(0) : null;
    // ONE PERSON PER BODY IN A SCENE (2026-10-16, the forge rivals): seeds hash over a cast, and five 3v3 seeds collided on every
    // rotation (measured: 40 of 40 had a repeat among the five AI bodies) — a body already standing in this scene steps the pick
    // along the cast to the next person, until the cast runs out (then a repeat is the only answer).
    const dealt = dealtBodies.get(scene) ?? new Set<string>(); dealtBodies.set(scene, dealt);
    for (let step = 1; rosterUrl && dealt.has(rosterUrl) && step < 64; step++) rosterUrl = pickRoster(step);
    if (rosterUrl) dealt.add(rosterUrl);
    let effectiveUrl = url;
    let rosterPicked = false;
    let container: AssetContainer;
    // lane/cast-24 (art.rivalsOne, 0 = never): the same person in a finished body; today's file if it will not load or its hair will not go on
    const rivalOne = rosterUrl && !rivalRefused.get(scene)?.has(rosterUrl) ? rivalOneUrl(rosterUrl, (scene.metadata?.felModeId as string | undefined) ?? null, heroTierOf(scene), readRivalsOne(), readStoryOne()) : null;
    const rivalBody = rivalOne ? await loadContainer(scene, rivalOne).catch((e: unknown) => { console.warn(`[FEL-CHAR] "${rivalOne}" unavailable, using "${rosterUrl}": ${(e as Error)?.message ?? e}`); return null; }) : null;
    if (rivalBody) {
      container = rivalBody; effectiveUrl = rivalOne!; rosterPicked = true; heroLook = rivalIdentity(rivalOneKey(rivalOne)!, opts.tint || opts.name ? fitForName(String(opts.name ?? opts.tint)).accent : null, storyOneHere((scene.metadata?.felModeId as string | undefined) ?? null, readStoryOne()));   // (the band in the colour today's body gets)
    } else if (rosterUrl) {
      try {
        // art-pipeline: the rival's LOD2 on the phone tier (loadHero's fallback: the rival's own file if the LOD will not load)
        ({ container } = await loadHero(scene, rosterUrl, 'opponent', !!opts.phoneLod));
        effectiveUrl = rosterUrl;
        rosterPicked = true;
      } catch {
        // a roster file that will not load must not hand an opponent the player's body: the kit body, tinted below
        ({ container, url: effectiveUrl } = await loadHero(scene, heroRequest ? KIT_BODY_URL.male : url, 'opponent'));
      }
    } else if (playerFallback) {
      // DEMO-MODELS-1: the coach body that will not load is never a broken spawn: the body it replaced loads instead (the Meshy scan
      // for the owner, the kit body for the /try dunk guest)
      try { ({ container, url: effectiveUrl } = await loadHero(scene, url)); }
      catch (e) {
        console.warn(`[FEL-CHAR] "${url}" unavailable, using "${playerFallback}": ${(e as Error)?.message ?? e}`);
        ({ container, url: effectiveUrl } = await loadHero(scene, playerFallback));
      }
    } else {
      ({ container, url: effectiveUrl } = await loadHero(scene, url));
    }
    const inst = container.instantiateModelsToScene(
      (n) => `${n}_c${++spawnCounter}`, false, { doNotInstantiate: true },
    );
    const root = inst.rootNodes[0] as TransformNode;
    const skeleton = inst.skeletons[0];
    const meshes = root.getChildMeshes();

    if (!skeleton) throw new Error(`[FEL-CHAR] no skeleton in ${effectiveUrl}`);
    // Low-end/mobile GPUs can expose fewer vertex-uniform vectors than a rigged
    // athlete needs. Store bone matrices in a texture so characters do not
    // silently disappear on those devices.
    skeleton.useTextureToStoreBoneMatrices = true;
    // lane/models-p (F11): a part Babylon moves to CPU skinning takes its own geometry first, so its posed positions never leak into the
    // container this clone shares geometry with (the kit's hair floated above the head on a later spawn). art.sharedSkinGuard; 0 = as before.
    guardSharedSkinning(meshes);

    // ── THE M30 FIX: restore original clip names on this spawn's animation
    // groups. 'guard_c58' -> 'guard' so aliases (run_forward->run, jab, hook…)
    // resolve again. Groups are per-instance objects; renaming is spawn-local
    // and cannot cross-target another spawn's groups.
    for (const g of inst.animationGroups) {
      const original = g.name.replace(SUFFIX, '');
      if (original !== g.name) g.name = original;
    }

    // ── M35 FIX (in-the-ground): imported GLB clips key Hips.position in their
    // own space (below our floor). Strip position tracks from imported groups so
    // they play rotation-only; our authored clips keep their tuned hip bobs.
    sanitizeImportedGroups(inst.animationGroups);

    root.position = opts.position ?? Vector3.Zero();
    root.rotation = new Vector3(0, opts.yawRad ?? 0, 0);
    root.scaling.setAll(opts.scale ?? 1);

    const rival = rivalOneKey(effectiveUrl), finished = isHeroOneUrl(effectiveUrl) || isCastOneUrl(effectiveUrl) || isOwnerOneUrl(effectiveUrl) || rival !== null;   // lane/hero-one: a body that arrives dressed; the steps that dress a body skip it
    if (finished) markFinished(root, effectiveUrl);
    const dressed = finished ? heroLook : null;
    const clothes = dressed ? bringClothes(scene, dressed.creator, dressed.body, heroTierOf(scene)) : null;   // lane/closet-clothes: asked for early, there before he is dressed
    if (mirror || dressed) ownMaterials(root, meshes);   // models-q: before the shading and the identity write on one
    if (opts.tint && !rosterPicked) applyTint(meshes, opts.tint);
    else if (!rosterPicked && role === 'opponent' && heroRequest && !mirror) applyTint(meshes, '#8b1e2d');

    const animator = new CharacterAnimator(scene, inst.animationGroups);
    // GAMEPLAY-CLEAN P6: EVERY spawned body follows the inertial-blend knob (`anim.inertial`), not only the modes that opted their
    // heroes in one by one (AF-1 / P2 #2) — the duel, the net sports, the boards and every rival switched with the linear crossfade,
    // whose weight dips are most of what the rig still counts as pops (GAMEPLAY-CLEAN-AUDIT §4g/§4h). Off (the knob at 0): nothing.
    applyInertialBlend(animator);
    await readyOwnMoves();   // lane/motion-bar: the owner's captured moves (knob anim.captureMovesOn; 0 = nothing is fetched)
    if (swapsClips(scene)) animator.refine = await cleanerFor(scene, skeleton, (move, make) => { (animator.versions ??= new MoveVersions()).add(move, make); });   // lane/motion-bar: the clips cleaned in Blender (0 = nothing loads, nothing changes)
    registerAuthoredClips(animator, scene, skeleton, undefined, opts.clipFilter);
    // M28 dance: build '<base>.M' mirrored groups so mirrored dance steps have a
    // real reflected clip (never a T-pose) — see mirrored-clips.ts. The keeper set rides along so the global
    // `keeper_dive_left` alias resolves outside Penalty mode too (KEEPER_MIRROR_BASES).
    registerMirroredClips(animator, scene, skeleton, SPAWN_MIRROR_BASES);
    // ── M35 FIX (T-pose returns): a finished non-loop group drops to bind pose.
    // Every non-loop play now falls through to this character's base loop.
    const baseLoop = opts.startClip ?? 'idle_stand';
    neverBindPose(animator, baseLoop);
    // M42: cooperative safe-play guard — logs loudly + avoids bind pose if a
    // truly-unknown clip name is ever requested (delegates to resolver-backed
    // play so the CLIP_ALIASES table still works for known sport names).
    installSafePlay(animator, opts.modeId ?? effectiveUrl);
    // AN OPPONENT MOVES LIKE A CAPTURED PERSON (EVERYONE-BODY-MOCAP-OPPONENTS): the mode's in-scope captures replace the
    // authored clips it asks for. The outermost play wrapper, so modes that re-call neverBindPose/installSafePlay are no-ops.
    let installHeroCapture: (() => void) | undefined;
    if (role === 'opponent') installOpponentMotion(animator, scene, skeleton, undefined, opts.clipFilter);
    // HOOPS MOVEMENT (owner 2026-09-15): the player plays the same hoops captures — one motion set for both bodies on a court
    else if (!heroCaptureOff()) {
      if (opts.deferHeroCapture) installHeroCapture = () => { installOpponentMotion(animator, scene, skeleton, undefined, HERO_CAPTURE); };
      else installOpponentMotion(animator, scene, skeleton, undefined, HERO_CAPTURE);
    }
    // THE STYLE'S OWN MOVES (2026-09-15, owner: capoeira / breaking, taekwondo / tricking, parkour): in a fight mode the
    // player's picked school brings its vocabulary; The Hundred and Free Run also get the parkour set. Outermost wrapper.
    if (role !== 'opponent') {
      const modeId = (scene.metadata as { felModeId?: string } | undefined)?.felModeId ?? opts.modeId ?? '';
      const fight = STYLE_FIGHT_MODES.has(modeId);
      const parkour = modeId === 'karate' || modeId === 'freerun';
      if (fight || parkour) installStyleMotion(animator, scene, skeleton, root, fight ? pickedVocab() : null, { parkour });
    }

    // M69 (E25 complete): write a measured arms-down pose onto the SKELETON so
    // it is the resting state for EVERY character in EVERY state — not only the
    // one playing idle_stand. Clips that key the arms still override it. Must
    // run BEFORE the first clip starts so there is no one-frame bind-pose flash.
    const restPose = solveArmsDown(skeleton);
    applyRestPoseToSkeleton(skeleton, restPose);
    if (finished) installRigExtras({ scene, root, skeleton, clip: () => animator.currentGroup?.name ?? '', tier: tierOf(scene) });   // lane/rig-bar (anim.rigExtras, 0 = nothing is mounted)

    // ── Phase 2 (ship pass, 2026-09-02): the material set and the two
    // motion layers that make the forge hero read as a person. All three key
    // on the LOCKED bone/material names; all three are no-ops on a rig that
    // lacks them, and mobile gets the cheaper variants.
    const tier = tierOf(scene);
    // models-q: a mirror's copies of materials the player's spawn already shaded are not shaded twice (the shoes darken once per call)
    if (finished) { finishHeroOne(meshes, scene, heroTierOf(scene)); steadyShapes(meshes); }
    if (finished) { softenSkinEdge(meshes); hideUnderBody(meshes); }   // lane/cast-one; before the player's look, which shows the skin under a made garment it takes off (lane/builder-bar)
    if (finished) {
      if (clothes) await clothes;
      // lane/hero-closet: the player's own look goes on. One that cannot (a style its head will not take) never plays half dressed: today's body
      if (dressed) try { dressHeroOne({ root, skeleton, meshes }, dressed, scene, heroTierOf(scene), ...(rival ? [RIVAL_CAN] : [])); } catch (e) {
        console.warn(`[FEL-HERO] today's body: ${(e as Error)?.message ?? e}`);
        if (rival) { rivalRefused.set(scene, (rivalRefused.get(scene) ?? new Set<string>()).add(rosterUrl!)); dealt.delete(rosterUrl!); animator.dispose(); inst.dispose(); return CharacterLibrary.spawn(scene, asked, { ...opts, rosterSeed }); }
        refuse(scene, dressed); animator.dispose(); inst.dispose(); return CharacterLibrary.spawn(scene, asked, opts);
      }
      else if (readHeroOne() >= 1.5 && !isOwnerOneUrl(effectiveUrl) && canPaint(scene.getEngine())) scalpAsMade(meshes, heroTierOf(scene));   // lane/swap-in: worn as made
    } else {
      applySkinShading(mirror ? meshes.filter((m) => !m.material?.metadata?.felShaded) : meshes, scene, tier);
      if (!mirror) applySkinOthers(meshes, scene, { url: effectiveUrl, onlooker: opts.onlooker });   // lane/skin-true (ui.skinOthers): the coach, the opponents, the story's people
    }
    // ACCESSORIES (appearance pass, 2026-09-16) — OPT-IN, and here is why.
    //
    // The wardrobe is two tops, one short and two shoes, so without something every character in the game is the same
    // person in a different colour. These hang on bones, follow the animation for free, and are dealt deterministically
    // so a named rival keeps his signature and a re-spawned NPC comes back wearing what it had on. That part works and
    // is tested.
    //
    // Placement is rig-derived now (body frame for the torso and head, joint-to-joint for limbs, sizes off the
    // shoulder span), so they land on the kit body and the roster bodies alike. `accessories: false` opts a spawn out.
    // THE FIT (owner, 2026-09-16: "put the models in more stylish outfits"). A non-player body used to take ONE tint
    // sprayed at every garment slot — a person dressed head to toe in a single flat colour, which nobody is. A fit is
    // a colourway chosen as a SET: a jersey, a short that answers it, shoes that pick up one of the two, and an accent
    // that ties the accessories in. Dealt from the same key as the accessories so the two agree, and the PLAYER is
    // left alone, because their Closet choice is theirs.
    const fit = opts.tint || opts.name ? fitForName(String(opts.name ?? opts.tint)) : null;
    if (fit && !finished) wearFit({ meshes }, fit);

    const wantsAccessories = opts.accessories !== false;
    if (!wantsAccessories) optOutAccessories(root);
    // IMPROVE (2026-10-06), research item 2: the PLAYER is not dealt a seeded look. A player spawn with no explicit look,
    // name or tint wears what they EQUIPPED, hung by the identity pipe (applyIdentity → playerAccessories) — here, in
    // CharacterPipeline.spawnPlayer, and in both editor previews alike. NPCs, rivals and named spawns keep the deal, and
    // so does a spawn with its own skin tone (it never takes the identity below, so it would otherwise stand bare).
    const playerDressesSelf = mirror || playerWearsOwnAccessories(role, rosterPicked, opts);
    // STYLE PASS (owner 2026-10-16): a forge rival carries its own signature (rivalWear.ts → the armature's `look` extra) and wears
    // it in every mode; the seeded deal is for bodies that carry none
    const baked = bakedLook([root, ...root.getChildTransformNodes(false)].map((n) => n.metadata?.gltf?.extras?.look).find((v) => v != null),
      fit ? Color3.FromHexString(fit.accent) : undefined);
    const accDispose = wantsAccessories && !playerDressesSelf && !finished
      ? attachAccessories(scene, skeleton, root, opts.look ?? baked ?? {
          ...lookFor(opts.name ?? opts.tint ?? `char_${spawnCounter}`),
          ...(fit ? { accent: Color3.FromHexString(fit.accent) } : {}),   // the accessories wear the fit's accent
        }, `acc_${spawnCounter}`)
      : null;
    // lane/variety-presentation: the same deal, named, so the NPC variety below knows what the body already wears (deterministic: one deal)
    const dealtLook: AccessorySet | null = wantsAccessories && !playerDressesSelf
      ? (opts.look ?? baked ?? { ...lookFor(opts.name ?? opts.tint ?? `char_${spawnCounter}`), ...(fit ? { accent: Color3.FromHexString(fit.accent) } : {}) })
      : null;
    // ship pass 4: a kit body carries every garment; show one per slot even with no identity
    // (anonymous dev captures, guests, rivals) — the identity pipe re-applies the player's own choice below
    if (!finished) applyKit(meshes, null);
    // Phase 3: the forge ships every hair style; show the default, hide the
    // rest. The identity pipe re-applies the player's own choice below.
    // The loader's root is a synthetic __root__; the forge's Armature (which
    // carries the roster's baked extras) is a descendant — search for it.
    const bakedHair = [root, ...root.getChildTransformNodes(false)]
      .map((n) => n.metadata?.gltf?.extras?.hairStyle as string | undefined)
      .find((v) => typeof v === 'string');
    if (!finished) applyHairStyle(meshes, bakedHair ? HAIR_KEY_TO_STYLE[bakedHair] ?? DEFAULT_HAIR_STYLE : DEFAULT_HAIR_STYLE);
    hideKitCoachHair(meshes);
    // lane/variety-presentation (2026-12-08): an NPC on a basketball court gets its own build, shoes and maybe one more piece
    // (npcVariety.ts; every knob 0 = the body as before). Never the player: a body dressing itself is skipped. After the kit and the
    // hair (the shape follows the garments that are SHOWN), before the face rig and the merge (both read the finished parts).
    // (an opponent's finished body is one person, with a build and shoes of their own: nothing is dealt to it)
    const variety = role !== 'player' && !playerDressesSelf && rival === null
      ? applyNpcVariety({ scene, root, skeleton, meshes, tier, key: String(opts.rosterSeed ?? opts.name ?? opts.tint ?? `char_${spawnCounter}`), worn: dealtLook, fit: fit ? { shoes: fit.shoes, accent: fit.accent } : null, syncShape: syncShape as never })
      : null;
    const skinned = meshes.find((m) => m.skeleton === skeleton) ?? meshes[0];
    const secondary = mountSecondaryMotion(scene, skeleton, { intensity: tier === 'mobile' ? 0.6 : 1 });
    // Foot planting (2026-09-03): node-space two-bone solver (TwoBoneIK.ts).
    // Babylon's BoneIKController was measured leaving non-uniform SCALE on this
    // rig's thigh and shin (0.94/0.85/0.91) and the body flew apart; the solver
    // writes rotationQuaternions only. Lighter on mobile, like secondary motion.
    const planting = skinned
      ? mountFootPlanting(scene, skinned, skeleton, { root, intensity: tier === 'mobile' ? 0.6 : 1 })
      : null;

    if (role === 'player') trackPlayerBody(scene, root);
    let art: ArtPlayersHandle | null = null;   // art-p1: the body's eyes, hair highlight and brows (artPlayersMount.ts; every knob 0 = nothing)
    let gone = false;
    let stylized: StylizedShadingHandle | null = null;   // Quality Phase 2 #11: Option B skin/hair/fabric shading (ui.stylizedShading; 0 = off)
    let cleanRig: CleanRiggingHandle | null = null;   // Quality Phase 2 #12: floor-dip clamp & joint-volume stability (ui.cleanRigging; 0 = off)
    let muscleDef: MuscleDeformationHandle | null = null;   // Quality Phase 2 #64: pose-driven joint & muscle deformation (ui.muscleDeformation; 0 = off)
    let merge: BodyMergeHandle | null = null;   // lane/hoops-perf: the body's parts drawn by a few meshes (bodyMerge.ts, perf.bodyMergeOn)
    // art-pipeline: the jersey's tail and the shorts' legs sway with the hips (clothSway.ts, art.clothSway; null with the knob off)
    const sway = mountClothSway(scene, skeleton, meshes);
    // art-pipeline: a far opponent on the phone wears its LOD3's triangles (autoLodDistance.ts; null off the phone or with the knob off)
    const lodFar = role === 'opponent' ? mountAutoLodDistance(scene, root, meshes, rosterPicked && !rival ? rosterUrl! : effectiveUrl, tier) : null;
    // cloth-bar: a raised arm draws its sleeve in (clothArms.ts, art.clothArms; null with the knob off); a body that wears a far copy's triangles is left alone
    const arms = lodFar ? null : mountClothArms(scene, skeleton, meshes);
    const spawned: SpawnedCharacter = {
      id: `char_${spawnCounter}`,
      root, meshes, skeleton, animator, secondary,
      ...(installHeroCapture ? { installHeroCapture } : {}),
      dispose() {
        livePlayers.get(scene)?.delete(root);
        if (rosterPicked) dealtBodies.get(scene)?.delete(rosterUrl!);   // the person is free for the next spawn
        merge?.dispose();   // the parts back in every list they were in, before they go
        muscleDef?.dispose();
        cleanRig?.dispose();
        gone = true; stylized?.dispose();
        art?.dispose();
        lodFar?.dispose();  // the parts' own geometry back before they go
        sway?.dispose();
        arms?.dispose();
        accDispose?.();   // an accessory that outlives its body is a torus floating over the court
        variety?.dispose();   // lane/variety-presentation: the extra piece goes with its body
        planting?.dispose();
        secondary.dispose();
        animator.dispose();
        inst.dispose();
      },
    };

    // THE SAVED LOOK, GLB PATH: same one identity pipe as the procedural
    // branch above. The forged hero (scripts/avatar/forge.mts) names its
    // materials skin/jersey/shorts/shoes/hair precisely so applyIdentity's
    // name-matched slots find them. Roster athletes carry their own baked
    // colorway and are never over-painted.
    if (!finished && !rosterPicked && (role === 'player' || mirror) && opts.tint == null && opts.skinTone == null && opts.identity !== false) {
      try {
        const id = await resolveIdentity();
        if (id.custom) { applyIdentity(spawned, id); whitenGi(spawned, id, scene.metadata?.felModeId as string | undefined); }
        // A guest on the kit body wears the Closet's OWN default look, not the library's hair fallback ('Straight' → the
        // cap node, which read as a woman's bun on the male kit body in the first guest frames, 2026-09-14).
        else {
          applyHairStyle(meshes, defaultFace().hairStyle);
          if (role === 'player') tintGuestKit(spawned, id, scene.metadata?.felModeId as string | undefined);   // lane/one-look-b
        }
      } catch (e) { console.error('[FEL-IDENTITY] GLB hero identity failed', e); }
    }
    if (isOwnerOneUrl(effectiveUrl) && opts.identity !== false) applyProportions(spawned, ownerOneScales((opts.wears ?? await resolveIdentity().catch(() => null))?.proportions, playContextOf(scene.metadata)));   // lane/owner-one: his height, where a player's height shows

    animator.play(baseLoop, { loop: true });

    // M51/M68/M69: verify skinning — v3 also takes the playhead frame so a KO'd
    // or held-pose character (playhead parked) is not mistaken for a stall.
    SkinningGuard.verify(
      scene, `char_${spawnCounter}`, meshes, skeleton,
      () => animator.isPlaying,
      () => animator.currentFrame,
    );

    // M69: sit the character ON the court — measure its true world-space lowest
    // point (skeleton-applied bounds) and lift the root by the difference.
    // LAST step: the rest pose above affects the measured bounds.
    // SHARED-PLACE-FLOOR (feet on floor): the floor is WHERE THE MODE PUT THE BODY, not y 0. This snapped to 0 for every
    // spawn, so a body placed on something raised was pulled down into it: the dancer spawned on the stage deck at 0.7
    // stood 0.69 m inside the podium (the PLACE eye measured it), the derby pitcher sank into his mound (0.35), and both
    // duelists stood in their 0.12 m disc. A court spawn passes y 0 and snaps exactly as before.
    // Quality Phase 2 height silhouette: behind ui.heightSilhouette, the coach stands at 1.91 m and the builder bodies at the
    // Height control's chosen height. Ranked and standard-frame modes stay at 1.0.
    stampSilhouette(root, meshes, effectiveUrl, opts.modeId ?? null);
    snapToGround(root, standsOn(meshes), opts.position?.y ?? 0);   // standsOn: a barefoot gi (art.clothGi); every other body as it was
    guardSharedSkinning(root.getChildMeshes(false));   // lane/models-p (F11): and the parts hung since (accessories, kit packs, variety)

    // art phase 1 (lane/art-p1, owner 2026-12-04 "console grade"): after the identity pipe (its hair and eye clone exist), before the merge
    art = mountArtPlayers(scene, { root, meshes, skeleton }, { tier, look: () => secondary.lookAt(), animator });   // players-cc0: + the animator (the face's effort and shout cue)
    // Quality Phase 2 item #11 (ui.stylizedShading): smooth skin shadow shapes, soft hair highlights, matte fabric and subtle rim separation on builder & coach bodies. Off: no-op.
    stylized = mountStylizedShading(scene, root.getChildMeshes(false), effectiveUrl);
    if (!stylized) void phoneLightTry()?.then((may) => { if (may && !gone && !scene.isDisposed) stylized ??= mountStylizedShading(scene, root.getChildMeshes(false), effectiveUrl, true); });   // the owner's try on his own phone
    // Quality Phase 2 item #12 (ui.cleanRigging): floor-dip clamp + joint-volume twist guards. Off: no-op.
    // lane/art-on: neither on a finished body (art.heroOne, art.castOne, art.ownerOne): it has its own rig work and its own flexing (rigExtras.ts, scripts/avatar/rig-bar), measured without these.
    // lane/feet-floor (art.heroFloor): the floor is one place's for every body, so a finished one gets that part of it, by the points of its own shoes.
    cleanRig = finished
      ? (heroFloorOn() ? mountCleanRigging(scene, root, meshes, skeleton, opts.position?.y ?? 0, { twist: false, soles: true }) : null)
      : mountCleanRigging(scene, root, meshes, skeleton, opts.position?.y ?? 0);
    // Quality Phase 2 item #64 (ui.muscleDeformation): pose-driven corrective joint & muscle volume preservation. Off: no-op.
    muscleDef = finished ? null : mountMuscleDeformation(scene, skeleton, meshes);
    attachContactShadow(scene, root);   // Pass 7 phase 8: a soft disc grounds the feet where the shadow map does not reach
    // lane/hoops-perf (owner 2026-11-12, "join each body into one mesh"): once the body holds still, the parts that can share a
    // mesh are drawn by one (same shaders, same order, same ink; any change puts the parts back). Off: nothing is installed.
    if (!opts.noMerge) merge = mountBodyMerge(scene, root, skeleton);   // (lane/fight-b: a baked horde body is drawn by combat/hordeBody instead)
    return spawned;
  },
};

/** Clothing-only tint: skips skin-toned materials so faces stay natural. */
function applyTint(meshes: AbstractMesh[], hex: string): void {
  const tint = Color3.FromHexString(hex);
  for (const mesh of meshes) {
    const m = mesh.material as any;
    if (!m) continue;
    const albedo = (m as PBRMaterial).albedoColor ?? (m as StandardMaterial).diffuseColor;
    if (!albedo) continue;
    // Name first (the material contract: skin / hair / eyes are never clothing),
    // colour heuristic second. A photographed skin is a WHITE albedo with the
    // colour in the texture, which the heuristic reads as "not flesh" — the
    // MPFB2 candidate's rival went red head to toe (measured 2026-09-04).
    const mname = String(m.name ?? '').toLowerCase();
    if (/^(skin|hair|eyes|iris|lips)/.test(mname)) continue;
    const isSkinTone = albedo.r > 0.45 && albedo.g > 0.25 && albedo.b > 0.15
      && albedo.r > albedo.b && albedo.g > albedo.b * 0.9;
    if (isSkinTone) continue;
    const cloned = m.clone(`${m.name}_tint`);
    if ((cloned as PBRMaterial).albedoColor) (cloned as PBRMaterial).albedoColor = tint;
    else (cloned as StandardMaterial).diffuseColor = tint;
    mesh.material = cloned;
  }
}

/** `?heroMocap=0` plays the hero's authored hoops clips instead of the captures — the A/B a movement probe measures against. */
function heroCaptureOff(): boolean {
  try { return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('heroMocap') === '0'; } catch { return false; }
}
