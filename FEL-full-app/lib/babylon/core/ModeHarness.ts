// ModeHarness — every Babylon mode runs through this: scene boot, LightRig,
// InputBus, READY gate + 3-2-1, pause, update loop, SessionResult emit.

import type { HudCue } from './danceTracks';
import { Scene, TargetCamera, Vector3, SceneInstrumentation, Ray } from '@babylonjs/core';
import { FloatingOriginCurrentScene } from '@babylonjs/core/Materials/floatingOriginMatrixOverrides';
import { mountLookStack } from './lookStack';   // NEXUS STUDIO §4.1: the look stack, shared with the Studio's editor viewport
import type { AbstractMesh, TransformNode } from '@babylonjs/core';
import { mountPlayerRing, modeOwnsPlayerRing, type PlayerRingHandle } from '../visual/PlayerRing';   // PLAYER RING (all modes, 2026-09-17)
import { readPlayerIcon } from '../visual/playerIcon';
import { cachedIdentity } from './playerIdentity';
import { liftBlackMaterials, type LightRigHandle } from '../scene/LightRig';
import { mountIblShadows, type IblShadowsHandle } from '../scene/IblShadows';
import type { VenueMood } from '../scene/moods';
import { resolveModeMood } from '../scene/moodResolver';   // A9.4: mood follows the place
import { InputBus, type FelInput, type BodyPacket } from './InputBus';
import { CameraDirector, type FOLLOW_PRESETS } from './CameraDirector';
import { mountSweat } from './skinShading';   // vis-foundation-2 A9.14: the hero's skin shines as they work
import { mountFieldPhoneFx, mountFieldPhoneSet } from '../modes/fieldPhoneSet';   // lane/field-perf: the field modes' still set and shadow movers on a phone
import { mountGameSweat, type GameSweatHandle } from '../visual/gameSweat';   // lane/variety-presentation: everyone sweats as the game goes on
import { mountPresentation, applyBroadcastTonemap, wantsCelebration, readCelebrateCam, frontOf, type PresentationHandle } from '../scene/presentationCams';   // lane/variety-presentation
import { wave2Look } from '../scene/lookPolicy';
import type { IntroKind } from '../scene/broadcastShots';
import { ReplayDirector, characterRoots, mountReplayDof, type ReplayPlayOpts } from '../scene/ReplayDirector';   // A9.12
import { ReplaySkipGate } from './replaySkip';   // hoops-flow (owner 2026-11-12): any press skips a replay (def.replaySkipAny)
import { buildResult, type ResultSink, type SessionResult } from './sessionResult';
import { JuiceKit } from '../premium/JuiceKit';
import { motionPolicy } from '../../a11y/reducedMotion';   // HOTFIX (2026-09-24): the impact frame asks too
import { RenderWatchdog } from './RenderWatchdog';
import { GroundLock } from '../anim/importSanitizer';
import { Shaker, InputBuffer, impact as feelImpact, timeScale, endSlowBeat } from './gameFeel';
import { MomentumBus } from './MomentumBus';
import { crowdLevel, tierSting, tierImpact } from './MomentumFx';
import {
  kickImpactFrame, FRAME_GRADE_IDLE, stepFrameGrade,
  speedVignetteLevel, SPEED_VIGNETTE_REDUCED_CAP,
  type FrameGradeState, type Grade,
} from './ImpactFrame';
import { SoundKit } from '../audio/SoundKit';
import { sampleBankFor } from '../audio/samples';   // HOOPS-SOUND (phase 11a): the court modes' recorded sound
import { enterBed, exitBed } from '@/lib/soundtrack/client';   // PIPELINES (2026-10-06): the in-game soundtrack bed
import { VoiceKit } from '../audio/mic/VoiceKit';
import { QaTrace } from './QaTrace';
import { captions } from './captions';
import { captionsFromHud, rememberHud } from './hudCaptions';   // MECHANICS PASS: press → perceivable answer, agent-only   // M43: unlock audio on first user gesture
import type { BackdropFamily } from '../visual/Backdrops';
import { FrameGuard, assertSpawned } from './FrameGuard';
import { OccluderFade, OCCLUDER_FADE_OFF } from './OccluderFade';   // gameplay-clean (2026-10-28): what blocks the view of the hero goes see-through
import { watchCanvasFit } from './canvasFit';       // M95 (Pass 2): cap DPR + backing-pixel budget
import { prewarmInSlices, prewarmScene, prewarmWanted } from './shaderPrewarm';
import { setMaskOnePerFrame } from './bodyMask';
import type { StageGate } from './stageGate';   // lane/travel: a place built behind another (absent: as before)
import { installLoadProgress, LoadStallClock } from './loadProgress';   // FIRST-DUNK-BUDGET: the load watchdog watches the download
import { beginLoadMarks } from './loadMarks';   // lane/improve-hoops phase 3: where a load's time goes (logging only)
import { setSignedOutVisitor } from './visitor';   // FIRST-DUNK-BUDGET: a known guest is not asked for what a guest is refused
import { PerfMonitor, budgetForTier } from './PerfMonitor';          // M67: dev frame-budget monitor
import { mountPerfGuard } from './perfGuard';
import { mountHitchProbe } from './hitchProbe';
import { mountPerfStats } from './perfStats';
import { publishReadoutSource } from './perfReadout';   // DEVICE-PERF: the owner's perf readout reads the live game (no per-frame cost)
import { pagePlayStamp } from './playFrame';   // NEX-03: the competitive-context stamp
import { setGradeExposure } from '../scene/gradeUniform';                // PERF-LAG (2026-10-24): the per-frame exposure beat as a uniform                         // PERF-LAG (2026-10-24): anonymous fps + time-to-first-playable to game_diag                     // S1 HITCH (2026-10-22): worst frame, p5 fps, and builds / clones / compiles after the intro                       // PERF-GUARD (2026-10-06): paced frames, adaptive quality, idle
import { setReady, clearReady } from './readyMarker';  // M67: smoke-test readiness gate
import { installAgentBridge, agentBridge, agentEnabled } from './AgentBridge';  // M69: agent control plane
import { AGENT_MODES } from './agentModes';
import type { AgentControlSource } from './AgentControlSource';  // M69: per-mode intent play
import { reportDiag, setDiagMode } from './diag';
import { makeAnimProbe } from '../anim/animProbe';   // SHARED-ANIM-BUS: the production body readout
import type { PrqGrade } from '../../prq';
type PrqBand = PrqGrade['key'];
import { emit as emitCreator } from '@/lib/creator/CreatorRecord';   // the ONE canonical record
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { isWakeInput, WakeLatch, PauseLedger } from './StartWake';   // SHARED-START-UNSTICK: any press/push/pull → playing
// MOVEMENT PLAY P3 (2026-09-24): the body seam — the mode's profile, the floor that presses it, the session that starts and
// pauses the game on the body (all built by bodySeamFor), and the one store the UI reads (plan §4.4).
import type { BodyRead, BodyEvent } from '@/lib/pose/BodyReader';
import type { BodyChannels } from '@/lib/pose/bodyChannels';
import type { ModeBodySpec } from '@/lib/input/bodyProfiles';
import type { SessionStep } from './BodySession';
import { bodySeamFor, gateBodyFight, type BodySeam } from './bodySeam';
import { bodyPlayDobYear } from '@/lib/move/bodyPlayGrownUp';
import { sessionStore, stanceOnMount, type SessionWriter } from './sessionStore';   // (stanceOnMount: MOVEMENT PLAY P8)
import { formReadStore } from '@/lib/move/formRead';   // HOOPS BODY (2026-10-07): the end card's FORM block
import { renderDue } from './pausedRender';   // IMPROVE (2026-10-06, 3PT #18): the pause renders at ~10 fps
import { stripStaticControls } from '../ui/staticControls';   // controls-screen (2026-10-06): button maps leave the play screen
import { WEBGL_CONTEXT_RESET_MESSAGE } from './bootErrors';
// declared beside the profiles they subtract from (step 2); the harness is where a mode meets them
export type { BodyClaim, BodyChannelName, ModeBodySpec } from '@/lib/input/bodyProfiles';

/** M37 mutable slot a mode fills right after spawn (hero root / live objective). */
export interface MutableRef<T> { current: T | null; }
/** M37 premium game-feel bundle exposed to every mode via ctx.feel. */
export interface ModeFeel {
  shaker: Shaker;
  buffer: InputBuffer;
  /** hit-stop + shake + haptic on impact (strength 0..1). */
  impact(strength: number): void;
  /**
   * SPEED-VIGNETTE (racing HUD pass): a speed mode reports its fraction of top speed (0..1) here and the
   * frame closes in above the window — the perimeter speed vignette the racing brief asked for. Opt-in:
   * a mode that never calls it gets the venue's resting frame exactly as before. Composed with the impact
   * pulse by the harness; the mode never touches the pipeline.
   */
  speedVignette01(fraction: number): void;
}

export type ModePhase = 'loading' | 'ready' | 'countdown' | 'playing' | 'paused' | 'ended' | 'error';

/** One judge line in a live scorecard reveal (M47 dunk contest). */
/** score is a string only for an UNREVEALED card ('—' while the staged
 *  reveal is still walking — 3PT's results board). Revealed cards are always
 *  numeric; numeric consumers coerce with Number(). */
export interface HudScoreCard { name: string; score: number | string; line: string }
/** Values a mode may push to the bezel HUD. Widened at M47 so a judged
 * contest can surface booleans (pulse flags), a cleared field (null) and a
 * 3-judge scorecard array — the bezel decorates them; modes stay declarative. */
/** The rhythm cue lane (dance, A+ mission #1) — see core/danceTracks.ts. */
export type { HudCue } from './danceTracks';
/** DUNK MOTION phase 12: a made dunk's poster — the frozen contact frame (a data URL) and what it says. */
export interface HudPoster { src: string; title: string; by: string; total: number; night: number }
export type HudValue = string | number | boolean | null | HudScoreCard[] | HudCue[] | HudPoster;

/**
 * MOVEMENT PLAY P3 (2026-09-24): the body as a mode sees it — one camera frame's read, the facts that need history
 * (in a jump, the stride, the hands-up hold), when the page had it, and how late that was (arrivedAt − read.t). The
 * read and every event are on the CAPTURE clock, which is the clock a mode that grades timing must use (P5+).
 */
export interface BodyView { read: BodyRead; channels: BodyChannels; arrivedAt: number; lagMs: number }

