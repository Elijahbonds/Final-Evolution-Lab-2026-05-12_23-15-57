// PRESENTATION CAMERAS — the close-up intro, the celebration and the broadcast grade (lane/variety-presentation, 2026-12-08; owner
// 2026-12-08: close the gap to a console basketball game, "variety + presentation". A console sports game is a quality bar only: no
// name, logo, graphic or UI of any game is copied, and none is named in game text).
//
// What was there (vis-foundation-2 A9.12, vis-hoops-court): the walk-in intro (a crane over the venue, then a low shot on the player),
// the dead-ball replays with a depth of field (desktop), the letterbox. What this adds, every part behind its own knob (0 = as before):
//
//   THE INTRO CLOSE-UP (`pres.introCloseUp`). The walk-in's player shot keeps pushing in until it holds the head and shoulders on a
//     longer lens (broadcastShots.HERO_CLOSE), with the background thrown out of focus on desktop and TV (`pres.dof`). Same timing,
//     same skip, same hand-over: the play camera is never touched.
//   THE CELEBRATION (`pres.celebrateCam`). When the player WINS a game, before the result card: a slow orbit in to the winner's face
//     (CELEBRATE_SEC), behind the letterbox, the background soft on desktop and TV. Any press skips it. Never on a loss, never in
//     reduced motion, never on an agent / QA run (they time the end card). The game is already over when it starts (the mode called
//     ctx.end): nothing about the result, the score or the play changes; the card comes up CELEBRATE_SEC later.
//   THE BROADCAST GRADE (`pres.broadcastGrade`). While a presentation shot is on screen (the intro's player shot, a replay, the
//     celebration) the mood's colour grade eases to a broadcast one: a little more contrast and saturation, warm highlights, cool
//     shadows. Uniform writes on the grade the pipeline already runs (ColorCurves + contrast): no define, no compile, every tier that
//     has the grade (the phones' is the same uniforms: the light version is free). Live play keeps the mood's grade exactly.
//   THE BROADCAST TONE CURVE (`pres.broadcastTonemap`, SHIPPED 0): the whole game on desktop and TV on Khronos' PBR Neutral tone
//     mapper instead of ACES (true jersey and skin hues, no ACES hue shift in saturated colours). It changes live play's look, so it
//     ships off for the owner's eye (the A/B is in the lane's evidence).
//
// Modes: the 1v1 and the 3v3 (PRES_MODES). assumption: the other walk-in modes (karts, surf, skate…) keep their intro as it is.

