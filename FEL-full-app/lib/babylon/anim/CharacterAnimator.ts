// CharacterAnimator v2 — REPLACES every prior version. One real hardening
// fix found during the M50 dunk-contest live audit: every mode calls
// `.play(moving ? SPORT_CLIP.moveLoop : SPORT_CLIP.idle, { loop: true })`
// from inside update(), i.e. every rendered frame. The old play() treated
// each call as a fresh request: same-clip calls hit the `next.stop()` +
// restart + weight-reset-to-0 + brand-new crossfade path every single frame,
// so a looping clip's weight was constantly reset before it could climb back
// to 1 (worst on real 60fps devices, where one frame's delta is far shorter
// than the 0.15s fadeSec — masked in slow/software-rendered test capture,
// where a single frame's delta can exceed the whole fade window). Confirmed
// live via bundle instrumentation: repeated same-clip play() calls were
// firing every frame in production. Fixed here: a call for the clip that's
// already current and mid/post-fade is now a no-op unless the caller passes
// different opts (speedRatio/onEnd) or explicitly restarts.
//
// Bind pose is unreachable: a resolved clip always plays (see clipRegistry).

import type { AnimationGroup, Scene, Observer } from '@babylonjs/core';
import { resolveClip } from './clipResolver';
import { MoveVersions, isVersion, moveOf } from './moveVersions';   // lane/motion-bar
import { ledgerFor, requestAllowed, scopeFallback, suiteOfClip, type ClipScope } from './clipScope';
import { inertialAllBonesOn, inertialDt, inertialEndedHoldOn, inertialHipsPosOn, inertialTwinLinearOn, inertialHalfLife, inertialMatchVelOn, inertialStep, quatFromAxisAngle, quatMul, quatMulConj, quatToAxisAngle, type Quat } from './inertialize';
import { feel } from '../../feel-panel/feel';
import { RiseFirst, riseFirstOn } from './riseFirst';   // lane/motion-3v3-3

/**
 * GAMEPLAY-CLEAN P5 (2026-11-10): A ONE-SHOT THAT RUNS OUT INSIDE ITS OWN FADE-OUT IS HELD, feel knob `anim.fadeHoldEnded` (1 on).
 *
 * A crossfade ramps the outgoing clip's weight down over fadeSec. When that clip is a one-shot cut a few frames before its natural
 * end — a strike or a hit react whose beat the mode ends by a timer, the settle arriving while the clip still has 3–5 frames to play —
 * the clip reaches its end INSIDE the fade and Babylon stops its group: the weight it still had (0.6–0.8 of the body on a 0.18–0.2 s
 * fade) is gone in ONE frame. Babylon fills a weight total under 1 with the incoming clip's "original value", the pose the bones held
 * on the frame that clip STARTED, layers and all — a stale pose, so the body jumps from the one-shot's last frame toward where it was
 * several frames earlier, then fades on from there. Measured in play (the rig, 14 s runs): Showdown's `karate_mc_hit_react` → `guard`,
 * every bone on the frame after the react ran out (arms 21–30°, thighs 22–25°, spine 15° — the same numbers at 3.30, 4.75 and 9.32 s);
 * Karate's jab → run, the right forearm 31–39° (2.47, 11.63, 12.95 s). freezeAtEnd already holds a fading-out clip's last frame, but
 * only when a caller asks from the clip's end callback — and a cut clip's callback is detached when the cut starts (3d, final review),
 * so nothing asked. Now the fade itself watches its outgoing clip: a ONE-SHOT that stopped at its natural end while the fade is still
 * running is restarted as the frozen loop on its last frame (startFrozen, the freeze's own mechanism) at the weight the fade has it at,
 * and fades out from there. 0 = the outgoing clip is left stopped, exactly as before. A loop, a clip stopped from anywhere else, a
 * reverse-played clip and the inertial blend are untouched.
 */
export const FADE_HOLD_ENDED_ON = 1;

/**
 * ANIM-WIRING (2026-12-28): A FADE CUT SHORT NEVER SHOWS A POSE NO CLIP HOLDS, feel knob `anim.fadeKeepAll` (1 on).
 *
 * A play() inside an earlier play()'s crossfade had room for ONE outgoing clip. The clip still fading out from before was retired on the
 * spot, and when it was the very clip asked for again it was restarted at weight 0: either way the weight it still had (0.9 of the body two
 * frames into a 0.3 s fade) was gone in one frame, and Babylon fills a total under 1 with the bones' ORIGINAL value, a stale pose. Filmed:
 * a false start as SET begins stood both crouched sprinters upright. Every quick change of mind on a linear body has it. Now each clip
 * still fading keeps its share and they all fade together; a LOOP asked for again mid-fade carries on from where it is, up from the weight
 * it has. The weights always make one. 0 = one outgoing clip, exactly as before. The inertial blend is untouched (it has no weights).
 */
export const FADE_KEEP_ALL_ON = 1;
/** A clip with less of the body than this is dropped at the next change, so fast changes cannot pile clips up. */
const TRAIL_MIN_WEIGHT = 0.01;

/** AF-1: how a clip switch with fadeSec > 0 blends — 'linear' (the weight crossfade, the default) or 'inertial' (inertialize.ts). */
export type BlendMode = 'linear' | 'inertial';

/** AF-1: the slice of a Babylon TransformNode / Bone the inertial blend reads and writes (duck-typed: this file imports no values). */
interface InertialQuat { x: number; y: number; z: number; w: number; set(x: number, y: number, z: number, w: number): unknown; clone(): InertialQuat }
interface InertialVec { x: number; y: number; z: number; set(x: number, y: number, z: number): unknown; clone(): InertialVec }
interface InertialNode { name: string; rotationQuaternion?: InertialQuat | null; position?: InertialVec | null; getClassName?(): string }
/** AF-1: one animated node's history (the last two poses the animator showed) and its live offset. */
interface InertialTrack {
  last: Quat | null; prior: Quat | null;
  lastP: [number, number, number] | null; priorP: [number, number, number] | null;
  axis: [number, number, number]; x: number; v: number; rotOn: boolean;
  pOff: [number, number, number]; pVel: [number, number, number]; posOn: boolean;
  /** SWITCH-ON (anim.inertialMatchVel): the offset as a rotation vector (axis × angle) and its velocity, both 3-D, and the new clip's
   *  raw pose on the switch frame, read again one frame later to take the new clip's own motion out of the offset's start. */
  r3: [number, number, number]; w3: [number, number, number]; raw0: Quat | null; raw0P: [number, number, number] | null; dstDue: boolean;
  /** SWITCH-ON (anim.inertialAllBones): the last clip keyed this node and the current one does not — it eases from the pose it showed
   *  onto its rest (where a linear fade-out leaves it) instead of freezing there. */
  toRest: boolean;
  /** ANIM-WIRING (2026-12-28): the same for the Hips' HEIGHT: the last clip lowered the body and the current one has no height of its own,
   *  so it rises to where it stands. Without it the football spin after a slide played knee-deep in the turf (filmed). */
  posToRest: boolean;
  halfLife: number; hips: boolean; bone: boolean;
  /** The inertial frame number the pose was last recorded on (history older than the frame before is stale). */
  stamp: number;
  scratchQ: InertialQuat | null; scratchP: InertialVec | null;
}
/** AF-1: a switch's starting velocity is capped (a teleported or re-spawned pose must not fling the offset). */
const INERTIAL_MAX_ANG_VEL = 30, INERTIAL_MAX_LIN_VEL = 10;
const INERTIAL_HIPS = /(^|[:_|])hips$/i;
/** GAMEPLAY-CLEAN-7 (anim.inertialHipsPos): a spawned body's nodes are clones, `Hips_c240` — the Hips by name on those too. */
const INERTIAL_HIPS_CLONE = /(^|[:_|])hips_c\d+$/i;
const isHips = (name: string): boolean => INERTIAL_HIPS.test(name) || (INERTIAL_HIPS_CLONE.test(name) && inertialHipsPosOn());
/** AF-1: a node a clip keys — its rotation (rotationQuaternion track) and/or, on the Hips, its position (position track). */
interface InertialTarget { n: InertialNode; rot: boolean; pos: boolean }

