/**
 * #23 Rim, backboard and net response (behind `hoops.rimNetFeelOn`, default OFF).
 *
 * Visual and audio only: maps every RimPlayKind into four distinct responses
 * (swish, rim-in, rim-out, glass) without touching HoopJuice, RimPhysics, RimPlay,
 * courtDims, NetExit, or courtPhysical.
 */
import type { RimPlayKind } from '../core/RimPlay';
import { RIM_HEIGHT_M, RIM_RADIUS } from '../core/courtDims';
import { rimNetFeelOn } from './phase4Switches';

export type RimNetBucket = 'swish' | 'rim_in' | 'rim_out' | 'glass';

export interface RimNetResponse {
  bucket: RimNetBucket;
  /** Downward whip impulse on the drawn cloth net (m/s). */
  netDownImpulse: number;
  /** Lateral net push along X/Z toward the ball's drop side (m/s). */
  netLateralImpulseX: number;
  netLateralImpulseZ: number;
  /** Swing tail multiplier on the drawn cloth. */
  netSwingGain: number;
  /** Audio multipliers (existing rattle / glass kiss sounds). */
  allowIronSound: boolean;
  ironRingVolume: number;
  ironRingPitch: number;
  glassThudVolume: number;
}

export interface BallSample {
  x: number;
  y: number;
  z: number;
}

export interface PassThroughReport {
  ok: boolean;
  rimPenetrationCount: number;
  netSideCrossCount: number;
  maxRimPenetrationM: number;
}

const RIM_IN_KINDS: ReadonlySet<RimPlayKind> = new Set<RimPlayKind>([
  'roll_in',
  'rattle_in',
  'back_iron_in',
  'roll_around_in',
]);

export function classifyRimNetBucket(kind: RimPlayKind): RimNetBucket {
  if (kind === 'swish') return 'swish';
  if (kind === 'glass_out') return 'glass';
  if (RIM_IN_KINDS.has(kind)) return 'rim_in';
  return 'rim_out';
}

/**
 * Distinct visual and audio response per rim-play kind.
 * Returns null when `hoops.rimNetFeelOn` is OFF so callers keep today's path unchanged.
 */
export function rimNetResponseFor(
  kind: RimPlayKind,
  dropSideX = 0,
  dropSideZ = 0,
  serverOn?: boolean,
): RimNetResponse | null {
  if (!rimNetFeelOn(serverOn)) return null;
  const bucket = classifyRimNetBucket(kind);
  const sideLen = Math.hypot(dropSideX, dropSideZ);
  const sx = sideLen > 1e-4 ? dropSideX / sideLen : 0;
  const sz = sideLen > 1e-4 ? dropSideZ / sideLen : 0;

  if (bucket === 'swish') {
    return {
      bucket,
      netDownImpulse: 2.4,
      netLateralImpulseX: sx * 0.15,
      netLateralImpulseZ: sz * 0.15,
      netSwingGain: 1.35,
      allowIronSound: false,
      ironRingVolume: 0,
      ironRingPitch: 1.0,
      glassThudVolume: 0,
    };
  }
  if (bucket === 'rim_in') {
    return {
      bucket,
      netDownImpulse: 1.4,
      netLateralImpulseX: sx * 1.15,
      netLateralImpulseZ: sz * 1.15,
      netSwingGain: 0.95,
      allowIronSound: true,
      ironRingVolume: 0.3,
      ironRingPitch: 1.02,
      glassThudVolume: 0,
    };
  }
  if (bucket === 'glass') {
    return {
      bucket,
      netDownImpulse: 0,
      netLateralImpulseX: 0,
      netLateralImpulseZ: 0,
      netSwingGain: 0,
      allowIronSound: false,
      ironRingVolume: 0,
      ironRingPitch: 0.9,
      glassThudVolume: 0.55,
    };
  }
  return {
    bucket: 'rim_out',
    netDownImpulse: 0.15,
    netLateralImpulseX: sx * 0.1,
    netLateralImpulseZ: sz * 0.1,
    netSwingGain: 0.15,
    allowIronSound: true,
    ironRingVolume: 0.46,
    ironRingPitch: 0.92,
    glassThudVolume: 0,
  };
}

