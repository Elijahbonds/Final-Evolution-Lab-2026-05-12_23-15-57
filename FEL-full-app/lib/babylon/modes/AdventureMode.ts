// AdventureMode — The Adventure's test yard as an ordinary ModeDefinition (ADVENTURE PLAN A4, "How a mode hosts it": no
// new harness). ModeHarness gives the scene, the quality tier, the camera director, the input bus, PerfGovernor pacing,
// the result sink, body() for the Mirror and the player ring; this file gives the harness ONE AdventureHost
// (lib/babylon/adventure/host) and draws what it simulates:
//
//   load     the yard (world/sandbox + world/view), the player through CharacterLibrary.spawn (the identity layer dresses
//            them), the partner (a creature placeholder, or a built character), the save (A3's device save, read-only;
//            the yard's own progress is kept under its own key), the systems, the view binders (A1 movement / rails /
//            speed, A2 combat / magic).
//   onInput  every FelInput into host/inputMap (rebindable); the keys 1–4 are the keyboard's d-pad (no mode binds them).
//   update   host.frame(dt): the fixed 60 Hz steps; then the views once per frame, the camera from the host's hints,
//            the HUD, the ring (stamina), and BodyBudget's fidelity picks every half-second.
//   onBody   A3's Mirror hook: false while the Mirror is off, so the event is not counted.
//
// PHASE B (2026-10-07): the mode has TWO FACES. The yard (above) at /dev/adventure, as A4 built it; and THE STORY at
// /play/adventure (or any mount with `?face=story`, the perf probe's): the hub and Chapter 1's world (adventure/story,
// adventure/world/{hub,ch1,story}), the real party from the real device save (never the yard's `yard:` copy), the
// chapter runner's scenes (the sim pauses, the camera follows the cutscene's track, the dialogue box is the page's,
// fed through story/uiBridge), and the flight gate (story/flags). `adventureFace()` decides at load.
//
// HIDDEN: registered in MODES so /dev/adventure (a hidden link on the live site, owner decision 2026-10-06: reachable by its
// URL, linked from nowhere, noindex) and /dev/mode/adventure (dev only) can mount it; NOT in ENABLED_BABYLON_MODES, so no
// picker, menu or player route serves it (Phase B adds /play/adventure, unlisted until the owner says).
//
// Nothing on screen during play but the HUD (owner rule): no banners, callouts or hints from this mode.

import { drawOwnHeight } from '../core/ownHeight';   // lane/travel
import { worldSeamsOn } from '@/lib/adventure/world/seam';
import { readStoryPos, standsStill, STORY_POS_EVERY_S, writeStoryPos } from '../adventure/story/comeBack';
import { combatBarsOn, combatEnergyOn, combatKoBurstOn, combatLockHudOn } from '../adventure/combat/barsTuning';
import { isFinisherAllowed } from '../adventure/combat/tiers';
import { KoBurstTracker } from '../adventure/combat/koBurst';
import { combatHud } from '../adventure/combat/hud';   // quality pass 17 (advWin.hud, ships 0: {})
import { winResultOn } from '../adventure/combat/winSwitches';
import { motionPolicy } from '../../a11y/reducedMotion';
import { TransformNode, Vector3, type AbstractMesh, type Scene } from '@babylonjs/core';
import { drainLook } from '../core/mirrorLook';   // lane/models-q: Chapter 2's shadow rival, your own look drained to grey
import type { ModeContext, ModeDefinition, BodyView } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';
import type { BodyEvent } from '@/lib/pose/BodyReader';
import { CharacterLibrary, type SpawnedCharacter } from '../core/CharacterLibrary';
import { DEFAULT_HERO_URL } from '../core/athleteRoster';
import { installSafePlay } from '../anim/clipRegistry';
import type { CharacterAnimator } from '../anim/CharacterAnimator';
import { SoundKit } from '../audio/SoundKit';
import type { ActorId, AdventureActor, AdventureSave } from '../adventure/contracts';
import { createSandbox, type Sandbox } from '../adventure/world/sandboxSetup';
import { registerFoeBody } from '../core/OccluderFade';   // lane/fight-moves: a foe that hides the hero goes see-through
import { archetypeOf, buildMonsterBody, buildYardView, placeBody, type PlaceholderBody, type YardView } from '../adventure/world/view';
import { partnerCreatureBody } from '../adventure/world/creatureBody';   // lane/models-c (models pass phase 2)
import { ADVENTURE_ACTIONS, createInputMapper, DEFAULT_BINDINGS, lockKey, loadBindings, type InputMapper } from '../adventure/host/inputMap';
import { LockCam } from '../adventure/host/lockCam';
import { stickBasis } from '../adventure/host/stickBasis';
import { BodyBudget } from '../adventure/host/BodyBudget';
import { bindMovementView, type MovementView } from '../adventure/movement/view';
import { GrindSparksView } from '../adventure/rails/view';
import { SpeedFlightView } from '../adventure/flight/view';
import { bindCombatView, type CombatView } from '../adventure/combat/view';
import { bindMagicView, type MagicView } from '../adventure/magic/view';
import { partnerBodyVisible } from '../adventure/partner/view';
import { loadAdventureSave, storeAdventureSave, adventureSavePolicy, type SaveStorage } from '../adventure/save';
import { mirrorOnBody, MIRROR_CLAIMS } from '../adventure/stats/mirror';
import { createScriptDriver } from '../adventure/host/sandboxScript';
import { StorySession } from '../adventure/story/session';
import { StoryVoice, type StorySpeaker } from '../adventure/story/voice';
import { routeStoryInput, settleStoryInput, storyInputState, type StoryInputState } from '../adventure/story/input';
import { createPlaythroughDriver, playthroughSaveCh2, type PlaythroughDriver } from '../adventure/story/playthrough';
// lane/story-ch2 (story.ch2, story.ch2Grey): Chapter 2's view, its grey, its ids
import { mountCh2View, type Ch2Mount } from '../adventure/world/ch2/view';
import { mountCh2Grey } from '../adventure/world/ch2/grey';
import { aimSeeThrough } from '../adventure/host/seeThrough';   // lane/monster-bar
import { STORY_FOE_FACING, faceTarget } from '../adventure/host/foeFacing';   // lane/monster-bar
import { mountMonsterOne, type MonsterOnes } from '../creatures/monsterOne';   // lane/monster-bar (art.monsterOne): the sculpted storm-born
import { CH2, ch2GreyOn } from '../adventure/story/ch2';
import { loadStorySave, partnerFromPick, storeStorySave } from '../adventure/story/party';
import { storyUi } from '../adventure/story/uiBridge';
import { withSideHint } from '../adventure/story/sideHud';   // quality wave 6: the side story hint on the HUD line
import { bindSkillStory } from '../adventure/skills/resolver';   // quality pass 16 (advSkills.trees)
import { mountStoryRoam, mountYardRoam, roamKindOf } from '../adventure/roam/modeMount';   // quality pass 18 (advRoam.*, ships 0)
import { chapterById } from '../adventure/story/data';
import { flightUnlockedIn } from '../adventure/story/flags';
import { chapterEnding, SHUT_GATE_LINE, STORY_END_CARD, STORY_SHUT_GATE_LINE, type ChapterEnding } from '../adventure/story/progress';
import { feel } from '@/lib/feel-panel/feel';
import { chapterFinished, chapterSeen, claimFinished } from '@/lib/rewards/chapterPayClient';
import { syncShipSlot } from '@/lib/lift/shipClient';   // lane/rewards-b (R25, rewards.shipSlot: shipped 0, nothing sent)
import { chargeStoryTrainDay } from '@/lib/rewards/trainDayClient';   // lane/rewards-c (R5, rewards.trainDayCharge)
import { shown, shownDialogue, shownEnding, shownOrNull } from '../adventure/story/shown';
import { fightHudKeys, fightHudTick, fightSupersTick } from '../combat/adventureFightHud';   // lane/combat-hud
import { buildStoryView, type StoryView } from '../adventure/world/story/view';
import { cancelNatural, speakNatural } from '../audio/voice/speakNatural';
// improve pass phase 5 (story.sfxOn): the story's sound effects, from the host's events (adventure/audio/storySfx)
import type { StorySfx } from '../adventure/audio/storySfx';
import { mountStorySfx } from '../adventure/audio/playStory';   // lane/open-fire
import { trainerWords } from '../adventure/story/trainer';   // lane/open-fire
import { mountTrainerView, type TrainerView } from '../adventure/story/trainerView';   // lane/open-fire
import { bindAdventureKeys } from '../adventure/host/keys';   // lane/open-fire
import { MoveNotes, partnerNotes } from '../adventure/host/moveNotes';   // lane/open-fire
import type { AdventureHost } from '../adventure/host/AdventureHost';
// improve pass phase 7 (story.worldDressed): textures, trims and the nature kit on the story's worlds (view only)
import { dressCutOf, mountWorldDress, STORY_WORLD_DRESSED, type WorldDress } from '../adventure/world/dress';
// look pass C1 (story.gradeV2): the story's surface colours read as sRGB (world/grade.ts)
import { gradeStoryScene, STORY_GRADE_V2 } from '../adventure/world/grade';
// lane/env-world1 (art.world1, art.world1Life): Stonerise's light, sky, surfaces, dressing and life (world/art/stonerise.ts; view only)
import { mountStonerise, type StoneriseArt } from '../adventure/world/art/stonerise';
import { ART_WORLD1, ART_WORLD1_LIFE, artOn, stoneriseWeight } from '../adventure/world/art/stonerisePlan';
// lane/env-weather (group "Env · weather", 0 = today): World 1's weather, hour and sound beds, the storm gathering at the Stormside gate (view and sound only)
import { envWeatherFrame, mountEnvWeather } from '@/lib/envWeather/mount';
import { chapterDoneFlag } from '../adventure/story/flags';
// lane/env-restore (world.lifeOn, 0 = today): World 1 drained while Chapter 1 plays there, relit by its wins (lib/worldLife; view only)
import { kitBed, lifeWanted, mountLife, STONERISE_GLOWS, STONERISE_GROUPS, STONERISE_PARTICLES, targetLife, unmountLife } from '@/lib/worldLife/worlds';
import type { WorldLife } from '@/lib/worldLife/mount';
// lane/adv-phone (group "Perf · story phone"): the story inside its phone row (world/storyPhonePerf.ts; phone tier only, 0 = today)
import { adventurePhoneCaps } from '../combat/fightPhone';   // lane/fight-b: the yard's streaks on a phone
import { mountStoryPhonePerf, readStoryStreakCaps, STORY_PHONE_FAR_HUB, STORY_PHONE_SCENE, type StoryPhonePerf } from '../adventure/world/storyPhonePerf';
// improve pass phase 9 (venue.camClearView): the story camera keeps out of the raised blocks, the run-wall and the trees
import { VENUE_CAM_CLEAR_VIEW, type CamBox } from '../adventure/host/camera';
import { boxesNear, keepEyeClear, meshCamBoxes } from '../adventure/host/camBoxes';
import { mountStoryChange, type StoryChange } from '@/lib/adventure/change/story/storyChangeOn';   // lane/world-change (world.changeStory, 0 = null)