export interface PlayOpts {
  loop?: boolean;
  speedRatio?: number;
  fadeSec?: number;
  onEnd?: () => void;
  /** Force a restart even if this exact clip is already current+playing. */
  restart?: boolean;
  /** HOOPS-10PHASE-2 (2026-10-03): start the playhead this fraction into the clip (one-shots, positive speed). The 3PT
   *  jumper's capture opens with its own dip/load — but the shooter is already HELD in the gather's loaded pose, so
   *  replaying the load read as a second shot; the beat starts at the rise. The clip still runs to its natural end. */
  from01?: number;
  /** H2 (2026-10-16): a LOOP starts its playhead this fraction in (it still loops over the whole clip — from01 would loop the tail): the
   *  basketball tree restarts a dribble loop at the stride phase its legs layer (moveLegs) carried through a handle move. */
  phase01?: number;
}

export class CharacterAnimator {
  private groups = new Map<string, AnimationGroup>();
  /** MATRIX FOCUS (2026-09-18): this rig's own clock. The room's bodies run at Focus's world scale while the player's rig
   *  keeps its speed — a scene-wide animationTimeScale slows everyone, so the scale is per animator: every group plays at
   *  its requested speed × this. */
  private timeScale = 1;
  private requested = new Map<AnimationGroup, number>();
  private current: AnimationGroup | null = null;
  private currentName = '';
  private currentSpeed = 1;
  private fadeObs: Observer<Scene> | null = null;
  /** The clip the in-flight crossfade is ramping DOWN. Tracked so a fade that
   *  gets replaced before it finishes can still stop its outgoing clip — see
   *  crossFade(). */
  private fadingOut: AnimationGroup | null = null;
  /** The weight the in-flight fade has the outgoing clip at (so a freeze that starts under a fade joins it there). */
  private fadingOutWeight = 1;
  /** ANIM-WIRING (anim.fadeKeepAll): clips an earlier, cut-short fade was still ramping down, each at the weight it has now. */
  private trail: { g: AnimationGroup; w: number }[] = [];
  /** Which way each group was last started (a loop played backwards is not the same loop). */
  private forward = new Map<AnimationGroup, boolean>();
  /** HOTFIX (2026-09-24): freezes asked for while their group was stopped, waiting for a safe point to start — see
   *  freezeAtEnd. */
  private pendingFreeze = new Set<AnimationGroup>();
  private freezeFlushObs: (Observer<Scene> | null)[] = [];
  private endObs = new Map<AnimationGroup, Observer<AnimationGroup>>();
  /** SHARED-ANIM-BUS: the mode's clip scope (clipScope.ts). null = unscoped (every suite). */
  private scope: ClipScope | null = null;
  private refusedOnce = new Set<string>();
  /** AF-1: the blend mode (default 'linear' — nothing below runs until setBlendMode('inertial')). */
  private blend: BlendMode = 'linear';
  private inertialObs: Observer<Scene> | null = null;
  /** AF-1: a clip switch waiting for the next evaluated frame, at this half-life (s). */
  private inertialSwitch: { halfLife: number; defer?: boolean; ended?: boolean } | null = null;
  /** GAMEPLAY-CLEAN P6: inside this frame's animation pass (onBeforeAnimations → this body's inertialFrame) — see LATE SWITCH. */
  private inAnimate = false;
  private animBeginObs: Observer<Scene> | null = null;
  private inertialTracks = new Map<InertialNode, InertialTrack>();
  private inertialTargets = new Map<AnimationGroup, InertialTarget[]>();
  private inertialHistDt = 0;
  private inertialFrameNo = 0;
  private inertialRest = new Map<InertialNode, Quat>();
  private inertialRestP = new Map<InertialNode, [number, number, number]>();

  constructor(private scene: Scene, groups: AnimationGroup[]) {
    for (const g of groups) this.register(g);
  }

  /** lane/motion-bar: swaps a clip for its version cleaned in Blender as it comes in (cleanClips.ts, knob anim.cleanClipsOn); null = as it comes. */
  refine: ((g: AnimationGroup) => AnimationGroup) | null = null;

  /** lane/motion-bar: the moves of this body that have more than one version (moveVersions.ts); null = every move has the one. */
  versions: MoveVersions | null = null;

  register(given: AnimationGroup): void {
    const g = this.refine ? this.refine(given) : given;
    g.stop();
    if (isVersion(g.name)) { (this.versions ??= new MoveVersions()).add(moveOf(g.name), () => g); return; }   // a second version waits for its turn
    // SWITCH-ON (anim.inertialAllBones): each keyed node's pose before any clip of this body moves it — the rest a linear fade-out
    // settles a bone on when the clip after it does not key that bone (read only by the inertial blend)
    for (const ta of g.targetedAnimations) {
      const n = ta.target as InertialNode | null;
      const q = n && ta.animation.targetProperty === 'rotationQuaternion' ? n.rotationQuaternion : null;
      if (n && q && !this.inertialRest.has(n)) this.inertialRest.set(n, [q.x, q.y, q.z, q.w]);
      if (n?.position && isHips(n.name) && !this.inertialRestP.has(n)) this.inertialRestP.set(n, [n.position.x, n.position.y, n.position.z]);
    }
    this.groups.set(g.name, g);
    this.names = null;
  }

  /**
   * The clips this body owns. PHONE-PERF (2026-10-14): built once per change, not per read. It was a fresh Set of every
   * group name on EVERY read, and play / setPlaybackScale / durationOf (and the opponent and style wrappers around them)
   * read it several times per body per frame: 13 % of everything the dunk allocated in play (~330 KB a frame, measured
   * with the heap sampler on the phone profile) — garbage a phone's collector pays for in hitches. Callers only read it
   * (has / iterate / resolve); do not mutate it.
   */
  get clipNames(): Set<string> { return (this.names ??= new Set(this.groups.keys())); }
  private names: Set<string> | null = null;

  /** M68: SkinningGuard uses this to tell "stalled" from "nothing is playing". */
  get isPlaying(): boolean { return this.current?.isPlaying ?? false; }

  /** HOOPS MOTION phase 3d (final review): the clip the body is on — an owner compares it with what it last played to see that a play
   *  from outside it took the body (combatTree). */
  get currentGroup(): AnimationGroup | null { return this.current; }

  /** M69: current playhead frame of the active clip. SkinningGuard v3 uses it
   *  to tell a real stall (playhead advancing, bones frozen) from a legitimate
   *  held pose (KO/victory freeze — playhead parked). 0 when nothing is active,
   *  which reads as "not advancing" — the conservative answer. */
  get currentFrame(): number {
    const g = this.current;
    if (!g) return 0;
    const anyG = g as unknown as { getCurrentFrame?: () => number; animatables?: { masterFrame?: number }[] };
    const f = anyG.getCurrentFrame?.() ?? anyG.animatables?.[0]?.masterFrame ?? 0;
    return Number.isFinite(f) ? f : 0;
  }

  /** Scope this body to its mode's suites — set once by registerAuthoredClips. */
  setScope(scope: ClipScope | null): void { this.scope = scope; }

