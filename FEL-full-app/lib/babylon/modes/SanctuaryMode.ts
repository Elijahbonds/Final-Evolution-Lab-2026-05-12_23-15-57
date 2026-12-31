// SanctuaryMode — the Sanctuary, the partner's home garden, slices 1–2 (lane/sanctuary; docs/SANCTUARY-PLAN.md; owner 2026-11-25:
// "Let's improve the sanctuary to feel like the chao gardens and improve the whole partner customizable monster partner experience" —
// a feel benchmark only, nothing copied).
//
// An ordinary ModeDefinition on the Adventure's host, the way CoastZoneMode hosts the Coast (no new harness): ModeHarness gives the
// scene, the tier, the camera director, the input bus and the touch deck; this file gives ONE AdventureHost with the player's movement
// only (walk, run, jump; no fights), and on top of it:
//
//   the garden     lib/sanctuary/layout (the ground the host walks on) and view (drawn from code and the shipped nature kit)
//   who lives here lib/sanctuary/roster (your partner, residents, Coast creatures you met) in their own bodies (lib/sanctuary/body)
//   garden life    lib/sanctuary/life (wander, sleep, notice you, greet, follow, eat, wiggle, fetch) with signs over their heads
//   care           lib/sanctuary/care (feed, pet, play; mood, fullness, hearts), fruit picked from the trees, all saved as story flags
//                  in the Adventure save (lib/sanctuary/save) — no schema change, nothing random or paid, no XP or currency
//
// No shipped movement or camera number is changed. HIDDEN from the pickers: registered in MODES (so its page and the probe bundles
// can mount it) and NOT in ENABLED_BABYLON_MODES; its page is /play/sanctuary (unlisted, noindex).

import { inTurns } from '@/lib/adventure/coast/steps';   // lane/travel (world.seams): the garden as a guest
import { isleSeaGeometry, straitSteps } from '@/lib/adventure/world/straitSea';
import { ISLE, ISLE_LANDING, isleSource, isleStand } from '@/lib/sanctuary/island';
import { atStreetDoor } from '@/lib/adventure/travel/onGround';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
import { oceanLightFor } from '@/lib/babylon/visual/OceanSurface';
import { prewarmInSlices } from '../core/shaderPrewarm';
import { firstDrawsOf } from '../core/firstDraw';   // lane/world-integrate
import { MOODS } from '../scene/moods';
import type { WorldSource } from '../adventure/host/hostWorld';
import { drawOwnHeight } from '../core/ownHeight';   // lane/travel
import { worldSeamsOn } from '@/lib/adventure/world/seam';
import { Mesh, MeshBuilder, TransformNode, Vector3, type Scene } from '@babylonjs/core';
import type { ModeContext, ModeDefinition } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';
import { CharacterPipeline } from '../core/characterPipeline';
import { CharacterLibrary, type SpawnedCharacter } from '../core/CharacterLibrary';
import { DEFAULT_HERO_URL } from '../core/athleteRoster';
import { installSafePlay } from '../anim/clipRegistry';
import { DUNK_CONFIG } from './modeConfigs';
import { emptyAdventureSave, type AdventureSave, type MoveInput, type PartnerDef, type Vec3 } from '../adventure/contracts';
import { AdventureHost } from '../adventure/host/AdventureHost';
import { createInputMapper, loadBindings, type InputMapper } from '../adventure/host/inputMap';
import { bindMovementView, type MovementView } from '../adventure/movement/view';
import { placeBody } from '../adventure/world/view';
import { createCreaturePartner, partnerFormLabel, speciesById } from '../adventure/partner/defs';
import { adventureSavePolicy } from '../adventure/save/policy';
import { feel } from '@/lib/feel-panel/feel';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { signedOutVisitor } from '../core/visitor';
import { ARRIVAL, FRUIT_TREES, GARDEN_HALF, PICK_R, gardenGroundY, walkable, type FruitKind } from '@/lib/sanctuary/layout';
import { GardenLife, SANCTUARY_NOTICE_M, type DwellerState, type Emote } from '@/lib/sanctuary/life';
import { PARTNER_DWELLER_ID, gardenRoster, type Dweller } from '@/lib/sanctuary/roster';
import { applyCare, dayOf, greets, hearts, moodWord, settle, type CareAction, type CareState } from '@/lib/sanctuary/care';
import {
  BRANCH_LABEL, SANCTUARY_CARE_BOND_ON, SANCTUARY_CARE_TRAIN_ON, SANCTUARY_CARE_TRAIN_SCALE, SANCTUARY_GROWTH_LOOK_ON, branchOf, growFromCare,
} from '@/lib/sanctuary/growth';
import { BASKET_MAX, GardenKeeper, basketTotal, readBasket, readCare, withBasket, withCare, type Basket } from '@/lib/sanctuary/save';
import { sanctuaryUi, type NearCard } from '@/lib/sanctuary/ui';
import { mountGardenView, gardenViewSteps, FRUIT_PER_TREE, type GardenView } from '@/lib/sanctuary/view';
import { ELEMENT_BODY, animateBody, buildGardenBody, type GardenBody, type PoseExtra } from '@/lib/sanctuary/body';
import { kaelorFor, type KaelorSpec } from '@/lib/sanctuary/kaelorLine';   // lane/models-k (models pass phase 8)
import { EmoteKit } from '@/lib/sanctuary/emotes';
import { SANCTUARY_REBIRTH_ON, rebirth, rebirthView, syncLastSince, withCareDay } from '@/lib/sanctuary/rebirth';
import { SANCTUARY_ACCESSORIES_ON, SANCTUARY_RENAME_ON, SANCTUARY_TINT_ON, TINTS, partnerCard, readLook, withLook, withPartnerName, withSince } from '@/lib/sanctuary/custom';
import { mountGardenArt, type GardenArt } from '@/lib/sanctuary/art/gardenArt';   // lane/env-sanctuary: the look pass (art.sanctuary*)
import { SANCTUARY_ART_SOUND } from '@/lib/sanctuary/art/knobs';
import { envWeatherFrame, mountEnvWeather } from '@/lib/envWeather/mount';   // lane/env-weather: the Env · weather knobs (0 = as before)
// lane/env-restore (world.lifeOn, 0 = today): the life level (lib/worldLife) — the Sanctuary is core, so alive unless world.coreByStory
import { kitBed, lifeWanted, mountLife, SANCTUARY_GLOWS, SANCTUARY_GROUPS, targetLife, unmountLife } from '@/lib/worldLife/worlds';
import type { WorldLife } from '@/lib/worldLife/mount';
import { SoundKit } from '../audio/SoundKit';
import { markShadowMover } from '../scene/ShadowCache';   // lane/finish-p6
import {
  SANCTUARY_BASKET_MAX, SANCTUARY_BODY_TRIM_ON, SANCTUARY_CARE_ON, SANCTUARY_CARE_R, SANCTUARY_FRUIT_REGROW_SEC, SANCTUARY_RESIDENTS_ON, SANCTUARY_TRAIN_ON,
} from '@/lib/sanctuary/knobs';
// lane/finish-p6 (phase 6: the care loop's feel, look and sound): the care answer, its sounds, growth that shows (each 0 = as before)
import { ATTEND_SEC, CARE_TURN_RATE, SANCTUARY_CARE_ANSWER_ON, actFor, cueFor, faceError, popAt, stepHeadYaw, yawTo, type PressOutcome } from '@/lib/sanctuary/careAnswer';
import { CARE_SOUND_LEVEL, SANCTUARY_CARE_SOUND_ON, careCueLog, cuePitch, playCareCue } from '@/lib/sanctuary/careSound';
import { SANCTUARY_GROWTH_SHOW_ON, easeLook, growthLook, NEUTRAL_LOOK, type GrowthLook } from '@/lib/sanctuary/growthLook';
// lane/sanctuary-finish (slice 5, sanctuary.exhibitionsOn; 0 = no run, nothing built): the Garden run on screen
import { GardenRun, SANCTUARY_EXHIBITIONS_ON, readRibbons, runnerOf, startLine, withRibbon } from '@/lib/sanctuary/exhibition';
import { mountRaceLine, type RaceLine } from '@/lib/sanctuary/raceView';
import type { RaceView } from '@/lib/sanctuary/ui';
import { growFromTraining, trainedWithUi, type TrainDayInput, type TrainDayResult } from '@/lib/sanctuary/trainDay';   // lane/rewards-c (R4, R30)
import { trainingInput } from '@/lib/rewards/trainDayClient';
import { trainDayPartnerOn } from '@/lib/rewards/switches';