export interface ModeContext {
  scene: Scene;
  /** Court location pick (docs/SPEC-COURT-LOCATIONS.md), passed through to mountVenue by the basketball modes. */
  location?: string;
  /**
   * The player's PRQ band, when the host knows it.
   *
   * READ-ONLY and optional, and modes must treat absent as READY rather than as a penalty -- see
   * core/PrqVitals. A guest who has never done a body scan must not be handed a worse fighter.
   */
  prqBand?: PrqBand | null;
  camera: TargetCamera;
  camDirector: CameraDirector;
  input: InputBus;
  lights: LightRigHandle;
  /** premium-feel layer (M29): hit-stop, shake, world-space score pops, flash, slow-mo. */
  juice: JuiceKit;
  /** M37 game-feel: input buffer, screen shake, hit-stop bundle. */
  feel: ModeFeel;
  /**
   * The shared Game-Breaker meter, one per mount.
   *
   * It lives on the context rather than in each mode because the RESPONSE is the harness's: the crowd bed
   * tracks the score every frame and a tier RISE stings, flashes and shakes, so a mode gets all of that by
   * calling `ctx.momentum.report(...)` and nothing else. Eight modes used to build their own bus, and in
   * seven of them going ON FIRE was inaudible -- there was exactly one `onTierChange` subscriber in the
   * entire game. The harness also owns the per-frame `update(dt)` decay.
   */
  momentum: MomentumBus;
  /** M37: set to the hero root right after spawn → FrameGuard + camera framing. */
  heroRef: MutableRef<TransformNode>;
  /** M37: set to the live objective (ball/rim/gate/opponent) → cameras keep it framed. */
  objectiveRef: MutableRef<Vector3>;
  /** M35: per-frame floor clamp — track each spawned character to kill sinking. */
  groundLock: GroundLock;
  /** M69: a mode MAY populate these in load() to grant an agent intent-level
   *  play (only ever active when ?agent=1). Left empty for normal human play. */
  agent: { control?: AgentControlSource; getScore?: () => number };
  /** current phase — modes may read, never write */
  phase(): ModePhase;
  /** vis-foundation-2 A9.12: play a broadcast replay of the last seconds (a mode with `replay: true`). The harness holds the
   *  mode's update() until it ends; any press skips it; a pause freezes it. Resolves at once when the mode did not opt in. */
  highlight?(opts?: ReplayPlayOpts): Promise<void>;
  /** vis-board (wave 2): call from load() to have a replay record and play back this node's LOCAL pose too (a skateboard's deck,
   *  which flips about its own node under the rider's root). Ignored when the mode did not opt in to replays. */
  trackReplay?(node: TransformNode): void;
  end(outcome: string, score: number, stats: Record<string, number>, detail?: unknown): void;
  /** TRY-ONBOARD (G1/G7): the host asked for a CONTINUOUS night. A mode that would
   *  otherwise finish its card must offer GO AGAIN in-mode — report through card()
   *  and keep playing — instead of calling end(), which parks the harness in
   *  'ended' and hands the host a modal it can only answer by remounting. */
  continuous: boolean;
  /** A finished card that does NOT end the session. Same SessionResult the sink
   *  would get from end(), but the phase stays 'playing': the scene, the camera,
   *  the input and every loaded asset survive, so the next night is a soft reset
   *  inside the mode rather than a cold reboot of the whole stage. */
  card(outcome: string, score: number, stats: Record<string, number>, detail?: unknown): void;
  setHud(update: Record<string, HudValue>): void;   // bezel HUD bridge
  /** PLAYER RING (all modes, 2026-09-17): the ring's arc — a mode with a tank (boost / turbo) reports it 0..1; without a
   *  report the ring stays full. Optional so a mode (or a test's fake context) need not know about the ring. */
  stamina?(v01: number): void;
  /** MOVEMENT PLAY P3 (2026-09-24): the latest body frame, or null = no body source (none switched on, or it stopped).
   *  An absent read (present: false) = the source is live and nobody is in frame. Optional like stamina?, so a fake
   *  context in a test need not know about the body. */
  body?(): BodyView | null;
  /** COUCH (FN-0, 2026-10-19): how many people are seated on the couch right now (1 outside a couch room). Each seat's
   *  own input arrives on ctx.input.onSlot, seat 1 = slot 0. Live: read it when it matters, not once at load. Optional
   *  like stamina?, so a fake context in a test need not know about seats. */
  seatCount?(): number;
  /** COUCH: true in a couch room. No seat has a body there: no camera frame reaches the harness, and onBody never runs. */
  couch?: boolean;
}

export interface ModeDefinition {
  modeId: string;
  /**
   * The light rig to run.
   *
   * May be declared as a GETTER, which is how a mode whose venue is PICKED gets its own sky. The harness
   * reads this at mount — after the splash has written the pick and before load() runs — so
   * `get mood() { return readBoardVenue('skate').mood; }` resolves to the chosen venue's mood. Before this
   * the board modes declared a literal at module scope, which is why The Warehouse (a night venue) rendered
   * under Venice's sunset: the palette was per-venue and the LIGHT was not.
   */
  mood: VenueMood;
  /** Painted horizon. Defaults to the mood's family; name it (or get it) to override per venue. */
  backdrop?: BackdropFamily;
  camPreset: keyof typeof FOLLOW_PRESETS;
  /**
   * Set when the mode drives the crowd bed itself and the harness must keep its hands off.
   *
   * Only DunkMode does. It has CrowdEnergy -- a building voice tied to the contest's own beats (the
   * hush before an attempt, the roar on a flush) -- and that is better than a meter-driven bed, not
   * worse. The harness's `setAmbientLevel(crowdLevel(score01))` runs after `update()`, so without this
   * flag it would overwrite dunk's crowd every single frame.
   */
  ownsCrowd?: boolean;
  /** GC-7: hide the harness player ring and glyph during play — off by default so stamina arc stays on other modes. */
  hideRingInPlay?: boolean;
  /** vis-foundation-2 A9.12: open play on the broadcast intro — a crane over the venue, then (walkIn) a shot on the player,
   *  then the play camera. Skipped by the first input; never under reduced motion. Off when absent. */
  intro?: IntroKind;
  /** vis-foundation-2 A9.12: record the bodies for broadcast replays (ctx.highlight). Off when absent: recording costs a
   *  pose read per body 30 times a second, so only a mode that replays pays it. Mounting it also mounts the replays' depth of
   *  field (desktop/high) at load, so its shaders never compile mid-game. */
  replay?: boolean;
  /** vis-board (wave 2): false = this mode's replays run WITHOUT the depth of field. Mounting DOF at load (see `replay`) puts a depth-of-field
   *  pass in the post chain for the whole session; measured on the snow run (desktop, 1080p, same camera and moment, `?nodof=1` vs not) it
   *  flattens the frame — on the piste's foreground the mean luma goes 222 → 198 and the groom texture's std 6.3 → 2.6 (its stripes and soft
   *  shadows are gone) — so a mode whose ground is mostly white or whose look is in its surfaces opts out. The replay is otherwise the same (letterbox, angles, half speed). Default: DOF on. */
  replayDof?: boolean;
  /** hoops-flow (owner 2026-11-12, "any press skips a replay"): read at each input during a replay — true, and a trigger pulled, a stick
   *  pushed out from rest or a tap on the stage skips it too, not only a button or d-pad press (core/replaySkip: the skipping input is
   *  the replay's, never a shot or a move). Absent or false: the button / d-pad skip alone, as before. */
  replaySkipAny?: () => boolean;
  /** vis-race (wave 2): the bodies a replay records, when they are not skinned characters — a race's vehicles (the player's
   *  first: it is the shot's subject), whose rivals are plain nodes `characterRoots` cannot find. Read once, after load().
   *  Absent: the hero and the skinned characters nearest it (every other replay mode). */
  replayBodies?(ctx: ModeContext): TransformNode[];
  /** vis-court (wave 2): who a replay records, for a mode whose action is not the hero's nearest five bodies. `bodies` replaces
   *  the default (the hero, then the nearest skinned characters, six at most) — the opponent at the far end of a court is not
   *  among the nearest; `loose` are the meshes that fly free of any body (a ball), recorded by world position. Read once, after
   *  load(). Only consulted when `replay` is on. */
  replayCast?(ctx: ModeContext): { bodies?: TransformNode[]; loose?: AbstractMesh[] };
  load(ctx: ModeContext): Promise<void>;        // spawn venue + characters
  onInput(ctx: ModeContext, e: FelInput): void;
  update(ctx: ModeContext, dt: number): void;   // called only while 'playing'
  /** HONEST-START NB-1: called once as READY becomes 'playing' (TAP TO START, a key, a pad, the body). load() runs at page
   *  load, before the start screen's picks, so a mode re-reads anything the player can still pick there (the OPPONENT
   *  tier, WIN BY 2) here. Before the first update(). */
  onPlay?(ctx: ModeContext): void;
  dispose?(): void;
  /** MOVEMENT PLAY P3 (2026-09-24): the mode's own say in its body play (none in P3: every mode runs its table row in
   *  lib/input/bodyProfiles). `claims` takes a move off the floor and hands it to onBody instead (P5+). */
  body?: ModeBodySpec;
  /** The CLAIMED event kinds only, in 'playing' only, past the START latch, on the capture clock (ev.t / ev.seen). Never
   *  re-entered by DunkMode's aiFeed. MOVEMENT PLAY P7: return false for an event the mode did not act on (a menu phase, a
   *  round break) — it is then not counted as input the game received. */
  onBody?(ctx: ModeContext, ev: BodyEvent, view: BodyView): boolean | void;
}

export interface HarnessOpts {
  canvas: HTMLCanvasElement;
  // detail is the countdown number during 'countdown', or an error message string during 'error'
  onPhase?: (p: ModePhase, detail?: number | string) => void;   // drives READY/3-2-1/ERROR UI
  onHud?: (hud: Record<string, HudValue>) => void;
  /** Dev only (ship pass 3 rollout flag): every spawn of the default hero uses this GLB instead. */
  heroOverride?: string;
  /** Where ctx.end() lands. REQUIRED (MOVEMENT PLAY P3, 2026-09-24): the old default posted to /api/sessions/result, a
   *  route that does not exist, and every host already passes its own. */
  resultSink: ResultSink;
  /** TRY-ONBOARD (G1): run this mode as a CONTINUOUS night — see ModeContext.continuous. */
  continuous?: boolean;
  /** Where ctx.card() lands: a scoreboard the host may show without ending the run. */
  cardSink?: ResultSink;
  /** Optional host-owned bus so a touch overlay can emit() the same events. */
  input?: InputBus;
  /** Court location pick (docs/SPEC-COURT-LOCATIONS.md) — basketball venues swap their environment half. */
  location?: string;
  /** The player's PRQ band, if the host resolved one. Absent is a guest, and a guest is never penalised. */
  prqBand?: PrqBand | null;
  /** M28 art round-trip: called once after the venue loads so a published art
   * card can reskin the court/board/kit mesh. Runs post-liftBlackMaterials. */
  applySkin?: (scene: Scene) => void;
  /** FIRST-DUNK-BUDGET (2026-10-17): the host KNOWS the visitor is signed out (/try: the server sent everyone else to
   *  /play/dunk), so the spawn's closet read and the season read are not sent (visitor.ts). Absent is "not known". */
  guest?: boolean;
  /** FN-BOX-1: the account's birth year, when the host has it. Absent reads the page's held year
   *  (lib/move/bodyPlayGrownUp.setBodyPlayDobYear); null and a missing year are unknown, and unknown gets no fight body. */
  dobYear?: number | null;
  /** COUCH (FN-0, 2026-10-19): the host-seat room. The harness takes no body at all — every seat, the host's included and
   *  whatever anyone's age — so def.onBody is never called, the floor presses nothing and the Body card offers nothing.
   *  FN-BOX-1 reads it too: gateBodyFight refuses every fight mode's body path in a couch room. */
  couch?: boolean;
  /** COUCH: the seats right now (lib/party/seats.ts couchSeatCount), read live through ctx.seatCount(). Ignored outside a
   *  couch room. */
  seatCount?: () => number;
  /** finish-p9 (Nexus Studio "Play here", docs/NEXUS-STUDIO.md §16): the Studio runs this mode in place as an editor preview, so
   *  NOTHING is recorded — the creator record's session, completion and time are not written (and the host's result sink is a
   *  no-op). Absent (every other host) = a real run, exactly as before. */
  editorPlay?: boolean;
  /** lane/travel (world.seams, docs/WORLD-SEAMS.md): built behind another place, and taking over from it (stageGate.ts). Absent = as before. */
  gate?: StageGate;
}