import { ColorCurves, ImageProcessingConfiguration, Vector3 } from '@babylonjs/core';
import type { DefaultRenderingPipeline, Observer, Scene, TargetCamera, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { urlLook, type QualityTier } from './QualityTier';
import { INTRO, smoothstep, yawDir, flatUnit, type IntroKind, type V3 } from './broadcastShots';
import type { ReplayDofHandle } from './ReplayDirector';
import { boneNode } from '../anim/boneLookup';

/** pres.introCloseUp: 0..1, how far the walk-in's player shot pushes in to a close-up (1 = the head and shoulders; 0 = as before). */
export const INTRO_CLOSE_UP = 1;
/** pres.celebrateCam: 0 = no celebration shot (the card at once, as before); 1 = desktop and TV; 2 = phones too (no blur there). */
export const CELEBRATE_CAM = 2;
/** pres.dof: 1 = the intro close-up and the celebration throw the background out of focus (desktop and TV; the replays' own depth of
 *  field is unchanged); 0 = sharp, as before. */
export const PRES_DOF = 1;
/** pres.broadcastGrade: 0..1, how far the grade eases to the broadcast one while a presentation shot is on screen (0 = the mood's). */
export const BROADCAST_GRADE = 1;
/** pres.broadcastTonemap: 1 = desktop and TV draw the whole game on the PBR Neutral tone curve; 0 = ACES, as before. SHIPPED 0. */
export const BROADCAST_TONEMAP = 0;

/** The modes that take these. */
export const PRES_MODES: ReadonlySet<string> = new Set(['onevone', 'threevthree']);

const num = (v: number | null, d: number): number => (v === null || !Number.isFinite(v) ? d : v);
export const readIntroCloseUp = (): number => num(urlLook('pres.introCloseUp'), feel('pres.introCloseUp', INTRO_CLOSE_UP));
export const readCelebrateCam = (): number => num(urlLook('pres.celebrateCam'), feel('pres.celebrateCam', CELEBRATE_CAM));
export const readPresDof = (): number => num(urlLook('pres.dof'), feel('pres.dof', PRES_DOF));
export const readBroadcastGrade = (): number => num(urlLook('pres.broadcastGrade'), feel('pres.broadcastGrade', BROADCAST_GRADE));
export const readBroadcastTonemap = (): number => num(urlLook('pres.broadcastTonemap'), feel('pres.broadcastTonemap', BROADCAST_TONEMAP));

/** The intro's close-up amount for the scene the camera director films (0 outside PRES_MODES). */
export function introCloseUp(modeId?: string | null): number {
  const id = modeId ?? null;
  if (id !== null && !PRES_MODES.has(id)) return 0;
  return Math.max(0, Math.min(1, readIntroCloseUp()));
}

// ── the intro's depth of field and grade ───────────────────────────────────────────────────────────────────────────────

/** Seconds the close-up's blur and grade take to come in once the player shot starts. */
export const PRES_EASE_IN_S = 0.4;

/** Pure: how far the intro's presentation look is in (0..1) at `t` seconds of a `kind` intro, `skip` seconds into a skip (−1 none):
 *  0 over the crane; eases in over PRES_EASE_IN_S once the player shot starts; out over the letterbox's opening (INTRO.outSec) or a
 *  skip's hand-over (INTRO.skipSec). Only the walk-in has a player shot. */
export function introPresK(kind: IntroKind, t: number, skip = -1): number {
  if (kind !== 'walkIn' || t < INTRO.craneSec) return 0;
  const end = INTRO.craneSec + INTRO.heroSec;
  if (t >= end) return 0;
  let k = smoothstep((t - INTRO.craneSec) / PRES_EASE_IN_S) * Math.min(1, (end - t) / INTRO.outSec);
  if (skip >= 0) k *= 1 - smoothstep(skip / INTRO.skipSec);
  return Math.max(0, Math.min(1, k));
}

// ── the celebration ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Seconds the celebration holds the result card back. assumption: long enough to read a face, short of a wait. */
export const CELEBRATE_SEC = 2.8;
/** The shot: a slow orbit from a three-quarter at chest height in to the face. Yaw is measured from the winner's front (rad, + = to
 *  their left as seen from the camera); radius and heights in metres on the standard frame; vertical fov in radians. */
export const CELEBRATE_SHOT = { yaw0: -0.5, yaw1: 0.25, r0: 3.3, r1: 2.0, h0: 1.25, h1: 1.52, target0: 1.3, target1: 1.56, fov0: 0.62, fov1: 0.5 } as const;

export interface CamPose { pos: V3; target: V3; fov: number }

/** Pure: where the celebration camera is `t` seconds in, filming `subject` (the feet) who faces `front` (any ground length). */
export function celebrationPose(t: number, subject: V3, front: V3): CamPose {
  const k = smoothstep(t / CELEBRATE_SEC);
  const L = (a: number, b: number): number => a + (b - a) * k;
  const d = yawDir(flatUnit(front), L(CELEBRATE_SHOT.yaw0, CELEBRATE_SHOT.yaw1));
  const r = L(CELEBRATE_SHOT.r0, CELEBRATE_SHOT.r1);
  return {
    pos: { x: subject.x + d.x * r, y: subject.y + L(CELEBRATE_SHOT.h0, CELEBRATE_SHOT.h1), z: subject.z + d.z * r },
    target: { x: subject.x, y: subject.y + L(CELEBRATE_SHOT.target0, CELEBRATE_SHOT.target1), z: subject.z },
    fov: L(CELEBRATE_SHOT.fov0, CELEBRATE_SHOT.fov1),
  };
}

/** Pure: the celebration's presentation look (blur and grade), in over PRES_EASE_IN_S and held to the cut. */
export function celebrationPresK(t: number): number {
  return t <= 0 ? 0 : smoothstep(t / PRES_EASE_IN_S);
}

/** Pure: does this end take a celebration? A WIN in a PRES_MODES mode, the switch on for the tier, motion allowed, not an agent run. */
export function wantsCelebration(o: { modeId: string; outcome: string; tier: QualityTier | string; travel: boolean; agentRun: boolean; level: number }): boolean {
  if (!PRES_MODES.has(o.modeId) || o.agentRun || !o.travel) return false;
  if (!/^win$/i.test(o.outcome)) return false;
  if (!(o.level >= 0.5)) return false;
  return o.tier !== 'mobile' || o.level >= 1.5;
}

// ── the broadcast grade ───────────────────────────────────────────────────────────────────────────────────────────────

/** The grade a presentation shot eases to: the ColorCurves fields that move, and the contrast multiplier on the mood's. assumption:
 *  "broadcast" by eye — warm highlights, cool shadows, a clean saturation lift; the owner's eye is the judge. */
export const BROADCAST_CURVES = {
  globalSaturation: 14, highlightsHue: 38, highlightsDensity: 16, highlightsSaturation: 6,
  shadowsHue: 212, shadowsDensity: 22, shadowsSaturation: 6,
} as const;
export const BROADCAST_CONTRAST_MUL = 1.07;
type CurveKey = keyof typeof BROADCAST_CURVES;
const CURVE_KEYS = Object.keys(BROADCAST_CURVES) as CurveKey[];

/** Pure: a curve field `k` of the way from the mood's to the broadcast's (hues the short way round the circle). */
export function blendCurve(key: CurveKey, from: number, k: number): number {
  const to = BROADCAST_CURVES[key];
  const t = Math.max(0, Math.min(1, k));
  if (key.endsWith('Hue')) {
    const d = ((((to - from) % 360) + 540) % 360) - 180;
    return (((from + d * t) % 360) + 360) % 360;
  }
  return from + (to - from) * t;
}

// ── the mount ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface PresentationHandle {
  /** Each frame (the harness, after the mode's update and before the render): the intro's blur and grade, a replay's grade. */
  frame(o: { intro: { kind: IntroKind; t: number; skip: number } | null; replaying: boolean; hero: TransformNode | null }): void;
  /** Play the celebration on `hero`; resolves when it ends (CELEBRATE_SEC, a press, or `finish()`). */
  celebrate(hero: TransformNode): Promise<void>;
  /** A celebration is on screen. */
  readonly celebrating: boolean;
  /** The last frame's intro clock (seconds, −1 none) and presentation look (0..1): for the rig and the log. */
  readonly last: { introT: number; k: number };
  /** End a running celebration now (a press, the tab hidden, a teardown). */
  finish(): void;
  dispose(): void;
}

