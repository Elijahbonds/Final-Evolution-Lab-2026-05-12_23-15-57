import { resolveVisualReleaseTimeSec, selectVisualBodyNode, createVisualFootSlideClamper, createVisualReleaseBlender } from '../hoops/shotBodyFeel';
import { resolve } from 'path';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, afterEach, beforeEach } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import {
  setHoopsPhase4ServerFlags,
  resetHoopsPhase4ServerFlags,
} from '../hoops/phase4Switches';
import {
  mountHandChangeSmooth,
  allowRestAutoCross,
  quatAngleDeg,
  HAND_CHANGE_MAX_ARM_TURN_DEG,
} from '../anim/handChangeSmooth';
import {
  resolveContactReaction,
  mountContactReactVaried,
} from '../hoops/contactReactVaried';
import { mountRimNetFeel } from '../hoops/rimNetFeel';
import {
  alignReleaseFrame,
  clampPlantedFootSlide,
  footSlideDistanceM,
  SHOT_BODY_MAX_SLIDE_M,
} from '../hoops/shotBodyFeel';

function makeMockScene() {
  const callbacks: Array<() => void> = [];
  const netMesh = { name: 'hoop_net_cloth', scaling: { x: 1, y: 1, z: 1 }, position: { x: 0, y: 2.8, z: 0 } };
  const glassMesh = { name: 'hoop_backboard_glass', scaling: { x: 1, y: 1, z: 1 }, position: { x: 0, y: 3.3, z: -0.4 } };
  return {
    meshes: [netMesh, glassMesh],
    netMesh,
    glassMesh,
    onBeforeRenderObservable: {
      add(fn: () => void) { callbacks.push(fn); return fn; },
      remove(obs: unknown) { const i = callbacks.indexOf(obs as () => void); if (i >= 0) callbacks.splice(i, 1); },
    },
    getEngine: () => ({ getDeltaTime: () => 16.67 }),
    step(frames = 1) { for (let i = 0; i < frames; i++) callbacks.forEach((fn) => fn()); },
  };
}

function makeMockSkeleton() {
  const mk = (name: string) => {
    const node = {
      name,
      rotation: { x: 0, y: 0, z: 0 },
      rotationQuaternion: { x: 0, y: 0, z: 0, w: 1, set(x: number, y: number, z: number, w: number) { this.x = x; this.y = y; this.z = z; this.w = w; } },
    };
    return { name, node, getTransformNode: () => node };
  };
  const bones = [
    mk('mixamorig:Spine1'),
    mk('mixamorig:LeftArm'),
    mk('mixamorig:LeftForeArm'),
    mk('mixamorig:RightArm'),
    mk('mixamorig:RightForeArm'),
  ];
  return { bones, byName: Object.fromEntries(bones.map((b) => [b.name, b.node])) };
}

// these ship 1 since 2026-12-30: every case here starts with them at 0, and turns on what it is about with the server flags
beforeEach(() => { setFeelUser(true); setFeelSession(null); for (const id of ['handChangeSmoothOn', 'contactReactVariedOn', 'swatLiveBoardOn', 'threePtSkillShotOn', 'rimNetFeelOn', 'shotBodyFeelOn']) setFeelOverride(`hoops.${id}`, 0); });
afterEach(() => resetFeelForTests());