/** The yard keeps its own progress under this prefix, so a try-out never writes the player's real save. */
export const YARD_SAVE_PREFIX = 'yard:';
/** Seconds between the yard's progress saves (and one on the way out). [TUNE] */
const SAVE_EVERY_SEC = 30;
/** The HUD refreshes at this rate, not every frame. [TUNE] */
const HUD_HZ = 10;
/** The camera's FOV eases toward its boost at this rate (1/s). [TUNE] */
const FOV_EASE = 4;
/** The stick's basis latches while held (CameraDirector.stickWorldLatched's rule): below this it lets go. */
const STICK_LATCH = 0.15;

/** A placeholder body has no rig: the movement view still tilts its pose node (spin, lean, bank), and plays nothing. */
const NO_ANIM: Pick<CharacterAnimator, 'play' | 'setSpeed'> = { play: () => null, setSpeed: () => {} };

interface Body { kind: 'skinned' | 'placeholder'; root: TransformNode; pose: TransformNode; char?: SpawnedCharacter; ph?: PlaceholderBody; view: MovementView }

interface St {
  sb: Sandbox;
  mapper: InputMapper;
  yard: YardView;
  bodies: Map<ActorId, Body>;
  budget: BodyBudget;
  combatView: CombatView;
  magicView: MagicView;
  sparks: GrindSparksView;
  speed: SpeedFlightView;
  stickL: { x: number; y: number };
  stickR: { x: number; y: number };
  latchedYaw: number | null;
  baseFov: number;
  fovBoost: number;
  hudSec: number;
  saveSec: number;
  frame: number;
  offKeys: (() => void) | null;
  storage: SaveStorage | null;
  lastHud: string;
  mirror: boolean;
  preset: string;
  /** The follow overlay last handed to the director (re-tuned only when the rig changes). */
  rigKey: string;
  budgetIn: { tier: 'mobile' | 'desktop'; eye: { x: number; y: number; z: number }; pinned: (a: AdventureActor) => boolean };
  /** improve pass phase 5 (story.sfxOn): the sound effects; null with the knob off. */
  sfx: StorySfx | null;
  /** lane/open-fire: why a press did nothing (the HUD's `note`), and the line on screen now. */
  notes: MoveNotes;
  note: string | null;
}

const states = new WeakMap<Scene, St>();

/** The story's sound effects on this host, or null with story.sfxOn 0 (the wind bed and the spoken lines only, as before). */
const storySfxFor = (host: AdventureHost): StorySfx | null => mountStorySfx({
  bus: host.bus, combat: host.combat, playerId: host.playerId, partnerId: () => host.partnerId ?? null, actor: (id) => host.world.actors.get(id), ambient: true,
  movement: host.movement, command: () => host.partner?.command() ?? '',
});
/** lane/open-fire: why a press did nothing, in a few words (the HUD's `note`). */
const notesFor = (host: AdventureHost): MoveNotes => new MoveNotes({ playerId: host.playerId, bus: host.bus, magic: host.magic, partner: partnerNotes(host), combat: host.combat });
const TMP_SUBJECT = new Vector3(), TMP_VEL = new Vector3(), TMP_OBJ = new Vector3(), TMP_FWD = new Vector3();

/** The yard's storage: the device store, with every key under YARD_SAVE_PREFIX (try/catch inside A3's store). */
function yardStorage(): SaveStorage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const ls = window.localStorage;
    return { getItem: (k) => ls.getItem(YARD_SAVE_PREFIX + k), setItem: (k, v) => ls.setItem(YARD_SAVE_PREFIX + k, v) };
  } catch { return null; }
}

/** The yard's save: its own, else a read-only copy of the player's device save, else empty (A3's loader in each case). */
function loadYardSave(storage: SaveStorage | null): AdventureSave {
  const now = Date.now();
  const own = loadAdventureSave({ now, storage });
  if (own.status === 'loaded' || own.status === 'migrated') return own.save;
  const theirs = loadAdventureSave({ now });
  return theirs.save;
}

/** Which face to mount: the story at /play/adventure (or `?face=story`), else the yard. */
export function adventureFace(): 'yard' | 'story' {
  try {
    if (typeof window === 'undefined') return 'yard';
    if (param('face') === 'story') return 'story';
    if (param('face') === 'yard') return 'yard';
    // the story's route (compared by segment: the route is linked from nowhere, host/hiddenRoute.test.ts)
    const seg = window.location.pathname.split('/');
    return seg[1] === 'play' && seg[2] === 'adventure' ? 'story' : 'yard';
  } catch { return 'yard'; }
}

function param(name: string): string | null {
  try { return typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(name) : null; } catch { return null; }
}

function storeYard(S: St): void {
  if (!S.storage) return;
  const save = S.sb.host.progressSave();
  // the yard's loan partner is the yard's: a player without one keeps none
  if (S.sb.partnerLent) save.partner = null;
  storeAdventureSave(save, { now: Date.now(), policy: adventureSavePolicy({ signedIn: false }), storage: S.storage });
}

const koBurstTracker = new KoBurstTracker();

function slice2HudKeys(h: AdventureHost): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  const me = h.player;
  if (combatBarsOn()) {
    out.stamina = Math.round(me.stats.stamina.cur);
    out.staminaMax = Math.round(me.stats.stamina.max);
    const lock = me.lock?.hard ? h.world.actors.get(me.lock.actorId) : null;
    out.lockHp = lock ? Math.round(lock.stats.hp.cur) : null;
    out.lockHpMax = lock ? Math.round(lock.stats.hp.max) : null;
    out.lockKind = lock ? lock.kind : null;
    out.lockPart = lock && me.lock?.part ? me.lock.part : null;
    if (combatEnergyOn()) {
      const drive = h.combat.driveOf(h.playerId);
      out.drive = Math.round(drive);
      out.finisherReady = isFinisherAllowed(drive, lock ? {
        hpCur: lock.stats.hp.cur,
        hpMax: lock.stats.hp.max,
        poiseBroken: lock.stunSec > 0,
        isBoss: lock.kind === 'boss',
        bossPhaseIframe: lock.iframeSec > 0 && lock.kind === 'boss',
      } : null);
    }
  }
  if (combatLockHudOn()) {
    const combo = h.combat.comboOf(h.playerId);
    out.combo = combo;
    out.comboDecay = combo >= 2 ? 1 : 0;
  }
  return out;
}

/** quality pass 17 (advWin.hud, ships 0: {}): posture, the target's aura, the ring edge, the result line. `say` is the story's draft-tag rule. */
function winHudKeys(h: AdventureHost, say: (s: string) => string = (s) => s): Record<string, string | number | boolean | null> {
  return { ...combatHud({ player: h.player, actors: h.world.actors, nameOf: (id) => { const b = h.combat.bossDefOf(id); return b ? say(b.name) : null; } }) };
}

function hudOf(S: St): Record<string, string | number | boolean | null> {
  const h = S.sb.host, p = h.player, st = p.stats;
  const lock = p.lock?.hard ? h.world.actors.get(p.lock.actorId) : null;
  const slot = h.magic.selectedSlot(h.playerId);
  const spellId = h.loadout.equipped[slot] ?? null;
  const spell = spellId ? h.magic.spells.get(spellId) : undefined;
  return {
    hp: Math.round(st.hp.cur), hpMax: Math.round(st.hp.max),
    energy: Math.round(st.energy.cur), energyMax: Math.round(st.energy.max),
    special: Math.round(st.special * 100),
    lock: lock ? `${lock.kind === 'boss' ? 'BOSS' : 'TARGET'}${p.lock?.part ? ` · ${p.lock.part.toUpperCase()}` : ''} ${Math.round(lock.stats.hp.cur)}` : null,
    fusion: Math.round(p.fusion.meter * 100), fused: p.fusion.active ? Math.ceil(p.fusion.remainingSec) : 0, tier: p.fusion.tier,
    slot: slot + 1, spell: spell ? spell.name : null, partner: h.partner?.command() ?? null, state: p.state, note: S.note,
    yard: S.sb.runtime.phase,
  };
}