/** COUCH (FN-0): what runMode holds in place of a body subscription in a couch room — it never listens at all. */
export const NO_BODY_LISTENER = (): void => undefined;

/** COUCH (FN-0): ctx.seatCount() — the couch's live seats, 1..4; 1 outside a couch room. */
export function seatCountOf(opts: Pick<HarnessOpts, 'couch' | 'seatCount'>): number {
  if (opts.couch !== true) return 1;
  const n = Math.floor(Number(opts.seatCount?.() ?? 1));
  return Number.isFinite(n) ? Math.max(1, Math.min(4, n)) : 1;
}

/** Max time a mode's load() may go with NOTHING arriving before the anti-infinite-spinner watchdog
 * fires and surfaces the error screen (no player must ever hang forever). FIRST-DUNK-BUDGET (2026-10-17): it was the
 * whole load's budget, so a phone still downloading on 4G was failed; it is the stall budget now (loadProgress.ts). */
const LOAD_WATCHDOG_MS = 20_000;
/** How often the load watchdog looks for progress. */
const LOAD_STALL_LOOK_MS = 1_000;

/** OOM-HYGIENE: the floating-origin resetter lives at MODULE scope on purpose — an arrow written inside runMode captures the
 *  harness closure (heap snapshot: `getScene → context: scene → Scene`), and would retain the scene it exists to release. */
const NO_SCENE = (): undefined => undefined;

/** MOVEMENT PLAY P3: a body packet as a mode sees it (ctx.body(), onBody). */
function viewOf(p: BodyPacket): BodyView {
  return { read: p.read, channels: p.channels, arrivedAt: p.arrivedAt, lagMs: p.arrivedAt - p.read.t };
}

export async function runMode(def: ModeDefinition, opts: HarnessOpts): Promise<() => void> {
  // MOVEMENT PLAY P3 (2026-09-24): THE BODY SEAM (plan §4.4), built by bodySeamFor — the one place a mode's row, whether
  // the body drives it (the only thing that lets losing the body pause it), its floor and its session are decided, and
  // the place bodySeam.test holds to the table. The evidence counter keeps the run's "input the game received" (owner
  // call 4).
  // The store's card is mounted FIRST, before any await, so mounts land in the order runMode was called: a harness torn
  // down while it loaded (StrictMode's double effect, a quick remount) holds a stale writer and cannot blank the card of
  // the one that replaced it (sessionStore, the step-2 review). And it comes down again if the mount never finishes
  // (the step-3 review): a throw anywhere before the disposer is handed back — the engine, the scene, a rig — would
  // otherwise leave a dead mode's card up until the next mount.
  // FN-BOX-1 FIGHT-BODY-AGE-GATE (2026-10-19): a fight mode offers the body only to an 18+ birth year, never in couch
  // mode; unknown is refused (bodySeam.gateBodyFight). Applied before the seam, so the card, `drives` and onBody agree.
  def = gateBodyFight(def, { dobYear: opts.dobYear !== undefined ? opts.dobYear : bodyPlayDobYear(), couch: opts.couch === true });
  const seam = bodySeamFor(def);
  const store = sessionStore.mount({ ...seam.card, stance: stanceOnMount(seam.profile) });   // MOVEMENT PLAY P8: a board game asks for its stance from the mount
  setSignedOutVisitor(opts.guest === true);   // FIRST-DUNK-BUDGET: every mount says, so a host that does not know asks as before
  try {
    return await mountMode(def, opts, seam, store);
  } catch (e) {
    store.unmount();
    throw e;
  }
}