export const SANCTUARY_MODE_ID = 'sanctuary';
const STICK_LATCH = 0.15;
const CARD_EVERY = 0.1;
/** Seconds standing under a tree per fruit picked. */
const PICK_EVERY = 0.45;
const DEFAULT_PARTNER_SPECIES = 'strideraptor';
/** lane/sanctuary-finish: the finish order stays up this long after a run unless closed (s); the banner is re-sent this often (s). */
const RACE_RESULT_SEC = 20;
const RACE_PUBLISH_EVERY = 0.1;

interface Body {
  d: Dweller;
  creature: GardenBody | null;
  person: { root: TransformNode; char: SpawnedCharacter; clip: string } | null;
  /** The sign's height over the feet (m). */
  top: number;
  phase: number;
  lastEmote: Emote | null;
  /** lane/finish-p6: the care answer's head look (rad, relative to the body) and its pop's clock (s; Infinity = none). */
  headYaw: number;
  popSec: number;
  /** lane/finish-p6: the partner's growth look, eased toward `lookWant` (null: not shown — residents, visitors, or the switch off). */
  look: GrowthLook | null;
  lookWant: GrowthLook | null;
}

interface St {
  host: AdventureHost;
  mapper: InputMapper;
  view: GardenView;
  /** Null when the garden is a guest in another place's scene (lane/travel): the place moves and draws you. */
  me: SpawnedCharacter | null;
  body: TransformNode | null;
  move: MovementView | null;
  stickL: { x: number; y: number };
  stickR: { x: number; y: number };
  latchedYaw: number | null;
  preset: string;
  rigKey: string;
  life: GardenLife;
  bodies: Body[];
  emotes: EmoteKit;
  keeper: GardenKeeper;
  care: Map<string, CareState>;
  /** Session seconds each care action last worked, per creature. */
  lastCare: Map<string, number>;
  basket: Basket;
  /** Ripe fruit per tree, and each tree's regrow clock. */
  ripe: number[];
  regrow: number[];
  pickSec: number;
  cardSec: number;
  near: string | null;
  loaned: boolean;
  lastPos: Vec3;
  careOn: boolean;
  picks: number;
  /** Slice 3: the partner's line shows on its body; care trains it; care raises its bond (all ON; the last two since 2026-12-01). */
  growthLook: boolean;
  careTrain: boolean;
  careBond: boolean;
  /** Slice 10: the partner card offers rebirth (ON since 2026-12-01; your own creature partner only). */
  rebirthOn: boolean;
  evolutions: number;
  scene: Scene;
  /** lane/env-sanctuary: the look pass (null with every art.sanctuary* knob at 0: nothing built). */
  art: GardenArt | null;
  /** lane/env-restore (world.lifeOn): the life level; null with the switch off and no `?world.life=` (nothing mounted). */
  worldLife: WorldLife | null;
  /** lane/finish-p6: the care answer, its sounds, growth that shows, the trim, the drill (each read once per visit). */
  answerOn: boolean;
  soundOn: boolean;
  growthShow: boolean;
  trim: boolean;
  trainOn: boolean;
  /** lane/finish-p6: game frames drawn, and the rig's trace of the frames after the last care press (dev or agent runs only). */
  frame: number;
  trace: CareTrace | null;
  /** lane/sanctuary-finish (sanctuary.exhibitionsOn, read once per visit): the Garden run, its line, the banner's clock, its ribbon. */
  exhibitionsOn: boolean;
  run: GardenRun | null;
  raceLine: RaceLine | null;
  racePub: number;
  ribbonWon: boolean;
  races: number;
}

/** lane/finish-p6: what the rig (scripts/probes/finish-p6/care.mts) reads after a care press. */
interface CareTrace {
  id: string; action: string; outcome: PressOutcome; wantAct: string | null; pressFrame: number; pressAt: number;
  atPress: { err: number; head: number; act: string; sounded: boolean };
  frames: Array<{ f: number; act: string; err: number; head: number; pop: number; sounded: boolean; yaw: number }>;
}

const states = new WeakMap<object, St>();
const live = new Set<St>();
const TMP_FWD = new Vector3(), TMP_SUBJECT = new Vector3(), TMP_VEL = new Vector3();

/** What the phone rig (scripts/probes/sanctuary) reads. */
export interface SanctuaryProbe {
  x: number; z: number;
  dwellers: Array<{ id: string; act: string; x: number; z: number; emote: string | null }>;
  basket: Basket; picks: number; near: string | null; stores: number; meshes: number;
  partner: { stage: number; bond: number; xp: number } | null; evolutions: number; emotesShown: number;
  /** lane/finish-p6: the last care press's trace, the cues asked for, the partner's growth look now, the frames drawn. */
  care: CareTrace | null; cues: Array<{ cue: string; at: number; played: boolean; why?: string }>; look: GrowthLook | null; frame: number;
  /** lane/sanctuary-finish: the Garden run now (null: none), the runs started this visit, and the partner's ribbons. */
  race: { phase: string; t: number; order: string[]; result: string[]; times: Record<string, number> } | null; races: number; ribbons: number;
}
let probeState: St | null = null;
export function sanctuaryProbe(): SanctuaryProbe | null {
  const S = probeState;
  if (!S) return null;
  const p = S.host.player.pos;
  return {
    x: p.x, z: p.z, dwellers: S.life.states.map((s) => ({ id: s.id, act: s.act, x: s.x, z: s.z, emote: s.emote })),
    basket: { ...S.basket }, picks: S.picks, near: S.near, stores: S.keeper.stores, meshes: S.view.stats().meshes,
    partner: S.keeper.doc.partner ? { stage: S.keeper.doc.partner.creature?.stage ?? 0, bond: S.keeper.doc.partner.bond, xp: (S.keeper.doc.partner.creature as { xp?: number } | undefined)?.xp ?? 0 } : null,
    evolutions: S.evolutions, emotesShown: S.emotes.shown(),
    care: S.trace, cues: careCueLog().slice(-12).map((c) => ({ ...c })), look: S.bodies.find((b) => b.d.id === PARTNER_DWELLER_ID)?.look ?? null, frame: S.frame,
    race: S.run ? { phase: S.run.phase, t: S.run.t, order: S.run.standings(), result: [...S.run.result.order], times: { ...S.run.result.times } } : null,
    races: S.races, ribbons: readRibbons(S.keeper.doc),
  };
}
let driveTo: { x: number; z: number } | null = null;
/** The probe's driver: run the player toward a point (only under next dev or an agent run); null lets go. */
export function sanctuaryProbeDrive(t: { x: number; z: number } | null): void { driveTo = t && devOrAgentHooks() ? { x: t.x, z: t.z } : null; }