export const AdventureMode: ModeDefinition = {
  modeId: 'adventure',
  mood: 'daylight',
  backdrop: 'park',
  camPreset: 'runner',
  // the Mirror (A3): real punches, kicks, guards and slips charge the special; off by default, never required
  body: { claims: [...MIRROR_CLAIMS] },

  async load(ctx: ModeContext) {
    if (adventureFace() === 'story') return loadStory(ctx);
    const scene = ctx.scene;
    const storage = yardStorage();
    const save = loadYardSave(storage);
    const seedQ = Number(param('seed'));
    const sb = createSandbox({
      seed: Number.isFinite(seedQ) && seedQ > 0 ? seedQ : 0x5eed,
      save,
      partner: param('partner') === 'character' ? 'character' : 'creature',
      fuseReady: param('fuse') === 'ready',
      start: param('at') === 'camp' ? 'camp' : 'spawn',
      band: ctx.prqBand ?? null,
    });
    const host = sb.host;
    const yard = buildYardView(scene, sb.spec);
    mountYardRoam(scene, host, sb.spec);   // quality pass 18: null, nothing built, while advRoam.encounters and advRoam.challenges are 0

    // ── the party's bodies ──
    const bodies = new Map<ActorId, Body>();
    const skinned = async (a: AdventureActor, tint?: string): Promise<Body> => {
      const root = new TransformNode(`adv_${a.id}`, scene);
      const pose = new TransformNode(`adv_${a.id}_pose`, scene);
      pose.parent = root;
      const char = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { position: Vector3.Zero(), yawRad: 0, startClip: 'idle_stand', modeId: 'adventure', ...(tint ? { tint } : {}) });
      installSafePlay(char.animator, 'adventure');
      char.root.parent = pose;
      char.root.position.set(0, 0, 0);
      char.root.rotation.set(0, 0, 0);
      const view = bindMovementView({ animator: char.animator, poseNode: pose, actor: () => host.world.actors.get(a.id), telemetry: () => host.movement.inspect(a.id), clock: () => host.tSec });
      return { kind: 'skinned', root, pose, char, view };
    };
    const placeholder = (a: AdventureActor, ph: PlaceholderBody): Body => ({
      kind: 'placeholder', root: ph.root, pose: ph.pose, ph,
      view: bindMovementView({ animator: NO_ANIM, poseNode: ph.pose, actor: () => host.world.actors.get(a.id), telemetry: () => host.movement.inspect(a.id), clock: () => host.tSec }),
    });
    bodies.set(host.playerId, await skinned(host.player));
    const q = host.partnerActor, qDef = host.partnerDefNow();
    if (q && qDef) {
      if (qDef.kind === 'character') bodies.set(q.id, await skinned(q, '#fde68a'));
      else bodies.set(q.id, placeholder(q, partnerCreatureBody(scene, q, qDef, qDef.creature?.stage ?? 0, host.save)));   // lane/models-c: art.creatureBodyV1 (0 = buildCreatureBody)
    }
    if (scene.isDisposed) return;

    // ── the views the lanes handed over ──
    const me = bodies.get(host.playerId)!;
    const combatView = bindCombatView({
      scene, bus: host.bus, combat: host.combat, actors: host.world.actors, localPlayerId: host.playerId,
      // the hit-stop is the host's clock (a time:scale freeze) AND the harness's visual one
      onTellRelease: (actorId) => S?.sfx?.tellRelease(actorId),
      onSwarmSound: (kind, id) => S?.sfx?.swarm(kind, id),   // lane/lock-swarm
      juice: {
        hitStop: (ms = 70) => { host.bus.emit('time:scale', { byId: 'hitstop', world: 0, self: 0, sec: ms / 1000 }); ctx.juice.hitStop(ms); },
        shake: (amp, ms) => ctx.juice.shake(amp, ms),
      },
    });
    const magicView = bindMagicView({ scene, bus: host.bus, magic: host.magic, actors: host.world.actors, localPlayerId: host.playerId, juice: ctx.juice });
    const yardCaps = adventurePhoneCaps(scene);   // lane/fight-b (perf.adventurePhoneStreaks): null on a desktop or with the knob at 0
    if (yardCaps) (scene.metadata ??= {}).felPhoneBurstCap = yardCaps.burstCap;   // visual/ParticleBudget: the hits' share of the row
    const sparks = new GrindSparksView(scene, me.root, 'player', { sparkCap: yardCaps?.sparkCap });
    const speed = new SpeedFlightView(scene, ctx.camera, 'player', { streakCap: yardCaps?.streakCap });

    // ── input: the mapper fills the player's MoveInput at each step's input stage ──
    const mapper = createInputMapper({ bindings: loadBindings() });
    const S: St = {
      sb, mapper, yard, bodies, budget: new BodyBudget(), combatView, magicView, sparks, speed,
      stickL: { x: 0, y: 0 }, stickR: { x: 0, y: 0 }, latchedYaw: null, baseFov: ctx.camera.fov, fovBoost: 0,
      hudSec: 0, saveSec: 0, frame: 0, offKeys: null, storage, lastHud: '', mirror: save.settings.mirror === true, preset: 'runner',
      rigKey: '', sfx: storySfxFor(host), notes: notesFor(host), note: null,
      budgetIn: {
        tier: (scene.metadata as { felTier?: 'mobile' | 'desktop' } | undefined)?.felTier ?? 'desktop',
        eye: host.player.pos,
        pinned: (a) => a.id === host.playerId || a.id === host.partnerId || a.id === host.player.lock?.actorId || a.kind === 'boss',
      },
    };
    states.set(scene, S);
    // ?demo=1 (dev): the headless integration script plays the yard live — every verb, in the real scene, hands off
    // (the script steers in world directions, so its camera yaw is held at 0)
    const demo = param('demo') === '1' ? createScriptDriver(sb, mapper) : null;
    host.setInputSource(host.playerId, (out) => {
      if (demo) { demo.step(); mapper.fill(out, { camYaw: 0, state: host.player.state }); return; }
      mapper.fill(out, { camYaw: camYawOf(ctx, S), state: host.player.state, invertFlightY: sb.save.settings.invertFlightY });
    });
    // the keyboard's d-pad: 1 partner · 2 fuse / mount · 3 / 4 spell slot (no other mode binds the digit keys)
    S.offKeys = bindAdventureKeys((e) => ctx.input.emit(e), undefined, (ev) => lockKey(mapper, ev));   // lane/open-fire: host/keys (1-4, and Z / X turn the view); lane/lock-swarm: U / O = the lock to the next one on the left / right

    // ── the camera ──
    ctx.heroRef.current = me.root;
    ctx.objectiveRef.current = null;
    placeBody(me.root, host.player);
    ctx.camDirector.setPreset('runner');
    ctx.camDirector.snapTo(me.root.position, me.root.position.add(new Vector3(0, 0, 8)));
    SoundKit.startAmbient('wind');

    // THE PROBE SEAM (dev): the sim's state for a probe or a Playwright check
    (scene.metadata ??= {}).adventure = {
      state: () => {
        const p = host.player;
        return { t: +host.tSec.toFixed(2), state: p.state, pos: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2) }, hp: p.stats.hp.cur, bodies: host.world.actors.size, phase: sb.runtime.phase, errors: host.errors.length };
      },
      host,
      spec: sb.spec,   // lane/lock-swarm: the film rig adds its enemies to the camp's list, or they get no body
      demo: () => (demo ? { beat: demo.beat(), reached: { ...demo.reached } } : null),
      poseOf: (id: string) => { const b = bodies.get(id); return b ? { x: b.pose.rotation.x, z: b.pose.rotation.z } : null; },
    };
    if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
      (window as unknown as { __FEL_ADVENTURE__?: unknown }).__FEL_ADVENTURE__ = scene.metadata.adventure;   // dev probes only
    }
    syncFrame(ctx, S, 0);
  },

  onInput(ctx: ModeContext, e: FelInput) {
    const T = stories.get(ctx.scene);
    if (T) { storyInput(T, e); return; }
    const S = states.get(ctx.scene);
    if (!S) return;
    if (e.t === 'stick') { const s = e.side === 'L' ? S.stickL : S.stickR; s.x = e.x; s.y = e.y; }
    S.mapper.onInput(e);
  },

  update(ctx: ModeContext, dt: number) {
    const T = stories.get(ctx.scene);
    if (T) { storyUpdate(ctx, T, dt); return; }
    const S = states.get(ctx.scene);
    if (!S) return;
    S.sb.host.frame(dt);
    syncFrame(ctx, S, dt);
  },

  onBody(ctx: ModeContext, ev: BodyEvent, view: BodyView) {
    void view;
    const T = stories.get(ctx.scene);
    if (T) return mirrorOnBody(ev, { bus: T.session.host.bus, actorId: T.session.host.playerId, enabled: () => T.mirror });
    const S = states.get(ctx.scene);
    if (!S) return false;
    return mirrorOnBody(ev, { bus: S.sb.host.bus, actorId: S.sb.host.playerId, enabled: () => S.mirror });
  },

  dispose() {
    // the harness disposes the scene; the per-scene state goes with its WeakMap entry. Live states are closed here.
    for (const S of live) closeState(S);
    live.clear();
    for (const T of liveStories) closeStory(T);
    liveStories.clear();
  },
};

const live = new Set<St>();

function closeState(S: St): void {
  try { storeYard(S); } catch { /* the device store is best-effort */ }
  if (typeof window !== 'undefined') delete (window as unknown as { __FEL_ADVENTURE__?: unknown }).__FEL_ADVENTURE__;
  S.offKeys?.(); S.offKeys = null;
  koBurstTracker.clear();
  S.combatView.dispose(); S.magicView.dispose(); S.sparks.dispose(); S.speed.dispose(); S.yard.dispose(); S.sfx?.dispose(); S.notes.dispose();
  for (const b of S.bodies.values()) { b.view.dispose(); if (b.ph) b.ph.dispose(); else { b.char?.dispose(); b.pose.dispose(); b.root.dispose(); } }
  S.bodies.clear();
  S.sb.runtime.dispose();
  S.sb.host.dispose();
}