export interface PresentationOpts {
  modeId: string;
  tier: QualityTier;
  camera: TargetCamera;
  pipeline: DefaultRenderingPipeline | null | undefined;
  /** the replays' depth of field (mountReplayDof; null on phones or with no replay) — shared, never disposed here */
  dof: ReplayDofHandle | null;
}

const topOf = (n: TransformNode): TransformNode => { let r = n; while (r.parent) r = r.parent as TransformNode; return r; };

/** Where a body faces: its toes (toe minus foot, both feet, flattened) — a body's root axes are whatever its rig was bound with. */
export function frontOf(root: TransformNode, fallback: V3): V3 {
  try {
    const sk = root.getChildMeshes(false).find((m) => m.skeleton)?.skeleton;
    if (sk) {
      let x = 0, z = 0;
      for (const s of ['Left', 'Right']) {
        const f = boneNode(sk, `${s}Foot`), t = boneNode(sk, `${s}ToeBase`);
        if (!f || !t) continue;
        f.computeWorldMatrix(true); t.computeWorldMatrix(true);
        const a = f.getAbsolutePosition(), b = t.getAbsolutePosition();
        x += b.x - a.x; z += b.z - a.z;
      }
      if (Math.hypot(x, z) > 1e-4) return { x, y: 0, z };
    }
  } catch { /* the fallback */ }
  return fallback;
}