/** No fights in the garden: a press that would start one does nothing (the Coast's rule). */
function walkOnly(inp: MoveInput): MoveInput {
  inp.attackLight = false; inp.attackHeavy = false; inp.lock = false; inp.guardHeld = false;
  inp.magic = false; inp.magicHeld = false; inp.magicSlot = null; inp.focusHeld = false;
  inp.partner = false; inp.fuse = false; inp.ascendHeld = false; inp.descendHeld = false;
  return inp;
}

function camYawOf(ctx: ModeContext, S: St): number {
  ctx.camDirector.forwardFlatToRef(TMP_FWD);
  const yaw = Math.atan2(TMP_FWD.x, TMP_FWD.z);
  const held = Math.hypot(S.stickL.x, S.stickL.y) >= STICK_LATCH;
  const steering = Math.hypot(S.stickR.x, S.stickR.y) >= STICK_LATCH;
  if (!held) { S.latchedYaw = null; return yaw; }
  if (S.latchedYaw === null || steering) S.latchedYaw = yaw;
  return S.latchedYaw;
}

function formOf(d: Dweller, partner: PartnerDef | null): string {
  if (d.kind === 'partner' && partner) {
    if (partner.kind !== 'creature' || !partner.creature) return 'Your partner';
    const sp = speciesById(partner.creature.speciesId);
    return `${sp ? sp.label.replace('[TUNE] ', '') : 'Your partner'} · ${partnerFormLabel(partner)}`;
  }
  if (d.kind === 'partner') return 'Keeping you company until you choose your partner';
  if (d.kind === 'visitor') return 'Visiting from the Coast';
  return 'Lives in the garden';
}

function cardFor(S: St, s: DwellerState, partner: PartnerDef | null): NearCard {
  const b = S.bodies.find((x) => x.d.id === s.id)!;
  const c = settle(S.care.get(s.id)!, Date.now());
  const asleep = s.act === 'sleep';
  const line = b.d.kind === 'partner' && partner && S.growthLook ? branchOf(partner) : null;
  return {
    id: s.id, kind: b.d.kind, name: b.d.name.replace('[PLACEHOLDER] ', ''), form: formOf(b.d, partner) + (line ? ` · ${BRANCH_LABEL[line].replace('[PLACEHOLDER] ', '')}` : ''), mood: moodWord(c, asleep),
    hearts: hearts(c.aff), full: c.full, asleep, following: b.d.kind === 'partner' ? s.following : null,
  };
}

/** Store one creature's care (and the basket) in the Adventure save. A loaned partner's care is never written. */
function storeCare(S: St, id: string): void {
  const c = S.care.get(id);
  if (!c) return;
  S.keeper.update((sv) => {
    const withB = withBasket(sv, S.basket);
    return S.loaned && id === PARTNER_DWELLER_ID ? withB : withCare(withB, id, c);
  });
}

/** Slice 3 (both ON since the owner's pick of 2026-12-01): care trains the partner and raises its bond, within the day's caps
 *  (lib/sanctuary/growth.ts growFromCare); an evolution redraws its body with a burst. */
function growPartner(S: St, action: CareAction, fruit: FruitKind | undefined, now: number): void {
  let g: ReturnType<typeof growFromCare> = null;
  S.keeper.update((sv) => {
    g = growFromCare(sv, action, fruit, now, { train: S.careTrain, bond: S.careBond, scale: feel('sanctuary.careTrainScale', SANCTUARY_CARE_TRAIN_SCALE) });
    return g ? g.save : null;
  });
  const r = g as ReturnType<typeof growFromCare>;
  if (!r) return;
  // the day it reached its last stage starts rebirth's two weeks
  if (r.evolved) S.keeper.update((sv) => syncLastSince(sv, dayOf(now)));
  const lineChanged = S.growthLook && branchOf(r.after) !== branchOf(r.before);
  if (r.evolved || lineChanged) {
    redrawPartner(S, r.after);
    if (r.evolved) {
      S.evolutions++;
      const s = S.life.state(PARTNER_DWELLER_ID);
      if (s) S.emotes.burst(s.x, s.y + 1, s.z, 12);
    }
  }
}

/** lane/rewards-c (R4 + R30, rewards.trainDayPartner): the training days due on this visit train the partner inside care's own day caps
 *  (lib/sanctuary/trainDay.ts); an evolution redraws it as care's does, and a "trained with you" heart plays. */
function trainedWith(S: St, inp: TrainDayInput): void {
  const now = Date.now();
  let g: TrainDayResult | null = null;
  S.keeper.update((sv) => { g = growFromTraining(sv, inp, now, { train: S.careTrain, bond: S.careBond }); return g ? g.save : null; });
  const r = g as TrainDayResult | null;
  if (!r) return;
  if (r.evolved) { S.keeper.update((sv) => syncLastSince(sv, dayOf(now))); S.evolutions++; }
  if (r.evolved || (S.growthLook && branchOf(r.after) !== branchOf(r.before))) redrawPartner(S, r.after);
  const s = S.life.state(PARTNER_DWELLER_ID);
  if (s) S.emotes.burst(s.x, s.y + 1, s.z, 10);
  trainedWithUi.set({ name: r.after.name, days: r.days, at: now });
}

/** Rebuild the partner's body at its stage and line (an evolution, or a new line). */
function redrawPartner(S: St, def: PartnerDef): void {
  const i = S.bodies.findIndex((b) => b.d.id === PARTNER_DWELLER_ID);
  const b = S.bodies[i];
  if (!b?.creature || def.kind !== 'creature' || !def.creature) return;
  b.creature.dispose();
  const from = b.d.stage;   // lane/models-c (art.growthReads): an evolution eases in from the last stage (body.ts growFrom; ignored when off)
  b.d = { ...b.d, stage: def.creature.stage };
  b.creature = buildGardenBody(S.scene, { id: `${b.d.id}_${def.creature.stage}_${S.evolutions}`, shape: b.d.shape as 'quad', element: b.d.element, stage: def.creature.stage, branch: S.growthLook ? branchOf(def) : null, ...partnerLook(S.keeper.doc), trim: S.trim, ownMaterial: S.growthShow, growFrom: from });
  b.look = S.growthShow ? { ...NEUTRAL_LOOK } : null;   // eased in again from neutral: the new body grows into its look
  wantLook(S);
  b.top = (b.d.shape === 'strider' ? 1.45 : b.d.shape === 'round' ? 0.95 : 1.0) * b.creature.k + 0.35;
}