describe('Phase 4 Hoops r2 runtime wiring integration (Q-1 .. Q-4, N-1, N-2)', () => {
  afterEach(() => {
    resetHoopsPhase4ServerFlags();
  });

  it('Q-1 (#19): mountHandChangeSmooth applies carry-led crossing when ON, skips when OFF, and gates allowRestAutoCross', () => {
    // N-1: allowRestAutoCross returns true when switch is OFF, enforces 1.5 s gap when ON
    expect(allowRestAutoCross(0.1, 0.2)).toBe(true);
    setHoopsPhase4ServerFlags({ handChangeSmoothOn: true });
    expect(allowRestAutoCross(0.1, 0.2)).toBe(false);
    expect(allowRestAutoCross(0.1, 1.6)).toBe(true);

    const scene = makeMockScene();
    const skel = makeMockSkeleton();
    let hand: 'Left' | 'Right' = 'Right';
    let timeSec = 10;
    const h = mountHandChangeSmooth({
      scene,
      skeleton: skel,
      readCarry: () => ({ active: true, hand, speedMps: 2.5, timeSec }),
    });

    scene.step(1); // seed Right
    hand = 'Left';
    timeSec = 10.05;
    const before = { ...skel.byName['mixamorig:RightArm'].rotationQuaternion };
    scene.step(3);
    const after = skel.byName['mixamorig:RightArm'].rotationQuaternion;

    expect(h.crossings).toBe(1);
    expect(h.lastWeights).not.toBeNull();
    const deg = quatAngleDeg([before.x, before.y, before.z, before.w], [after.x, after.y, after.z, after.w]);
    expect(deg).toBeGreaterThan(0);
    expect(deg).toBeLessThanOrEqual(HAND_CHANGE_MAX_ARM_TURN_DEG * 3 + 1e-3);
    h.dispose();

    const oneSrc = readFileSync(path.join(process.cwd(), 'lib/babylon/modes/OneVOneMode.ts'), 'utf8');
    const threeSrc = readFileSync(path.join(process.cwd(), 'lib/babylon/modes/ThreeVThreeMode.ts'), 'utf8');
    expect(oneSrc).toContain('mountHandChangeSmooth(');
    expect(threeSrc).toContain('mountHandChangeSmooth(');
  });

  it('Q-2 (#20): mountContactReactVaried drives directional spine/forearm pose deltas on impacted body when ON', () => {
    setHoopsPhase4ServerFlags({ contactReactVariedOn: true });
    const scene = makeMockScene();
    const skel = makeMockSkeleton();
    const h = mountContactReactVaried({ scene, skeleton: skel });

    const leftHit = resolveContactReaction({ x: -1, z: 0 }, { x: 0, z: 0 }, 0, 5.2, 4.0);
    expect(leftHit).not.toBeNull();
    h.trigger(leftHit);
    scene.step(2);

    const spineQ = skel.byName['mixamorig:Spine1'].rotationQuaternion;
    expect(quatAngleDeg([0, 0, 0, 1], [spineQ.x, spineQ.y, spineQ.z, spineQ.w])).toBeGreaterThan(0);
    expect(h.lastPose).not.toBeNull();
    h.dispose();

    const oneSrc = readFileSync(path.join(process.cwd(), 'lib/babylon/modes/OneVOneMode.ts'), 'utf8');
    const threeSrc = readFileSync(path.join(process.cwd(), 'lib/babylon/modes/ThreeVThreeMode.ts'), 'utf8');
    expect(oneSrc).toContain('mountContactReactVaried(');
    expect(threeSrc).toContain('mountContactReactVaried(');
  });

  it('Q-3 (#23): mountRimNetFeel drives distinct swish / rattle_in / rim_out / backboard net & glass responses', () => {
    const scene = makeMockScene();
    const h = mountRimNetFeel(scene, { x: 0, y: 3.05, z: 0 });
    expect(h.apply('swish')).toBeNull();

    setHoopsPhase4ServerFlags({ rimNetFeelOn: true });
    const swish = h.apply('swish');
    expect(swish?.allowIronSound).toBe(false);
    expect(h.netImpulseActive).toBe(true);
    scene.step(2);
    expect(scene.netMesh.scaling.y).toBeGreaterThan(1);

    const glass = h.apply('backboard');
    expect(glass?.bucket).toBe('glass');
    expect(glass?.glassThudVolume).toBeGreaterThan(0);
    expect(h.glassPulseActive).toBe(true);
    scene.step(1);
    expect(scene.glassMesh.scaling.z).toBeGreaterThan(1);

    const rattle = h.apply('rattle_in');
    const rimOut = h.apply('rim_out');
    expect(rattle?.allowIronSound).toBe(true);
    expect(rimOut?.allowIronSound).toBe(true);
    expect(rimOut?.ironRingVolume).not.toBe(rattle?.ironRingVolume);
    h.dispose();

    const oneSrc = readFileSync(path.join(process.cwd(), 'lib/babylon/modes/OneVOneMode.ts'), 'utf8');
    const threeSrc = readFileSync(path.join(process.cwd(), 'lib/babylon/modes/ThreeVThreeMode.ts'), 'utf8');
    expect(oneSrc).toContain('mountRimNetFeel(');
    expect(threeSrc).toContain('mountRimNetFeel(');
    expect(oneSrc).toContain("rimNetFeel?.apply('backboard')");
    expect(threeSrc).toContain("rimNetFeel?.apply('backboard')");
  });

  it('Q-4 (#24) + N-2: alignReleaseFrame & clampPlantedFootSlide wired in 1v1 and 3v3 with NaN guards', () => {
    setHoopsPhase4ServerFlags({ shotBodyFeelOn: true });
    for (const kind of ['jumper', 'layup', 'dunk'] as const) {
      const a = alignReleaseFrame(kind, 0.6, 0.55, 0.45);
      expect(a.gapFrames).toBe(0);
    }
    const clamped = clampPlantedFootSlide({ x: 0, z: 0 }, { x: 0.25, z: 0 }, true);
    expect(footSlideDistanceM({ x: 0, z: 0 }, clamped)).toBeLessThanOrEqual(SHOT_BODY_MAX_SLIDE_M + 1e-6);

    // N-2 NaN guards
    const nanAlign = alignReleaseFrame('jumper', Number.NaN, Number.NaN, Number.NaN, Number.NaN);
    expect(Number.isFinite(nanAlign.releaseSec)).toBe(true);
    expect(footSlideDistanceM({ x: Number.NaN, z: 0 }, { x: 1, z: 0 })).toBe(0);

    const oneSrc = readFileSync(path.join(process.cwd(), 'lib/babylon/modes/OneVOneMode.ts'), 'utf8');
    const threeSrc = readFileSync(path.join(process.cwd(), 'lib/babylon/modes/ThreeVThreeMode.ts'), 'utf8');
    expect(oneSrc).toContain('ballReleaseBlender.begin(');
    expect(oneSrc).toContain('meFootClamper.apply(');
    expect(threeSrc).toContain('ballReleaseBlender.begin(');
    expect(threeSrc).toContain('meFootClamper.apply(');
  });
});