  play(name: string, opts: PlayOpts = {}): AnimationGroup | null {
    // SHARED-ANIM-BUS (2026-09-14): another sport's clip is REFUSED, not aliased. Before this a board bail asked for the
    // football fall and got it, and a TD spike asked for a name whose alias was the karate uppercut and got that. The
    // body lands on its own scope's resting loop instead; the refusal is logged once per name and counted for probes.
    if (this.scope && !requestAllowed(this.scope, name, this.groups)) {
      const ledger = ledgerFor(this.scene);
      ledger.refused.set(name, (ledger.refused.get(name) ?? 0) + 1);
      if (!this.refusedOnce.has(name)) {
        this.refusedOnce.add(name);
        console.error(`[FEL-ANIM] REFUSED cross-mode clip "${name}" (${suiteOfClip(name)}) in "${this.scope.modeId}" — scope core+${this.scope.suites.join('+') || '-'}; playing "${scopeFallback(this.scope)}"`);
      }
      name = scopeFallback(this.scope);
    }
    const r = resolveClip(name, this.clipNames);
    let next = this.groups.get(r.clip);
    if (!next) return null;                      // only possible with an empty library
    if (this.versions && (opts.restart || this.current !== next || !next.isPlaying)) { next = this.versions.next(r.clip, next); this.groups.set(r.clip, next); }
    if (!r.exact && r.clip.replace(/_c\d+$/, '') !== name) {   // an alias / the fallback answered: the recognisable ledger
      const st = ledgerFor(this.scene).stoodIn, key = `${name}→${r.clip}`;
      st.set(key, (st.get(key) ?? 0) + 1);
    }

    const { loop = false, speedRatio = 1, fadeSec = 0.15, onEnd, restart = false } = opts;
    const finalSpeed = speedRatio * r.speedRatio;

    // Redundant same-clip request (the common "play idle/run every frame in
    // update()" pattern) — already current, already the target speed, and no
    // explicit restart requested: do nothing. This is what actually lets
    // weight finish ramping to 1 instead of being reset every frame.
    if (!restart && this.current === next && this.currentName === r.clip
        && next.isPlaying && this.currentSpeed === finalSpeed) {
      return next;
    }

    const prev = this.current;
    if (prev === next && next.isPlaying) {       // restart same clip cleanly
      next.stop();
    }
    // HOOPS MOTION phase 3d (final review): THE CUT CLIP'S END CALLBACK GOES WHEN THE CUT STARTS, not when its fade ends (retire()). A
    // clip whose own end fell INSIDE that fade still raised it, and neverBindPose's "back to the base loop" — or a raw chain — played over
    // the clip that had just cut it (a 0.5 s one-shot cut 26 frames in: the new clip at weight 0 by frame 20, measured).
    if (prev && prev !== next) this.detachEnd(prev);

    // ANIM-WIRING (anim.fadeKeepAll): a loop asked for again while it is still fading out carries on: no restart, up from the weight it has
    const fading = next !== prev && (next === this.fadingOut || this.trail.some((t) => t.g === next)) && next.isPlaying;
    const keep = fading && fadeSec > 0 && this.blend === 'linear' && feel('anim.fadeKeepAll', FADE_KEEP_ALL_ON) >= 0.5;
    const carryOn = keep && loop && !restart && next.loopAnimation && opts.phase01 === undefined && !opts.from01
      && this.requested.get(next) !== CharacterAnimator.FREEZE_SPEED && this.forward.get(next) === finalSpeed >= 0;
    const has = keep ? CharacterAnimator.weightOf(next) : 0;
    this.forward.set(next, finalSpeed >= 0);
    next.speedRatio = Math.abs(finalSpeed) * this.timeScale;
    this.requested.set(next, Math.abs(finalSpeed));
    // negative speed = play from end (Babylon supports goToFrame + negative ratio)
    const from01 = Math.min(1, Math.max(0, opts.from01 ?? 0));
    if (!carryOn) next.start(loop, Math.abs(finalSpeed) * this.timeScale,
               finalSpeed < 0 ? next.to : from01 > 0 ? next.from + from01 * (next.to - next.from) : next.from,
               finalSpeed < 0 ? next.from : next.to, false);
    next.setWeightForAllAnimatables(has);
    if (loop && opts.phase01 !== undefined && opts.phase01 > 0 && finalSpeed > 0 && next.to > next.from) next.goToFrame(next.from + Math.min(0.999, opts.phase01) * (next.to - next.from));   // H2: the loop's stride carries on

    if (onEnd) {
      this.endObs.get(next)?.remove();
      const obs = next.onAnimationGroupEndObservable.addOnce(() => onEnd());
      this.endObs.set(next, obs as unknown as Observer<AnimationGroup>);
    }

    this.crossFade(prev, next, fadeSec, has);
    this.current = next;
    this.currentName = r.clip;
    this.currentSpeed = finalSpeed;
    return next;
  }