/** Slice 4: the partner's chosen tint and accessory, each only with its switch on (both ON since the owner's pick of 2026-12-01). */
function partnerLook(save: AdventureSave): { tint: string | null; accessory: string | null; kaelor: KaelorSpec | null } {
  const l = readLook(save);
  return {
    kaelor: kaelorFor(save.story),   // lane/models-k (models pass phase 8, art.kaelorLine): the partner's stage 2 grows Kaelor's frame; null at 0
    tint: feel('sanctuary.tintOn', SANCTUARY_TINT_ON) >= 0.5 ? TINTS.find((t) => t.id === l.tint)?.hex ?? null : null,
    accessory: feel('sanctuary.accessoriesOn', SANCTUARY_ACCESSORIES_ON) >= 0.5 && l.accessory !== 'none' ? l.accessory : null,
  };
}

function doCare(S: St, action: CareAction, fruit?: FruitKind): void {
  const id = S.near;
  if (!id || !S.careOn) return;
  if (action === 'train' && !S.trainOn) return;
  const s = S.life.state(id);
  if (!s) return;
  if (S.run && S.run.phase !== 'done' && S.run.ids.includes(id)) return;   // lane/sanctuary-finish: a runner is busy until the finish
  const now = Date.now(), t = S.life.t;
  if (action === 'feed' && (!fruit || S.basket[fruit] <= 0)) { sanctuaryUi.setNote({ id, action, outcome: 'noFruit', at: now }); answer(S, id, action, 'noFruit'); return; }
  const key = `${id}:${action}`;
  const r = applyCare(S.care.get(id)!, action, { nowMs: now, tSec: t, lastSec: S.lastCare.get(key) ?? null, asleep: s.act === 'sleep', fruit });
  S.care.set(id, r.state);
  if (r.outcome === 'ok') {
    S.lastCare.set(key, t);
    if (action === 'feed' && fruit) { S.basket[fruit]--; S.life.eat(id); sanctuaryUi.setBasket(S.basket, null, now); }
    else if (action === 'pet') S.life.pet(id);
    else if (action === 'train') S.life.train(id);
    else if (action === 'play') {
      const p = S.host.player;
      if (!S.life.play(id, { x: p.pos.x, z: p.pos.z, yaw: p.facingYaw })) { sanctuaryUi.setNote({ id, action, outcome: 'noRoom', at: now }); answer(S, id, action, 'noRoom'); return; }
    }
    storeCare(S, id);
    if (id === PARTNER_DWELLER_ID && !S.loaned) {
      growPartner(S, action, fruit, now);
      if (S.rebirthOn) S.keeper.update((sv) => withCareDay(sv, dayOf(now)));   // rebirth's "cared for on 4 of the last 14 days"
    }
  } else if (r.outcome === 'full') S.life.refuse(id);
  sanctuaryUi.setNote({ id, action, outcome: r.outcome, at: now });
  answer(S, id, action, r.outcome);
}

/**
 * lane/finish-p6 (phase 6: "every care action answers within 3 frames"): the press's answer, on the press itself — the care cue
 * starts now (heard on the frame the answer starts), a press it could not take makes the creature stop and look at you, a press it
 * took starts its pop (the act itself was set above), and the partner's growth look moves to what the save now holds.
 */
function answer(S: St, id: string, action: CareAction, outcome: PressOutcome): void {
  const b = S.bodies.find((x) => x.d.id === id);
  const s = S.life.state(id);
  const wantAct = actFor(action, outcome);
  let sounded = false;
  if (S.soundOn) sounded = playCareCue(cueFor(action, outcome), { pitch: cuePitch(b?.d.stage ?? 0), level: feel('sanctuary.careSoundLevel', CARE_SOUND_LEVEL) });
  if (S.answerOn && b) {
    if (wantAct) b.popSec = 0; else S.life.attend(id, ATTEND_SEC);
  }
  if (id === PARTNER_DWELLER_ID) wantLook(S);
  if (devOrAgentHooks() && b && s) {
    const p = S.host.player.pos;
    S.trace = {
      id, action, outcome, wantAct, pressFrame: S.frame, pressAt: performance.now(),
      atPress: { err: faceError(s.yaw, b.headYaw, yawTo(s.x, s.z, p.x, p.z)), head: b.headYaw, act: s.act, sounded },
      frames: [],
    };
  }
}

/** lane/finish-p6 (sanctuary.growthShowOn): the partner's look from what the save holds now (its def and its care state). */
function wantLook(S: St): void {
  if (!S.growthShow) return;
  const b = S.bodies.find((x) => x.d.id === PARTNER_DWELLER_ID);
  if (!b?.creature) return;
  const def = S.loaned ? null : S.keeper.doc.partner;
  const c = S.care.get(PARTNER_DWELLER_ID);
  b.lookWant = growthLook(def ?? null, c ? settle(c, Date.now()) : null);
  b.look ??= { ...NEUTRAL_LOOK };
}

/** lane/sanctuary-finish (slice 5): start a Garden run — every creature in the garden runs, decided by its stats and the course alone
 *  (exhibition.ts). Only your own partner's run (a loaned partner's would win nothing the save could keep), one at a time. */
function startRace(S: St): void {
  if (!S.exhibitionsOn || S.loaned || (S.run && S.run.phase !== 'done')) return;
  const partner = S.keeper.doc.partner;
  if (!partner) return;
  const R = new GardenRun(S.bodies.map((b) => runnerOf(b.d, partner)));
  S.run = R; S.ribbonWon = false; S.races++; S.racePub = RACE_PUBLISH_EVERY;
  for (const id of R.ids) { const p = R.slot(id); S.life.raceGather(id, p.x, p.z, p.yaw); }
  S.raceLine?.show(true);
  publishRace(S);
}

/** lane/sanctuary-finish: the run's frame — its clock, the runners placed on the course, the finish (a ribbon if your partner won). */
function stepRace(S: St, dt: number): void {
  const R = S.run;
  if (!R) return;
  const was = R.phase;
  R.step(dt, R.phase === 'gather' && R.ids.every((id) => S.life.raceReady(id)));
  if (R.phase === 'count' || R.phase === 'run') for (const id of R.ids) { const p = R.pose(id); S.life.racePlace(id, p.x, p.z, p.yaw, p.speed, dt); }
  if (R.phase === 'done' && was !== 'done') {
    const winner = R.result.order[0];
    for (const id of R.ids) S.life.raceEnd(id, id === winner);
    if (winner === PARTNER_DWELLER_ID && !S.loaned && S.keeper.update((sv) => withRibbon(sv))) S.ribbonWon = true;   // the save's only change
    sanctuaryUi.setExhibitions(true, readRibbons(S.keeper.doc));
    S.raceLine?.show(false);
    publishRace(S);
  }
  if (R.phase === 'done' && R.t >= RACE_RESULT_SEC) { closeRace(S); return; }
  S.racePub += dt;
  if (R.phase !== was || S.racePub >= RACE_PUBLISH_EVERY) publishRace(S);
}

function publishRace(S: St): void {
  const R = S.run;
  S.racePub = 0;
  if (!R) { sanctuaryUi.setRace(null); return; }
  const name = (id: string) => (S.bodies.find((b) => b.d.id === id)?.d.name ?? id).replace('[PLACEHOLDER] ', '');
  const order = R.phase === 'done' ? R.result.order : R.standings();
  const v: RaceView = {
    phase: R.phase, count: R.count(), t: R.phase === 'run' ? Math.round(R.t * 10) / 10 : 0,
    order: order.map((id) => {
      const finished = R.phase === 'done' || (R.phase === 'run' && R.t >= R.result.times[id]);
      return { id, name: name(id), partner: id === PARTNER_DWELLER_ID, finished, time: finished ? R.result.times[id] : null };
    }),
    ribbon: S.ribbonWon,
  };
  sanctuaryUi.setRace(v);
}