/** Mount the presentation cameras for a mode. Null outside PRES_MODES. */
export function mountPresentation(scene: Scene, o: PresentationOpts): PresentationHandle | null {
  if (!PRES_MODES.has(o.modeId)) return null;
  const ip = o.pipeline?.imageProcessing ?? null;
  const cc: ColorCurves | null = ip && ip.colorCurvesEnabled ? ip.colorCurves : null;
  // the mood's grade, as the pipeline holds it now (the rig set it at mount) — the rest every shot returns to
  const rest = cc ? Object.fromEntries(CURVE_KEYS.map((k) => [k, (cc as unknown as Record<CurveKey, number>)[k]])) as Record<CurveKey, number> : null;
  const ipc = ip ? (ip as unknown as { imageProcessingConfiguration?: ImageProcessingConfiguration }).imageProcessingConfiguration ?? null : null;
  const contrast0 = ip ? ip.contrast : 1;
  let gradeNow = 0, dofLive = false;
  const last = { introT: -1, k: 0 };
  const setContrast = (v: number): void => {
    // like gradeUniform.setGradeExposure: the uniform's field, without the setter's scene-wide re-prepare
    const c = ipc as unknown as { _contrast?: number } | null;
    if (c && typeof c._contrast === 'number') c._contrast = v; else if (ip) ip.contrast = v;
  };
  const grade = (k01: number): void => {
    const k = Math.max(0, Math.min(1, k01)) * Math.max(0, Math.min(1, readBroadcastGrade()));
    if (Math.abs(k - gradeNow) < 1e-3) return;
    gradeNow = k;
    if (cc && rest) for (const key of CURVE_KEYS) (cc as unknown as Record<CurveKey, number>)[key] = blendCurve(key, rest[key], k);
    if (ip) setContrast(contrast0 * (1 + (BROADCAST_CONTRAST_MUL - 1) * k));
  };
  const blur = (k: number, focus: number): void => {
    if (!o.dof || !(readPresDof() >= 0.5)) return;
    if (k > 1e-3) { if (!dofLive) { o.dof.live(true); dofLive = true; } o.dof.set(k, focus); }
    else if (dofLive) { o.dof.set(0, 10); o.dof.live(false); dofLive = false; }
  };
  const headOf = (hero: TransformNode | null, h: number): Vector3 | null => {
    if (!hero) return null;
    const p = topOf(hero).getAbsolutePosition();
    return new Vector3(p.x, p.y + h, p.z);
  };

  let cel: { t: number; hero: TransformNode; obs: Observer<Scene>; done: () => void; saved: { pos: Vector3; target: Vector3; fov: number } } | null = null;
  const stopCel = (): void => {
    const c = cel; if (!c) return;
    cel = null;
    scene.onBeforeRenderObservable.remove(c.obs);
    (scene.metadata ??= {}).felCinematic = 0;
    blur(0, 10); grade(0);
    try { o.camera.position.copyFrom(c.saved.pos); o.camera.setTarget(c.saved.target); o.camera.fov = c.saved.fov; } catch { /* gone */ }
    c.done();
  };

  return {
    frame({ intro, replaying, hero }) {
      if (cel) return;   // the celebration drives its own
      const k = intro ? introPresK(intro.kind, intro.t, intro.skip) * (introCloseUp(o.modeId) > 0 ? 1 : 0) : 0;
      last.introT = intro ? intro.t : -1; last.k = k;
      if (k > 0) {
        const head = headOf(hero, 1.55);
        blur(k, head ? Vector3.Distance(o.camera.position, head) : 3);
      } else blur(0, 10);
      grade(Math.max(k, replaying ? 1 : 0));
    },
    celebrate(hero) {
      if (cel) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const root = topOf(hero);
        const away = o.camera.position.subtract(root.getAbsolutePosition());
        const front = frontOf(root, { x: away.x, y: 0, z: away.z });
        const saved = { pos: o.camera.position.clone(), target: o.camera.getTarget().clone(), fov: o.camera.fov };
        const step = (): void => {
          const c = cel; if (!c) return;
          c.t += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
          if (c.t >= CELEBRATE_SEC) { stopCel(); return; }
          const at = root.getAbsolutePosition();
          const p = celebrationPose(c.t, { x: at.x, y: at.y, z: at.z }, front);
          o.camera.position.set(p.pos.x, p.pos.y, p.pos.z);
          o.camera.setTarget(new Vector3(p.target.x, p.target.y, p.target.z));
          o.camera.fov = p.fov;
          const pk = celebrationPresK(c.t);
          blur(o.tier === 'mobile' ? 0 : pk, Vector3.Distance(o.camera.position, new Vector3(p.target.x, p.target.y, p.target.z)));
          grade(pk);
          (scene.metadata ??= {}).felCinematic = 1;
        };
        cel = { t: 0, hero: root, obs: scene.onBeforeRenderObservable.add(step), done: resolve, saved };
        step();
        console.info(`[FEL-PRES] celebration on ${root.name} (${CELEBRATE_SEC} s)`);
      });
    },
    get celebrating() { return cel !== null; },
    get last() { return last; },
    finish() { stopCel(); },
    dispose() { stopCel(); blur(0, 10); grade(0); },
  };
}

/** Desktop and TV, PRES_MODES, the switch on: draw the game on the PBR Neutral tone curve. Set at mount (a define: the load compiles
 *  it, never a mid-play switch). Returns whether it was set. */
export function applyBroadcastTonemap(pipeline: DefaultRenderingPipeline | null | undefined, modeId: string, tier: QualityTier): boolean {
  if (!pipeline || tier === 'mobile' || !PRES_MODES.has(modeId) || !(readBroadcastTonemap() >= 0.5)) return false;
  pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
  console.info('[FEL-PRES] tone curve: PBR Neutral');
  return true;
}