  /** Frame-driven weight ramp: prev→0, next→1. */
  private crossFade(prev: AnimationGroup | null, next: AnimationGroup, fadeSec: number, has = 0): void {
    const keepAll = fadeSec > 0 && this.blend === 'linear' && !!prev?.isPlaying && prev !== next && feel('anim.fadeKeepAll', FADE_KEEP_ALL_ON) >= 0.5;
    const trail = keepAll ? this.trail.filter((t) => t.g !== next && t.g !== prev && t.g.isPlaying && t.w > TRAIL_MIN_WEIGHT) : [];
    if (keepAll && this.fadingOut && this.fadingOut !== next && this.fadingOut !== prev && this.fadingOut.isPlaying && this.fadingOutWeight > TRAIL_MIN_WEIGHT) { trail.push({ g: this.fadingOut, w: this.fadingOutWeight }); this.fadingOut = null; }
    for (const t of this.trail) if (t.g !== next && t.g !== prev && !trail.some((k) => k.g === t.g)) this.retire(t.g);
    this.trail = trail;
    // A fade already in flight owns an outgoing clip that has NOT been stopped
    // yet (it only stops when the ramp reaches 1). Dropping its observer below
    // would strand that clip playing forever at whatever partial weight it had
    // reached, quietly blending into every pose that follows. Any clip switch
    // faster than fadeSec — combo strings, rapid input, a stalled frame loop —
    // hits this. Retire the orphan before taking over the fade slot.
    if (this.fadingOut && this.fadingOut !== next && this.fadingOut !== prev) {
      // HOOPS MOTION phase 3d: untracked, then RETIRED (no end callback — see retire())
      const orphan = this.fadingOut; this.fadingOut = null;
      this.retire(orphan);
    }
    this.fadeObs?.remove();
    const rise = this.riseFor(prev, next, fadeSec);   // ANIM-WIRING: a clip with no height of its own stands the body up
    if (fadeSec <= 0) {
      rise(1);
      if (prev && prev !== next) this.retire(prev); else prev?.stop();   // HOOPS MOTION phase 3d: a cut with no fade retires too
      this.fadingOut = null;
      next.setWeightForAllAnimatables(1);
      if (this.blend === 'inertial') this.inertialCut();   // AF-1: a hard cut stays a hard cut — no offset carries across it
      return;
    }
    // GAMEPLAY-CLEAN-7 (anim.inertialTwinLinear): a hand change (a dribble loop ↔ its left-hand twin) crossfades linearly on an inertial body
    const twinLinear = this.blend === 'inertial' && !!prev && prev !== next && CharacterAnimator.isLeftTwin(prev) !== CharacterAnimator.isLeftTwin(next) && inertialTwinLinearOn();
    if (twinLinear) this.inertialSwitch = null;   // no offset is started for it; live ones keep decaying
    if (this.blend === 'inertial' && !twinLinear) {
      // AF-1: INERTIAL SWITCH — the new clip takes the body at full weight NOW and the outgoing clip is retired on this frame; the
      // difference from the pose the body last showed decays out over the next frames (inertialFrame). fadingOut stays null, so a
      // freeze started under this switch joins the current clip at weight 1.
      // GAMEPLAY-CLEAN-7 (anim.inertialEndedHold): did the outgoing clip run to its END before this switch (a one-shot's end callback)?
      // Babylon has stopped it, so under the linear crossfade a bone only it keyed holds where it ended; read before it is retired.
      const ended = !!prev && prev !== next && !prev.isPlaying;
      if (prev && prev !== next) this.retire(prev);
      this.fadingOut = null;
      this.fadingOutWeight = 1;
      next.setWeightForAllAnimatables(1);
      // GAMEPLAY-CLEAN P6, LATE SWITCH: a play() made INSIDE the animation pass — from a clip's end callback (every tree's settle,
      // neverBindPose's "back to the base loop"), or an after-animations observer that runs before inertialFrame — starts a clip that
      // has NOT been evaluated this frame: the bones still hold the old clip's pose, so the offset captured now is ~0 and the whole
      // switch lands on the NEXT frame with nothing to decay it. Measured on the hero: a hit react ending into the idle, the left
      // forearm 0.0° then 55.3° in one frame; a knockdown ending, the right arm 0.0° then 56.6° (linear: 23.6° / 14.9°). Such a
      // switch is captured one frame later, once the new clip has been evaluated; live offsets keep decaying meanwhile.
      this.inertialSwitch = { halfLife: inertialHalfLife(fadeSec), defer: this.inAnimate, ended };
      return;
    }
    this.fadingOut = prev && prev !== next ? prev : null;
    // DUNK-BALL-ARMS-RIM (2026-09-14): the outgoing clip fades from the weight it HAS. A clip superseded while it was still fading
    // in (a finish on the frame after the hang took over) used to restart at full weight — the half-blended pose snapped onto
    // that clip in one frame (the dunker's hands 0.47–0.61 m in a frame, measured). A clip at full weight fades exactly as before.
    const w0 = prev && prev !== next ? CharacterAnimator.weightOf(prev) : 1;
    this.fadingOutWeight = w0;
    const from = trail.map((x) => x.w);   // ANIM-WIRING: what each clip of the cut-short fade still had
    let t = 0;
    // P5: the outgoing one-shot's playhead as the fade last saw it (and the step before): how it is known to have run to its END
    const out = prev && prev !== next ? prev : null;
    const outOneShot = !!out && (out as unknown as { loopAnimation?: boolean }).loopAnimation === false;
    let seen = out ? CharacterAnimator.frameOf(out) : NaN, step = 0;
    this.fadeObs = this.scene.onBeforeRenderObservable.add(() => {
      t += this.scene.getEngine().getDeltaTime() / 1000;
      const k = Math.min(1, t / fadeSec);
      if (out && outOneShot) {
        if (out.isPlaying) { const f = CharacterAnimator.frameOf(out); if (Number.isFinite(f)) { if (Number.isFinite(seen)) step = f - seen; seen = f; } }
        else if (k < 1 && this.fadingOut === out && !out.isStarted && !this.pendingFreeze.has(out) && step >= 0 && Number.isFinite(seen)
          && seen + 2 * Math.max(step, 1) >= out.to && feel('anim.fadeHoldEnded', FADE_HOLD_ENDED_ON) >= 0.5) {
          this.startFrozen(out, w0 * (1 - k));   // ran out inside its own fade-out: its last frame, at the fade's weight (set again below)
        }
      }
      let kn = k;
      if (trail.length || has > 0) {   // ANIM-WIRING: the others fade together, and the new clip has all they do not
        let rest = out?.isPlaying ? w0 * (1 - k) : 0;
        trail.forEach((x, i) => { x.w = from[i] * (1 - k); if (x.g.isPlaying) { x.g.setWeightForAllAnimatables(x.w); rest += x.w; } });
        kn = Math.max(k, 1 - rest);
      }
      next.setWeightForAllAnimatables(kn);
      rise(k);
      this.fadingOutWeight = w0 * (1 - k);
      if (prev && prev !== next) prev.setWeightForAllAnimatables(w0 * (1 - k));
      if (k >= 1) {
        // HOOPS MOTION phase 3d: THE FADE IS OVER, AND ITS OUTGOING CLIP IS RETIRED — stopped WITHOUT its end callback (retire()). A plain
        // stop() raised the clip's end observable from inside this handler: an end callback that played the next clip (a raw onEnd chain)
        // started its fade here, and the handler then cleared it — its clip stood as the current clip at weight 0 while the clip this fade
        // had just brought in played on at full weight, untracked, and the next play() blended the two at full weight (V:3pt N1; 3PT's
        // weight log, 2a and rE: dunk_mc_celebrate_big + bball_mc_jumpshot, 5–11 frames a shot).
        this.fadeObs?.remove();
        this.fadeObs = null;
        this.fadingOut = null;
        if (prev && prev !== next) this.retire(prev);
        this.dropTrail();
      }
    });
  }

  /**
   * HOOPS MOTION phase 3d (review): RETIRE A CLIP THE BODY HAS MOVED ON FROM — stop it WITHOUT running its end callback. Babylon raises a
   * group's end observable from stop() as well as from a natural end, so the fade that replaced a clip used to run that clip's onEnd when
   * it stopped it. The callback belongs to the clip's NATURAL end: a clip cut by a newer play() is the past, and its chain is stale —
   * neverBindPose's default "back to the base loop" (on every spawned body) took the body back from the clip that had cut it (Who Scene
   * It: the buzz's idle erased the verdict ~0.2 s after it began; CharacterAnimator.reentry.test). The owners — the trees, BeatOwner, the
   * dunk modes' clip tokens, Contestants.perform — already ignored a cut clip's end. The callback is removed as well, so it cannot fire
   * on a later play of the same clip that registers none.
   */
  /**
   * ANIM-WIRING (2026-12-28): A BODY A CLIP LOWERED STANDS UP AGAIN, on the plain crossfade too. `run` keys no hip height, and a bone the new
   * clip does not key ends its fade on Babylon's stored "original value": the pose when the LAST low clip started. Out of the sprint's blocks
   * (on your marks, then set: the second low clip starts low) that was the crouch, and both runners ran the race waist-deep in the track
   * (filmed). The hips ease to where they stand over the fade, when the clip they leave had a height and the new one has none. The inertial
   * blend does its own (posToRest).
   */
  private riseFor(prev: AnimationGroup | null, next: AnimationGroup, fadeSec: number): (k: number) => void {
    const none = (): void => undefined;
    if (this.blend === 'inertial' || !prev || prev === next || !inertialHipsPosOn()) { if (this.blend === 'inertial') this.rising = false; return none; }
    const first = riseFirstOn(this.scene) ? (this.riseFirst ??= new RiseFirst(this.scene, () => this.inertialRestP)) : null;   // lane/motion-3v3-3: written before the leg layers read it
    if (this.inertialTargetsOf(next).some((x) => x.pos)) { this.rising = false; first?.drop(); return none; }
    if (!this.rising && !this.inertialTargetsOf(prev).some((x) => x.pos)) return none;
    this.rising = fadeSec > 0;   // (still on the way up when the next clip cuts in: that one carries it on)
    if (first && fadeSec > 0) { first.begin(); return (k) => { first.to(k); if (k >= 1) this.rising = false; }; }
    first?.drop();
    const from = [...this.inertialRestP].filter(([n]) => n.position).map(([n, rest]) => ({ n, rest, x: n.position!.x, y: n.position!.y, z: n.position!.z }));
    return (k) => {
      for (const { n, rest, x, y, z } of from) {
        const px = x + (rest[0] - x) * k, py = y + (rest[1] - y) * k, pz = z + (rest[2] - z) * k;
        if (n.getClassName?.() === 'Bone') { const q = n.position!.clone(); q.set(px, py, pz); n.position = q; } else n.position!.set(px, py, pz);
      }
      if (k >= 1) this.rising = false;
    };
  }
  private rising = false;
  private riseFirst: RiseFirst | null = null;

  private dropTrail(): void { const old = this.trail; this.trail = []; for (const t of old) if (t.g !== this.current) this.retire(t.g); }

  private retire(g: AnimationGroup): void {
    this.endObs.get(g)?.remove();
    this.endObs.delete(g);
    g.stop(true);
  }

  /** (final review) Drop a clip's end callback without stopping it — deferred, so it is safe inside that clip's own end notification. */
  private detachEnd(g: AnimationGroup): void {
    this.endObs.get(g)?.remove(true);
    this.endObs.delete(g);
  }

  /** A playing group's playhead (its first animatable's master frame), or NaN. */
  private static frameOf(g: AnimationGroup): number {
    const f = (g as unknown as { animatables?: { masterFrame?: number }[] }).animatables?.[0]?.masterFrame;
    return typeof f === 'number' ? f : NaN;
  }