/** lane/sanctuary-finish: put the finish order away (only once the run is over: a run under way carries on). */
function closeRace(S: St): void {
  if (!S.run || S.run.phase !== 'done') return;
  S.run = null;
  publishRace(S);
}

/** Who lives here and what it does, from one save: the creatures' bodies, their minds and their care. `o.me` null: a guest (lane/travel). */
async function plantGarden(ctx: ModeContext, host: AdventureHost, keeper: GardenKeeper, now: number, breathe: () => Promise<void>, o: Pick<St, 'view' | 'art' | 'me' | 'body' | 'move'>): Promise<St> {
  const scene = ctx.scene;
  // your partner: the save's own, or the Adventure's default creature on loan (never written back: the Coast's rule)
  const saved = keeper.doc.partner;
  const partner: PartnerDef | null = saved ?? createCreaturePartner({ id: PARTNER_DWELLER_ID, speciesId: DEFAULT_PARTNER_SPECIES });
  const loaned = !saved;
  const roster = gardenRoster(partner, keeper.doc, { residents: feel('sanctuary.residentsOn', SANCTUARY_RESIDENTS_ON) >= 0.5 });
  const care = new Map<string, CareState>();
  for (const d of roster) care.set(d.id, settle(readCare(keeper.doc, d.id, now, d.kind === 'partner'), now));
  const life = new GardenLife(roster, (id) => greets(care.get(id)!, id === PARTNER_DWELLER_ID));
  const careOn = feel('sanctuary.careOn', SANCTUARY_CARE_ON) >= 0.5;
  const growthLook = feel('sanctuary.growthLookOn', SANCTUARY_GROWTH_LOOK_ON) >= 0.5;
  // lane/finish-p6: read once per visit, as every Sanctuary switch is
  const trim = feel('sanctuary.bodyTrimOn', SANCTUARY_BODY_TRIM_ON) >= 0.5;
  const growthShow = careOn && feel('sanctuary.growthShowOn', SANCTUARY_GROWTH_SHOW_ON) >= 0.5;

  // who lives here, in their own bodies (a character partner wears the hero body, tinted, as on the Coast)
  const bodies: Body[] = [];
  for (const [i, d] of roster.entries()) {
    if (d.shape === 'person') {
      const root = new TransformNode('sanct_partner_person', scene);
      const char = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { position: Vector3.Zero(), yawRad: 0, startClip: 'idle_stand', modeId: SANCTUARY_MODE_ID, tint: ELEMENT_BODY[d.element] ?? '#fde68a' });
      installSafePlay(char.animator, SANCTUARY_MODE_ID);
      char.root.parent = root; char.root.position.set(0, 0, 0); char.root.rotation.set(0, 0, 0);
      bodies.push({ d, creature: null, person: { root, char, clip: 'idle_stand' }, top: 2.15, phase: i * 1.3, lastEmote: null, headYaw: 0, popSec: Infinity, look: null, lookWant: null });
    } else {
      const line = d.kind === 'partner' && !loaned && growthLook && partner ? branchOf(partner) : null;
      const look = d.kind === 'partner' && !loaned ? partnerLook(keeper.doc) : { tint: null, accessory: null };
      const own = growthShow && d.kind === 'partner';
      const g = buildGardenBody(scene, { id: d.id.replace(/\W/g, '_'), shape: d.shape, element: d.element, stage: d.stage, branch: line, ...look, trim, ownMaterial: own });
      const top = (d.shape === 'strider' ? 1.45 : d.shape === 'round' ? 0.95 : 1.0) * g.k + 0.35;
      await breathe();
      bodies.push({ d, creature: g, person: null, top, phase: i * 1.3, lastEmote: null, headYaw: 0, popSec: Infinity, look: own ? { ...NEUTRAL_LOOK } : null, lookWant: null });
    }
  }
  const emotes = new EmoteKit(scene, roster.length);
  // lane/finish-p6 (sanctuary.bodyTrimOn): what is shown and hidden in play (the signs, the hearts, the ball) is drawn into the phone
  // shadow map as a mover from the start, so showing it does not re-bake the whole garden (the same map, fewer draws on that frame)
  if (trim) { emotes.shadowMovers(); const ball = scene.getMeshByName('sanct_ball'); if (ball) markShadowMover(ball); }

  const mapper = createInputMapper({ bindings: loadBindings() });
  const S: St = {
    host, mapper, view: o.view, me: o.me, body: o.body, move: o.move, stickL: { x: 0, y: 0 }, stickR: { x: 0, y: 0 }, latchedYaw: null, preset: 'runner', rigKey: '',
    life, bodies, emotes, keeper, care, lastCare: new Map(), basket: readBasket(keeper.doc),
    ripe: FRUIT_TREES.map(() => FRUIT_PER_TREE), regrow: FRUIT_TREES.map(() => 0), pickSec: 0, cardSec: CARD_EVERY, near: null, loaned,
    lastPos: { ...ARRIVAL.pos }, careOn, picks: 0, growthLook,
    careTrain: careOn && feel('sanctuary.careTrainOn', SANCTUARY_CARE_TRAIN_ON) >= 0.5,
    careBond: careOn && feel('sanctuary.careBondOn', SANCTUARY_CARE_BOND_ON) >= 0.5,
    rebirthOn: careOn && !loaned && partner?.kind === 'creature' && feel('sanctuary.rebirthOn', SANCTUARY_REBIRTH_ON) >= 0.5,
    evolutions: 0, scene, art: o.art,
    answerOn: careOn && feel('sanctuary.careAnswerOn', SANCTUARY_CARE_ANSWER_ON) >= 0.5,
    soundOn: careOn && feel('sanctuary.careSoundOn', SANCTUARY_CARE_SOUND_ON) >= 0.5,
    growthShow, trim, trainOn: careOn && feel('sanctuary.trainOn', SANCTUARY_TRAIN_ON) >= 0.5, frame: 0, trace: null,
    // lane/sanctuary-finish (sanctuary.exhibitionsOn): with the switch off nothing of the run is built
    exhibitionsOn: feel('sanctuary.exhibitionsOn', SANCTUARY_EXHIBITIONS_ON) >= 0.5, run: null, raceLine: null, racePub: 0, ribbonWon: false, races: 0,
    // lane/env-restore: the save's story progress, read and never written (care, the partner and the residents are never touched)
    worldLife: o.me && lifeWanted() ? mountLife(scene, ctx.lights, {
      id: 'sanctuary', level: targetLife('sanctuary', () => keeper.doc.story), groups: [...SANCTUARY_GROUPS], glows: SANCTUARY_GLOWS, bed: kitBed(SoundKit),
    }) : null,
  };
  return S;
}

