/**
 * #24 Dunk, layup and jumper body feel in 1v1 and 3v3 (behind `hoops.shotBodyFeelOn`, default OFF).
 *
 * Isolation: 1v1 and 3v3 in-game dunks, layups and jumpers only. Isolated strictly to 1v1 and 3v3 in-game finishes; zero imports from dunk contest modes. Does not touch `anim.stopPlant`
 * (which stays default 0 awaiting owner GO).
 *
 * Visual only: aligns ball release frame with clip release frame (0-frame gap) and
 * clamps planted-foot slide to <= 1.5 cm/frame (TUNE, matching FootGlide SETTLE_M)
 * through gather, plant and release.
 */
import { Matrix, Vector3, type Observer, type Scene, type Skeleton, type TransformNode } from '@babylonjs/core';
import { findBone } from '../anim/boneLookup';
import { shotBodyFeelOn } from './phase4Switches';

export const SHOT_BODY_MAX_SLIDE_M = 0.015;
export const DEFAULT_CLIP_FPS = 60;

export type ShotBodyKind = 'dunk' | 'layup' | 'jumper';

export interface FootPosXZ {
  x: number;
  z: number;
}

export interface ReleaseFrameAlignment {
  kind: ShotBodyKind;
  clipReleaseFrame: number;
  ballReleaseFrame: number;
  gapFrames: number;
  releaseSec: number;
}

/**
 * Align the ball release frame to the clip's release frame (0-frame gap).
 * When `hoops.shotBodyFeelOn` is OFF, returns the raw unaligned ball frame.
 */
export function alignReleaseFrame(
  kind: ShotBodyKind,
  clipDurationSec: number,
  clipRelease01: number,
  rawBallReleaseSec: number,
  fps = DEFAULT_CLIP_FPS,
  serverOn?: boolean,
): ReleaseFrameAlignment {
  const safeNum = (v: number, fb = 0): number => (Number.isFinite(v) ? v : fb);
  const safeFps = Math.max(1, safeNum(fps, DEFAULT_CLIP_FPS));
  clipDurationSec = safeNum(clipDurationSec, 0);
  clipRelease01 = safeNum(clipRelease01, 0);
  rawBallReleaseSec = safeNum(rawBallReleaseSec, 0);
  const clipReleaseSec = Math.max(0, clipDurationSec * Math.max(0, Math.min(1, clipRelease01)));
  const clipReleaseFrame = Math.round(clipReleaseSec * safeFps);
  if (!shotBodyFeelOn(serverOn)) {
    const rawFrame = Math.round(Math.max(0, rawBallReleaseSec) * safeFps);
    return {
      kind,
      clipReleaseFrame,
      ballReleaseFrame: rawFrame,
      gapFrames: rawFrame - clipReleaseFrame,
      releaseSec: Math.max(0, rawBallReleaseSec),
    };
  }
  return {
    kind,
    clipReleaseFrame,
    ballReleaseFrame: clipReleaseFrame,
    gapFrames: 0,
    releaseSec: clipReleaseFrame / safeFps,
  };
}

/**
 * Clamp planted-foot XZ displacement during gather, plant and release to <= 1.5 cm/frame.
 * When OFF or not planted, returns `next` untouched.
 */
export function clampPlantedFootSlide(
  prev: FootPosXZ,
  next: FootPosXZ,
  planted: boolean,
  maxSlideM = SHOT_BODY_MAX_SLIDE_M,
  serverOn?: boolean,
): FootPosXZ {
  if (!planted || !shotBodyFeelOn(serverOn)) return next;
  if (!Number.isFinite(prev.x) || !Number.isFinite(prev.z) || !Number.isFinite(next.x) || !Number.isFinite(next.z)) return next;
  const safeMax = Number.isFinite(maxSlideM) && maxSlideM >= 0 ? maxSlideM : SHOT_BODY_MAX_SLIDE_M;
  const dx = next.x - prev.x;
  const dz = next.z - prev.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= safeMax || dist < 1e-8) return next;
  const scale = safeMax / dist;
  return { x: prev.x + dx * scale, z: prev.z + dz * scale };
}