/** runMode's mount itself: everything from the engine to the disposer, with the body seam and the card already up. */
async function mountMode(def: ModeDefinition, opts: HarnessOpts, seam: BodySeam, store: SessionWriter): Promise<() => void> {
  const { claimed, floor, session, evidence } = seam;
  const couch = opts.couch === true;   // COUCH (FN-0): no body, no camera frame, for any seat
  // THE LOOK STACK (lib/babylon/core/lookStack.ts; NEXUS STUDIO §4.1, 2026-10-14): engine → canvas fit → tier → scene →
  // camera → rig → SSAO → backdrop → ink → director → letterbox, the same calls in the same order as they always ran here,
  // extracted so the Nexus Studio's editor viewport mounts exactly this. The harness's own work runs in the hooks at the
  // point it always ran (the perf guard and the agent bridge right after the scene; the mood read once after the camera).
  // M95 (Pass 2): a phone reports devicePixelRatio 3, so the backing buffer is 9 pixels per CSS pixel — fill rate is the
  // dominant cost on mobile GPUs and the extra 8 are invisible at arm's length; the canvas fit caps the ratio at 2 and the
  // total backing pixels (no-op on a 1x desktop). Ship pass (2026-09-02): desktop 60 fps / mobile 30 fps, the tier decided
  // once from the same fill-rate signal (visual-foundation: + the GPU, the high tier and the Graphics menu).
  let guard!: ReturnType<typeof mountPerfGuard>;
  let hitch!: ReturnType<typeof mountHitchProbe>;
  let perfStats: ReturnType<typeof mountPerfStats> | null = null;
  let readout: ReturnType<typeof publishReadoutSource> | null = null;
  let declaredMood!: VenueMood;
  const look = await mountLookStack({
    canvas: opts.canvas,
    modeId: def.modeId,
    camPreset: def.camPreset,
    onScene: (scene, { engine, fit, tier }) => {
      // PERF-GUARD (owner, 2026-10-06: "cool + smooth"): phones render at a steady 60 or 30 instead of every vsync, the
      // resolution and the cheap effects step down when frames run slow or the phone heats up, and nothing renders behind a
      // pause, an end card or a hidden tab. A hidden page pauses a playing game first (the START pause, so the resume is the
      // one every mode already handles). See perfGuard.ts; the policy is PerfGovernor.ts.
      guard = mountPerfGuard({
        engine, scene, tier, fit: fit!, publish: devOrAgentHooks(),
        onHidden: () => { if (phase === 'playing') { releaseBody(); setPhase('paused'); store.setPause('input'); } },
      });
      // S1 HITCH (ALL-MODES-TO-75 §1, 2026-10-22): the guard handles sustained load, not a hitch. Beside it, the frame-time probe
      // (worst frame, p5 fps over live play) and the per-scene counters a mode keeps at 0 after its intro: mid-play build(),
      // clone() and first-use shader compiles. Published as window.__FEL_HITCH__ under dev / agent runs (hitchProbe.ts).
      hitch = mountHitchProbe({ scene, publish: devOrAgentHooks() });
      perfStats = mountPerfStats({ engine, tier, guard: () => { const g = guard.snapshot(); return g.policy.governor || g.policy.pacing ? g : null; } });   // PERF-LAG
      readout = publishReadoutSource({ engine, scene, modeId: def.modeId, tier, guard: () => { const g = guard.snapshot(); return g.policy.governor || g.policy.pacing ? g : null; } });   // DEVICE-PERF
      if (opts.heroOverride) scene.metadata.felHeroOverride = opts.heroOverride;   // dev rollout flag (?hero=)
      // DEMO-MODELS-1 v2: this scene is /try's guest dunk demo (the host's known-guest mount of `dunk`), the ONE place setting 4
      // (TRY_GUEST_COACH_BODY_ENABLED) may apply (CharacterLibrary.playerBodyContextOf). Scene-scoped: no other scene is stamped.
      if (opts.guest === true && def.modeId === 'dunk') scene.metadata.felTryDunkGuest = true;
      Object.assign(scene.metadata, pagePlayStamp());   // NEX-03: felCompetitive / felRanked from the page's ?arena= ?c= ?mp= ?signature= (playFrame.ts), before the mode loads
      // M69: publish the agent control bridge (no-op unless ?agent=1). Idempotent —
      // re-registers the same mode list and re-binds window.__NEXUS_AGENT__ each mount.
      installAgentBridge(AGENT_MODES);
    },
    // def.mood / def.backdrop may be getters (see ModeDefinition.mood): each is read ONCE, so the rig, the post pipeline,
    // the backdrop and the ambient bed all agree on one mood for the life of the mount.
    mood: () => {
      declaredMood = def.mood;   // read once — it may be a per-venue getter
      // A9.4 (visual-foundation): MOOD FOLLOWS THE PLACE — the picked arena / place look decides the light for the modes the
      // resolver knows (combat, net, football, golf, derby, penalty, carnival, dance, brainbrawl); every other mode keeps its own.
      const { mood: resolved, why: moodWhy } = resolveModeMood(def.modeId, declaredMood);
      if (resolved !== declaredMood) console.info(`[FEL-MOOD] ${def.modeId}: ${declaredMood} → ${resolved} (${moodWhy})`);
      return resolved;
    },
    backdrop: () => def.backdrop,
  });
  // Desktop tier only: SSAO grounds feet and darkens the crease between close bodies (attached to the one gameplay camera,
  // disposed with the mode); M61 the painted backdrop; M59 the ink; A9.12 the director's letterbox.
  const { engine, fit, tier, scene, camera, mood, lights, ssao, backdrop, unink, camDirector, letterbox } = look;
  const input = opts.input ?? new InputBus();
  // lane/variety-presentation: the game's sweat (every body, by minutes of live play) is the floor the hero's effort sweat draws on
  let gameSweat: GameSweatHandle | null = null;
  const gate = opts.gate, whenLive = (fn: () => void): void => { if (gate) gate.whenLive(fn); else fn(); };   // lane/travel
  whenLive(() => SoundKit.setActiveMode(def.modeId));
  const sweat = wave2Look(def.modeId) ? mountSweat(scene, () => heroRef.current, () => phase === 'playing', () => gameSweat?.skinFloor ?? 0) : null;   // A9.14
  applyBroadcastTonemap(lights.pipeline, def.modeId, tier);   // lane/variety-presentation (pres.broadcastTonemap, shipped 0): before load compiles

  // M67: dev-only frame-budget monitor. mount() is a no-op in production, so
  // the overlay and its per-frame bookkeeping cost nothing for real players.
  const DEV = process.env.NODE_ENV === 'development';
  // the budget follows the TIER: one ceiling across both was firing on desktop (833 draws at a steady 60 fps)
  // and never on mobile (277 draws, the same scene), which is exactly backwards — see PerfMonitor.
  const perf = new PerfMonitor(scene, engine, budgetForTier(tier));
  perf.mount(DEV);

  let phase: ModePhase = 'loading';
  let startedAt = 0;
  // MOVEMENT PLAY P3 step 4b (2026-09-24): the releases a pause ate, handed to the mode on the resume (StartWake). Beside
  // the phase, not the wake latch: wake() resets it, and the agent bridge's start() can call wake() once it is attached.
  const pauseLedger = new PauseLedger();
  let ambientStarted = false;   // M43: crowd/dojo bed starts once, on first input
  let unsub: (() => void) | null = null;
  let frameGuard: FrameGuard | null = null;
  let occluderFade: OccluderFade | null = null;   // gameplay-clean: live play only, like the frame guard
  let iblShadows: IblShadowsHandle | null = null;
  const replayTrack: TransformNode[] = [];   // vis-board: nodes a mode asked ctx.trackReplay to record (registered when the director is built, after load())
  let replay: ReplayDirector | null = null;   // A9.12: a mode that asked for replays (def.replay)
  let replayHold = false;                     // a replay is on screen: the mode's update() waits
  // lane/variety-presentation: the intro close-up's blur and grade, a replay's grade, and the winner's celebration before the card
  let pres: PresentationHandle | null = null;
  let celebrationEnd: (() => void) | null = null;   // the deferred end() a celebration is holding back
  let celebrated = false;                            // one celebration a run: the deferred end() then goes straight through
  const replaySkip = new ReplaySkipGate('L');   // hoops-flow: a stick, trigger or tap skips too (def.replaySkipAny)
  const anySkip = (): boolean => phase === 'playing' && replayHold && !!def.replaySkipAny?.();
  // hoops-flow: a tap on the bare stage (no control under it, so no bus event) skips a replay too — for a mode that asks
  const onStageTap = (): void => { if (anySkip()) { replaySkip.skips++; replay?.skip(); } };
  opts.canvas.addEventListener?.('pointerdown', onStageTap);
  const setPhase = (p: ModePhase, detail?: number | string) => {
    phase = p;
    // M37: hero-off-screen watchdog runs only during live play.
    if (p === 'playing') frameGuard?.start(); else frameGuard?.stop();
    if (p === 'playing') occluderFade?.start(); else occluderFade?.stop();   // a replay, a pause or the card gets the scene back as built
    // M67: a shader compile is a defect only while gameplay is actually running.
    perf.setPlaying(p === 'playing');
    // M67: publish readiness for the smoke test. 'loaded' vs 'playing' matters —
    // a smoke test that greenlights on 'loaded' would pass a mode that never starts.
    if (gate && !gate.live) { /* lane/travel: the mark is the playing place's */ }
    else if (p === 'loading') setReady(def.modeId, 'loading');
    else if (p === 'ready') setReady(def.modeId, 'loaded');
    else if (p === 'playing') setReady(def.modeId, 'playing');
    else if (p === 'ended') setReady(def.modeId, 'ended');
    else if (p === 'error') setReady(def.modeId, 'failed', typeof detail === 'string' ? detail : undefined);
    store.setPhase(p);   // MOVEMENT PLAY P4: the body-play store and the shell's Body button read the phase here
    guard.setPhase(p);   // PERF-GUARD: a pause, an end card or an error refreshes at 2 fps instead of the cap
    perfStats?.setPhase(p);   // PERF-LAG: READY, START and live play, for the fps and ttfp reports
    readout?.setPhase(p);     // DEVICE-PERF: time to READY, and the readout's frame window restarts per phase
    opts.onPhase?.(p, detail);
  };

  const juice = new JuiceKit(scene, camera, opts.canvas.parentElement ?? document.body);

  // MECHANICS PASS (2026-09-15): CAUSE → EFFECT, measured. Under `?agent=1` only, every press the mode receives and
  // every answer a player can perceive (HUD news, a juice beat, an impact, a sound, the hero's clip changing) goes on
  // one timeline, published as `window.__FEL_QA__` for the mechanics probe. See QaTrace.ts. Off in play: `qa` is null.
  const qa = devOrAgentHooks() ? new QaTrace() : null;
  const qaRawHud: Record<string, unknown> = {};
  /** What each captioned HUD key last said, so one banner is announced once and not once a frame. */
  const saidHud: Record<string, string> = {};
  const qaTrigAt: Record<'L' | 'R', number> = { L: -1e9, R: -1e9 };
  let qaResult: { outcome: string; score: number; card?: boolean } | null = null;
  let qaRestore: (() => void) | null = null;
  if (qa) {
    const j = juice as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const m of ['hitStop', 'shake', 'slowMo', 'flash', 'scorePop', 'banner', 'callout', 'impact']) {
      const orig = j[m]?.bind(juice);
      // HOTFIX (2026-09-24): a flash or a shake that reduced motion suppressed is not something the player perceived —
      // the trace must not count it as the answer to a press
      const unseen = () => (m === 'flash' && !motionPolicy().flash) || (m === 'shake' && !motionPolicy().shake);
      if (orig) j[m] = (...a: unknown[]) => { if (!unseen()) qa.juice(m); return orig(...a); };
    }
    const sk = SoundKit as unknown as { play: (n: string, o?: unknown) => void };
    const origPlay = sk.play;
    sk.play = function (this: unknown, n: string, o?: unknown) { qa.sfx(n); return origPlay.call(SoundKit, n, o); };
    const qaHandle: Record<string, unknown> = {};
    qaRestore = () => {
      sk.play = origPlay;
      // The handle OUTLIVES the mount, minus its scene. A probe reads the session's numbers after the mode has ended (the
      // onboarding card, the carnival's event rotation, any end screen) and deleting the handle outright made those
      // sessions read as "no presses at all". What must not survive is the SCENE: those getters go null here, so nothing
      // retains a disposed mount.
      qaHandle.scene = () => null;
      qaHandle.hero = () => null;
    };
    (window as unknown as { __FEL_QA__?: unknown }).__FEL_QA__ = Object.assign(qaHandle, {
      modeId: def.modeId,
      now: () => performance.now(),
      summary: (windowMs?: number, from?: number) => qa.summary(windowMs, from),
      events: (n = 400) => qa.events.slice(-n),
      /** MOVEMENT PLAY P3: the body's raw events and how late each reached the page — never graded (summary). */
      bodyLog: (n = 400) => qa.bodyLog.slice(-n),
      hud: () => qa.snapshot(),
      /** Every HUD key's latest value, the continuous ones too (a meter, a phase) — what an INTENT driver plays from. */
      rawHud: () => ({ ...qaRawHud }),
      result: () => qaResult,
      /** RUN-CAPTURE: this session as a saveable artifact (modeId + timeline + result). */
      transcript: () => qa.transcript(def.modeId, qaResult),
      /** RUN-CAPTURE save loop: download the transcript as a JSON file, so a headed run's evidence lands in
       *  a file without console copy-paste. QA-only (the handle exists at all only under ?agent=1). */
      saveTranscript: (label?: string) => {
        const t = qa.transcript(def.modeId, qaResult);
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const name = `${def.modeId}${label ? `-${label.replace(/[^\w-]+/g, '-')}` : ''}-${stamp}.json`;
        const blob = new Blob([JSON.stringify(t, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        console.info(`[FEL-QA] transcript saved: ${name} (${t.events.length} events)`);
        return name;
      },
      reset: () => qa.reset(),
      /** The live scene for an INTENT driver (the ball in flight, a pitch on its way): QA sessions only (`?agent=1`). */
      scene: () => (scene.isDisposed ? null : scene),
      hero: () => heroRef.current,
    });
  }

  // M35/M37 shared-core services: floor clamp, screen shake, input buffer.
  const groundLock = new GroundLock(scene);
  const shaker = new Shaker(scene, camera);
  const buffer = new InputBuffer();
  // THE FRAME ANSWERS AN IMPACT TOO.
  //
  // `LightRig` mounts a real post pipeline for every mode and then nothing ever touches it again — audited
  // 2026-09-14: `rig.pipeline` had no reader outside LightRig and `flashBeat()` had exactly one caller in
  // the whole game. Meanwhile twenty-one modes already report their heaviest moments through
  // `ctx.feel.impact`. Putting the response HERE means all twenty-one gain it without a line of per-mode
  // code — the same argument gameFeel made when it added audio to `impact()`.
  //
  // The resting grade is captured once, from whatever mood the venue chose, so a night court and a bright
  // gym each pulse around their OWN look instead of being graded to shared constants.
  // A9.3 (visual-foundation): the rig OWNS the resting grade and this is a live reference to it — re-taken once load() is
  // done (lights.adoptRest below), so a venue no longer overwrites it and a load-time grade (WeatherFx) is kept.
  const restGrade: Grade = lights.rest;
  let gradeState: FrameGradeState = FRAME_GRADE_IDLE;   // the impact pulse + whether a non-rest grade is on screen (ImpactFrame.stepFrameGrade)
  lights.composeFlashInHarness();   // w3-atmos: the rig keeps the flash beat's level; this loop paints it with the impact and speed
  // SPEED-VIGNETTE: the level the mode reports this frame (0 = off). The harness, not the mode, owns the
  // pipeline, so the mode reports and the render loop composes — an impact mid-race still wins the frame.
  let speedVignetteRaw = 0;
  const feel: ModeFeel = {
    shaker, buffer,
    // HOTFIX (2026-09-24): under reduced motion the frame does not pulse (a whole-frame exposure dip is a flash too); the
    // hit-stop, the sound and the pad buzz inside feelImpact are unchanged, and the Shaker holds still on its own.
    impact: (s: number) => { qa?.impact(); feelImpact(shaker, s); if (motionPolicy().flash) gradeState = { ...gradeState, frame: kickImpactFrame(gradeState.frame, s) }; },
    // The vignette is a motion cousin: under reduced motion its close is capped, not removed (a driver still
    // reads "I am at the edge"), and never above the cap even at full speed.
    speedVignette01: (f: number) => {
      speedVignetteRaw = Number.isFinite(f) ? Math.max(0, Math.min(1, f)) : 0;
    },
  };
  // MOMENTUM IS HEARD, NOT DISPLAYED. `momentum:` in setHud only draws in hosts that happen to render it,
  // and there are twenty-one separate host components. The crowd bed and the tier sting need no host at
  // all, so they work in every mode -- including the nineteen whose HUD never had a meter.
  const momentum = new MomentumBus();
  momentum.onTierChange((next, prev) => {
    const sting = tierSting(next, prev);
    if (!sting) return;                                    // falls are silent: decay makes them routine
    SoundKit.play(sting.sfx, { volume: sting.volume });
    if (sting.flash) lights.flashBeat();
    const punch = tierImpact(next, prev);
    if (punch > 0) feel.impact(punch);
  });

  const heroRef: MutableRef<TransformNode> = { current: null };
  let ring: PlayerRingHandle | null = null;   // PLAYER RING (harness-mounted; a mode's own ring keeps this null)
  const objectiveRef: MutableRef<Vector3> = { current: null };

  const agentHooks: ModeContext['agent'] = {};   // M69: filled by a mode's load() if it opts in
  const ctx: ModeContext = {
    location: opts.location,
    prqBand: opts.prqBand ?? null,
    scene, camera, camDirector, input, lights, juice,
    feel, momentum, heroRef, objectiveRef, groundLock, agent: agentHooks,
    phase: () => phase,
    trackReplay: (node) => { if (!replayTrack.includes(node)) replayTrack.push(node); },
    highlight: async (o) => {
      if (!replay || replay.playing || phase !== 'playing') return;
      replayHold = true;
      try { await replay.play({ ...o, paused: () => phase === 'paused' }); } finally { replayHold = false; }
    },
    end(outcome, score, stats, detail) {
      if (phase === 'ended' || celebrationEnd) return;
      // lane/variety-presentation (pres.celebrateCam): a WIN in the 1v1 / 3v3 holds the card CELEBRATE_SEC for a close-up of the winner.
      // The game is over already — the mode is held (as for a replay) and the result is the one passed here, unchanged.
      if (pres && !celebrated && heroRef.current && phase === 'playing' && wantsCelebration({ modeId: def.modeId, outcome, tier, travel: motionPolicy().travel, agentRun: !!agentBridge(), level: readCelebrateCam() })) {
        let done = false; celebrated = true;
        celebrationEnd = () => { if (done) return; done = true; celebrationEnd = null; replayHold = false; ctx.end(outcome, score, stats, detail); };
        replayHold = true;
        void pres.celebrate(heroRef.current).then(() => celebrationEnd?.());
        return;
      }
      if (qa) qaResult = { outcome, score };
      setPhase('ended');
      const result: SessionResult = buildResult(def.modeId, outcome, score, stats, startedAt, detail);
      // a run that REACHED ITS END is a completion; the time is whatever it actually took. Both go to the
      // same record the session went to, and nowhere else.
      if (opts.editorPlay !== true) {   // finish-p9: an editor preview records nothing
        emitCreator({ kind: 'completion', discipline: def.modeId });
        emitCreator({ kind: 'time', discipline: def.modeId, seconds: Math.round((performance.now() - startedAt) / 1000) });
      }
      opts.resultSink(result);
    },
    continuous: opts.continuous === true,
    card(outcome, score, stats, detail) {
      if (phase === 'ended') return;
      if (qa) qaResult = { outcome, score, card: true };
      const result: SessionResult = buildResult(def.modeId, outcome, score, stats, startedAt, detail);
      void opts.cardSink?.(result);
    },
    setHud(update) {
      if (qa) { qa.hud(update); Object.assign(qaRawHud, update); }
      // THE HUD'S NEWS IS ANNOUNCED. 31 modes push their headline through setHud({ banner }) and none call
      // juice.banner(), so this — not the juice channel — is where a caption has to come from. See hudCaptions.
      for (const c of captionsFromHud(update, saidHud)) captions.cue(c.text, 'feedback');
      rememberHud(update, saidHud);
      // CONTROLS SCREEN (console-view lane, 2026-10-06; owner: "take off that wall of text when the game starts"): a
      // static button map a mode writes as its `hint` reaches the host blank — it is on the READY card and the pause
      // instead (ControlsPanel). Live prompts ("NOW!", "DEFEND — …") are not on the list and pass untouched.
      opts.onHud?.(stripStaticControls(update));
    },
    stamina(v01) { ring?.set(v01); },
    body() { const p = input.body(); return p ? viewOf(p) : null; },
    seatCount: () => seatCountOf(opts),
    couch,
  };
  // COUCH (FN-0): no seat has a body, so a mode that asks for one is told there is no body source
  if (couch) ctx.body = () => null;

  // M37: hero-framing watchdog — recenters the camera if the hero leaves frame.
  frameGuard = new FrameGuard(scene, camera, () => heroRef.current, camDirector, () => objectiveRef.current);
  occluderFade = new OccluderFade(scene, () => heroRef.current, def.modeId);
  camDirector.leadEase = !OCCLUDER_FADE_OFF.has(def.modeId);   // GAMEPLAY-CLEAN P2 #10: the eased look-ahead — not under the hoops lanes' modes (routed)
  if (def.modeId === 'onevone' || def.modeId === 'threevthree') camDirector.leadEaseHoopsKnob = true;   // lane/move-feel: theirs behind a knob (0 = as shipped)
  // `instrument` (2026-09-12): SceneInstrumentation is a bare module specifier, so a probe running
  // IN the page cannot import it — which is why per-mode performance had never been measured and the
  // locomotion Phase 3 gate ("animation pass <= 4 ms") had to be reported unjudgeable. Handing the
  // constructor out here costs nothing: the whole devHandle is development-only, and instrumentation
  // is not constructed unless a probe asks for it.
  // SHARED-ANIM-BUS (2026-09-14): the body readout — clip scope, registered / refused clips, the hero's playing clips and
  // hands in the chest frame with the LocoBus arms verdict. Published in PRODUCTION too: the eye grades skate H1 and the
  // derby / football arms on `next start`, where there is no scene handle to read bones through. Holds the scene weakly.
  const animProbe = makeAnimProbe(scene, () => heroRef.current);
  const devHandle = {
    scene, modeId: def.modeId, hero: () => heroRef.current,   // hero for the framing probe (phase 6)   // dev probes (ship pass 4)
    instrument: () => new SceneInstrumentation(scene),
    // INPUT (2026-09-13): the bus itself, so a probe can subscribe and read the CANONICAL events a pad
    // produces. That is what makes the controller-profile claim checkable on a running game rather than only
    // against fixtures — a Switch Pro's bottom face button has to arrive in a real mode as A.
    input,
    // MOMENTUM (2026-09-14): the shared meter, so a probe can watch a run heat up. The response is a crowd
    // bed and a sting -- neither of which a probe can hear -- so without this the only way to check that a
    // mode reports at all is to read its source and hope.
    momentum: () => ({ score01: momentum.score01, tier: momentum.tier }),
    anim: animProbe,
    // THE MIC (2026-09-24): the audio graph, so a probe can record what the game actually sounds like (the MC on the PA, the
    // crowd ducking under him) instead of trusting that a cue that was logged was also heard
    audio: () => SoundKit.graph(),
    // gameplay-clean: how many meshes the occluder fade holds see-through right now (the audit rig reads it)
    occluders: () => occluderFade?.count ?? 0,
    // hoops-p08 (2026-11-12): push a HUD update the way the mode would (the HUD-overlap probe stacks every bottom layer at
    // once — caption, hint, pass chip, meter, banner — to measure the worst case, not only what a short run happened to show)
    hud: (u: Record<string, HudValue>) => ctx.setHud(u),
  };
  // CONTROLLER-STICK-LIVE (2026-09-14): a QA eye on the production server (`next start`, /try) waited 120 s for
  // `__FEL_DEV__.input`, which only a dev build published — so it read an empty roster and zero slot events under
  // four live chips, and its reload timed out. Production now publishes the INPUT seam alone: no scene, no hero,
  // nothing that retains a disposed mount. The full handle stays development-only.
  const probeHandle = devOrAgentHooks() ? devHandle : undefined;
  const devWindow = window as unknown as { __FEL_DEV__?: unknown };
  whenLive(() => {
    if (probeHandle) devWindow.__FEL_DEV__ = probeHandle;
    else delete devWindow.__FEL_DEV__;
  });
  // finish-p9: a Studio round's diagnostics (fps, load, frame) are the editor's, not the game's: tagged apart (unset = as before)
  setDiagMode(opts.editorPlay === true ? `studio:${def.modeId}` : def.modeId);
  // a lost WebGL context is the one failure the player cannot recover from by playing on
  engine.onContextLostObservable.add(() => {
    reportDiag('context', 'WebGL context lost');
    // Measured (fault capture, 2026-09-03): the canvas went black and the HUD
    // kept streaming with no word to the player. Name it; the host's error UI
    // offers the reload, not a same-canvas retry.
    setPhase('error', WEBGL_CONTEXT_RESET_MESSAGE);
  });
  engine.onContextRestoredObservable.add(() => reportDiag('context', 'WebGL context restored'));

  // ── Load with watchdog + error phase (the anti-infinite-spinner guarantee) ──
  // load() either resolves (READY), throws (error screen), or the watchdog
  // fires (error screen). A player can never see an eternal spinner again.
  // FIRST-DUNK-BUDGET (2026-10-17): the watchdog fires after 20 s with NOTHING arriving — no bytes, no finished file, no
  // loader step (loadProgress.ts) — not 20 s after load() began, so a slow download that is still moving is never failed.
  let renderWatchdog: RenderWatchdog | null = null;
  let fieldSet: ReturnType<typeof mountFieldPhoneSet> = null, fieldFx: ReturnType<typeof mountFieldPhoneFx> = null;
  const attemptLoad = async (): Promise<boolean> => {
    setPhase('loading');
    renderWatchdog?.disarm();
    installLoadProgress();
    let timedOut = false;
    const stall = new LoadStallClock(LOAD_WATCHDOG_MS);
    let watchdog = setTimeout(function look() {
      if (!stall.stalled()) { watchdog = setTimeout(look, LOAD_STALL_LOOK_MS); return; }
      timedOut = true;
      // ship-ready (2026-10-17): counted, like a load that throws (below). On the phone rig, def.load() alone ran 24–35 s in
      // dunk, threepoint and karate; without this line production cannot say how many real phones end on this screen.
      reportDiag('load', `${def.modeId} load timed out after ${LOAD_WATCHDOG_MS} ms`);
      setPhase('error', 'Load timed out — check your connection and retry.');
    }, LOAD_STALL_LOOK_MS);
    const lm = beginLoadMarks(def.modeId); lm.mark('load.begin');   // lane/improve-hoops phase 3: the marks only
    try {
      replayTrack.length = 0;
      fieldSet?.dispose(); fieldSet = null; fieldFx?.dispose(); fieldFx = null;
      if (gate && !gate.live) setMaskOnePerFrame(scene, true);   // lane/travel: the clothes are fitted a step a frame
      await def.load(ctx);
      fieldFx = mountFieldPhoneFx(scene, def.modeId);
      fieldSet = mountFieldPhoneSet(scene, def.modeId);   // lane/field-perf: phone tier, the modes of FIELD_SETS only (null elsewhere)
      if (fieldSet) (scene.metadata ??= {}).felFieldSet = fieldSet;   // the A/B probe's seam (scripts/probes/field-perf); on metadata, never a new property of the Scene itself
      lm.mark('load.end');
      clearTimeout(watchdog);
      if (timedOut) return false;                  // late resolve after watchdog: stay on error
      liftBlackMaterials(scene);                   // rescue anything venue-load added
      lights.adoptRest();                          // A9.3: the grade load() settled on is the rest every pulse returns to
      lights.captureVenue(heroRef.current?.getAbsolutePosition() ?? null);   // A9.7: high tier — the glossy surfaces reflect the real venue
      try { opts.applySkin?.(scene); } catch (e) { console.error('[FEL-ART] applySkin failed', e); }
      // M37: loud spawn assertion — empty world or missing hero never reaches play.
      assertSpawned(scene, { hero: heroRef.current, minWorldMeshes: 8, modeId: def.modeId });
      // Opt-in IBL contact shadows. Must come AFTER load(): voxelization
      // snapshots the geometry present when it runs, so mounting any earlier
      // would build the grid from an empty scene and do nothing.
      iblShadows = mountIblShadows(scene, camera);
      // A9.12: the replay recorder on the bodies load() spawned, and the replays' depth of field mounted now (no mid-game compile)
      replay?.dispose(); const cast = def.replay ? def.replayCast?.(ctx) : undefined;   // vis-court: a mode may name its own cast and its loose ball
      // vis-race: a race names its vehicles (replayBodies); otherwise vis-court's cast; otherwise the hero and nearest characters.
      const raceBodies = def.replay ? def.replayBodies?.(ctx).filter((n) => !n.isDisposed()) : undefined;
      // vis-board: replayDof === false runs the replay without depth of field (a white or surface-led look it would flatten).
      const replayDof = def.replay ? (def.replayDof === false ? null : mountReplayDof(scene, lights.pipeline, tier)) : null;   // (shared with the presentation shots below)
      replay = def.replay ? new ReplayDirector(scene, camera, raceBodies?.length ? raceBodies : cast?.bodies?.length ? cast.bodies : characterRoots(scene, heroRef.current), cast?.loose ?? [], replayDof) : null;
      // lane/variety-presentation: the presentation shots (1v1 / 3v3) and the game's sweat, on the bodies load() spawned
      pres?.dispose(); pres = mountPresentation(scene, { modeId: def.modeId, tier, camera, pipeline: lights.pipeline, dof: replayDof });
      camDirector.introFace = pres ? () => { const h = heroRef.current; if (!h) return null; let r: TransformNode = h; while (r.parent) r = r.parent as TransformNode; const f = frontOf(r, { x: 0, y: 0, z: 0 }); return Math.hypot(f.x, f.z) > 1e-4 ? f : null; } : null;
      if (process.env.NODE_ENV === 'development' && pres) (scene.metadata ??= {}).felPres = { pres, win: () => ctx.end('WIN', 0, {}), sweat: () => gameSweat?.level ?? null };   // the rig's seam (dev only)
      gameSweat?.dispose(); gameSweat = mountGameSweat(scene, { modeId: def.modeId, tier, bodies: () => characterRoots(scene, heroRef.current, 8), hero: () => heroRef.current, heroSkinOwned: !!sweat, live: () => phase === 'playing' && !replayHold && !camDirector.inIntro });
      for (const n of replayTrack) replay?.track(n);
      if (process.env.NODE_ENV === 'development' && replay) (scene.metadata ??= {}).felReplay = { director: replay, hold: () => replayHold };   // hoops-flow: the rig reads the replay (dev only)
      // SHADER PRE-WARM (lane/owner-1016, 2026-10-16; owner: "pre-warm shaders on phones at load"). Behind the boot splash — the
      // phase is still 'loading' — and AFTER the 20 s watchdog above is cleared, so it cannot trip it; it has its own cap
      // (shaderPrewarm.ts) and READY comes either way. Phone tier only; dev keeps warmAll after READY (below).
      lm.mark('postload');
      const behind = !!gate && !gate.live;   // lane/travel: being built behind the place on screen
      if (behind) await prewarmInSlices(scene, () => new Promise<void>((go) => requestAnimationFrame(() => go())));
      if (prewarmWanted(tier) || behind) {
        console.info('[FEL-PERF] shader pre-warm start');
        const warm = await prewarmScene(scene, { renderFrame: () => { engine.beginFrame(); scene.render(); engine.endFrame(); }, effectsReady: () => engine.areAllEffectsReady() });
        // ship-ready (2026-10-17): capHit, not timedOut — a scene that turned ready but lost its warm frames to the cap was not reported
        if (warm.capHit) reportDiag('load', `shader pre-warm hit its cap after ${Math.round(warm.ms)} ms (${warm.polls} polls, ${warm.frames} frames, scene ${warm.ready ? 'ready' : 'not ready'})`);
        else console.info(`[FEL-PERF] shader pre-warm ${warm.ready ? 'ready' : 'skipped'} in ${Math.round(warm.ms)} ms, ${Math.round(warm.readyMs)} of them to first ready (${warm.polls} polls, ${warm.frames} frames)`);
        lm.mark('prewarm');
      }
      setPhase('ready');
      lm.mark('ready');
      // HOOPS-SOUND (phase 11a, 2026-11-12): a mode with recorded sound (the court modes) fetches it now, after READY, so it never
      // slows the load; every cue plays its synth until its files are in (audio/samples.ts sampleBankFor). Sound never fails a load.
      whenLive(() => { try { void SoundKit.useSampleBank(sampleBankFor(def.modeId)); } catch { /* the synths play */ } });
      // M67: pre-warm every material now, on the loading→ready boundary, so a
      // first-visibility shader compile never hitches mid-play. Dev-only work.
      if (DEV) void perf.warmAll();
      // Runtime black-screen guard: after READY, watch the framebuffer; rescue
      // lighting if it goes black, and surface the error phase if unrecoverable.
      renderWatchdog?.disarm();
      renderWatchdog = new RenderWatchdog(scene, engine, camera, () => phase === 'playing', (m) => { reportDiag('load', `render watchdog: ${m}`); setPhase('error', m); });
      if (!gate || gate.live) renderWatchdog.arm(); else gate.whenLive(() => renderWatchdog?.arm());
      return true;
    } catch (e) {
      clearTimeout(watchdog);
      reportDiag('load', `${def.modeId} load failed: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
      console.error(`[FEL-MODE] ${def.modeId} load failed:`, e);
      setPhase('error', e instanceof Error ? e.message : 'Failed to load the arena.');
      return false;
    }
  };
  await attemptLoad();

  // M69: hand the bridge this mode's live seams (read-only forwarders). No-op
  // when the bridge is disabled. Intent-level play (control) is per-mode and
  // wired separately; observation + programmatic start work for every mode.
  agentBridge()?.attach({
    scene,
    modeId: def.modeId,
    getHero: () => {
      const h = heroRef.current;
      return h ? { x: h.position.x, y: h.position.y, z: h.position.z } : null;
    },
    getMetrics: () => {
      const s = perf.current();
      return { fps: s?.fps ?? 0, worstFrameMs: s?.worstMs ?? 0, drawCalls: s?.drawCalls ?? 0 };
    },
    control: agentHooks.control,     // M69: present only if a mode opted in during load()
    getScore: agentHooks.getScore,
    start: () => { if (phase === 'ready') wake(); },
  });

  input.start();
  const wakeLatch = new WakeLatch();
  const qaTrig = { L: 0, R: 0 };
  // M43: browsers block audio until a user gesture — unlock on the very first input of the session (safe to call
  // repeatedly; no-ops after unlock), and start the mood's ambient bed once.
  // MOVEMENT PLAY P3 (2026-09-24): its own function, because the body's hands-up START is a first input too. It presses
  // nothing, so no event would ever reach the handler below to start the bed: the Body toggle's click unlocks the
  // audio (the user gesture), and the body's wake calls this.
  function firstInput(): void {
    SoundKit.unlock();
    if (!ambientStarted) {
      ambientStarted = true;
      // mood -> ambient bed: dojo hush, alpine wind-quiet, everything else a stadium crowd.
      const bed = declaredMood === 'dojoWarm' ? 'dojo' : declaredMood === 'alpine' || declaredMood === 'overcast' ? 'none' : 'stadium';   // the mode's own bed: the light pass leaves the sound alone
      SoundKit.startVenueAmbient(bed);   // AMBIENT FIX (2026-10-06): only over a mode that chose no bed in load()
      enterBed();   // PIPELINES (2026-10-06): the creator soundtrack plays 14 dB under the game (a room with its own music claims focus)
    }
  }
  /** MOVEMENT PLAY P3: whatever the body holds on this mode, let go — sent while the phase is still 'playing', so the
   *  mode sees its axes at 0 and every body press released before it pauses. */
  function releaseBody(): void { for (const e of floor.release()) input.emitBody(e); }
  /** MOVEMENT PLAY P3: the session's verdict on a body frame or a render tick (BodySession): releases FIRST, then START,
   *  resume or the body-lost / stalled pause. */
  function applyBody(s: SessionStep): void {
    if (s.release) releaseBody();
    for (const it of s.intents) {
      if (it === 'wake' && phase === 'ready') { firstInput(); wake('body'); }
      if (it === 'resume' && phase === 'paused') resume(null);
      if ((it === 'pause-lost' || it === 'pause-stall') && phase === 'playing') {
        releaseBody(); setPhase('paused'); store.setPause(it === 'pause-lost' ? 'body-lost' : 'stall');
      }
    }
  }
  unsub = input.on((e) => {
    firstInput();
    // Error phase: any press retries the load (the UI shows a RETRY button too). A real press: the body never retries (P3 Z4)
    if (phase === 'error' && e.t === 'button' && e.pressed && e.src !== 'body') { void attemptLoad(); return; }
    // READY gate (SHARED-START-UNSTICK): the first press, stick push, d-pad press or trigger pull starts play NOW.
    // A waking button is not a gameplay press (dropped, and so is its release — see StartWake); a waking stick or
    // trigger is state, so it falls through and the hero is already moving on the first playing frame.
    // (A body event is never a wake input: the body starts the game only by its hands-up hold, applyBody above.)
    if (phase === 'ready' && isWakeInput(e)) {
      wake();
      if (!wakeLatch.wake(e, performance.now())) return;
    }
    if (celebrationEnd && (e.t === 'button' || e.t === 'dpad') && e.pressed) { pres?.finish(); return; }   // lane/variety-presentation: any press skips the celebration to the card
    if (phase === 'playing' && e.t === 'button' && e.btn === 'START' && e.pressed) { releaseBody(); setPhase('paused'); store.setPause('input'); return; }
    // any real press or tap resumes (owner call 2); a body press never does — a paused body's way back is the hands-up hold
    if (phase === 'paused' && e.t === 'button' && e.pressed && e.src !== 'body') { resume(e); return; }
    // MOVEMENT PLAY P3 step 4b: everything else is still dropped while paused — but the release of a key the mode saw go
    // down is written down, and the mode gets it on the resume (a re-press during the pause clears it again); a press
    // the mode never saw (a d-pad) is written down too, so the resume can latch its release
    if (phase === 'paused') { pauseLedger.drop(e); return; }
    if (phase === 'playing' && e.t === 'button' && e.btn === 'SELECT' && e.pressed) { camDirector.toggle(); return; }
    // A9.12: a press during a replay skips it and is the replay's, not the mode's — latched like a waking press, so its
    // release never reaches the mode unpaired; releases and sticks still reach the mode (a key let go during a replay is let go)
    // WAVE 3 (lane/w3-present): a D-PAD press skips it too. The sprint is played on the d-pad alone and a masher presses nothing else, so a
    // replay (a mid-race overtake) that only a button could skip would have been unskippable for the one player who most needs it to be
    // skippable. The latch keys a d-pad press as `d:<dir>` already, so its release is swallowed unpaired like a button's.
    if (phase === 'playing' && replayHold && (e.t === 'button' || e.t === 'dpad') && e.pressed) { replay?.skip(); wakeLatch.wake(e, performance.now(), true); return; }
    // hoops-flow (owner 2026-11-12): for a mode that asks, a trigger pulled or a stick pushed out from rest skips it as well — and is the
    // replay's (a flick is not also a crossover on the fresh possession; a trigger's release is not a launch) until it is let go; the
    // walking stick (L) is passed on as well, so a held stick moves the body when the ball comes back. Sticks and triggers are read on
    // every playing frame (a crossing needs the value before it), so this runs outside replays too.
    if (phase === 'playing' && def.replaySkipAny && (e.t === 'stick' || e.t === 'trigger')) {
      const v = replaySkip.see(e, anySkip());
      if (v === 'skip' || v === 'skipPass') replay?.skip();
      if (v === 'skip' || v === 'drop') return;
    }
    if (phase === 'playing') {
      const now = performance.now();
      if (!wakeLatch.pass(e, now)) return;
      // MOVEMENT PLAY P3 (2026-09-24): "input the game received" (owner call 4), from every source — a press, a d-pad
      // press, a stick or trigger crossing (EvidenceCounter). It is the run's play record, and the latest one says who
      // is driving: only a body that is playing may pause the game by walking off (Z5).
      const c = evidence.count(e, now);
      if (c) { store.count(c); session.noteInput(c, now); }
      if (c && camDirector.inIntro) camDirector.skipIntro();   // A9.12: the player's first input hands the frame to the play camera
      if (c) endSlowBeat();   // lane/cam-impact: a big play's slow beat (core/bigPlay) ends on the player's next input — it never eats a press
      if (e.t === 'button' && e.pressed) buffer.press(e.btn);   // M37 input-buffer
      if (qa) {
        if (e.t === 'button' && e.pressed) qa.press(e.btn);
        else if (e.t === 'dpad' && e.pressed) qa.press(`DPAD_${e.dir.toUpperCase()}`);
        else if (e.t === 'trigger') {
          // a crossing is a PRESS only once per pull: a trigger that flickers (two emitters, a noisy pad) must not read as
          // a burst of presses — it has to come back under half for a beat before the next one counts
          const was = qaTrig[e.side]; qaTrig[e.side] = e.value;
          const t = performance.now();
          if (was < 0.5 && e.value >= 0.5 && t - qaTrigAt[e.side] > 120) { qaTrigAt[e.side] = t; qa.press(`${e.side}T`); }
        }
      }
      pauseLedger.saw(e);   // MOVEMENT PLAY P3 step 4b: the mode's view of what is down, for the pause's ledger
      def.onInput(ctx, e);
    }
  });
  // MOVEMENT PLAY P3 (2026-09-24): one camera frame of body (lib/input/poseSource → publishBodyToLive). The session
  // judges it in every phase (START in READY, resume in PAUSED, the lost pause while playing); only while playing does
  // the floor turn it into this mode's FelInput — through the arbiter and back into the handler above, where the wake
  // latch, the input buffer, QA and the evidence see it like any other input — and a mode that claims a move gets the
  // event itself. The raw events go to QA's bodyLog, never its graded timeline (Z9).
  // COUCH (FN-0): in a couch room the harness takes no camera frame — the session, the floor and def.onBody never see one
  const unBody = couch ? NO_BODY_LISTENER : input.onBody((p) => {
    const now = performance.now();
    const s = session.step(phase, p, now);
    applyBody(s);
    if (p.final) releaseBody();
    if (phase === 'playing') {
      for (const e of floor.step(p, now, s.latched)) input.emitBody(e);
      if (seam.drives && !s.latched) formReadStore.tap(def.modeId, sessionStore.record()?.runId ?? 0, p.read, p.events);   // HOOPS BODY (2026-10-07): the FORM block's reads (lib/move/formRead)
      for (const ev of p.events) {
        qa?.body(ev.kind, now - ev.t);
        // MOVEMENT PLAY P7 (2026-09-25): a claimed kind reaches the mode only past the START latch (the floor presses nothing
        // there either: the START pose is not a strike), and it is play the game RECEIVED only if the mode took it — a mode
        // returns false for an event it does not act on (a menu, a round break), which is then no evidence and no press
        if (def.onBody && claimed.has(ev.kind) && !s.latched) {
          if (def.onBody(ctx, ev, viewOf(p)) !== false) { qa?.press(`body:${ev.kind}`); store.count('body'); session.noteInput('body', now); }
        }
      }
    }
    store.setStance(seam.profile, p.channels.ride);   // MOVEMENT PLAY P8: a board game's stance, for its READY line
    store.setBody(s.presence, s.handsUp01);
  });

  // SHARED-START-UNSTICK (2026-09-14): READY → 'playing' in the same event. This was a 3-2-1 on an 800 ms interval —
  // 2.4 s from the press to the first update(), the hero standing still throughout, and a stick or d-pad never
  // started it at all. The 'countdown' phase stays in ModePhase (hosts still type against it) but nothing enters it.
  function wake(by: 'body' | 'external' = 'external'): void {
    if (phase !== 'ready') return;
    startedAt = performance.now();
    celebrated = false;   // lane/variety-presentation: a new run may celebrate its own win
    setPhase('playing');
    try { def.onPlay?.(ctx); } catch (err) { console.error(`[FEL-MODE] ${def.modeId} onPlay threw:`, err); }   // NB-1: the start screen's picks
    lights.shadowCache?.settle('start');   // hoops-followups: a shadow warm-up still running ends at the press (perf.shadowBakeAtStart, ShadowCache.ts)
    if (def.intro) camDirector.establish(def.intro);   // A9.12: the broadcast intro over the first seconds of play (skippable)
    // CREATOR CARD (2026-09-13): one canonical record, one writer. Every mode's session is recorded HERE
    // rather than in each mode, which is the mission's rule ("No mode may persist its own parallel
    // profile") enforced by there being exactly one call site. A discipline id is the mode id — nothing
    // finer, because a richer stream would be more useful to us and worse for the person it is about.
    if (opts.editorPlay !== true) emitCreator({ kind: 'session', discipline: def.modeId });   // finish-p9: an editor preview records nothing
    // MOVEMENT PLAY P3 (2026-09-24): a new run, a new play record — and the body begins it clean whoever woke it (a tap,
    // a key, a pad, the agent bridge or the body's own START): the floor re-sends what the body is doing on the first
    // playing frame, and the session knows who is driving. Here and in resume(), not at the call sites, so no way into
    // 'playing' can skip it and leave a stale START hold or lost deadline behind (the step-2 review; the seam scan).
    store.beginRun(def.modeId);
    evidence.reset();
    floor.begin(); session.begin(performance.now(), by);
    pauseLedger.reset();   // step 4b: nothing the mode held in a run before (a retried load) is owed to this one
  }
  /** PAUSED → 'playing': a real press or tap (e), or the body's hands-up hold (null). */
  function resume(e: FelInput | null): void {
    if (phase !== 'paused') return;
    setPhase('playing');
    store.setPause(null);
    floor.begin(); session.begin(performance.now(), e ? 'external' : 'body');
    // MOVEMENT PLAY P3 step 4b (2026-09-24): resume and wake hygiene — the resume is a wake in the middle of a run, and it
    // now gets the wake's care (map:session §1; pad players had this latent bug before there was a body):
    //   • the press that resumed is not a gameplay press: latched like the waking one, so its release never reaches the
    //     mode unpaired (a hold-to-shoot fired on it) — keeping what the latch already held (StartWake);
    //   • a key pressed during the pause (a d-pad does not resume) and still down is latched the same way: the mode never
    //     saw it go down, so its release is not the mode's (the review);
    //   • the sticks and triggers are re-sent as they are NOW: a thumb or a Space let go during the pause reached nobody,
    //     so the mode kept steering, or charging, on the value it had when the game paused. Only a value the pause
    //     CHANGED (the review): the ledger knows what the mode was last handed, and a keyboard player who touched nothing
    //     gets nothing — an unasked trigger 0 read as Shift and F let go in the hoops slot (Z1);
    //   • the releases the pause ate go to the mode, in order (PauseLedger) — straight to onInput, past the latch that
    //     now holds the resuming press (a resume on the same key as a release owed gets that release). Each on its own,
    //     and only while the run is still playing (the review): a re-sent value can end it (a charge let go launches),
    //     and a mode that throws on one release must not take the rest, or the frame the resume runs in, with it.
    // After floor/session.begin: the re-sent values reach 'playing' as input the game received, like any other.
    if (e?.t === 'button') wakeLatch.wake(e, performance.now(), true);
    wakeLatch.hold(pauseLedger.heldUnseen());
    input.resync((r) => pauseLedger.changed(r));
    pauseLedger.replay((r) => {
      if (phase !== 'playing') return;
      try { def.onInput(ctx, r); } catch (err) { console.error(`[FEL-MODE] ${def.modeId} onInput threw on a release the pause owed:`, err); }
    });
  }

  const qaSteps = qaSpeedParam();
  // the hero's DOMINANT clip, sampled every 100 ms: a new top clip is a body answering a press
  let qaAnimAt = 0, qaTop = '', qaRoot: TransformNode | null = null, qaTargets: Set<unknown> | null = null;
  function qaSampleAnim(): void {
    const now = performance.now(); if (now - qaAnimAt < 100) return; qaAnimAt = now;
    const root = heroRef.current; if (!root || !qa) return;
    if (root !== qaRoot) {
      qaRoot = root;
      const under = new Set<unknown>(root.getDescendants(false));
      const sk = scene.skeletons.find((k) => k.bones.some((b) => under.has(b.getTransformNode())));
      qaTargets = sk ? new Set<unknown>(sk.bones.map((b) => b.getTransformNode()).filter(Boolean)) : null;
    }
    if (!qaTargets) return;
    let best = '', bw = 0.3;
    for (const g of scene.animationGroups) {
      if (!g.isPlaying) continue;
      const w = g.weight === undefined || g.weight < 0 ? 1 : g.weight;
      if (w > bw && g.targetedAnimations.some((t) => qaTargets!.has(t.target))) { bw = w; best = g.name; }
    }
    if (best && best !== qaTop) { qaTop = best; qa.anim(best); }
  }
  // PLAYER RING (owner, 2026-09-17: "a player indicator with their icon in all modes like we did for 1v1"). The seven
  // modes that mount their own ring (mountPlayerRing without `harness`) keep it; everywhere else the harness rides the
  // hero reference every mode already sets for the frame guard. A reference that is not a body — a ball in flight, a
  // scene anchor in a quiz — keeps the ring where it was, so the indicator never points at the wrong thing.
  const RING_SKIP = new Set(['brainbrawl', 'who_scene_it']);
  let ringRoot: TransformNode | null = null;
  const bodyLike = (n: TransformNode | null): n is TransformNode => !!n && !n.isDisposed() && n.getChildMeshes(false).some((m) => m.getTotalVertices() > 0);
  const ringFollow = () => {
    if (RING_SKIP.has(def.modeId) || modeOwnsPlayerRing(scene)) return;
    const root = heroRef.current;
    if (root === ringRoot || !bodyLike(root)) return;
    ring?.dispose(); ringRoot = root;
    const card = cachedIdentity()?.card;
    // (a trail / effect plane wider than 4 m is not the footprint and is skipped)
    // (the footprint is the UNSKINNED part: a chassis, a deck — never the person, nor the driver sitting in the kart)
    // the ring fits the hero's FOOTPRINT: a body takes the default 0.62 m, a kart (1.3 x 2 m, root at axle height) a
    // 1.1 m ring at its wheels — measured in root space so the ring rides whatever the root does
    root.computeWorldMatrix(true);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity;
    const inv = root.getWorldMatrix().clone().invert();
    for (const m of root.getChildMeshes(false)) { if (m.getTotalVertices() === 0 || !m.isVisible || !m.isEnabled() || m.skeleton) continue; const bi = m.getBoundingInfo(); if (bi.boundingSphere.radiusWorld > 4) continue; const bb = bi.boundingBox; for (const v of bb.vectorsWorld) { const p = Vector3.TransformCoordinates(v, inv); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); minY = Math.min(minY, p.y); } }
    const span = Math.max(maxX - minX, maxZ - minZ);
    const radius = isFinite(span) && span > 1.3 ? Math.min(1.3, span * 0.5) : 0.62;   // a person (or a rider on a deck) keeps the default; a vehicle gets its own
    // the ring sits on the SURFACE under the root, not at the root: a kart's root is its axle (0.44 m up), and its
    // lowest child box (measured −0.8) is not its wheels either. A ray down from the root finds the ground it rides;
    // a root already on its surface (a body, a board rider) keeps 0.
    void minY;
    const at = root.getAbsolutePosition();
    const hit = scene.pickWithRay(new Ray(new Vector3(at.x, at.y + 0.3, at.z), Vector3.Down(), 6), (m) => m.isEnabled() && m.isVisible && m.getTotalVertices() > 0 && !m.isDescendantOf(root) && !/^player_/.test(m.name));   // NOT isPickable: the kart's road is unpickable and sits above the pickable venue ground
    const y = hit?.hit && hit.distance > 0.4 ? -(hit.distance - 0.3) : at.y > 0.15 && at.y < 0.9 ? -at.y : 0;
    ring = mountPlayerRing(scene, root, { color: card?.accent ?? '#22d3ee', icon: readPlayerIcon(), harness: true, radius, y });
    ring.setPlayVisible(!def.hideRingInPlay || phase !== 'playing');
  };
  gate?.whenLive(() => { if (phase === 'ready') { firstInput(); wake(); } });   // lane/travel: taking over from another place: play from this moment
  let lastPausedRender = Number.NEGATIVE_INFINITY;   // IMPROVE (2026-10-06, 3PT #18): see core/pausedRender
  engine.runRenderLoop(() => {
    if (gate && !gate.live) return;
    const dt = engine.getDeltaTime() / 1000;
    hitch.frame(phase === 'playing', camDirector.inIntro, engine.getDeltaTime());   // S1 HITCH: the frame that ended here, and the intro's end
    ringFollow();
    ring?.setPlayVisible(!def.hideRingInPlay || phase !== 'playing');
    // MOVEMENT PLAY P3 (2026-09-24): the body's clock between camera frames, in every phase — the lost deadline, the
    // stalled-camera watchdog, a release when the game leaves 'playing', and body presses whose release is due when the
    // next frame is late. Before update(), so a pause lands before the mode runs another frame.
    // The tick's presence is written too (the step-4a review): a stalled camera sends no frame to say the body is gone,
    // so only the tick can turn its last 'present' into 'absent' — the pause line and the Body card read it.
    const bodyNow = performance.now();
    const bodyTick = session.tick(phase, bodyNow, input.lastBodyAt());
    applyBody(bodyTick);
    store.setBody(bodyTick.presence, bodyTick.handsUp01);
    for (const e of floor.tick(bodyNow)) input.emitBody(e);
    // M37 hit-stop: dt scales to 0 during an impact freeze, then eases back.
    (ctx.scene.metadata ??= {}).felTimeScale = timeScale();   // HOOPS MOTION phase 3b: the hit-stop's scale this frame, read by the motion probe (a frozen frame is not a body's acceleration)
    if (phase === 'playing' && replayHold) {
      // A9.12: a replay is on screen — the mode is held where it was (its clock, its camera, its bodies) until it ends
    } else if (phase === 'playing') {
      if (qa) qaSampleAnim();
      def.update(ctx, dt * timeScale());
      // RELEASE GAUNTLET fast-forward (?agent=1&qaSpeed=N only): N-1 extra updates a frame, so a QA run reaches the
      // mode's OWN end card — its clock, its attempts, its ctx.end — in a fraction of the wall time. Never on in play.
      for (let i = 1; i < qaSteps && phase === 'playing'; i++) def.update(ctx, dt * timeScale());
      // the meter cools on REAL time, so a hit-stop cannot be used to bank momentum
      momentum.update(dt);
      if (!def.ownsCrowd && SoundKit.bedFollowsMomentum()) SoundKit.setAmbientLevel(crowdLevel(momentum.score01));   // AMBIENT FIX: a crowd swells, wind/ocean/dojo stay at base
    }
    // The impact pulse runs on REAL dt and in every phase, so a mode that ends mid-pulse still hands the
    // frame back at its resting grade instead of leaving the end card dimmed. `framePainted` means the
    // restore is written exactly once rather than every frame for the rest of the session.
    //
    // SPEED-VIGNETTE shares the write: the frame moves when the impact pulses OR the mode reports speed.
    // `speedLevel` is the reported fraction run through the owner-approved window (≥0.85 of top speed), capped
    // under reduced motion. When neither is active the resting grade is written once (framePainted) and left.
    const speedLevel = speedVignetteLevel(speedVignetteRaw) * (motionPolicy().flash ? 1 : SPEED_VIGNETTE_REDUCED_CAP);
    // w3-atmos: the rig's flash beat composes into the same write. It used to be written by the rig and repainted over by this
    // block every frame while a mode reported a speed vignette (or an impact ran), so a flash never showed on a racing mode.
    {
      const stepped = stepFrameGrade(gradeState, restGrade, dt, speedLevel, lights.flash01);
      gradeState = stepped.state;
      if (stepped.write) {
        lights.pipeline.imageProcessing.vignetteWeight = stepped.write.vignette;
        setGradeExposure(lights.pipeline.imageProcessing, stepped.write.exposure);   // PERF-LAG: the same value, without re-preparing every material (gradeUniform.ts)
      }
    }
    pres?.frame({ intro: camDirector.introClock, replaying: !!replay?.playing, hero: heroRef.current });   // lane/variety-presentation
    // IMPROVE (2026-10-06, 3PT #18): every tick renders, except a paused one inside ~100 ms of the last paused render
    const renderNow = performance.now();
    if (!renderDue(phase, renderNow, lastPausedRender)) return;
    lastPausedRender = phase === 'paused' ? renderNow : Number.NEGATIVE_INFINITY;
    scene.render();
  });
  // M95 re-cap on every fold/rotate signal (FOLDABLE-SCREEN): resize, orientationchange, and the
  // visualViewport resize a cover↔main swap fires first. The mode never sees these — the engine re-fits
  // in place, nothing unmounts, no state is lost.
  // PERF-GUARD: through the guard, so a re-fit moves the governor's BASE and its resolution step stays on top of it
  const unwatchFit = watchCanvasFit(guard.scalable, opts.canvas);

  return () => {
    unwatchFit();
    if (!gate?.handedOver) agentBridge()?.detach();   // M69 (lane/travel: a place handed over leaves the page's one of each to the next)
    renderWatchdog?.disarm();
    frameGuard?.stop();
    occluderFade?.dispose();
    unBody();            // MOVEMENT PLAY P3: no more body frames for this mode…
    store.unmount();     // …and its card goes (a stale writer — a later mount took over — does nothing)
    unsub?.();
    input.stop();
    if (!gate?.handedOver) {
      SoundKit.stopAmbient();   // M43: silence the ambient bed on teardown
      exitBed();                // PIPELINES: the page gets its soundtrack stage back
      SoundKit.setActiveMode(null);   // Phase 6 Audio (Q-1/Q-2): clear active mode + restore shipped limiter
      try { void SoundKit.useSampleBank(null); } catch { /* nothing to release */ }   // HOOPS-SOUND: the next mode hears its own synths
    }
    VoiceKit.stopAll(0.1);    // THE MIC: whatever a mode left on the mic goes with it
    juice.dispose();
    qaRestore?.();
    shaker.dispose();
    groundLock.dispose();
    ring?.dispose(); ring = null; ringRoot = null;   // PLAYER RING
    fieldFx?.dispose(); fieldSet?.dispose(); fieldSet = null;   // lane/field-perf: before the pieces it holds go
    def.dispose?.();
    perf.dispose();       // M67
    guard.dispose();      // PERF-GUARD
    hitch.dispose();      // S1 HITCH
    perfStats?.dispose(); // PERF-LAG (before the engine goes: a mount left before play still reports its wait)
    readout?.dispose();   // DEVICE-PERF
    if (!gate?.handedOver) clearReady();         // M67
    unink();              // M59
    backdrop.dispose();   // M61
    letterbox.dispose();  // A9.12
    sweat?.dispose();     // A9.14
    celebrationEnd?.();   // lane/variety-presentation: a celebration cut short by leaving still records the win
    pres?.dispose(); pres = null;
    gameSweat?.dispose(); gameSweat = null;
    iblShadows?.dispose();
    replay?.dispose();   // A9.12
    opts.canvas.removeEventListener?.('pointerdown', onStageTap);   // hoops-flow
    ssao?.dispose();
    lights.dispose();
    scene.dispose();
    engine.dispose();
    if (!gate?.handedOver) setSignedOutVisitor(false);   // /try's known-guest flag is mount-scoped; leaving the mode must not guest-lock the app.
    // OOM-HYGIENE (2026-09-07): Babylon 9's floating-origin helper keeps a module-level `getScene` closure over the LAST
    // RENDERED scene (Materials/floatingOriginMatrixOverrides — every scene.render rebinds it, nothing ever clears it). It
    // was the one strong root left on a disposed dojo after an in-page exit (heap snapshot, karate_vs: 339 MB retained
    // through Window → webpack module cache → FloatingOriginCurrentScene.getScene → this → Scene, and from the Scene every
    // per-scene asset cache). Released only when the NEXT mode rendered — the hub / home page in between carried it.
    // Unconditional: the bound getter answers undefined unless floating-origin mode is on, so it cannot be compared to
    // this scene, and any other live scene rebinds it on its next render anyway.
    FloatingOriginCurrentScene.getScene = NO_SCENE;
    // the dev handle held the disposed scene (and through it every mesh and texture) until the next mount
    if (devWindow.__FEL_DEV__ === probeHandle) delete devWindow.__FEL_DEV__;
  };
}

/** `?qaSpeed=N` (1..8), honoured only under the agent bridge (`?agent=1`). 1 = normal play. */
function qaSpeedParam(): number {
  if (!agentEnabled()) return 1;
  try {
    const n = Number(new URLSearchParams(window.location.search).get('qaSpeed'));
    return Number.isFinite(n) && n >= 1 ? Math.min(8, Math.floor(n)) : 1;
  } catch { return 1; }
}