  /** A playing group's blend weight (its animatables carry it; −1 = never set = full). */
  static weightOf(g: AnimationGroup): number {
    const w = (g as unknown as { animatables?: { weight: number }[] }).animatables?.[0]?.weight;
    return w == null || w < 0 ? 1 : Math.max(0, Math.min(1, w));
  }

  /** H2 (moveLegs): the animation group a request for `name` resolves to on this body (no scope fallback, nothing played), or null. */
  groupFor(name: string): AnimationGroup | null { return this.groups.get(resolveClip(name, this.clipNames).clip) ?? null; }

  /** Wall-clock duration of a clip (seconds) at speedRatio 1 — used by
   *  ShotReleaseSync to pace the jumpshot so its contact frame lands on
   *  the meter's green center. */
  durationOf(name: string): number | null {
    const g = this.groups.get(resolveClip(name, this.clipNames).clip);
    if (!g) return null;
    const fps = g.targetedAnimations[0]?.animation.framePerSecond ?? 60;
    return (g.to - g.from) / fps;
  }

  /**
   * ANIM CLEAN-UP (2026-09-18): FREEZE A CLIP ON ITS LAST FRAME so the next crossfade has something to fade FROM. A
   * one-shot that ends stops its group, and Babylon normalises a single running animatable to full weight — so the loop
   * that settled after a beat did not fade in, it SNAPPED (the lab's smoothness recorder: a 0.91 m hand jump in one
   * frame at the follow-through's end, 0.6 m at every settle). The group is restarted as a loop parked on its final
   * frame at speed 0 and made current; play() then fades it out like any live clip. No-op if the clip is unknown.
   *
   * HOTFIX (2026-09-24): every caller asks for the freeze from the clip's own END callback — and Babylon 9.23 raises a
   * group's end observable from INSIDE its bookkeeping: it notifies, then empties the group's animatable list. A restart
   * made in that callback was dropped from the list the moment it returned, while its animatables went on playing in the
   * scene at full weight. Nothing could fade or stop them again (setWeight and stop walk the emptied list), so every beat
   * that ran out left one more copy of its last frame blended over everything after it: measured on a NullEngine, the
   * body settled 4.9, then 6.6, then 7.4 of 10 units away from its idle over three beats, with 2, 3, 4 animatables on
   * one bone (hoops beats, the 3PT pull-up gather, Slam Rush's held gather). So a group that is not running is never
   * restarted here: it becomes the body's pose NOW (current, fades cleared — a play() straight after fades FROM it) and
   * its frozen loop starts at the next safe point: right after this frame's animations (a natural end happens inside
   * them, and the ending frame already evaluated the clip's last key) or before the next frame's (a stop from anywhere
   * else). Evaluation never sees a gap. A running group is stopped and restarted at once, as before — its end callback
   * has returned by then. (No caller freezes a running group today. Its stop() raises the end observable the same way, so
   * an end callback that RESTARTS this group during that stop is stranded by Babylon exactly as above — and cannot be
   * seen from here: stop() clears isStarted after the callbacks. Not supported; freeze from the end callback instead.)
   */
  freezeAtEnd(name: string): void {
    const r = resolveClip(name, this.clipNames);
    const g = this.groups.get(r.clip);
    if (!g) return;
    // HOOPS MOTION phase 3d: A CLIP THE BODY HAS MOVED ON FROM IS NOT FROZEN BACK IN. The freeze is asked for from the clip's end callback,
    // and Babylon raises that from stop() too — so a clip cut by a newer play() came back, when that fade stopped it, as the CURRENT clip
    // at full weight, over the clip that had replaced it, which played on untracked: two clips at full weight (3PT's weight log, rE: the
    // pull-up gather frozen back in over the idle_stand a chained onEnd had faded in, 80 frames of one shot). The animator's own cuts now
    // retire without the callback (retire()); a stop from elsewhere (park(), a same-clip restart) still raises it. A clip still FADING OUT
    // (its own end came inside the fade) holds its last frame at the fade's weight while the fade runs on: it used to take the body back
    // and strand the incoming clip at whatever weight it had reached. Only the body's current clip is frozen as its pose. (Final review:
    // a cut clip's end callback is detached when the cut starts, so a fading-out clip reaches this only from a direct call.)
    if (g !== this.current) {
      if (g !== this.fadingOut) return;
      if (g.isPlaying) { g.stop(); if (g === this.fadingOut) this.startFrozen(g, this.fadingOutWeight); }
      else this.deferFreeze(g);   // (flushFreezes starts it at the fade's weight if it is still fading out then)
      return;
    }
    const wasRunning = g.isPlaying;
    if (wasRunning) g.stop();
    if (this.fadingOut && this.fadingOut !== g) { const out = this.fadingOut; this.fadingOut = null; this.retire(out); }   // (3d: retired)
    this.fadeObs?.remove(); this.fadeObs = null;
    this.trail = this.trail.filter((t) => t.g !== g); this.dropTrail();
    this.current = g; this.currentName = r.clip; this.currentSpeed = CharacterAnimator.FREEZE_SPEED;
    // HOTFIX (2026-09-24): a freezeAtEnd made by that stop()'s own end callback (a holdEnd beat) queued a deferred freeze
    // for this group; this start owns it, and the flush skips a started group.
    if (wasRunning) this.startFrozen(g, 1);
    else this.deferFreeze(g);
  }

  /** The frozen loop's rate: 1/2000 — minutes on one half-frame. */
  private static readonly FREEZE_SPEED = 0.0005;

  private startFrozen(g: AnimationGroup, weight: number): void {
    // NOT speedRatio 0 + goToFrame: a runtime animation's frame is `from + elapsed × speed`, so at speed 0 it evaluates at
    // FROM — the beat's first pose flashed for a frame before the fade (measured as a two-frame 0.6 / 0.8 m hand pop).
    // A loop over the clip's last half-frame at 1/2000 speed sits on the end pose for minutes and is still a live blend source.
    const endA = Math.max(g.from, g.to - 0.5);
    g.start(true, CharacterAnimator.FREEZE_SPEED, endA, g.to, false);
    g.setWeightForAllAnimatables(weight);
    // HOTFIX (2026-09-24): the frozen rate is what this group asks for now. `requested` still held the beat's own speed, so
    // a setTimeScale (Matrix Focus) during the hold set the frozen loop to beat speed × scale and the held pose cycled its
    // last half-frame at 0.3× — a visible jitter on a body that should be still.
    this.requested.set(g, CharacterAnimator.FREEZE_SPEED);
  }

  private deferFreeze(g: AnimationGroup): void {
    this.pendingFreeze.add(g);
    if (this.freezeFlushObs.length) return;
    // Both hooks fire outside every group's end notification; whichever comes first starts the freeze.
    const flush = () => this.flushFreezes();
    this.freezeFlushObs = [this.scene.onAfterAnimationsObservable.add(flush), this.scene.onBeforeAnimationsObservable.add(flush)];
  }

  private flushFreezes(): void {
    for (const o of this.freezeFlushObs) o?.remove();
    this.freezeFlushObs = [];
    const due = [...this.pendingFreeze];
    this.pendingFreeze.clear();
    for (const g of due) {
      if (g.isStarted) continue;   // started since (a play() of this clip): that start owns it
      // Still the body's pose → full weight. Being faded out by a play() made since → at the fade's weight, so the fade
      // has something to fade FROM. Neither (cut, parked) → dropped.
      if (g === this.current) this.startFrozen(g, 1);
      else if (g === this.fadingOut) this.startFrozen(g, this.fadingOutWeight);
    }
  }

  private dropPendingFreezes(): void {
    for (const o of this.freezeFlushObs) o?.remove();
    this.freezeFlushObs = [];
    this.pendingFreeze.clear();
  }

  setSpeed(name: string, speedRatio: number): void {
    const g = this.groups.get(resolveClip(name, this.clipNames).clip);
    if (g?.isPlaying) { g.speedRatio = speedRatio * this.timeScale; this.requested.set(g, speedRatio); }
  }