/**
 * Geometric no-pass-through check for sampled ball trajectories:
 * 1. Ball centre stays outside the iron torus tube (minor radius `tubeRadiusM`).
 * 2. Ball does not cross the net's side surface except downward through the ring on a make.
 */
export function checkBallNoPassThrough(
  samples: readonly BallSample[],
  opts: {
    rimCenter?: BallSample;
    rimRadiusM?: number;
    tubeRadiusM?: number;
    ballRadiusM?: number;
    netLengthM?: number;
    made: boolean;
  },
): PassThroughReport {
  const rim = opts.rimCenter ?? { x: 0, y: RIM_HEIGHT_M, z: -0.6 };
  const rimR = opts.rimRadiusM ?? RIM_RADIUS;
  const tubeR = opts.tubeRadiusM ?? 0.01;
  const ballR = opts.ballRadiusM ?? 0.12;
  const netLen = opts.netLengthM ?? 0.45;
  const eps = 0.002;

  let rimPenetrationCount = 0;
  let netSideCrossCount = 0;
  let maxRimPenetrationM = 0;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const radial = Math.hypot(s.x - rim.x, s.z - rim.z);
    const dy = s.y - rim.y;
    const distToTube = Math.hypot(radial - rimR, dy);
    const minClear = tubeR + ballR - eps;
    if (distToTube < minClear) {
      rimPenetrationCount++;
      maxRimPenetrationM = Math.max(maxRimPenetrationM, minClear - distToTube);
    }

    if (i > 0) {
      const p = samples[i - 1];
      const inNetY = s.y < rim.y - 0.02 && s.y > rim.y - netLen;
      const prevInNetY = p.y < rim.y - 0.02 && p.y > rim.y - netLen;
      if (inNetY && prevInNetY) {
        const netRAtY = rimR * (1 - 0.35 * ((rim.y - s.y) / netLen));
        const prevR = Math.hypot(p.x - rim.x, p.z - rim.z);
        const crossedWall = (prevR > netRAtY + ballR && radial < netRAtY - eps)
          || (prevR < netRAtY - eps && radial > netRAtY + ballR);
        if (crossedWall && !(opts.made && s.y < p.y)) {
          netSideCrossCount++;
        }
      }
    }
  }

  return {
    ok: rimPenetrationCount === 0 && netSideCrossCount === 0,
    rimPenetrationCount,
    netSideCrossCount,
    maxRimPenetrationM,
  };
}


export interface RimNetFeelHandle {
  apply: (kind: RimPlayKind | 'backboard', ballDropX?: number, ballDropZ?: number) => RimNetResponse | null;
  dispose: () => void;
  readonly lastKind: RimPlayKind | null;
  readonly lastResponse: RimNetResponse | null;
  readonly netImpulseActive: boolean;
  readonly glassPulseActive: boolean;
}

interface LikeNetMesh {
  name?: string;
  scaling?: { x: number; y: number; z: number };
  position?: { x: number; y: number; z: number };
}

interface LikeNetScene {
  meshes?: readonly LikeNetMesh[];
  onBeforeRenderObservable?: {
    add: (fn: () => void) => unknown;
    remove: (obs: never) => unknown;
  };
  getEngine?: () => { getDeltaTime?: () => number } | null;
}

/**
 * Mounts visual net-impulse & glass-backboard response driven by rimNetResponseFor(kind)
 * without touching HoopJuice, RimPhysics, RimPlay, courtDims, NetExit, or courtPhysical.
 */