/** lane/lock-swarm: one lock view per running mode (idle with combat.lockCam at 0). */
const LOCK_CAMS = new WeakMap<object, LockCam>();
const lockCamOf = (s: object): LockCam => { let c = LOCK_CAMS.get(s); if (!c) { c = new LockCam(); LOCK_CAMS.set(s, c); } return c; };

/** The camera's yaw for the stick, LATCHED while the stick is held (the basis does not swing with a follow camera). */
function camYawOf(ctx: ModeContext, S: St): number {
  ctx.camDirector.forwardFlatToRef(TMP_FWD);
  const live = Math.atan2(TMP_FWD.x, TMP_FWD.z);
  const held = Math.hypot(S.stickL.x, S.stickL.y) >= STICK_LATCH;
  const steering = Math.hypot(S.stickR.x, S.stickR.y) >= STICK_LATCH;
  return stickBasis(S, live, held, steering, !!S.sb.host.player.lock?.hard);   // lane/lock-swarm: live while an enemy is locked
}

/** Once per rendered frame: bodies, views, camera, HUD, ring, budget, the periodic save. */
function syncFrame(ctx: ModeContext, S: St, dt: number): void {
  live.add(S);
  const h = S.sb.host, scene = ctx.scene;
  S.frame++;
  // bodies: monsters and the boss come and go with the yard's runtime
  for (const a of h.world.actors.values()) {
    if (S.bodies.has(a.id)) continue;
    const kind = archetypeOf(a.id, S.sb.spec) ?? roamKindOf(a.id);   // quality pass 18: a roaming foe wears its kind's body
    if (!kind) continue;
    const ph = buildMonsterBody(scene, a, kind, (id) => h.combat.telegraphOf(id));   // lane/models-c: the tell drives the stand-in (art.foeBodiesV1)
    S.bodies.set(a.id, {
      kind: 'placeholder', root: ph.root, pose: ph.pose, ph,
      view: bindMovementView({ animator: NO_ANIM, poseNode: ph.pose, actor: () => h.world.actors.get(a.id), telemetry: () => h.movement.inspect(a.id), clock: () => h.tSec }),
    });
  }
  for (const [id, b] of S.bodies) {
    const a = h.world.actors.get(id);
    if (!a) { b.view.dispose(); b.ph?.dispose(); S.bodies.delete(id); S.budget.forget(id); continue; }
    placeBody(b.root, a);
    const visible = (a.kind !== 'partner' || partnerBodyVisible(a)) && S.budget.of(id) !== 'culled';
    if (b.root.isEnabled() !== visible) b.root.setEnabled(visible);
    if (visible && BodyBudget.animates(S.budget.of(id), S.frame)) b.view.sync(dt);
    if (a.kind === 'monster' && !(a.stats.hp.cur > 0)) {
      if (combatKoBurstOn() || winResultOn()) {   // quality pass 17 (advWin.result): a cleared foe goes in the light, whichever switch asked
        koBurstTracker.onKo(a.id);
        const f = koBurstTracker.stepKo(a.id, dt, motionPolicy().reduced);
        b.pose.scaling.setAll(f.scale);
        if (f.hideRoot) b.root.setEnabled(false);
      } else {
        b.pose.rotation.x = -Math.PI / 2;   // a downed placeholder lies down
      }
    }
  }
  const me = h.player;
  S.sparks.sync(me, h.movement.inspect(h.playerId));
  S.speed.sync(me, h.movement.inspect(h.playerId), h.tSec);
  S.combatView.sync();
  S.magicView.sync();
  S.yard.sync();
  S.note = S.notes.update(dt);   // lane/open-fire
  if (S.sfx) { ctx.camDirector.forwardFlatToRef(TMP_FWD); S.sfx.update(dt, Math.atan2(TMP_FWD.x, TMP_FWD.z)); }

  // the camera: the host's held hint as a director rig
  const rig = h.camera.rig();
  if (rig.preset !== S.preset) { S.preset = rig.preset; ctx.camDirector.setPreset(rig.preset); }
  if (rig.hint !== S.rigKey) { S.rigKey = rig.hint; ctx.camDirector.tuneFollow({ distance: rig.distance, height: rig.height, lag: rig.lag, lookAhead: rig.lookAhead }); }
  const lc = lockCamOf(S); lc.before(ctx.camera);   // lane/lock-swarm (combat.lockCam)
  ctx.camDirector.look(lc.active ? 0 : S.stickR.x, lc.active ? 0 : S.stickR.y, dt);
  const target = rig.objectiveId ? h.world.actors.get(rig.objectiveId) : undefined;
  TMP_SUBJECT.set(me.pos.x, me.pos.y, me.pos.z);
  TMP_VEL.set(me.vel.x, me.vel.y, me.vel.z);
  ctx.camDirector.update(TMP_SUBJECT, TMP_VEL, target ? TMP_OBJ.set(target.pos.x, target.pos.y + target.height * 0.5, target.pos.z) : null);
  lc.after(ctx.camera, me, target && me.lock?.hard ? target : null, h.world, S.stickR, scene.getEngine().getAspectRatio(ctx.camera), dt);
  S.fovBoost += (rig.fovBoostDeg - S.fovBoost) * (1 - Math.exp(-FOV_EASE * Math.max(0, dt)));
  ctx.camera.fov = S.baseFov + (S.fovBoost * Math.PI) / 180 + lc.fov;   // lane/lock-swarm: lc.fov is 0 unless the lock view is squeezed

  // the ring is the stamina pool; the HUD at HUD_HZ, and only when it changed
  ctx.stamina?.(me.stats.stamina.max > 0 ? me.stats.stamina.cur / me.stats.stamina.max : 1);
  S.hudSec += dt;
  if (S.hudSec >= 1 / HUD_HZ || S.frame === 1) {
    S.hudSec = 0;
    const hud = { ...hudOf(S), ...fightHudKeys(h), ...slice2HudKeys(h), ...winHudKeys(h) };   // lane/combat-hud + Phase 3 Slice 2 ({} at 0)
    const key = JSON.stringify(hud);
    if (key !== S.lastHud) { S.lastHud = key; ctx.setHud(hud); }
  }
  fightHudTick(ctx.scene, h, h.tSec);   // lane/combat-hud: the small bars over hurt or locked foes (no-op at combat.bars2 0)
  fightSupersTick(ctx, h, 'adventure', dt);   // lane/combat-hud: the supers' beat (no-op at combat.ultimates 0)

  // the body budget, every half-second (the player, the partner, the lock and a boss are always full)
  S.budgetIn.eye = me.pos;
  S.budget.update(h.world.actors.values(), dt, S.budgetIn);

  S.saveSec += dt;
  if (S.saveSec >= SAVE_EVERY_SEC) { S.saveSec = 0; try { storeYard(S); } catch { /* best-effort */ } }
}

// ── THE STORY FACE (Phase B, 2026-10-07) ────────────────────────────────────────────────────────────────────────

/** Seconds between the story's progress saves (beats and checkpoints save too). [TUNE] */
const STORY_SAVE_EVERY_SEC = 30;
/** The dialogue box refreshes at this rate (the reveal is smooth enough; React need not re-render every frame). [TUNE] */
const STORY_UI_HZ = 30;

interface StoryState {
  session: StorySession;
  mapper: InputMapper;
  inputSt: StoryInputState;
  view: StoryView;
  bodies: Map<ActorId, Body>;
  budget: BodyBudget;
  combatView: CombatView;
  magicView: MagicView;
  sparks: GrindSparksView;
  speed: SpeedFlightView;
  stickL: { x: number; y: number };
  stickR: { x: number; y: number };
  latchedYaw: number | null;
  baseFov: number;
  fovBoost: number;
  hudSec: number;
  uiSec: number;
  saveSec: number;
  frame: number;
  lastHud: string;
  mirror: boolean;
  preset: string;
  rigKey: string;
  snap: boolean;
  flight: boolean;
  demo: PlaythroughDriver | null;
  offKeys: (() => void) | null;
  /** lane/open-fire (story.trainer): the trainer's figure; null = off. */
  trainerView: TrainerView | null;
  chapterTitle: string | null;
  placeholder: boolean;
  budgetIn: St['budgetIn'];
  /** Mounted by a probe at `?beat=`: never stored. */
  probe: boolean;
  /** lane/story (story.endCard): the end card of the chapter just finished, until the player dismisses it. */
  ending: ChapterEnding | null;
  /** The hand-off (2026-12-25): a chapter ended with no end card to dismiss (story.endCard 0), so the next frame goes on to the next chapter. */
  goOn: boolean;
  /** The harness's backdrop meshes (found once), carried with the camera. */
  sky?: AbstractMesh[];
  /** improve pass phase 5 (story.sfxOn): the sound effects; null with the knob off. */
  sfx: StorySfx | null;
  /** lane/open-fire: why a press did nothing (the HUD's `note`), and the line on screen now. */
  notes: MoveNotes;
  note: string | null;
  /** improve pass phase 7 (story.worldDressed): the worlds' dressing; null with the knob off. */
  dress: WorldDress | null;
  /** lane/env-world1 (art.world1): Stonerise's art; null with the knob off for this tier. */
  art: StoneriseArt | null;
  /** lane/adv-phone (perf.storyPhoneScene): the phone's scene measures; null on a desktop or with the knob at 0. */
  spp: StoryPhonePerf | null;
  /** lane/world-change (world.changeStory): what the party's magic leaves on the open ground; null = off. */
  change: StoryChange | null;
  /** lane/env-restore (world.lifeOn): World 1's life level; null with the switch off and no `?world.life=` (nothing mounted). */
  life: WorldLife | null;
  /** improve pass phase 9 (venue.camClearView): the solids' boxes (the blocks, and the trees once they land); null = off. */
  cam: { blocks: CamBox[]; all: CamBox[]; near: CamBox[]; sec: number; pulls: number } | null;
  /** lane/story-ch2 (story.ch2): World 2's view, its grey (story.ch2Grey) and the shadow's body (the player's look, drained); null = no World 2. */
  ch2: { view: Ch2Mount; grey: ReturnType<typeof mountCh2Grey> | null; shadow: Body | null; loading: boolean; spawnShadow: () => Promise<Body>; monsters: MonsterOnes | null } | null;
}

