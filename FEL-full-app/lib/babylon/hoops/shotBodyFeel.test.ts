import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { Bone, FreeCamera, Matrix, NullEngine, Scene, Skeleton, TransformNode, Vector3 } from '@babylonjs/core';
import {
  SHOT_BODY_MAX_SLIDE_M,
  HAND_REACH_M,
  alignReleaseFrame,
  clampPlantedFootSlide,
  createVisualFootSlideClamper,
  createVisualReleaseBlender,
  footSlideDistanceM,
  selectVisualBodyNode,
} from './shotBodyFeel';
import { STOP_PLANT_ON } from '../anim/footGlide';
import { FEEL_KNOB_BY_ID } from '../../feel-panel/knobs';
import { setHoopsPhase4ServerFlags, resetHoopsPhase4ServerFlags } from './phase4Switches';

// on since 2026-12-30 (lane/switch-on-2): each case starts with it at 0, so the "at 0" cases still hold what 0 does
beforeEach(() => { setFeelUser(true); setFeelSession(null); for (const id of ['hoops.shotBodyFeelOn']) setFeelOverride(id, 0); });
afterEach(() => resetFeelForTests());
afterEach(() => resetHoopsPhase4ServerFlags());

describe('#24 Dunk, layup and jumper body feel in 1v1 and 3v3 (hoops.shotBodyFeelOn)', () => {
  it('switch 1 aligns ball release frame to clip release frame (0-frame gap) for dunk, layup and jumper', () => {
    setHoopsPhase4ServerFlags({ shotBodyFeelOn: true });
    for (const kind of ['dunk', 'layup', 'jumper'] as const) {
      const aligned = alignReleaseFrame(kind, 0.9, 0.75, 0.52, 60);
      expect(aligned.ballReleaseFrame).toBe(aligned.clipReleaseFrame);
      expect(aligned.gapFrames).toBe(0);
    }
  });

  it('switch 1 caps planted-foot slide to <= 1.5 cm/frame through gather, plant and release', () => {
    setHoopsPhase4ServerFlags({ shotBodyFeelOn: true });
    const prev = { x: 1.0, z: 2.0 };
    const drifted = { x: 1.08, z: 2.04 };
    const clamped = clampPlantedFootSlide(prev, drifted, true);
    expect(footSlideDistanceM(prev, clamped)).toBeLessThanOrEqual(SHOT_BODY_MAX_SLIDE_M + 1e-6);
  });

  it('keeps anim.stopPlant at default 0 and has zero imports from DunkMode.ts', () => {
    expect(STOP_PLANT_ON).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('anim.stopPlant')?.def).toBe(0);
    const src = readFileSync(resolve(__dirname, 'shotBodyFeel.ts'), 'utf8');
    expect(src).not.toContain('DunkMode');
    expect(src).not.toContain('DunkContact');
  });

  // lane/hoops-p4-fix
  const world = () => {
    const scene = new Scene(new NullEngine()); new FreeCamera('cam', Vector3.Zero(), scene);
    const root = new TransformNode('__root__', scene), rig = new TransformNode('Armature', scene); rig.parent = root;
    const meshes = ['eyes', 'Body_face', 'Body', 'Kit_tops_hero_one', 'Hair_coils'].map((n) => { const m = new TransformNode(n, scene); m.parent = rig; return m; });
    const skeleton = new Skeleton('s', 's', scene), node = (n: string, x: number): TransformNode => { const b = new Bone(n, skeleton, null, Matrix.Identity()), t = new TransformNode(n, scene); t.parent = rig; t.position.set(x, 2, 0); b.linkTransformNode(t); return t; };
    const left = node('LeftHand', -0.3), right = node('RightHand', 0.3), ball = new TransformNode('ball', scene);
    return { scene, root, rig, meshes, skeleton, left, right, ball };
  };

  it('the foot hold moves the whole drawn body, bones and all, never one mesh of it and never the gameplay root', () => {
    setHoopsPhase4ServerFlags({ shotBodyFeelOn: true });
    const w = world(), pick = selectVisualBodyNode({ root: w.root, meshes: w.meshes }); expect(pick).toBe(w.rig);
    const was = w.meshes.map((m) => m.getAbsolutePosition().clone()), hand = w.left.getAbsolutePosition().clone(), c = createVisualFootSlideClamper();
    c.apply(pick, { x: 0, z: 0 }, { x: 0, z: 0.1 }, 0, true);
    for (const n of [w.root, w.rig, w.left, ...w.meshes]) n.computeWorldMatrix(true);
    w.meshes.forEach((m, i) => expect(m.getAbsolutePosition().z - was[i].z, m.name).toBeCloseTo(-0.085, 6));
    expect(w.left.getAbsolutePosition().z - hand.z, 'the hand, and the ball in it').toBeCloseTo(-0.085, 6); expect(w.root.position.z).toBe(0);
    c.reset(); expect(w.rig.position.z).toBe(0);
    const loose = { name: 'body', position: { x: 0, z: 0 }, parent: { name: 'somewhere else' } }; expect(selectVisualBodyNode({ root: w.root, meshes: [loose] }), 'no way up to the root: the mesh, as before').toBe(loose);
  });

  it('the held ball stays in the hand that let it go, as it is drawn, and then joins the arc', () => {
    setHoopsPhase4ServerFlags({ shotBodyFeelOn: true });
    const w = world(), b = createVisualReleaseBlender(), at = new Vector3(-0.3, 2.1, 0.1); w.ball.position.copyFrom(at);
    b.begin('jumper', at, 0.6, 0.55, 0.25); expect(b.follow(w.scene, w.ball, [w])).toBe(true);
    const local = at.subtract(w.left.position); let steps = 0, last = at.clone(), far = 0;
    for (let i = 0; i < 12; i++) {
      w.ball.position.set(-0.3, 2.1 + 0.12 * (i + 1), -0.1 * (i + 1));   // the arc, stepped first, as in the modes
      const arc = w.ball.position.clone(), on = b.applyToDrawnBall(1 / 60, w.ball.position);
      w.left.position.y += 0.05; w.scene.render();   // the arm goes on, then the picture
      if (on && (i + 1) / 60 < 0.08) { steps++; expect(Vector3.Distance(w.ball.position, w.left.position.add(local)), `frame ${i}`).toBeLessThan(1e-4); }
      if (!on) expect(w.ball.position.equalsWithEpsilon(arc, 1e-9)).toBe(true);
      far = Math.max(far, Vector3.Distance(last, w.ball.position)); last = w.ball.position.clone();
    }
    expect(steps).toBeGreaterThan(2); expect(b.isActive()).toBe(false); expect(far, 'the longest step to the arc').toBeLessThan(0.6);
    expect(w.scene.onBeforeCameraRenderObservable.hasObservers(), 'nothing left behind').toBe(false);
  });

  it('follows nobody at 0, with no hand near, or when the ball is caught again', () => {
    const w = world(), b = createVisualReleaseBlender(), at = new Vector3(-0.3, 2.1, 0.1); w.ball.position.copyFrom(at);
    b.begin('jumper', at, 0.6, 0.55, 0.25); expect(b.follow(w.scene, w.ball, [w])).toBe(false);
    setHoopsPhase4ServerFlags({ shotBodyFeelOn: true }); const away = new Vector3(0, 2 + HAND_REACH_M + 0.1, 0);
    b.begin('dunk', away, 0.6, 0.55, 0.25); expect(b.follow(w.scene, w.ball, [w])).toBe(false); expect(w.scene.onBeforeCameraRenderObservable.hasObservers()).toBe(false);
    b.begin('dunk', at, 0.6, 0.55, 0.25); expect(b.follow(w.scene, w.ball, [w])).toBe(true); w.ball.parent = w.right; w.ball.position.set(0, 0, 0); w.scene.render(); expect(w.ball.position.length()).toBe(0);
    b.follow(w.scene, w.ball, [w]); b.reset(); expect(w.scene.onBeforeCameraRenderObservable.hasObservers()).toBe(false);
  });

  it('every release in the 1v1 and the 3v3 is followed', () => {
    for (const f of ['OneVOneMode', 'ThreeVThreeMode']) { const s = readFileSync(resolve(__dirname, `../modes/${f}.ts`), 'utf8'); expect(s.match(/ballReleaseBlender\.begin\([^;]*; ballReleaseBlender\.follow\(ctx\.scene, ball, /g)?.length, f).toBe(s.match(/ballReleaseBlender\.begin\(/g)!.length); }
  });
});