  /** MATRIX FOCUS: this rig's clock (1 = real time). Applies to what is playing now and to every play() after. */
  setTimeScale(k: number): void {
    const next = Math.max(0.02, k);
    if (Math.abs(next - this.timeScale) < 1e-4) return;
    this.timeScale = next;
    for (const g of this.groups.values()) { if (!g.isPlaying) continue; const base = this.requested.get(g); if (base !== undefined) g.speedRatio = base * next; }
  }
  get currentTimeScale(): number { return this.timeScale; }

  /**
   * Scale a playing clip's rate RELATIVE to what the alias authored — for stride matching.
   *
   * setSpeed() sets the group's ratio outright, which quietly DISCARDS the alias's own multiplier: play() computes
   * `speedRatio * r.speedRatio`, and `bball_dribble_run` is `['run', 0.9]`. A stride matcher calling setSpeed(clip, 1)
   * was therefore playing that loop 11% faster than the alias asked for, every frame, and the calibration on top of it
   * was silently compensating. This multiplies instead, so an alias's authored rate survives.
   */
  setPlaybackScale(name: string, scale: number): void {
    const r = resolveClip(name, this.clipNames);
    const g = this.groups.get(r.clip);
    if (g?.isPlaying) { g.speedRatio = scale * r.speedRatio * this.timeScale; this.requested.set(g, scale * r.speedRatio); }
  }

  stopAll(fadeToIdle = 'idle_stand'): void {
    this.play(fadeToIdle, { loop: true, fadeSec: 0.2 });
  }

  /**
   * Hand the rig over: stop every clip and start NOTHING.
   *
   * `stopAll` does not do this — it fades to the idle loop, which is the right behaviour for "this mode is
   * done driving the body" and the wrong one for "something else owns this body now". Velocity Kart's driver
   * paid for that difference: the seated pose was built, started, and then quietly overlaid by the
   * `idle_stand` that `stopAll` had just started, so the driver sat in the kart with its arms hanging at its
   * sides (measured: hands 0.03 m in front of the sternum instead of 0.36 m out on the wheel).
   *
   * Use this before an authored pose clip, an IK rig, or anything else that wants to be the ONE owner —
   * which is the rule the board and combat trees already run on.
   */
  park(): void {
    this.dropPendingFreezes();
    this.fadeObs?.remove();
    this.fadeObs = null;
    if (this.blend === 'inertial') this.inertialCut();   // AF-1: a parked body carries no offset into its next owner
    this.fadingOut = null; this.trail = []; this.riseFirst?.drop();
    this.current = null;
    this.currentName = '';
    this.groups.forEach((g) => g.stop());
  }

  dispose(): void {
    this.dropPendingFreezes();
    this.fadeObs?.remove();
    this.inertialObs?.remove(); this.inertialObs = null;   // AF-1
    this.riseFirst?.dispose(); this.riseFirst = null;
    this.animBeginObs?.remove(); this.animBeginObs = null;   // P6
    this.endObs.forEach((o, g) => g.onAnimationGroupEndObservable.remove(o as never));
    this.groups.forEach((g) => g.stop());
    if (this.versions) for (const g of this.versions.built()) g.stop();
  }

  /** GAMEPLAY-CLEAN-7: a left-hand dribble twin (hoopsHand.leftDribbleTwins marks each with `felLeftTwinOf`). */
  private static isLeftTwin(g: AnimationGroup): boolean {
    return !!(g.metadata as { felLeftTwinOf?: string } | null | undefined)?.felLeftTwinOf;
  }

  /** AF-1: the blend mode this body's clip switches use. */
  get blendMode(): BlendMode { return this.blend; }

  /**
   * AF-1: switch this body's clip transitions between the linear crossfade and the inertial blend (inertialize.ts). 'inertial'
   * mounts one insert-first after-animations observer (ahead of FootPlanting / LandingAbsorb / LimbDrag, so they act on the
   * blended pose); 'linear' removes it and drops any live offset. The modes opt in behind the `anim.inertial` knob.
   */
  setBlendMode(mode: BlendMode): void {
    if (mode === this.blend) return;
    this.blend = mode;
    if (mode === 'inertial') {
      this.inertialObs = this.scene.onAfterAnimationsObservable.add(() => this.inertialFrame(), undefined, true);
      this.animBeginObs = this.scene.onBeforeAnimationsObservable.add(() => { this.inAnimate = true; });   // P6: LATE SWITCH
    } else {
      this.inertialObs?.remove(); this.inertialObs = null;
      this.animBeginObs?.remove(); this.animBeginObs = null; this.inAnimate = false;
      this.inertialCut();
      this.inertialTracks.clear();
    }
  }

  /** AF-1: drop the pending switch and every live offset (history stays: it is what the body showed). */
  private inertialCut(): void {
    this.inertialSwitch = null;
    this.inertialTracks.forEach((t) => { t.rotOn = false; t.posOn = false; t.x = 0; t.v = 0; t.r3 = [0, 0, 0]; t.w3 = [0, 0, 0]; t.dstDue = false; t.toRest = false; t.posToRest = false; });
  }

  /** AF-1: the nodes a clip keys — rotation-quaternion tracks, plus the Hips' position track — once per group. Only KEYED channels
   *  carry an offset: a channel nobody rewrites each frame would accumulate it. */
  private inertialTargetsOf(g: AnimationGroup): InertialTarget[] {
    let list = this.inertialTargets.get(g);
    if (list) return list;
    const by = new Map<InertialNode, InertialTarget>();
    for (const ta of g.targetedAnimations) {
      const n = ta.target as InertialNode | null;
      if (!n || typeof n.name !== 'string') continue;
      const prop = ta.animation.targetProperty;
      const rot = prop === 'rotationQuaternion' && !!n.rotationQuaternion;
      const pos = (prop === 'position' || prop.startsWith('position.')) && isHips(n.name) && !!n.position;
      if (!rot && !pos) continue;
      const e = by.get(n) ?? { n, rot: false, pos: false };
      e.rot ||= rot; e.pos ||= pos;
      by.set(n, e);
    }
    list = [...by.values()];
    this.inertialTargets.set(g, list);
    return list;
  }

  private inertialTrack(n: InertialNode): InertialTrack {
    let t = this.inertialTracks.get(n);
    if (!t) {
      t = {
        last: null, prior: null, lastP: null, priorP: null,
        axis: [1, 0, 0], x: 0, v: 0, rotOn: false, pOff: [0, 0, 0], pVel: [0, 0, 0], posOn: false,
        r3: [0, 0, 0], w3: [0, 0, 0], raw0: null, raw0P: null, dstDue: false, toRest: false, posToRest: false,
        halfLife: 0, hips: isHips(n.name), bone: n.getClassName?.() === 'Bone', stamp: -1, scratchQ: null, scratchP: null,
      };
      this.inertialTracks.set(n, t);
    }
    return t;
  }