describe('Phase 4 r3 closeout: R2-Q-4, R2-Q-5, N-5, N-8', () => {
  it('R2-Q-4 -> R3-Q-4: resolveVisualReleaseTimeSec & createVisualFootSlideClamper leave gameplay root & ShotArc start bit-identical ON vs OFF', () => {
    const offRel = resolveVisualReleaseTimeSec('jumper', 0.6, 0.55, 0.20, 60, false);
    expect(offRel.releaseSec).toBe(0.20);
    expect(offRel.deltaSec).toBe(0);

    const onRel = resolveVisualReleaseTimeSec('jumper', 0.6, 0.55, 0.20, 60, true);
    expect(onRel.releaseFrame.gapFrames).toBe(0);
    expect(onRel.releaseSec).toBeCloseTo(0.33, 2);

    const gameplayRootOff = { x: 1.5, z: 2.0 };
    const gameplayRootOn = { x: 1.5, z: 2.0 };
    const visualMeshOff = { name: 'hero_body', position: { x: 0, z: 0 } };
    const visualMeshOn = { name: 'hero_body', position: { x: 0, z: 0 } };
    const prevXZ = { x: 1.0, z: 2.0 };

    const cOff = createVisualFootSlideClamper();
    const cOn = createVisualFootSlideClamper();
    cOff.apply(visualMeshOff, prevXZ, gameplayRootOff, 0, true, false);
    cOn.apply(visualMeshOn, prevXZ, gameplayRootOn, 0, true, true);
    expect(gameplayRootOn).toEqual(gameplayRootOff);
    expect(visualMeshOff.position).toEqual({ x: 0, z: 0 });
    expect(visualMeshOn.position.x).not.toBe(0);

    const airRes = cOn.apply(visualMeshOn, prevXZ, gameplayRootOn, 0, false, true);
    expect(airRes.clamped).toBe(false);
    expect(visualMeshOn.position).toEqual({ x: 0, z: 0 });
  });

  it('R2-Q-5: threePointSkillShot OFF restores exact r1 formula (0.97 cap on perfect, powerBonus only on good)', async () => {
    const { Vector3 } = await import('@babylonjs/core');
    const { SHOT_QUALITY_PCT } = await import('../core/BasketballCore');
    const { resolveThreePointShot } = await import('./threePointSkillShot');
    const rim = new Vector3(0, 3.05, -7.5);
    const toShooter = new Vector3(0, 0, 1);

    const perfectRes = resolveThreePointShot({
      rim, toShooter, quality: 'perfect', offsetSec: 0, greenHalfSec: 0.08,
      q01: 1, bias: 'short', powerBonus: 0.15, rand: () => 0.5, serverOn: false,
    });
    expect(perfectRes.usedSkillRule).toBe(false);
    expect(perfectRes.pct3).toBe(Math.min(0.97, SHOT_QUALITY_PCT.perfect));

    const earlyRes = resolveThreePointShot({
      rim, toShooter, quality: 'early', offsetSec: -0.2, greenHalfSec: 0.08,
      q01: 0.2, bias: 'short', powerBonus: 0.15, rand: () => 0.5, serverOn: false,
    });
    expect(earlyRes.pct3).toBe(Math.min(0.97, SHOT_QUALITY_PCT.early));

    const goodRes = resolveThreePointShot({
      rim, toShooter, quality: 'good', offsetSec: 0.04, greenHalfSec: 0.08,
      q01: 0.7, bias: 'short', powerBonus: 0.12, rand: () => 0.5, serverOn: false,
    });
    expect(goodRes.pct3).toBeCloseTo(Math.min(0.97, SHOT_QUALITY_PCT.good + 0.12), 6);
  });

  it('N-5 & N-8: HandChangeSmoothLayer.allowRestAutoCross is switch-gated and normalizeQuat handles NaN', async () => {
    const { HandChangeSmoothLayer, quatAngleDeg } = await import('../anim/handChangeSmooth');
    const layer = new HandChangeSmoothLayer();
    // OFF: always returns true even back-to-back at rest
    expect(layer.allowRestAutoCross(1.0, 0.0, false)).toBe(true);
    expect(layer.allowRestAutoCross(1.1, 0.0, false)).toBe(true);
    // ON: enforces 1.5 s rest cadence
    expect(layer.allowRestAutoCross(2.0, 0.0, true)).toBe(true);
    expect(layer.allowRestAutoCross(2.5, 0.0, true)).toBe(false);
    expect(layer.allowRestAutoCross(4.0, 0.0, true)).toBe(true);
    // N-8: NaN quaternion component produces finite angle
    expect(Number.isFinite(quatAngleDeg([Number.NaN, 0, 0, 1], [0, 0, 0, 1]))).toBe(true);
  });
});