/** The story's trees (the dressing's tall props) are solids for the camera; low grass, bushes and rocks are not. */
const STORY_TALL_PROP = /^dress_prop_(pine|pineTall|oak|tree)_/;

/** The nature kit starts loading after this many played frames (about a second), never during the load. */
const DRESS_PROPS_AFTER_FRAMES = 60;

const stories = new WeakMap<Scene, StoryState>();
const liveStories = new Set<StoryState>();
const TMP_CAM = new Vector3(), TMP_TGT = new Vector3();

/** The browser's voice for a line: a recorded take when the text has one, else the least robotic TTS (speakNatural). */
const STORY_SPEAKER: StorySpeaker = {
  speak: (text) => { try { if (SoundKit.voiceOn) speakNatural(text, { source: 'adventure' }); } catch { /* no speech */ } },
  cancel: () => { try { cancelNatural(); } catch { /* nothing speaking */ } },
};

/** lane/travel: since your spot in free roam was last written (s). */
let storyPosSec = 0;
function storeStory(T: StoryState, save?: AdventureSave): void {
  if (T.probe) return;   // a probe's resumed copy never overwrites the player's save
  try { storeStorySave(save ?? T.session.progressSave(), { now: Date.now(), who: storyUi.who }); } catch { /* best-effort: the device store */ }
}