/** Measure per-frame slide distance in metres between two foot positions. */
export function footSlideDistanceM(prev: FootPosXZ, next: FootPosXZ): number {
  if (!Number.isFinite(prev.x) || !Number.isFinite(prev.z) || !Number.isFinite(next.x) || !Number.isFinite(next.z)) return 0;
  return Math.hypot(next.x - prev.x, next.z - prev.z);
}


export interface VisualReleaseTiming {
  readonly releaseSec: number;
  readonly releaseFrame: ReleaseFrameAlignment;
  readonly deltaSec: number;
}

/**
 * R3-Q-4: Align drawn ball-release timing to the animation clip's real release frame
 * WITHOUT mutating ShotArc start position, shot timing verdict, or make rules.
 */
export function resolveVisualReleaseTimeSec(
  kind: ShotBodyKind,
  durationSec: number,
  animRelease01: number,
  currentBallReleaseSec: number,
  fps = DEFAULT_CLIP_FPS,
  serverOn?: boolean,
): VisualReleaseTiming {
  const releaseFrame = alignReleaseFrame(
    kind,
    durationSec,
    animRelease01,
    currentBallReleaseSec,
    fps,
    serverOn,
  );
  if (!shotBodyFeelOn(serverOn)) {
    return { releaseSec: currentBallReleaseSec, releaseFrame, deltaSec: 0 };
  }
  return {
    releaseSec: releaseFrame.releaseSec,
    releaseFrame,
    deltaSec: releaseFrame.releaseSec - currentBallReleaseSec,
  };
}

export interface VisualOffsetNode {
  name?: string;
  position: { x: number; z: number };
  parent?: unknown;
}

export interface CharacterVisualLike {
  /** The gameplay root. Never moved; what hangs right under it is the drawn body. */
  root?: unknown;
  visualRoot?: VisualOffsetNode | null;
  bodyRoot?: VisualOffsetNode | null;
  modelRoot?: VisualOffsetNode | null;
  meshes?: readonly (VisualOffsetNode | null | undefined)[];
}

const SKIP_VISUAL_NODE_RE = /(^|[_\-.\s])(eye|eyes|eyelash|brow|teeth|tongue|hair|head|ball|shadow|contact|disc|ring|aura)([_\-.\s]|$)/i;
const PREFER_VISUAL_NODE_RE = /(__root__|visual|body|torso|character|hero|avatar|rig|armature|mesh)/i;

/**
 * R3-Q-4: Select the actual visual body/root-visual node — NEVER blindly picks `meshes[0]`
 * (which is `eyes` in `fel-hero.glb`).
 * lane/hoops-p4-fix: the mesh is only where the search starts. A body is ten or more meshes (a finished one starts with `Body_face`), and moving one of
 * them takes the face off the head; the node under the gameplay root holds them all, and the bones, so the ball in the hand comes along.
 */
export function selectVisualBodyNode(char: CharacterVisualLike | null | undefined): VisualOffsetNode | null {
  if (!char) return null;
  if (char.visualRoot) return char.visualRoot;
  if (char.bodyRoot) return char.bodyRoot;
  if (char.modelRoot) return char.modelRoot;
  const meshes = char.meshes ?? [];
  let fallback: VisualOffsetNode | null = null;
  for (const m of meshes) {
    if (!m || !m.position) continue;
    const n = (m.name ?? '').trim();
    if (n && SKIP_VISUAL_NODE_RE.test(n)) continue;
    if (n && PREFER_VISUAL_NODE_RE.test(n)) return wholeBodyOf(m, char.root);
    if (!fallback) fallback = m;
  }
  return fallback && wholeBodyOf(fallback, char.root);
}
/** The node right under the gameplay root that holds `m`; `m` itself when the way up does not lead there. */
function wholeBodyOf(m: VisualOffsetNode, root: unknown): VisualOffsetNode {
  if (!root) return m;
  for (let n: VisualOffsetNode | null = m; n; n = (n.parent ?? null) as VisualOffsetNode | null) if (n.parent === root && n.position) return n;
  return m;
}