export function mountRimNetFeel(
  scene: LikeNetScene | null | undefined,
  _rimPos?: { x: number; y: number; z: number } | null,
  serverOn?: boolean,
): RimNetFeelHandle {
  let lastKind: RimPlayKind | null = null;
  let lastResponse: RimNetResponse | null = null;
  let netTimer = 0;
  let netDuration = 0.28;
  let glassTimer = 0;
  const GLASS_DURATION = 0.14;

  const findMesh = (matcher: (n: string) => boolean): LikeNetMesh | null => {
    const meshes = scene?.meshes;
    if (!meshes) return null;
    for (const m of meshes) {
      const n = (m.name ?? '').toLowerCase();
      if (matcher(n)) return m;
    }
    return null;
  };

  let netMesh = findMesh((n) => n.includes('net') && !n.includes('planet') && !n.includes('magnet'));
  let glassMesh = findMesh((n) => n.includes('backboard') || n.includes('glass'));
  const baseNetScaleY = netMesh?.scaling?.y ?? 1;
  const baseNetPosX = netMesh?.position?.x ?? 0;
  const baseNetPosZ = netMesh?.position?.z ?? 0;
  const baseGlassScaleZ = glassMesh?.scaling?.z ?? 1;

  const stepOnce = (): void => {
    if (!rimNetFeelOn(serverOn)) return;
    const rawDt = scene?.getEngine?.()?.getDeltaTime?.() ?? 16.67;
    const dt = Math.min(0.05, Math.max(1 / 120, (Number.isFinite(rawDt) ? rawDt : 16.67) / 1000));
    if (netTimer > 0 && lastResponse) {
      netTimer = Math.max(0, netTimer - dt);
      if (!netMesh) netMesh = findMesh((n) => n.includes('net') && !n.includes('planet') && !n.includes('magnet'));
      if (netMesh?.scaling && netMesh.position) {
        const u = netTimer / Math.max(0.01, netDuration);
        const damp = u * Math.sin(u * Math.PI * 2.5);
        netMesh.scaling.y = baseNetScaleY * (1 + 0.04 * Math.min(4, Math.abs(lastResponse.netDownImpulse)) * u);
        netMesh.position.x = baseNetPosX + lastResponse.netLateralImpulseX * 0.03 * damp;
        netMesh.position.z = baseNetPosZ + lastResponse.netLateralImpulseZ * 0.03 * damp;
        if (netTimer === 0) {
          netMesh.scaling.y = baseNetScaleY;
          netMesh.position.x = baseNetPosX;
          netMesh.position.z = baseNetPosZ;
        }
      }
    }
    if (glassTimer > 0) {
      glassTimer = Math.max(0, glassTimer - dt);
      if (!glassMesh) glassMesh = findMesh((n) => n.includes('backboard') || n.includes('glass'));
      if (glassMesh?.scaling) {
        const u = glassTimer / GLASS_DURATION;
        glassMesh.scaling.z = baseGlassScaleZ * (1 + 0.025 * Math.sin(u * Math.PI));
        if (glassTimer === 0) glassMesh.scaling.z = baseGlassScaleZ;
      }
    }
  };

  const obs = scene?.onBeforeRenderObservable?.add(stepOnce) ?? null;

  return {
    apply(kind, ballDropX = 0, ballDropZ = 0) {
      if (!rimNetFeelOn(serverOn)) return null;
      const resolvedKind: RimPlayKind = kind === 'backboard' ? 'glass_out' : kind;
      const resp = rimNetResponseFor(resolvedKind, ballDropX, ballDropZ, serverOn);
      if (!resp) return null;
      lastKind = resolvedKind;
      lastResponse = resp;
      if (Math.abs(resp.netDownImpulse) > 0 || Math.abs(resp.netLateralImpulseX) > 0 || Math.abs(resp.netLateralImpulseZ) > 0) {
        netDuration = resp.bucket === 'swish' ? 0.34 : 0.24;
        netTimer = netDuration;
      }
      if (resp.bucket === 'glass' || resp.glassThudVolume > 0) {
        glassTimer = GLASS_DURATION;
      }
      return resp;
    },
    dispose() {
      if (obs && scene?.onBeforeRenderObservable) {
        scene.onBeforeRenderObservable.remove(obs as never);
      }
      if (netMesh?.scaling && netMesh.position) {
        netMesh.scaling.y = baseNetScaleY;
        netMesh.position.x = baseNetPosX;
        netMesh.position.z = baseNetPosZ;
      }
      if (glassMesh?.scaling) glassMesh.scaling.z = baseGlassScaleZ;
      netTimer = 0;
      glassTimer = 0;
    },
    get lastKind() { return lastKind; },
    get lastResponse() { return lastResponse; },
    get netImpulseActive() { return netTimer > 0; },
    get glassPulseActive() { return glassTimer > 0; },
  };
}