async function loadStory(ctx: ModeContext): Promise<void> {
  const scene = ctx.scene;
  const loaded = loadStorySave(Date.now()).save;
  // the page's first-run picker writes the partner before START; a direct mount without one gets the default creature
  // (assumption: the probe and /dev/mode mounts), never stored until the session saves
  if (!loaded.partner) loaded.partner = partnerFromPick({ kind: 'creature', speciesId: 'strideraptor' });
  // ?beat=<id> (a probe's seam: the perf sweep measures a camp, not the hub): Chapter 1 resumed at that beat, at the
  // last checkpoint before it, through the real resume path; nothing of it is saved
  const probeBeat = param('beat');
  const ch1 = probeBeat ? chapterById('ch01') : null;
  let at = ch1 ? ch1.beats.findIndex((b) => b.id === probeBeat) : -1;
  if (ch1 && at >= 0) {
    const cp = ch1.beats.slice(0, at + 1).reverse().find((b) => b.checkpoint)?.checkpoint ?? null;
    loaded.story = { ...loaded.story, chapterId: ch1.id, beatId: probeBeat, checkpoint: cp, flags: {} };
  }
  // lane/story-ch2: `?beat=` names a Chapter 2 beat too (with story.ch2 on): a save that played Chapter 1, resumed there; never stored
  const ch2c = probeBeat && at < 0 ? chapterById(CH2.chapterId) : null;
  const at2 = ch2c ? ch2c.beats.findIndex((b) => b.id === probeBeat) : -1;
  if (ch2c && at2 >= 0) {
    const s2 = playthroughSaveCh2('lead');
    const cp = ch2c.beats.slice(0, at2 + 1).reverse().find((b) => b.checkpoint)?.checkpoint ?? s2.story.checkpoint;
    const bolt = `bolt.${loaded.partner?.element ?? 'light'}`;
    loaded.story = { ...s2.story, chapterId: ch2c.id, beatId: probeBeat, checkpoint: cp };
    loaded.player = { ...loaded.player, spells: { known: [bolt], equipped: [bolt, null, null, null] } };
    at = at2;
  }
  const seedQ = Number(param('seed'));
  let T: StoryState | null = null;
  const session = new StorySession({
    save: loaded,
    seed: Number.isFinite(seedQ) && seedQ > 0 ? seedQ : 0x5eed,
    band: ctx.prqBand ?? null,
    voice: new StoryVoice(STORY_SPEAKER),
    onSave: (s) => { if (T) storeStory(T, s); },
    onWarp: () => { if (T) { T.snap = true; T.sfx?.warp(); } },
    // lane/story (story.endCard): a chapter's end brings up its end card (what it paid, and what comes next)
    onEvent: (e) => {
      T?.sfx?.runner(e);
      // lane/rewards-a (L7, rewards.chapterPay): stamp a chapter's start on its first beat this visit, claim its pay at its end
      if (T && !T.probe && e.kind === 'beat') chapterSeen(T.session.progressSave().story.chapterId);
      if (T && !T.probe && e.kind === 'chapter') chapterFinished(e.chapterId);
      if (!T || e.kind !== 'chapter') return;
      // the hand-off: with no end card the next frame goes on to the next chapter; with one, dismissing it does (storyGoOn)
      if (feel('story.endCard', STORY_END_CARD) < 0.5) { T.goOn = true; return; }
      T.ending = chapterEnding(e.chapterId, T.session.progressSave());
    },
  });
  const host = session.host;
  const view = buildStoryView(scene, session.map, session.gates);
  const ch2v = session.ch2 ? mountCh2View(scene, session.map, session.ch2, (scene.metadata as { felTier?: string } | undefined)?.felTier === 'mobile') : null;   // lane/story-ch2: World 2 only
  // look pass C1: the dressing never casts on a phone (only a desktop's trees do), its props per world; story.gradeV2 its palette linear
  const gradeOn = feel('story.gradeV2', STORY_GRADE_V2) >= 0.5;
  const dress = feel('story.worldDressed', STORY_WORLD_DRESSED) >= 0.5 ? mountWorldDress(scene, [...session.map.worlds.values()], undefined, {
    phone: (scene.metadata as { felTier?: string } | undefined)?.felTier === 'mobile',
    linear: gradeOn,
    cut: dressCutOf(param('dresscut')),
    uncast: (m) => ctx.lights?.shadows?.removeShadowCaster(m, true),
  }) : null;
  if (gradeOn) gradeStoryScene(scene);
  // lane/env-world1: World 1's art over the dressing (0 = nothing built; 1 desktop and TV; 2 phones too)
  const phoneTier = (scene.metadata as { felTier?: string } | undefined)?.felTier === 'mobile';
  const w1 = session.map.worlds.get('w1');
  const art = w1 && artOn(feel('art.world1', ART_WORLD1), phoneTier) ? mountStonerise(scene, {
    world: w1, lights: ctx.lights ?? null, phone: phoneTier, life: artOn(feel('art.world1Life', ART_WORLD1_LIFE), phoneTier),
    uncast: (m) => ctx.lights?.shadows?.removeShadowCaster(m, true),
    cast: (m) => ctx.lights?.shadows?.addShadowCaster(m, false),
  }) : null;
  if (art) (scene.metadata ??= {}).felArtWorld1 = art;   // the probe's same-frame A/B (scripts/probes/env-world1/w1-rig.mts)
  // lane/adv-phone (perf.storyPhoneScene): the story inside its phone row; phones only (0 = the scene as before)
  const spp = phoneTier && w1 && feel('perf.storyPhoneScene', STORY_PHONE_SCENE) >= 0.5 ? mountStoryPhonePerf(scene, {
    hubSouthZ: w1.area.maxZ, hubArea: session.map.worlds.get('hub')?.area ?? { minX: -36, maxX: 36, minZ: -36, maxZ: 36 },
    farHubM: Math.max(0, feel('perf.storyPhoneFarHub', STORY_PHONE_FAR_HUB)), uncast: (m) => ctx.lights?.shadows?.removeShadowCaster(m, true),
    recast: (m) => ctx.lights?.shadows?.addShadowCaster(m, true),
    casters: () => ctx.lights?.shadows?.getShadowMap()?.renderList,
    rebake: (r) => (scene.metadata as { felShadowCache?: { invalidate?(r?: string): void } } | null)?.felShadowCache?.invalidate?.(r),
  }) : null;
  if (spp) (scene.metadata ??= {}).felStoryPhonePerf = spp;   // the probe's same-frame A/B (scripts/probes/adv-phone/phone-rig.mts)
  // lane/env-weather: weighted by the camera as the Stonerise art blends (the hub keeps its own air); the save's chapter flag read, never written
  if (w1) mountEnvWeather(scene, { world: 'stonerise', lights: ctx.lights, phone: phoneTier, weight: () => stoneriseWeight(ctx.camera.globalPosition.z), storyStorm: () => session.save.story.flags[chapterDoneFlag('ch01')] === true });

  // the party's bodies (the yard's way: the player through CharacterLibrary.spawn, a creature as a placeholder)
  const bodies = new Map<ActorId, Body>();
  const skinned = async (a: AdventureActor, tint?: string, playerLook = false): Promise<Body> => {
    const root = new TransformNode(`adv_${a.id}`, scene);
    const pose = new TransformNode(`adv_${a.id}_pose`, scene);
    pose.parent = root;
    const char = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { position: Vector3.Zero(), yawRad: 0, startClip: 'idle_stand', modeId: 'adventure', ...(tint ? { tint } : {}), ...(playerLook ? { playerLook } : {}) });
    installSafePlay(char.animator, 'adventure');
    char.root.parent = pose;
    char.root.position.set(0, 0, 0);
    char.root.rotation.set(0, 0, 0);
    const v = bindMovementView({ animator: char.animator, poseNode: pose, actor: () => host.world.actors.get(a.id), telemetry: () => host.movement.inspect(a.id), clock: () => host.tSec });
    return { kind: 'skinned', root, pose, char, view: v };
  };
  bodies.set(host.playerId, await skinned(host.player));
  const q = host.partnerActor, qDef = host.partnerDefNow();
  if (q && qDef) {
    if (qDef.kind === 'character') bodies.set(q.id, await skinned(q, '#fde68a'));
    else {
      const ph = partnerCreatureBody(scene, q, qDef, qDef.creature?.stage ?? 0, session.save);   // lane/models-c: art.creatureBodyV1 (0 = buildCreatureBody)
      spp?.joinBody(ph);   // lane/adv-phone: its parts one draw on a phone (perf.storyPhoneScene)
      bodies.set(q.id, { kind: 'placeholder', root: ph.root, pose: ph.pose, ph, view: bindMovementView({ animator: NO_ANIM, poseNode: ph.pose, actor: () => host.world.actors.get(q.id), telemetry: () => host.movement.inspect(q.id), clock: () => host.tSec }) });
    }
  }
  if (scene.isDisposed) { session.dispose(); spp?.dispose(); art?.dispose(); dress?.dispose(); ch2v?.dispose(); view.dispose(); return; }
  const me = bodies.get(host.playerId)!;
  if (me.char) void drawOwnHeight(scene, me.char);   // lane/travel (world.seams): your own height in the story, drawing only
  const combatView = bindCombatView({
    scene, bus: host.bus, combat: host.combat, actors: host.world.actors, localPlayerId: host.playerId,
    onTellRelease: (actorId) => T?.sfx?.tellRelease(actorId),
    onSwarmSound: (kind, id) => T?.sfx?.swarm(kind, id),   // lane/lock-swarm
    juice: {
      hitStop: (ms = 70) => { host.bus.emit('time:scale', { byId: 'hitstop', world: 0, self: 0, sec: ms / 1000 }); ctx.juice.hitStop(ms); },
      shake: (amp, ms) => ctx.juice.shake(amp, ms),
    },
  });
  const magicView = bindMagicView({ scene, bus: host.bus, magic: host.magic, actors: host.world.actors, localPlayerId: host.playerId, juice: ctx.juice });
  const mapper = createInputMapper({ bindings: loadBindings() });
  const chapter = session.save.story.chapterId ? chapterById(session.save.story.chapterId) : null;
  if (at < 0) claimFinished(session.save.story.flags);   // lane/rewards-a (L7): a finished chapter not yet paid is claimed again (once per account, the server's rule)
  if (at < 0) syncShipSlot(session.save.story.flags);   // lane/rewards-b (R25): the ship's tiers into the save's flags, saved at the next checkpoint
  // lane/rewards-c (R5): a training day's first session starts with a special charged and training XP, inside the Mirror's session caps
  if (at < 0) void chargeStoryTrainDay(session.save.story.flags, (g) => host.stats.grantTraining(host.playerId, g));
  const caps = readStoryStreakCaps(scene);   // lane/adv-phone (perf.storyPhoneStreaks): null on a desktop or with the knob at 0
  T = {
    session, mapper, inputSt: storyInputState(), view, bodies, budget: new BodyBudget(), combatView, magicView,
    sparks: new GrindSparksView(scene, me.root, 'player', { sparkCap: caps?.sparkCap }), speed: new SpeedFlightView(scene, ctx.camera, 'player', { streakCap: caps?.streakCap }),
    stickL: { x: 0, y: 0 }, stickR: { x: 0, y: 0 }, latchedYaw: null, baseFov: ctx.camera.fov, fovBoost: 0,
    hudSec: 0, uiSec: 0, saveSec: 0, frame: 0, lastHud: '', mirror: session.save.settings.mirror === true, preset: 'runner', rigKey: '',
    snap: true, flight: flightUnlockedIn(session.save.story.flags), demo: null, offKeys: null, probe: at >= 0,
    trainerView: session.trainer ? mountTrainerView(scene) : null,   // lane/open-fire
    chapterTitle: chapter?.title ?? null, placeholder: !!chapter?.placeholder, ending: null, goOn: false, sfx: storySfxFor(host), notes: notesFor(host), note: null, dress, art, spp, change: null,
    // lane/env-restore: the save's story progress, read live and never written; blended by the camera's z (the hub stays alive)
    life: lifeWanted() ? mountLife(scene, ctx.lights, {
      id: 'stonerise', level: targetLife('stonerise', () => session.save.story), weight: () => stoneriseWeight(ctx.camera.globalPosition.z),
      groups: [...STONERISE_GROUPS], glows: STONERISE_GLOWS, particles: STONERISE_PARTICLES, bed: kitBed(SoundKit),
    }) : null,
    cam: feel('venue.camClearView', VENUE_CAM_CLEAR_VIEW) >= 0.5 ? (() => {
      const blocks = session.map.pieces.filter((p) => p.kind === 'block').map((p) => {
        const b = p as Extract<typeof p, { kind: 'block' }>;
        return { minX: b.minX, maxX: b.maxX, minY: b.y0, maxY: b.top, minZ: b.minZ, maxZ: b.maxZ } as CamBox;
      });
      if (art) blocks.push(...art.camBoxes.map((b) => ({ ...b, insideOnly: true })));   // env-world1: the stands, columns and arch
      return { blocks, all: blocks, near: [], sec: 0, pulls: 0 };
    })() : null,
    // lane/story-ch2: the shadow rival wears the player's own look, drained of colour (models-q: CharacterLibrary's playerLook,
    // the player's own file, Closet look and accessories on its own materials, then core/mirrorLook's drain), spawned when it steps out
    ch2: ch2v && session.ch2 ? {
      view: ch2v, grey: ch2GreyOn() ? mountCh2Grey(scene, session.ch2, ch2v.materials) : null, shadow: null, loading: false,
      // the shadow casts no shadow (and so costs the phone's shadow map nothing), and every colour it wears is drained to its grey
      spawnShadow: () => skinned({ id: 'boss.shadow' } as AdventureActor, undefined, true).then((b) => {
        drainLook(scene, b.char!.root, { shadows: () => ctx.lights?.shadows ?? null });
        return b;
      }),
      monsters: mountMonsterOne(scene, { phone: phoneTier, shadow: (m, on) => { const g = ctx.lights?.shadows; if (on) g?.addShadowCaster(m, false); else g?.removeShadowCaster(m, false); } }),   // lane/monster-bar: null with art.monsterOne at 0
    } : null,
    budgetIn: {
      tier: (scene.metadata as { felTier?: 'mobile' | 'desktop' } | undefined)?.felTier ?? 'desktop',
      eye: host.player.pos,
      pinned: (a) => a.id === host.playerId || a.id === host.partnerId || a.id === host.player.lock?.actorId || a.kind === 'boss',
    },
  };
  const S = T;
  stories.set(scene, S);
  liveStories.add(S);
  // ?demo=1: the headless Chapter 1 script plays the story live (its camera yaw held at 0)
  if (param('demo') === '1') S.demo = createPlaythroughDriver(session, mapper, S.inputSt);
  host.setInputSource(host.playerId, (out) => {
    if (S.demo) { S.demo.step(); mapper.fill(out, { camYaw: 0, state: host.player.state }); return; }
    mapper.fill(out, { camYaw: storyCamYaw(ctx, S), state: host.player.state, invertFlightY: session.save.settings.invertFlightY });
    session.trainer?.input(out);   // lane/open-fire: beside the trainer the partner button is the lesson
  });
  S.offKeys = bindAdventureKeys((e) => ctx.input.emit(e), undefined, (ev) => lockKey(mapper, ev));   // lane/open-fire: host/keys (1-4, and Z / X turn the view); lane/lock-swarm: U / O = the lock to the next one on the left / right
  storyUi.bind({
    press: () => session.runner.press(), release: () => session.runner.release(),
    choose: (i) => session.runner.choose(i), skip: () => session.runner.skipScene(),
    setMirror: (on) => { S.mirror = on; session.save.settings.mirror = on; storeStory(S); },
    reloadBindings: () => { const b = loadBindings(); for (const a of ADVENTURE_ACTIONS) mapper.rebind(a, b?.[a] ?? DEFAULT_BINDINGS[a]); },
    dismissEnding: () => { S.ending = null; storyGoOn(S); },
  });
  bindSkillStory({ save: session.save, progress: () => session.progressSave(), store: () => storeStory(S), playerId: host.playerId });   // quality pass 16: reads only, until advSkills.trees is on

  ctx.heroRef.current = me.root;
  ctx.objectiveRef.current = null;
  placeBody(me.root, host.player);
  ctx.camDirector.setPreset('runner');
  ctx.camDirector.snapTo(me.root.position, me.root.position.add(new Vector3(0, 0, 8)));
  SoundKit.startAmbient('wind');
  session.start();
  // lane/travel (world.seams): in free roam you come back to the spot you left; a chapter in progress keeps its own checkpoints
  if (worldSeamsOn() && session.storyMode === 'free' && at < 0) {
    const been = (x: number, z: number): boolean => [...session.map.worlds.values()].some((w) => (w.id === session.map.hubId || session.save.story.worldsVisited.includes(w.id)) && x >= w.area.minX && x <= w.area.maxX && z >= w.area.minZ && z <= w.area.maxZ);
    const back = standsStill(readStoryPos(), (x, z) => host.world.groundY(x, z), been);
    if (back) {
      host.player.warp = { x: back.x, y: back.y, z: back.z }; host.player.facingYaw = back.yaw;
      const pal = host.partnerActor; if (pal) { const bx = back.x + Math.cos(back.yaw) * 1.6, bz = back.z - Math.sin(back.yaw) * 1.6, by = host.world.groundY(bx, bz); pal.warp = by !== null && Math.abs(by - back.y) < 0.6 ? { x: bx, y: by, z: bz } : { x: back.x, y: back.y, z: back.z }; }
      S.snap = true;
    }
  }
  mountStoryRoam(scene, host, session.map, () => session.runner.running);   // quality pass 18: null, nothing built, while both advRoam switches are 0
  S.change = mountStoryChange(scene, host, session.map, { chapterRunning: () => session.runner.running, shake: (a, ms) => ctx.juice.shake(a, ms), say: (l) => S.notes.say(l) });   // lane/world-change: after the roaming, whose walks it bends round stone
  if (!S.chapterTitle && session.runner.chapterId) { const c = chapterById(session.runner.chapterId); S.chapterTitle = c?.title ?? null; S.placeholder = !!c?.placeholder; }

  // THE PROBE SEAM (the story's state for a Playwright check)
  (scene.metadata ??= {}).adventure = {
    face: 'story',
    state: () => {
      const p = host.player;
      return {
        t: +host.tSec.toFixed(2), state: p.state, pos: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2) }, hp: p.stats.hp.cur,
        bodies: host.world.actors.size, errors: host.errors.length, beat: session.runner.beat?.id ?? null, paused: session.paused,
        done: session.runner.done, fused: p.fusion.active, flight: flightUnlockedIn(session.save.story.flags), doing: S.demo?.doing() ?? null,
        ending: S.ending ? S.ending.chapterId : null, storyMode: session.storyMode, objective: session.runner.objective(),
        camPulls: S.cam ? S.cam.pulls : null,
      };
    },
    host, session,
    // lane/story: the ?demo=1 script's step, for a probe that fast-forwards the story (the script also taps through scenes)
    drive: () => S.demo?.step(),
  };
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
    (window as unknown as { __FEL_ADVENTURE__?: unknown }).__FEL_ADVENTURE__ = scene.metadata.adventure;   // dev probes only
  }
  storySync(ctx, S, 0);
}