export interface VisualFootSlideClamper {
  apply(
    visualNode: VisualOffsetNode | null | undefined,
    prevRootXZ: { x: number; z: number },
    nextRootXZ: { x: number; z: number },
    parentYawRad: number,
    planted: boolean,
    serverOn?: boolean,
  ): { localDx: number; localDz: number; clamped: boolean };
  reset(): void;
  dispose(): void;
}

/**
 * R3-Q-4: Visual foot-slide clamper on the real visual body node ONLY.
 * - Never mutates gameplay root position (bit-identical ON vs OFF).
 * - Transforms world-space XZ delta into the visual node's local space using parent yaw.
 * - Saves the node's base local (x, z) and restores it cleanly when OFF, unplanted, reset(), or dispose().
 */
export function createVisualFootSlideClamper(): VisualFootSlideClamper {
  let activeNode: VisualOffsetNode | null = null;
  let baseX = 0;
  let baseZ = 0;

  const restore = (): void => {
    if (activeNode && activeNode.position) {
      activeNode.position.x = baseX;
      activeNode.position.z = baseZ;
    }
    activeNode = null;
  };

  return {
    apply(visualNode, prevRootXZ, nextRootXZ, parentYawRad, planted, serverOn) {
      if (!visualNode || !planted || !shotBodyFeelOn(serverOn)) {
        restore();
        return { localDx: 0, localDz: 0, clamped: false };
      }
      if (activeNode !== visualNode) {
        restore();
        activeNode = visualNode;
        baseX = visualNode.position.x;
        baseZ = visualNode.position.z;
      }
      const clamped = clampPlantedFootSlide(prevRootXZ, nextRootXZ, true, SHOT_BODY_MAX_SLIDE_M, serverOn);
      const dxW = clamped.x - nextRootXZ.x;
      const dzW = clamped.z - nextRootXZ.z;
      if (Math.abs(dxW) > 1e-6 || Math.abs(dzW) > 1e-6) {
        const yaw = Number.isFinite(parentYawRad) ? parentYawRad : 0;
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        const rawLocalX = dxW * c - dzW * s;
        const rawLocalZ = dxW * s + dzW * c;
        const localDx = Math.max(-0.12, Math.min(0.12, rawLocalX));
        const localDz = Math.max(-0.12, Math.min(0.12, rawLocalZ));
        visualNode.position.x = baseX + localDx;
        visualNode.position.z = baseZ + localDz;
        return { localDx, localDz, clamped: true };
      }
      visualNode.position.x = baseX;
      visualNode.position.z = baseZ;
      return { localDx: 0, localDz: 0, clamped: false };
    },
    reset: restore,
    dispose: restore,
  };
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface VisualReleaseBlender {
  begin(
    kind: ShotBodyKind,
    handPos: Readonly<Vec3Like>,
    durationSec: number,
    animRelease01: number,
    currentBallReleaseSec: number,
    fps?: number,
    serverOn?: boolean,
  ): VisualReleaseTiming;
  applyToDrawnBall(dt: number, drawnBallPos: Vec3Like, serverOn?: boolean): boolean;
  /** After `begin`: while the ball is held it stays in the hand that let it go, as that hand is drawn (the nearest one of `bodies`). Does nothing when `begin` started nothing. */
  follow(scene: Scene, ball: TransformNode, bodies: readonly { skeleton: Skeleton }[]): boolean;
  isActive(): boolean;
  reset(): void;
  dispose(): void;
}

/**
 * R4-Q-4 (Option a): Visual-only drawn-ball release hold & hand-to-arc blend for jumpers, layups, and dunks.
 * - Never mutates ShotArc start position, arc velocity/flight, shot timing, or make verdicts.
 * - When OFF, stays inactive so drawnBallPos is bit-identical to the arc / flush position.
 * - lane/hoops-p4-fix: `follow` ties the held ball to the hand. It was held at the point where the arc began, in the air, and the hand went on
 *   through it (10 cm deep in a jump shot in the running 1v1).
 * - When ON, holds the drawn ball at the shooter's hand until the clip's real releaseSec
 *   and smoothly blends into the already-running arc/flush position over 60 ms.
 */
/** Farther than this from every hand, the ball was not let go by one (m, wrist to the ball's middle): it is held where the arc began, as before. */
export const HAND_REACH_M = 0.4;

export function createVisualReleaseBlender(): VisualReleaseBlender {
  let active = false;
  let elapsedSec = 0;
  let holdSec = 0;
  const BLEND_SEC = 0.06;
  let hx = 0;
  let hy = 0;
  let hz = 0;
  let ride: { scene: Scene; obs: Observer<never> | null } | null = null;
  const letRide = (): void => { if (ride) ride.scene.onBeforeCameraRenderObservable.remove(ride.obs as never); ride = null; };

  const clear = (): void => {
    letRide();
    active = false;
    elapsedSec = 0;
    holdSec = 0;
  };

  return {
    begin(kind, handPos, durationSec, animRelease01, currentBallReleaseSec, fps = DEFAULT_CLIP_FPS, serverOn) {
      const timing = resolveVisualReleaseTimeSec(
        kind,
        durationSec,
        animRelease01,
        currentBallReleaseSec,
        fps,
        serverOn,
      );
      if (!shotBodyFeelOn(serverOn)) {
        clear();
        return timing;
      }
      hx = Number.isFinite(handPos.x) ? handPos.x : 0;
      hy = Number.isFinite(handPos.y) ? handPos.y : 0;
      hz = Number.isFinite(handPos.z) ? handPos.z : 0;
      const gap = Math.abs(timing.deltaSec);
      holdSec = Math.max(0.03, Math.min(0.14, gap > 1e-4 ? gap : 0.05));
      elapsedSec = 0;
      active = true;
      return timing;
    },
    applyToDrawnBall(dt, drawnBallPos, serverOn) {
      if (!active || !shotBodyFeelOn(serverOn)) {
        if (active && !shotBodyFeelOn(serverOn)) clear();
        return false;
      }
      const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
      elapsedSec += step;
      if (elapsedSec < holdSec) {
        drawnBallPos.x = hx;
        drawnBallPos.y = hy;
        drawnBallPos.z = hz;
        return true;
      }
      const blendT = (elapsedSec - holdSec) / BLEND_SEC;
      if (blendT < 1) {
        const u = blendT * blendT * (3 - 2 * blendT);
        drawnBallPos.x = hx + (drawnBallPos.x - hx) * u;
        drawnBallPos.y = hy + (drawnBallPos.y - hy) * u;
        drawnBallPos.z = hz + (drawnBallPos.z - hz) * u;
        return true;
      }
      clear();
      return false;
    },
    follow(scene, ball, bodies) {
      letRide(); if (!active || !shotBodyFeelOn()) return false;
      const at = new Vector3(hx, hy, hz); let hand: TransformNode | null = null, near = HAND_REACH_M;
      for (const b of bodies) for (const n of ['LeftHand', 'RightHand']) { const t = findBone(b.skeleton, n)?.getTransformNode() ?? null; if (!t) continue; t.computeWorldMatrix(true); const d = Vector3.Distance(at, t.getAbsolutePosition()); if (d < near) { near = d; hand = t; } }
      if (!hand) return false;
      const node = hand, local = Vector3.TransformCoordinates(at, Matrix.Invert(node.getWorldMatrix())), now = new Vector3();
      // drawn only: after the arms are posed and before the picture, so the ball is where the hand is in this frame; the arc has its own clock and place
      ride = { scene, obs: scene.onBeforeCameraRenderObservable.add(() => {
        if (!active || elapsedSec >= holdSec || ball.parent) { letRide(); return; }
        node.computeWorldMatrix(true); Vector3.TransformCoordinatesToRef(local, node.getWorldMatrix(), now); hx = now.x; hy = now.y; hz = now.z; ball.position.copyFrom(now); ball.computeWorldMatrix(true);
      }) as never };
      return true;
    },
    isActive: () => active,
    reset: clear,
    dispose: clear,
  };
}