  /** AF-1: one frame of the inertial blend — start a pending switch's offsets, decay the live ones, apply them, record the pose. */
  private inertialFrame(): void {
    this.inAnimate = false;   // P6: the animation pass is over for this body; a play() from here on is evaluated before the next capture
    const cur = this.current;
    if (!cur) return;
    const dt = inertialDt(this.scene.getEngine().getDeltaTime() / 1000, this.scene.animationTimeScale);
    const targets = this.inertialTargetsOf(cur);
    const frame = ++this.inertialFrameNo;
    const sw = this.inertialSwitch;
    // SWITCH-ON: the velocity-matched variant (anim.inertialMatchVel, inertialize.ts). Off: AF-1's one-axis offset, exactly as it was.
    const mv = inertialMatchVelOn();
    const late = !!sw?.defer;
    if (sw && late) sw.defer = false;   // P6: LATE SWITCH — captured on the next frame; this frame decays and records as usual
    const capture = !!sw && !late;      // this frame starts the switch's offsets (no decay step on it)
    if (sw && capture) {
      this.inertialSwitch = null;
      this.inertialTracks.forEach((t) => { t.rotOn = false; t.posOn = false; t.dstDue = false; t.toRest = false; t.posToRest = false; });
      const hd = this.inertialHistDt;
      // GAMEPLAY-CLEAN-7 (anim.inertialEndedHold, 1): after a clip that ran to its end they HOLD instead (linear's behaviour there)
      if (inertialAllBonesOn() && !(sw.ended && inertialEndedHoldOn())) {
        // the nodes the body showed last frame that the new clip does not key: ease each from that pose onto its rest
        const keyed = new Set(targets.map((x) => x.n));
        for (const { n, rot } of this.inertialAllTargets()) {
          if (keyed.has(n) || !rot || !n.rotationQuaternion) continue;
          const t = this.inertialTrack(n), rest = this.inertialRest.get(n);
          if (!rest || t.stamp !== frame - 1 || !t.last) continue;
          const { axis, angle } = quatToAxisAngle(quatMulConj(t.last, rest));
          if (angle < 1e-6) continue;
          t.halfLife = sw.halfLife; t.toRest = true; t.rotOn = true;
          t.r3 = [axis[0] * angle, axis[1] * angle, axis[2] * angle]; t.w3 = [0, 0, 0]; t.dstDue = false;
        }
      }
      // ANIM-WIRING: the height a clip took the body to goes back when the next clip has none of its own (one that ended low too)
      if (inertialAllBonesOn() && inertialHipsPosOn()) for (const [n, rest] of this.inertialRestP) {
        if (targets.some((x) => x.n === n && x.pos) || !n.position) continue;
        const t = this.inertialTrack(n);
        if (t.stamp !== frame - 1 || !t.lastP) continue;
        t.pOff = [t.lastP[0] - rest[0], t.lastP[1] - rest[1], t.lastP[2] - rest[2]]; t.pVel = [0, 0, 0]; t.raw0P = null;
        if (Math.hypot(...t.pOff) < 1e-5) continue;
        t.halfLife = sw.halfLife; t.posOn = true; t.posToRest = true;
      }
      for (const { n, rot, pos } of targets) {
        const t = this.inertialTrack(n);
        t.halfLife = sw.halfLife;
        const fresh = t.stamp === frame - 1;   // the body showed this node's pose on the frame before
        const rq = rot ? n.rotationQuaternion : null;
        if (rq && fresh && t.last) {
          const now: Quat = [rq.x, rq.y, rq.z, rq.w];
          const { axis, angle } = quatToAxisAngle(quatMulConj(t.last, now));
          let v0 = 0;
          if (t.prior && hd > 0) {
            const w = quatToAxisAngle(quatMulConj(t.last, t.prior));
            v0 = (w.angle / hd) * (w.axis[0] * axis[0] + w.axis[1] * axis[1] + w.axis[2] * axis[2]);
            v0 = Math.max(-INERTIAL_MAX_ANG_VEL, Math.min(INERTIAL_MAX_ANG_VEL, v0));
          }
          if (angle > 1e-9 || Math.abs(v0) > 1e-9) { t.axis = axis; t.x = angle; t.v = v0; t.rotOn = true; }
          if (mv) {
            // the offset as a 3-D rotation vector; its velocity the OLD motion's full angular velocity (not its share along the offset's
            // axis), the new clip's own velocity taken out one frame later (below), so the body's motion carries across the switch
            t.r3 = [axis[0] * angle, axis[1] * angle, axis[2] * angle];
            t.w3 = [0, 0, 0];
            if (t.prior && hd > 0) {
              const w = quatToAxisAngle(quatMulConj(t.last, t.prior));
              const sp = Math.min(INERTIAL_MAX_ANG_VEL, w.angle / hd);
              t.w3 = [w.axis[0] * sp, w.axis[1] * sp, w.axis[2] * sp];
            }
            t.raw0 = now; t.dstDue = true;
            t.rotOn = angle > 1e-9 || Math.hypot(t.w3[0], t.w3[1], t.w3[2]) > 1e-9;
          }
        }
        const p = pos ? n.position : null;
        if (p && fresh && t.lastP) {
          t.pOff = [t.lastP[0] - p.x, t.lastP[1] - p.y, t.lastP[2] - p.z];
          t.pVel = [0, 0, 0];
          if (t.priorP && hd > 0) {
            for (let i = 0; i < 3; i++) {
              t.pVel[i] = Math.max(-INERTIAL_MAX_LIN_VEL, Math.min(INERTIAL_MAX_LIN_VEL, (t.lastP[i] - t.priorP[i]) / hd));
            }
          }
          t.posOn = true;
          if (mv) { t.raw0P = [p.x, p.y, p.z]; t.dstDue = true; }
        }
      }
    } else if (dt > 0 && !mv) {
      this.inertialTracks.forEach((t) => {
        if (t.rotOn) {
          const s = inertialStep(t.x, t.v, t.halfLife, dt);
          t.x = s.x; t.v = s.v;
          if (Math.abs(t.x) < 1e-7 && Math.abs(t.v) < 1e-6) { t.rotOn = false; t.x = 0; t.v = 0; }
        }
        if (t.posOn) {
          let live = false;
          for (let i = 0; i < 3; i++) {
            const s = inertialStep(t.pOff[i], t.pVel[i], t.halfLife, dt);
            t.pOff[i] = s.x; t.pVel[i] = s.v;
            if (Math.abs(s.x) >= 1e-7 || Math.abs(s.v) >= 1e-6) live = true;
          }
          if (!live) t.posOn = false;
        }
      });
    }
    for (const { n, rot, pos } of targets) {
      const t = this.inertialTrack(n);
      const rq = rot ? n.rotationQuaternion : null;
      // P6, LATE SWITCH: this frame the bones show a pose that is neither clip's (the old one torn down mid-pass, the new one started
      // in it) — 51.6° from the frame before and 60° from the new clip on the hero. Hold the pose the body showed last; the switch is
      // captured against it next frame, from the new clip's real pose.
      const hold = late && t.stamp === frame - 1;
      if (mv && !capture && dt > 0) this.inertialStepMatched(t, hold ? null : rq ?? null, hold ? null : pos ? n.position ?? null : null, dt);
      if (hold && rq && t.last) {
        if (t.bone) { const sq = (t.scratchQ ??= rq.clone()); sq.set(t.last[0], t.last[1], t.last[2], t.last[3]); n.rotationQuaternion = sq; }
        else rq.set(t.last[0], t.last[1], t.last[2], t.last[3]);
      } else if (mv && rq && t.rotOn) {
        const ang = Math.hypot(t.r3[0], t.r3[1], t.r3[2]);
        const ax: [number, number, number] = ang > 1e-12 ? [t.r3[0] / ang, t.r3[1] / ang, t.r3[2] / ang] : [1, 0, 0];
        const q = quatMul(quatFromAxisAngle(ax, ang), [rq.x, rq.y, rq.z, rq.w]);
        if (t.bone) { const sq = (t.scratchQ ??= rq.clone()); sq.set(q[0], q[1], q[2], q[3]); n.rotationQuaternion = sq; }
        else rq.set(q[0], q[1], q[2], q[3]);
      } else if (rq && t.rotOn) {
        const q = quatMul(quatFromAxisAngle(t.axis, t.x), [rq.x, rq.y, rq.z, rq.w]);
        if (t.bone) { const sq = (t.scratchQ ??= rq.clone()); sq.set(q[0], q[1], q[2], q[3]); n.rotationQuaternion = sq; }
        else rq.set(q[0], q[1], q[2], q[3]);
      }
      const p = pos ? n.position : null;
      if (hold && p && t.lastP) {
        if (t.bone) { const sp = (t.scratchP ??= p.clone()); sp.set(t.lastP[0], t.lastP[1], t.lastP[2]); n.position = sp; }
        else p.set(t.lastP[0], t.lastP[1], t.lastP[2]);
      } else if (p && t.posOn) {
        const x = p.x + t.pOff[0], y = p.y + t.pOff[1], z = p.z + t.pOff[2];
        if (t.bone) { const sp = (t.scratchP ??= p.clone()); sp.set(x, y, z); n.position = sp; }
        else p.set(x, y, z);
      }
      const contiguous = t.stamp === frame - 1;
      const shown = rot ? n.rotationQuaternion : null;
      if (shown) { t.prior = contiguous ? t.last : null; t.last = [shown.x, shown.y, shown.z, shown.w]; }
      const sp = pos ? n.position : null;
      if (sp) { t.priorP = contiguous ? t.lastP : null; t.lastP = [sp.x, sp.y, sp.z]; }
      t.stamp = frame;
    }
    // SWITCH-ON (anim.inertialAllBones): keep the pose history of EVERY node a clip of this body keys, not only the current clip's.
    // A clip that keys a subset (the 'guard' capture keys 7 bones, not the legs) left the legs with no history, so the next clip that
    // keys them (guard → guard step / run) had no offset there and the knee jumped 32–62° in one frame (headless, the hero).
    if (inertialAllBonesOn()) {
      const cur = new Set(targets.map((x) => x.n));
      for (const { n, rot, pos } of this.inertialAllTargets()) {
        if (cur.has(n)) continue;
        const t = this.inertialTrack(n);
        const rest = this.inertialRest.get(n), rq = rot ? n.rotationQuaternion : null;
        if (t.toRest && rest && rq) {
          if (!capture && dt > 0) this.inertialStepMatched(t, null, null, dt);
          const a = Math.hypot(t.r3[0], t.r3[1], t.r3[2]);
          const q = t.rotOn && a > 1e-12 ? quatMul(quatFromAxisAngle([t.r3[0] / a, t.r3[1] / a, t.r3[2] / a], a), rest) : rest;
          if (t.bone) { const sq = (t.scratchQ ??= rq.clone()); sq.set(q[0], q[1], q[2], q[3]); n.rotationQuaternion = sq; }
          else rq.set(q[0], q[1], q[2], q[3]);
          if (!t.rotOn) t.toRest = false;
        }
        const contiguous = t.stamp === frame - 1;
        const shown = rot ? n.rotationQuaternion : null;
        if (shown) { t.prior = contiguous ? t.last : null; t.last = [shown.x, shown.y, shown.z, shown.w]; }
        const sp = pos ? n.position : null;
        if (sp) { t.priorP = contiguous ? t.lastP : null; t.lastP = [sp.x, sp.y, sp.z]; }
        t.stamp = frame;
      }
    }
    if (!late) for (const [n, rest] of this.inertialRestP) {
      const t = this.inertialTracks.get(n); if (!t?.posToRest || !n.position) continue;
      // (stepped with its rotation above where the clip, or its way back to rest, turns the hips; on its own where neither does)
      if (mv && !capture && dt > 0 && !t.toRest && !targets.some((x) => x.n === n)) this.inertialStepMatched(t, null, null, dt);
      const o = t.posOn ? t.pOff : [0, 0, 0], x = rest[0] + o[0], y = rest[1] + o[1], z = rest[2] + o[2];
      if (t.bone) { const sp = (t.scratchP ??= n.position.clone()); sp.set(x, y, z); n.position = sp; } else n.position.set(x, y, z);
      t.priorP = t.lastP; t.lastP = [x, y, z];
      if (!t.posOn) t.posToRest = false;
    }
    // P6, PARTIAL CLIPS: a node the current clip does not key (the authored `guard` keys 7 bones; the jab before it keyed the legs)
    // is still shown — frozen at its last value — and the next clip that keys it must blend FROM that. It used to go unrecorded while
    // such a clip played, so the next switch found no fresh pose for it and applied no offset: the right leg 35.7° in one frame on the
    // hero (jab → guard → guard step; linear 4.0°). Every node this body has tracked is recorded every frame.
    this.inertialTracks.forEach((t, n) => {
      if (t.stamp === frame) return;
      const contiguous = t.stamp === frame - 1;
      const shown = n.rotationQuaternion;
      if (shown) { t.prior = contiguous ? t.last : null; t.last = [shown.x, shown.y, shown.z, shown.w]; }
      const sp = t.hips ? n.position : null;
      if (sp) { t.priorP = contiguous ? t.lastP : null; t.lastP = [sp.x, sp.y, sp.z]; }
      t.stamp = frame;
    });
    this.inertialHistDt = dt;
  }