/** The page's side of the garden: what it shows, its buttons, and what a visit writes to the save. */
function openGarden(S: St, now: number): void {
  const renameOn = feel('sanctuary.renameOn', SANCTUARY_RENAME_ON) >= 0.5;
  const tintOn = feel('sanctuary.tintOn', SANCTUARY_TINT_ON) >= 0.5, accessoriesOn = feel('sanctuary.accessoriesOn', SANCTUARY_ACCESSORIES_ON) >= 0.5;
  const ownCreature = !S.loaned && S.keeper.doc.partner?.kind === 'creature';
  sanctuaryUi.setMeta({ careOn: S.careOn, needsPartner: S.loaned, dwellers: S.bodies.length, renameOn: renameOn && !S.loaned, tintOn: tintOn && ownCreature, accessoriesOn: accessoriesOn && ownCreature, trainOn: S.trainOn });
  wantLook(S);   // lane/finish-p6: the partner arrives looking as its save says
  // lane/sanctuary-finish (slice 5): the Garden run — offered on your own partner's card; the line is built hidden, with the switch on
  if (S.exhibitionsOn && !S.loaned) {
    S.raceLine = mountRaceLine(S.scene, startLine(S.bodies.length));
    sanctuaryUi.setExhibitions(true, readRibbons(S.keeper.doc));
    sanctuaryUi.onRace(() => startRace(S), () => closeRace(S));
  }
  // rebirth: the day it reached its last stage (a partner already there when this first runs starts its two weeks today)
  if (S.rebirthOn) S.keeper.update((sv) => syncLastSince(sv, dayOf(now)));
  // the card's confirmed "Yes, start over" (never on its own): a baby again, redrawn with a burst
  sanctuaryUi.onRebirth(() => {
    if (!S.rebirthOn) return;
    const t = Date.now();
    const care = settle(S.care.get(PARTNER_DWELLER_ID)!, t);
    if (!S.keeper.update((sv) => rebirth(sv, care, dayOf(t)))) return;
    S.evolutions++;
    if (S.keeper.doc.partner) redrawPartner(S, S.keeper.doc.partner);
    const s = S.life.state(PARTNER_DWELLER_ID);
    if (s) S.emotes.burst(s.x, s.y + 0.6, s.z, 12);
    S.cardSec = CARD_EVERY;
  });
  // the look picker on the partner card: a choice opened by hearts is saved and worn at once (redrawn); a locked one is refused
  sanctuaryUi.onPickLook((look) => {
    if (S.loaned || !ownCreature) return;
    const cur = readLook(S.keeper.doc);
    const next = { tint: tintOn ? look.tint : cur.tint, accessory: accessoriesOn ? look.accessory : cur.accessory };
    const aff = settle(S.care.get(PARTNER_DWELLER_ID)!, Date.now()).aff;
    if (!S.keeper.update((sv) => withLook(sv, next, aff))) return;
    if (S.keeper.doc.partner) redrawPartner(S, S.keeper.doc.partner);
    S.cardSec = CARD_EVERY;
  });
  // the day you first came (the card's "days together"); a S.loaned partner's visit does not count
  if (!S.loaned) S.keeper.update((sv) => withSince(sv, now));
  // lane/rewards-c (R4 + R30, rewards.trainDayPartner): your training days reach your partner on arrival (nothing without the route)
  if (!S.loaned && S.careOn && trainDayPartnerOn()) void trainingInput().then((inp) => { if (inp && live.has(S)) trainedWith(S, inp); });
  sanctuaryUi.onRenamePartner((name) => {
    if (S.loaned || !renameOn) return;
    if (!S.keeper.update((sv) => withPartnerName(sv, name))) return;
    const b = S.bodies.find((x) => x.d.id === PARTNER_DWELLER_ID);
    if (b && S.keeper.doc.partner) b.d = { ...b.d, name: S.keeper.doc.partner.name };
    S.cardSec = CARD_EVERY;
  });
  sanctuaryUi.setBasket(S.basket, null, now);
  sanctuaryUi.onCare(
    (kind) => doCare(S, 'feed', kind),
    (action) => doCare(S, action),
    () => { const s = S.life.state(PARTNER_DWELLER_ID); if (s && S.near === PARTNER_DWELLER_ID) S.life.setFollow(PARTNER_DWELLER_ID, !s.following); },
  );
}

const FAR_OFF = { x: 1e6, z: 1e6 };
/** The garden lives one frame. */
function gardenFrame(S: St, dt: number, me: AdventureHost['player'], down: boolean): void {
  // garden life
  // (in the air or on the roof you are nobody's visitor: `down` false)
  const at = down ? me.pos : FAR_OFF, spot = { x: at.x, z: at.z, yaw: me.facingYaw };
  S.life.step(dt, spot, { noticeM: feel('sanctuary.noticeM', SANCTUARY_NOTICE_M), careTurn: S.answerOn ? feel('sanctuary.careTurnRate', CARE_TURN_RATE) : null });
  stepRace(S, dt);   // lane/sanctuary-finish: the Garden run places its runners (nothing without a run)
  const t = S.life.t;
  S.frame++;
  for (let i = 0; i < S.bodies.length; i++) {
    const b = S.bodies[i], s = S.life.minds[i].s;
    if (b.creature) {
      b.creature.root.position.set(s.x, s.y, s.z);
      b.creature.root.rotation.y = s.yaw;
      // lane/finish-p6: the care answer (the head's look and the pop) and the partner's growth look; with every switch off, as before
      let extra: PoseExtra | undefined;
      if (S.answerOn || b.look) {
        if (S.answerOn) {
          b.headYaw = stepHeadYaw(b.headYaw, s.yaw, yawTo(s.x, s.z, me.pos.x, me.pos.z), dt, { attend: S.life.isAttending(s.id) });
          if (b.popSec !== Infinity) { b.popSec += dt; if (b.popSec > 1) b.popSec = Infinity; }
        }
        if (b.look && b.lookWant) easeLook(b.look, b.lookWant, dt);
        extra = { look: b.look, headYaw: b.headYaw, pop: b.popSec === Infinity ? 1 : popAt(b.popSec) };
      }
      animateBody(b.creature, s.act, t, s.actSec, s.speed, b.phase, extra);
    } else if (b.person) {
      b.person.root.position.set(s.x, s.y, s.z);
      b.person.root.rotation.y = s.yaw;
      const clip = s.speed > 2.2 ? 'run' : s.speed > 0.2 ? 'walk' : 'idle_stand';
      if (clip !== b.person.clip) { b.person.clip = clip; b.person.char.animator.play(clip, { loop: true }); }
    }
    S.emotes.sign(i, s.emote, s.x, s.y + b.top, s.z, t);
    if (s.emote === 'heart' && b.lastEmote !== 'heart') S.emotes.burst(s.x, s.y + b.top - 0.2, s.z, s.act === 'happy' ? 4 : 6);
    b.lastEmote = s.emote;
  }
  S.emotes.frame(dt);
  if (S.trace && S.trace.frames.length < 24) {   // lane/finish-p6: the rig's reading of the last press (dev or agent runs only)
    const tr = S.trace, s = S.life.state(tr.id), b = S.bodies.find((x) => x.d.id === tr.id);
    if (s && b) {
      const lastCue = careCueLog()[careCueLog().length - 1];
      tr.frames.push({ f: S.frame - tr.pressFrame, act: s.act, err: faceError(s.yaw, b.headYaw, yawTo(s.x, s.z, me.pos.x, me.pos.z)), head: b.headYaw,
        pop: b.popSec === Infinity ? 1 : popAt(b.popSec), sounded: tr.atPress.sounded || (!!lastCue && lastCue.played && lastCue.at >= tr.pressAt), yaw: s.yaw });
    }
  }
  S.view.ball(S.life.ball.active, S.life.ball.x, S.life.ball.y, S.life.ball.z);

  // fruit: ripe ones regrow; stand under a tree to pick
  const regrowSec = feel('sanctuary.fruitRegrowSec', SANCTUARY_FRUIT_REGROW_SEC);
  const basketMax = Math.min(BASKET_MAX, Math.round(feel('sanctuary.basketMax', SANCTUARY_BASKET_MAX)));
  let under = -1;
  for (let i = 0; i < FRUIT_TREES.length; i++) {
    if (S.ripe[i] < FRUIT_PER_TREE) { S.regrow[i] += dt; if (S.regrow[i] >= regrowSec) { S.regrow[i] = 0; S.ripe[i]++; } }
    S.view.setFruit(i, S.ripe[i]);
    const tr = FRUIT_TREES[i];
    if (S.careOn && Math.hypot(tr.x - at.x, tr.z - at.z) <= PICK_R) under = i;
  }
  if (under >= 0 && S.ripe[under] > 0 && basketTotal(S.basket) < basketMax) {
    S.pickSec += dt;
    if (S.pickSec >= PICK_EVERY) {
      S.pickSec = 0; S.ripe[under]--; S.picks++;
      const kind = FRUIT_TREES[under].fruit;
      S.basket[kind]++;
      sanctuaryUi.setBasket(S.basket, kind, Date.now());
      S.keeper.update((sv) => withBasket(sv, S.basket));
    }
  } else S.pickSec = 0;

  // the card: the creature you are next to
  S.cardSec += dt;
  if (S.cardSec >= CARD_EVERY) {
    S.cardSec = 0;
    if (S.growthShow) wantLook(S);   // lane/finish-p6: fullness and mood settle while you are here
    const n = S.life.nearest(at.x, at.z, feel('sanctuary.careR', SANCTUARY_CARE_R));
    S.near = n ? n.id : null;
    const partner = S.loaned ? null : S.keeper.doc.partner;
    sanctuaryUi.setNear(n ? cardFor(S, n, partner ?? null) : null);
    sanctuaryUi.setCard(n && n.id === PARTNER_DWELLER_ID && partner ? partnerCard(partner, settle(S.care.get(n.id)!, Date.now()), S.keeper.doc, Date.now()) : null);
    sanctuaryUi.setRebirth(S.rebirthOn && n && n.id === PARTNER_DWELLER_ID && partner ? rebirthView(S.keeper.doc, settle(S.care.get(n.id)!, Date.now()), dayOf(Date.now())) : null);
  }
}