describe('R3-Q-4 (#24 shotBodyFeel): arc.start bit-identical ON vs OFF, no dead dunk calls, real visual body node local-space clamp & full reset', () => {
  it('arc.start and mateArc.start stay bit-identical ON vs OFF, and zero dead dunk visual calls remain in OneVOneMode / ThreeVThreeMode', () => {
    const oneSrc = readFileSync(resolve(__dirname, 'OneVOneMode.ts'), 'utf8');
    const threeSrc = readFileSync(resolve(__dirname, 'ThreeVThreeMode.ts'), 'utf8');

    expect(oneSrc).not.toMatch(/applyVisualReleaseStart/);
    expect(threeSrc).not.toMatch(/applyVisualReleaseStart/);
    expect(oneSrc).not.toMatch(/arc\.start\([^)]*VisualRel/);
    expect(threeSrc).not.toMatch(/(mateArc|arc)\.start\([^)]*VisualRel/);
    expect(oneSrc).not.toMatch(/void\s+dunkVisualRel/);
    expect(threeSrc).not.toMatch(/void\s+dunk3VisualRel/);
    expect(oneSrc).not.toMatch(/applyVisualFootOffset\(\s*me\.meshes\[0\]/);
    expect(threeSrc).not.toMatch(/applyVisualFootOffset\(\s*me\.char\.meshes\[0\]/);
    expect(oneSrc).toContain('selectVisualBodyNode(me)');
    expect(threeSrc).toContain('selectVisualBodyNode(me.char)');
    expect(oneSrc).toContain('meFootClamper.reset()');
    expect(threeSrc).toContain('meFootClamper.reset()');
    expect(oneSrc).toContain('meFootClamper.dispose()');
    expect(threeSrc).toContain('meFootClamper.dispose()');

    const offTiming = resolveVisualReleaseTimeSec('jumper', 0.6, 0.55, 0.25, 60, false);
    expect(offTiming.releaseSec).toBe(0.25);
    expect(offTiming.deltaSec).toBe(0);

    const onTiming = resolveVisualReleaseTimeSec('jumper', 0.6, 0.55, 0.25, 60, true);
    expect(onTiming.releaseSec).toBeCloseTo(0.33, 2);
    expect(onTiming.releaseFrame.gapFrames).toBe(0);
  });

  it('selectVisualBodyNode skips eyes (meshes[0]) and selects the real visual body node', () => {
    const eyes = { name: 'eyes', position: { x: 0, z: 0 } };
    const body = { name: 'hero_body_mesh', position: { x: 0.04, z: -0.02 } };
    const chosen = selectVisualBodyNode({ meshes: [eyes, body] });
    expect(chosen).toBe(body);
    expect(chosen).not.toBe(eyes);
  });

  it('createVisualFootSlideClamper transforms world delta to local space, keeps gameplay root bit-identical, and restores base local pos on unplanted / finish-end / OFF / dispose', () => {
    const body = { name: 'hero_body_mesh', position: { x: 0.05, z: -0.03 } };
    const rootPos = { x: 1.0, z: 2.0 };
    const prevRoot = { x: 1.0, z: 2.0 };
    const nextRoot = { x: 1.08, z: 2.0 };
    const yaw = Math.PI / 2;

    const clamper = createVisualFootSlideClamper();

    const rOff = clamper.apply(body, prevRoot, nextRoot, yaw, true, false);
    expect(rOff.clamped).toBe(false);
    expect(body.position).toEqual({ x: 0.05, z: -0.03 });

    const rOn = clamper.apply(body, prevRoot, nextRoot, yaw, true, true);
    expect(rOn.clamped).toBe(true);
    expect(Math.abs(rOn.localDx)).toBeLessThan(1e-6);
    expect(rOn.localDz).toBeLessThan(-0.05);
    expect(rootPos).toEqual({ x: 1.0, z: 2.0 });
    expect(body.position.z).toBeCloseTo(-0.03 + rOn.localDz, 6);

    clamper.apply(body, prevRoot, nextRoot, yaw, false, true);
    expect(body.position).toEqual({ x: 0.05, z: -0.03 });

    clamper.apply(body, prevRoot, nextRoot, yaw, true, true);
    expect(body.position.z).not.toBeCloseTo(-0.03, 4);
    clamper.reset();
    expect(body.position).toEqual({ x: 0.05, z: -0.03 });

    clamper.apply(body, prevRoot, nextRoot, yaw, true, true);
    clamper.apply(body, prevRoot, nextRoot, yaw, true, false);
    expect(body.position).toEqual({ x: 0.05, z: -0.03 });

    clamper.apply(body, prevRoot, nextRoot, yaw, true, true);
    clamper.dispose();
    expect(body.position).toEqual({ x: 0.05, z: -0.03 });
  });
});


describe('R4-Q-4 (Option a) & N-10: drawn-ball release hold/blend for jumper/layup/dunk + hop/pump/reset foot clamper resets', () => {
  it('createVisualReleaseBlender holds drawn ball at hand until releaseSec and blends smoothly into live arc for jumper, layup, and dunk when ON; bit-identical to arc when OFF', () => {
    for (const kind of ['jumper', 'layup', 'dunk'] as const) {
      const hand = { x: 0.2, y: 2.35, z: -3.8 };
      const arcPosOff = { x: 0.2, y: 2.65, z: -4.2 };
      const arcPosOn = { x: 0.2, y: 2.65, z: -4.2 };

      const bOff = createVisualReleaseBlender();
      bOff.begin(kind, hand, 0.65, 0.55, 0.25, 60, false);
      expect(bOff.isActive()).toBe(false);
      expect(bOff.applyToDrawnBall(0.016, arcPosOff, false)).toBe(false);
      expect(arcPosOff).toEqual({ x: 0.2, y: 2.65, z: -4.2 });

      const bOn = createVisualReleaseBlender();
      const timing = bOn.begin(kind, hand, 0.65, 0.55, 0.25, 60, true);
      expect(timing.releaseFrame.gapFrames).toBe(0);
      expect(bOn.isActive()).toBe(true);

      // Early frame (< holdSec): held at handPos without modifying arcPos source
      expect(bOn.applyToDrawnBall(0.016, arcPosOn, true)).toBe(true);
      expect(arcPosOn).toEqual(hand);

      // Mid blend frame: smoothly between hand and live arc position
      const midPos = { x: 0.2, y: 2.95, z: -4.8 };
      expect(bOn.applyToDrawnBall(0.11, midPos, true)).toBe(true);
      expect(midPos.y).toBeGreaterThan(hand.y);
      expect(midPos.y).toBeLessThan(2.95);

      // Post-blend frame: bit-identical to live arc position and inactive
      const latePos = { x: 0.2, y: 3.1, z: -5.4 };
      expect(bOn.applyToDrawnBall(0.10, latePos, true)).toBe(false);
      expect(latePos).toEqual({ x: 0.2, y: 3.1, z: -5.4 });
      expect(bOn.isActive()).toBe(false);
    }
  });

  it('OneVOneMode & ThreeVThreeMode wire ballReleaseBlender for jumpers, layups, and dunks (without mutating arc.start) and reset meFootClamper on hop-step, pump-fake, and possession resets', () => {
    const oneSrc = readFileSync(resolve(__dirname, 'OneVOneMode.ts'), 'utf8');
    const threeSrc = readFileSync(resolve(__dirname, 'ThreeVThreeMode.ts'), 'utf8');

    for (const src of [oneSrc, threeSrc]) {
      expect(src).toContain("ballReleaseBlender.begin('dunk'");
      expect(src).toContain('ballReleaseBlender.applyToDrawnBall(dt, ball.position)');
      expect(src).toContain('ballReleaseBlender.dispose()');
      expect(src).toContain('ballReleaseBlender.reset()');
      // N-10: hop-step & pump-fake clear finish with meFootClamper.reset()
      expect(src).toMatch(/if \(finish\) \{ meFootClamper\.reset\(\); finish = null;/);
      expect(src).toMatch(/doPump = \(\): void => \{ if \(finish\) \{ meFootClamper\.reset\(\); finish = null;/);
      // Zero discarded resolveVisualReleaseTimeSec calls
      expect(src).not.toMatch(/^\s*resolveVisualReleaseTimeSec\(/m);
    }
  });
});