function storyInput(T: StoryState, e: FelInput): void {
  if (e.t === 'stick') { const s = e.side === 'L' ? T.stickL : T.stickR; s.x = e.x; s.y = e.y; }
  if (T.demo) return;   // the demo plays itself
  routeStoryInput(e, T.session.runner, T.mapper, T.inputSt);
}

/**
 * The hand-off (2026-12-25, with Chapter 2 on): a finished chapter goes on to the next one in the same session (session.advance).
 * Before, the end card's button only cleared the card: the session stayed in free roam, `reached('ch02')` stayed false and the upper
 * gate stayed shut, so Chapter 2 began only after a reload. With every chapter played this is free roam, as before.
 */
function storyGoOn(T: StoryState): void {
  const s = T.session;
  if (s.runner.running || s.advance() !== 'chapter') return;
  const c = s.runner.chapterId ? chapterById(s.runner.chapterId) : null;
  T.chapterTitle = c?.title ?? null; T.placeholder = !!c?.placeholder;
  storeStory(T);
}

function storyUpdate(ctx: ModeContext, T: StoryState, dt: number): void {
  if (T.goOn) { T.goOn = false; storyGoOn(T); }
  settleStoryInput(T.session.runner, T.mapper, T.inputSt);
  if (T.demo && T.session.paused) T.demo.step();   // the script taps through the scenes too
  T.session.frame(dt);
  if (worldSeamsOn() && !T.probe && !T.demo && T.session.storyMode === 'free' && !T.session.paused && (storyPosSec += dt) >= STORY_POS_EVERY_S) {   // lane/travel
    storyPosSec = 0;
    const p = T.session.host.player;
    if (p.state === 'ground' && p.grounded && p.stats.hp.cur > 0) writeStoryPos({ x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.facingYaw });
  }
  storySync(ctx, T, dt);
}

function storyCamYaw(ctx: ModeContext, T: StoryState): number {
  ctx.camDirector.forwardFlatToRef(TMP_FWD);
  const yaw = Math.atan2(TMP_FWD.x, TMP_FWD.z);
  const held = Math.hypot(T.stickL.x, T.stickL.y) >= STICK_LATCH;
  const steering = Math.hypot(T.stickR.x, T.stickR.y) >= STICK_LATCH;
  return stickBasis(T, yaw, held, steering, !!T.session.host.player.lock?.hard);   // lane/lock-swarm: live while an enemy is locked
}