export interface GardenGuest { /** everything it drew hangs here */ readonly root: TransformNode; readonly source: WorldSource; readonly landing: { pos: Vec3; yaw: number }; /** your board's pace here: none, you walk */ rideTop(): number | undefined; show(on: boolean): void; frame(dt: number): void; dispose(): void }

/**
 * THE GARDEN AS A GUEST (lane/travel, world.seams step 4; docs/WORLD-SEAMS.md): the same garden, its creatures, its care and its save, built into the
 * scene of the place you are flying in, a few milliseconds a frame, on an island of its own (lib/sanctuary/island.ts). The light and the weather stay
 * the running place's: one evening over all of it.
 */
export async function mountGardenGuest(ctx: ModeContext, host: AdventureHost, nextFrame: () => Promise<void>): Promise<GardenGuest | null> {
  const scene = ctx.scene, root = new TransformNode('garden_place', scene);
  root.setEnabled(false);
  /** Whatever this step made without a parent hangs under the island, so one switch hides it. */
  const mine = <T>(step: () => T): T => {
    const had = new Set<unknown>(scene.rootNodes), out = step();
    adopt(had);
    return out;
  };
  const adopt = (had: Set<unknown>): void => { for (const n of [...scene.rootNodes]) if (!had.has(n) && n !== root && 'setEnabled' in n && !('getProjectionMatrix' in n) && !('includedOnlyMeshes' in n)) n.parent = root; };
  /** The kit's masters and the creatures land between frames: found by their name. */
  const sweep = (): void => { for (const n of [...scene.rootNodes]) if (n !== root && /^sanct_/.test(n.name)) n.parent = root; };
  const steps = <T>(it: Generator<void, T>): Generator<void, T> => ({ next: () => mine(() => it.next()), return: (v: T) => it.return(v), throw: (e: unknown) => it.throw(e), [Symbol.iterator]() { return this; } }) as Generator<void, T>;
  await nextFrame();
  const view = await inTurns(steps(gardenViewSteps(scene, true)), nextFrame);
  await nextFrame();
  const mood = ctx.lights?.mood ?? 'goldenHour', M = MOODS[mood] ?? MOODS.goldenHour;
  const sea = await inTurns(steps(straitSteps(scene, root, oceanLightFor(mood, M.sunDir, M.sun, ctx.lights?.tier ?? 'desktop'), isleSeaGeometry())), nextFrame);
  mine(() => {
    const beach = MeshBuilder.CreateCylinder('sanct_isle', { diameterTop: ISLE.flat * 2, diameterBottom: ISLE.foot * 2, height: ISLE.sandY - ISLE.bedY, tessellation: 40, cap: Mesh.CAP_END }, scene);
    beach.position.y = (ISLE.sandY + ISLE.bedY) / 2; beach.material = scene.getMaterialByName('sanct_sand'); beach.isPickable = false; beach.receiveShadows = true; beach.freezeWorldMatrix();
  });
  await nextFrame();
  if (scene.isDisposed) { view.dispose(); sea.dispose(); return null; }
  const keeper = new GardenKeeper({ now: () => Date.now(), policy: adventureSavePolicy({ signedIn: !signedOutVisitor() }) });
  const S = await plantGarden(ctx, host, keeper, Date.now(), async () => { sweep(); await nextFrame(); }, { view, art: null, me: null, body: null, move: null });
  sweep();
  await view.ready;
  sweep();
  sea.mesh.setEnabled(true);
  await prewarmInSlices({ isDisposed: false, meshes: root.getChildMeshes(false) }, nextFrame);
  if (!scene.isDisposed) await firstDrawsOf(scene).add(root.getChildMeshes(false));   // lane/world-integrate
  if (scene.isDisposed) return null;
  let shown = false;
  const stand: { x: number; z: number } = { x: ISLE_LANDING.pos.x, z: ISLE_LANDING.pos.z };
  return {
    root, source: isleSource(), landing: ISLE_LANDING, rideTop: () => undefined,
    show(v) {
      if (v === shown) return;
      shown = v; root.setEnabled(v);
      rideUi.reset();
      if (!v) { live.delete(S); sanctuaryUi.reset(); return; }
      // the save as it is now: you may have logged a creature or done a quest while the garden was being built
      keeper.reload();
      const now = Date.now();
      for (const b of S.bodies) S.care.set(b.d.id, settle(readCare(keeper.doc, b.d.id, now, b.d.kind === 'partner'), now));
      S.basket = readBasket(keeper.doc);
      live.add(S); if (devOrAgentHooks()) probeState = S;
      sanctuaryUi.reset();
      sweepAfter(() => openGarden(S, now));
    },
    frame(dt) {
      if (!shown) return;
      const me = host.player, flying = me.state === 'flight';
      rideUi.take(); rideUi.set({ ride: 'none', boardOk: false, atRack: null });   // no board among the creatures: a press here waits for no later place
      if (!flying) { if (isleStand(me.pos.x, me.pos.z)) { stand.x = me.pos.x; stand.z = me.pos.z; } else if (isleStand(stand.x, stand.z)) { me.pos.x = stand.x; me.pos.z = stand.z; me.vel.x = 0; me.vel.z = 0; } }
      sea.frame(dt);
      mine(() => gardenFrame(S, dt, me, atStreetDoor(me)));
      if (S.bodies.some((b) => b.creature && !b.creature.root.parent)) sweep();   // redrawn by a press on its card
    },
    dispose() {
      shown = false; live.delete(S); if (probeState === S) probeState = null;
      S.view.dispose(); S.emotes.dispose(); S.raceLine?.dispose(); sea.dispose();
      for (const b of S.bodies) { b.creature?.dispose(); if (b.person) { b.person.char.dispose(); b.person.root.dispose(); } }
      root.dispose(false, false);
    },
  };
  function sweepAfter(f: () => void): void { mine(f); sweep(); }
}