  /** SWITCH-ON: every node any of this body's clips keys (rotation, and the Hips position), rebuilt when a clip is added. */
  private inertialAllCache: { size: number; list: InertialTarget[] } | null = null;
  private inertialAllTargets(): InertialTarget[] {
    if (this.inertialAllCache?.size === this.groups.size) return this.inertialAllCache.list;
    const by = new Map<InertialNode, InertialTarget>();
    this.groups.forEach((g) => { for (const x of this.inertialTargetsOf(g)) { const e = by.get(x.n) ?? { n: x.n, rot: false, pos: false }; e.rot ||= x.rot; e.pos ||= x.pos; by.set(x.n, e); } });
    const list = [...by.values()];
    this.inertialAllCache = { size: this.groups.size, list };
    return list;
  }

  /**
   * SWITCH-ON (anim.inertialMatchVel): one frame of the velocity-matched offset for one node, BEFORE it is applied. On the first frame
   * after a switch, the new clip's own motion over that frame (its raw pose now against its raw pose on the switch frame) is taken out of
   * the offset's velocity — Holden's v₀ = v_old − v_new — so a clip that starts fast (a strike's first frames) does not add its full speed
   * on top of the old motion; the body keeps the speed it had and eases into the new clip's. Then each axis of the rotation vector (and
   * the Hips offset) takes the same critically damped step as AF-1's.
   */
  private inertialStepMatched(t: InertialTrack, rq: InertialQuat | null, p: InertialVec | null, dt: number): void {
    if (t.dstDue) {
      t.dstDue = false;
      if (rq && t.rotOn && t.raw0) {
        const d = quatToAxisAngle(quatMulConj([rq.x, rq.y, rq.z, rq.w], t.raw0));
        const sp = Math.min(INERTIAL_MAX_ANG_VEL, d.angle / dt);
        for (let i = 0; i < 3; i++) t.w3[i] -= d.axis[i] * sp;
        const m = Math.hypot(t.w3[0], t.w3[1], t.w3[2]);
        if (m > INERTIAL_MAX_ANG_VEL) for (let i = 0; i < 3; i++) t.w3[i] *= INERTIAL_MAX_ANG_VEL / m;
      }
      if (p && t.posOn && t.raw0P) {
        const v = [p.x, p.y, p.z];
        for (let i = 0; i < 3; i++) t.pVel[i] = Math.max(-INERTIAL_MAX_LIN_VEL, Math.min(INERTIAL_MAX_LIN_VEL, t.pVel[i] - (v[i] - t.raw0P[i]) / dt));
      }
      t.raw0 = null; t.raw0P = null;
    }
    if (t.rotOn) {
      let live = false;
      for (let i = 0; i < 3; i++) {
        const s = inertialStep(t.r3[i], t.w3[i], t.halfLife, dt);
        t.r3[i] = s.x; t.w3[i] = s.v;
        if (Math.abs(s.x) >= 1e-7 || Math.abs(s.v) >= 1e-6) live = true;
      }
      if (!live) { t.rotOn = false; t.r3 = [0, 0, 0]; t.w3 = [0, 0, 0]; }
    }
    if (t.posOn) {
      let live = false;
      for (let i = 0; i < 3; i++) {
        const s = inertialStep(t.pOff[i], t.pVel[i], t.halfLife, dt);
        t.pOff[i] = s.x; t.pVel[i] = s.v;
        if (Math.abs(s.x) >= 1e-7 || Math.abs(s.v) >= 1e-6) live = true;
      }
      if (!live) t.posOn = false;
    }
  }
}