function storySync(ctx: ModeContext, T: StoryState, dt: number): void {
  const s = T.session, h = s.host, scene = ctx.scene;
  T.frame++;
  if (T.ch2?.monsters && h.player.pos.z > (s.map.worlds.get('w2')?.area.minZ ?? Infinity)) T.ch2.monsters.want();   // lane/monster-bar: fetched once he is in the storm's world
  if (T.dress && T.frame === DRESS_PROPS_AFTER_FRAMES) void T.dress.loadProps().then((n) => { T.spp?.propsLanded(); try { T.art?.propsLanded(); } catch (e) { console.warn('[FEL-W1] art props', e); } console.info(`[FEL-PERF] story dress: ${n} props`); });
  const facing = feel('story.foeFacing', STORY_FOE_FACING) >= 0.5;   // lane/monster-bar
  // bodies: the encounters' monsters come and go with the story runtime
  for (const a of h.world.actors.values()) {
    if (T.bodies.has(a.id)) continue;
    const kind = s.runtime.archetypeOf(a.id) ?? roamKindOf(a.id);   // quality pass 18: a roaming foe wears its kind's body
    if (!kind) continue;
    // lane/story-ch2: a rim's body is its hoop; the shadow is the player's look (loaded once, then handed to the body map)
    const c2 = T.ch2;
    if (c2?.view.skipBody(a.id)) continue;
    if (c2 && a.id === 'boss.shadow') {
      if (c2.shadow) { registerFoeBody(c2.shadow.root); T.bodies.set(a.id, c2.shadow); c2.shadow = null; }
      else if (!c2.loading) { c2.loading = true; void c2.spawnShadow().then((b) => { if (scene.isDisposed) { b.char?.dispose(); b.root.dispose(); } else c2.shadow = b; }).catch((e) => console.warn('[FEL-CH2] shadow body', e)); }
      continue;
    }
    const one = c2?.monsters?.take(a, (id) => h.combat.telegraphOf(id), () => h.player.pos) ?? null;   // lane/monster-bar: its sculpted body, when it has one and it is here
    const ph = one ?? buildMonsterBody(scene, a, kind, (id) => h.combat.telegraphOf(id));   // lane/models-c: the tell drives the stand-in (art.foeBodiesV1)
    if (!one) c2?.view.tint(a.id, ph);
    if (!one) T.spp?.joinBody(ph);   // lane/adv-phone: its parts one draw on a phone (perf.storyPhoneScene)
    T.bodies.set(a.id, {
      kind: 'placeholder', root: ph.root, pose: ph.pose, ph,
      view: bindMovementView({ animator: NO_ANIM, poseNode: ph.pose, actor: () => h.world.actors.get(a.id), telemetry: () => h.movement.inspect(a.id), clock: () => h.tSec }),
    });
  }
  for (const [id, b] of T.bodies) {
    const a = h.world.actors.get(id);
    if (!a || (b.ph && T.ch2?.monsters?.late(id) && a.stats.hp.cur > 0 && !h.combat.telegraphOf(id))) { b.view.dispose(); b.ph?.dispose(); T.bodies.delete(id); T.budget.forget(id); continue; }   // lane/monster-bar: a sculpted body that arrived late is taken up between blows
    placeBody(b.root, a);
    if (facing && a.kind === 'monster') faceTarget(b.root, a, (x) => h.world.actors.get(x), h.combat.telegraphOf(id)?.phase === 'strike', dt);
    const visible = (a.kind !== 'partner' || partnerBodyVisible(a)) && T.budget.of(id) !== 'culled';
    if (b.root.isEnabled() !== visible) b.root.setEnabled(visible);
    if (visible && BodyBudget.animates(T.budget.of(id), T.frame)) b.view.sync(dt);
    if ((a.kind === 'monster' || a.kind === 'boss') && !(a.stats.hp.cur > 0)) {
      if (combatKoBurstOn() || winResultOn()) {   // quality pass 17 (advWin.result): a cleared foe goes in the light, whichever switch asked
        koBurstTracker.onKo(a.id);
        const f = koBurstTracker.stepKo(a.id, dt, motionPolicy().reduced);
        b.pose.scaling.setAll(f.scale);
        if (f.hideRoot) b.root.setEnabled(false);
      } else {
        b.pose.rotation.x = -Math.PI / 2;
      }
    }
  }
  if (T.ch2) { T.ch2.view.sync(dt); T.ch2.grey?.sync(); }   // lane/story-ch2
  const me = h.player;
  T.sparks.sync(me, h.movement.inspect(h.playerId));
  T.speed.sync(me, h.movement.inspect(h.playerId), h.tSec);
  T.combatView.sync();
  T.magicView.sync();
  if (s.trainer) {   // lane/open-fire (story.trainer): the lesson, said and heard
    T.trainerView?.sync(h.player.pos, dt);
    for (const e of s.trainer.drain()) { T.notes.say(trainerWords(e)); T.sfx?.lesson(e.kind === 'learned'); if (s.trainer.near()) T.trainerView?.taught(); }
  }
  T.note = T.notes.update(dt) ?? s.trainer?.line() ?? null;   // lane/open-fire
  if (T.sfx) { ctx.camDirector.forwardFlatToRef(TMP_FWD); T.sfx.update(dt, Math.atan2(TMP_FWD.x, TMP_FWD.z), s.paused); }
  const flight = flightUnlockedIn(s.save.story.flags);
  if (flight !== T.flight || T.frame === 1) { T.flight = flight; T.view.syncGates({ flight, reached: (id) => s.reached(id) }); }

  // the camera: a cutscene's track while a scene plays; otherwise the host's hint as a director rig (the yard's way)
  const cut = s.runner.cutscene.camera();
  if (s.paused && cut) {
    TMP_CAM.set(cut.position.x, cut.position.y, cut.position.z);
    TMP_TGT.set(cut.target.x, cut.target.y, cut.target.z);
    ctx.camera.position.copyFrom(TMP_CAM);
    ctx.camera.setTarget(TMP_TGT);
    aimSeeThrough(TMP_CAM, TMP_CAM);   // a scene's own camera: nothing gives way
    ctx.camera.fov = (cut.fov * Math.PI) / 180;
    T.snap = true;
  } else {
    const rig = h.camera.rig();
    if (rig.preset !== T.preset) { T.preset = rig.preset; ctx.camDirector.setPreset(rig.preset); }
    if (rig.hint !== T.rigKey) { T.rigKey = rig.hint; ctx.camDirector.tuneFollow({ distance: rig.distance, height: rig.height, lag: rig.lag, lookAhead: rig.lookAhead }); }
    const root = T.bodies.get(h.playerId)?.root;
    if (T.snap && root) { T.snap = false; ctx.camDirector.snapTo(root.position, root.position.add(new Vector3(Math.sin(me.facingYaw) * 8, 0, Math.cos(me.facingYaw) * 8))); }
    const lc = lockCamOf(T); lc.before(ctx.camera);   // lane/lock-swarm (combat.lockCam)
    ctx.camDirector.look(lc.active ? 0 : T.stickR.x, lc.active ? 0 : T.stickR.y, dt);
    const target = rig.objectiveId ? h.world.actors.get(rig.objectiveId) : undefined;
    TMP_SUBJECT.set(me.pos.x, me.pos.y, me.pos.z);
    TMP_VEL.set(me.vel.x, me.vel.y, me.vel.z);
    ctx.camDirector.update(TMP_SUBJECT, TMP_VEL, target ? TMP_OBJ.set(target.pos.x, target.pos.y + target.height * 0.5, target.pos.z) : null);
    lc.after(ctx.camera, me, target && me.lock?.hard ? target : null, h.world, T.stickR, scene.getEngine().getAspectRatio(ctx.camera), dt);
    if (T.cam) {
      // the trees land after the first second (the dressing): re-read them every 2 s; the blocks never move
      T.cam.sec += dt;
      if (T.cam.sec >= 2) { T.cam.sec = 0; T.cam.all = meshCamBoxes(scene, (n) => STORY_TALL_PROP.test(n), [...T.cam.blocks]); }
      if (keepEyeClear(ctx.camera, me.pos, boxesNear(T.change?.field.list.length ? [...T.cam.all, ...T.change.camBoxes()] : T.cam.all, me.pos.x, me.pos.z, 24, T.cam.near))) T.cam.pulls++;
    }
    aimSeeThrough(ctx.camera.position, me.pos);   // lane/monster-bar (story.seeThrough): what stands between is drawn with holes
    T.fovBoost += (rig.fovBoostDeg - T.fovBoost) * (1 - Math.exp(-FOV_EASE * Math.max(0, dt)));
    ctx.camera.fov = T.baseFov + (T.fovBoost * Math.PI) / 180 + lockCamOf(T).fov;   // lane/lock-swarm
  }

  // the ring, the HUD (only when it changed), and the dialogue box through the bridge
  ctx.stamina?.(me.stats.stamina.max > 0 ? me.stats.stamina.cur / me.stats.stamina.max : 1);
  T.hudSec += dt;
  if (T.hudSec >= 1 / HUD_HZ || T.frame === 1) {
    T.hudSec = 0;
    const lock = me.lock?.hard ? h.world.actors.get(me.lock.actorId) : null;
    const slot = h.magic.selectedSlot(h.playerId);
    const spellId = h.loadout.equipped[slot] ?? null;
    const spell = spellId ? h.magic.spells.get(spellId) : undefined;
    const hud = {
      hp: Math.round(me.stats.hp.cur), hpMax: Math.round(me.stats.hp.max),
      energy: Math.round(me.stats.energy.cur), energyMax: Math.round(me.stats.energy.max),
      special: Math.round(me.stats.special * 100),
      lock: lock ? `${lock.kind === 'boss' ? 'BOSS' : 'TARGET'}${me.lock?.part ? ` · ${me.lock.part.toUpperCase()}` : ''} ${Math.round(lock.stats.hp.cur)}` : null,
      fusion: Math.round(me.fusion.meter * 100), fused: me.fusion.active ? Math.ceil(me.fusion.remainingSec) : 0, tier: me.fusion.tier,
      slot: slot + 1, spell: spell ? shown(spell.name) : null, partner: shownOrNull(h.partner?.command() ?? null), state: me.state, note: T.note,
      objective: shownOrNull(storyObjective(s)), flight, fusionOpen: s.save.story.flags.fusionUnlocked === true,
      ...fightHudKeys(h, shown),   // lane/combat-hud: the boss's big bar (combat.bars2; {} at 0)
      ...slice2HudKeys(h),
      ...winHudKeys(h, shown),   // quality pass 17 (advWin.hud; {} at 0)
    };
    const key = JSON.stringify(hud);
    if (key !== T.lastHud) { T.lastHud = key; ctx.setHud(hud); }
  }
  fightHudTick(ctx.scene, h, h.tSec);   // lane/combat-hud: the small bars over hurt or locked foes (no-op at combat.bars2 0)
  fightSupersTick(ctx, h, 'adventure', dt);   // lane/combat-hud: the supers' beat (no-op at combat.ultimates 0)
  T.uiSec += dt;
  if (T.uiSec >= 1 / STORY_UI_HZ || T.frame === 1 || !s.paused) {
    T.uiSec = 0;
    const v = s.runner.view();
    T.sfx?.line(s.paused && v.active ? `${v.speaker}|${v.text}` : null);
    storyUi.publish({
      live: true,
      dialogue: s.paused && v.active ? shownDialogue({ speaker: v.speaker, text: v.text, shown: v.shown, placeholder: v.placeholder, choices: v.choices, choiceIndex: v.choiceIndex, hold01: v.hold01 }) : null,
      objective: shownOrNull(storyObjective(s)), chapterTitle: shownOrNull(T.chapterTitle), placeholderChapter: T.placeholder, mirror: T.mirror, storyMode: s.storyMode,
      ending: T.ending ? shownEnding(T.ending) : null,
    });
  }

  // the harness's painted sky is a 280 m dome round the origin; the story's worlds reach 600 m out, so the sky travels
  // with the camera on the ground plane (a skybox's rule) instead of the camera leaving it
  if (!T.sky) T.sky = ['bk_dome', 'bk_ring'].map((n) => scene.getMeshByName(n)).filter((m): m is NonNullable<typeof m> => !!m);
  for (const m of T.sky) { m.position.x = ctx.camera.position.x; m.position.z = ctx.camera.position.z; }
  T.art?.update(dt, ctx.camera);
  envWeatherFrame(scene, dt);   // lane/env-weather: after the art, which writes the light every frame
  T.spp?.update(ctx.camera);
  T.life?.update(dt);   // lane/env-restore: after the art, which writes the light every frame

  T.budgetIn.eye = me.pos;
  T.budget.update(h.world.actors.values(), dt, T.budgetIn);
  T.saveSec += dt;
  if (T.saveSec >= STORY_SAVE_EVERY_SEC) { T.saveSec = 0; storeStory(T); }
}

/** The HUD's objective line: the beat's, else (lane/story, story.shutGateLine) in free roam, standing in a gate that leads nowhere yet,
 *  the line that says so — before, a shut gate did nothing and said nothing. */
function storyObjective(s: StorySession): string | null {
  // quality wave 6 (advStory.sideStories, ships 0: s.side is null and this is the line as before): a waiting side story's hint
  return withSideHint(storyObjectiveLine(s), s);
}
function storyObjectiveLine(s: StorySession): string | null {
  const o = s.runner.objective();
  if (o && s.ch2 && s.runner.chapterId === CH2.chapterId) return s.ch2.objective(o);   // lane/story-ch2: the callers' words, the makes
  if (o || s.storyMode !== 'free' || feel('story.shutGateLine', STORY_SHUT_GATE_LINE) < 0.5) return o;
  const g = s.runtime.gateAt();
  return g && !g.open ? SHUT_GATE_LINE : null;
}

function closeStory(T: StoryState): void {
  storeStory(T);
  storyUi.bind(null);
  bindSkillStory(null);   // quality pass 16
  STORY_SPEAKER.cancel();
  if (typeof window !== 'undefined') delete (window as unknown as { __FEL_ADVENTURE__?: unknown }).__FEL_ADVENTURE__;
  T.offKeys?.(); T.offKeys = null;
  T.change?.dispose(); T.change = null;   // lane/world-change
  unmountLife(null, T.life); T.life = null;   // lane/env-restore: hands the light and the grade back before the art lets go of them
  koBurstTracker.clear();
  T.combatView.dispose(); T.magicView.dispose(); T.sparks.dispose(); T.speed.dispose(); T.spp?.dispose(); T.art?.dispose(); T.dress?.dispose(); T.view.dispose(); T.trainerView?.dispose(); T.sfx?.dispose(); T.notes.dispose();
  for (const b of T.bodies.values()) { b.view.dispose(); if (b.ph) b.ph.dispose(); else { b.char?.dispose(); b.pose.dispose(); b.root.dispose(); } }
  T.bodies.clear();
  if (T.ch2) { T.ch2.monsters?.dispose(); T.ch2.grey?.dispose(); T.ch2.view.dispose(); if (T.ch2.shadow) { T.ch2.shadow.char?.dispose(); T.ch2.shadow.root.dispose(); } T.ch2 = null; }   // lane/story-ch2
  T.session.dispose();
}