export const SanctuaryMode: ModeDefinition = {
  modeId: SANCTUARY_MODE_ID,
  mood: 'daylight',
  backdrop: 'park',
  camPreset: 'runner',

  async load(ctx: ModeContext) {
    const scene = ctx.scene;
    sanctuaryUi.reset();
    const now = Date.now();
    const keeper = new GardenKeeper({ now: () => Date.now(), policy: adventureSavePolicy({ signedIn: !signedOutVisitor() }) });
    const host = new AdventureHost({
      world: {
        groundY: gardenGroundY, clear: () => true, rails: { id: 'sanctuary.rails', segments: [] }, walls: [],
        bounds: { minX: -GARDEN_HALF, maxX: GARDEN_HALF, minZ: -GARDEN_HALF, maxZ: GARDEN_HALF },
      },
      save: { ...emptyAdventureSave(0), partner: null }, playerSpawn: ARRIVAL, band: ctx.prqBand ?? null, solidAir: true,   // lane/travel
    });
    const breathe = () => new Promise<void>((r) => setTimeout(r, 0));
    const view = mountGardenView(scene);
    // lane/env-sanctuary (owner 2026-12-05, "Worlds first"): light, ground, dressing and life over the garden; look only
    const art = mountGardenArt(scene, { lights: ctx.lights, tier: ctx.lights.tier, viewReady: view.ready });
    // a soft breeze instead of the stadium murmur the harness gives a daylight mode (art.sanctuarySound; 0 = the bed as before)
    if (feel('art.sanctuarySound', SANCTUARY_ART_SOUND) >= 0.5) SoundKit.startAmbient('wind');
    if (art && devOrAgentHooks()) (globalThis as { __FEL_ART_SANCTUARY__?: unknown }).__FEL_ART_SANCTUARY__ = { set: (v: boolean) => art.set(v), stats: () => art.stats() };
    mountEnvWeather(scene, { world: 'sanctuary', lights: ctx.lights, phone: ctx.lights.tier === 'mobile' });   // lane/env-weather (look and sound only)
    await breathe();

    // the player: the Creator's look, as the Coast spawns it
    const body = new TransformNode('sanct_player', scene);
    const pose = new TransformNode('sanct_player_pose', scene);
    pose.parent = body;
    const me = await CharacterPipeline.spawnPlayer(scene, DUNK_CONFIG.heroUrl, { position: Vector3.Zero(), yawRad: 0, startClip: 'idle_stand', modeId: SANCTUARY_MODE_ID });
    installSafePlay(me.animator, SANCTUARY_MODE_ID);
    me.root.parent = pose; me.root.position.set(0, 0, 0); me.root.rotation.set(0, 0, 0);
    void drawOwnHeight(scene, me, { on: worldSeamsOn });   // lane/travel (world.seams): your own height here too
    const move = bindMovementView({ animator: me.animator, poseNode: pose, actor: () => host.world.actors.get(host.playerId), telemetry: () => host.movement.inspect(host.playerId), clock: () => host.tSec });
    await breathe();

    const S = await plantGarden(ctx, host, keeper, now, breathe, { view, art, me, body, move });
    const mapper = S.mapper;
    openGarden(S, now);
    host.setInputSource(host.playerId, (out) => {
      mapper.fill(out, { camYaw: camYawOf(ctx, S), state: host.player.state });
      if (driveTo) { const p = host.player.pos; out.camYaw = Math.atan2(driveTo.x - p.x, driveTo.z - p.z); out.move.x = 0; out.move.y = 1; }
      walkOnly(out);
    });
    ctx.heroRef.current = body;
    states.set(scene, S); live.add(S); probeState = S;
    placeBody(body, host.player);
    // the camera starts behind you at the gate, looking up the garden at the plaza
    ctx.camDirector.snapTo(new Vector3(host.player.pos.x, host.player.pos.y, host.player.pos.z), new Vector3(0, 1, 2));
  },

  onInput(ctx: ModeContext, e: FelInput) {
    const S = states.get(ctx.scene);
    if (!S) return;
    if (e.t === 'stick') { const s = e.side === 'L' ? S.stickL : S.stickR; s.x = e.x; s.y = e.y; }
    S.mapper.onInput(e);
  },

  update(ctx: ModeContext, dt: number) {
    const S = states.get(ctx.scene);
    if (!S) return;
    const h = S.host;
    h.frame(dt);
    S.art?.frame(dt);
    envWeatherFrame(ctx.scene, dt);   // lane/env-weather
    const me = h.player;
    // the pond's edge: a body that ends a frame in the water goes back to where it stood
    if (walkable(me.pos.x, me.pos.z)) { S.lastPos.x = me.pos.x; S.lastPos.z = me.pos.z; }
    else { me.pos.x = S.lastPos.x; me.pos.z = S.lastPos.z; me.vel.x = 0; me.vel.z = 0; }
    placeBody(S.body!, me);
    S.move!.sync(dt);

    gardenFrame(S, dt, me, true);

    // the camera: the host's held hint as a director rig (the Coast's way)
    const rig = h.camera.rig();
    if (rig.preset !== S.preset) { S.preset = rig.preset; ctx.camDirector.setPreset(rig.preset); }
    if (rig.hint !== S.rigKey) { S.rigKey = rig.hint; ctx.camDirector.tuneFollow({ distance: rig.distance, height: rig.height, lag: rig.lag, lookAhead: rig.lookAhead }); }
    ctx.camDirector.look(S.stickR.x, S.stickR.y, dt);
    TMP_SUBJECT.set(me.pos.x, me.pos.y, me.pos.z);
    TMP_VEL.set(me.vel.x, me.vel.y, me.vel.z);
    ctx.camDirector.update(TMP_SUBJECT, TMP_VEL, null);
    S.worldLife?.update(dt);   // lane/env-restore: last, after the art
  },

  dispose() {
    sanctuaryUi.reset();
    trainedWithUi.set(null);   // lane/rewards-c
    for (const S of live) {
      unmountLife(S.scene, S.worldLife); S.worldLife = null;   // lane/env-restore: before the art lets go of the light
      S.move?.dispose(); S.view.dispose(); S.emotes.dispose(); S.art?.dispose(); S.raceLine?.dispose();
      for (const b of S.bodies) { b.creature?.dispose(); if (b.person) { b.person.char.dispose(); b.person.root.dispose(); } }
    }
    live.clear();
    probeState = null;
    delete (globalThis as { __FEL_ART_SANCTUARY__?: unknown }).__FEL_ART_SANCTUARY__;
    driveTo = null;
  },
};
