// lane/fight-moves (2026-12-28): THE CLIP ON THE REAL BODY. fightLook.test.ts records what the view asks for; this plays a scripted fight on the
// hero's own skeleton with the animator, the "never the bind pose" rule and the captured strikes as CharacterLibrary.spawn builds them, and reads
// which clip holds the body on every frame. It is what found the hammer going back to the idle 0.18 s before the move was over (a one-shot that
// ends falls to the base loop), and it fails without the hook in movement/view.ts.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, LoadAssetContainerAsync, NullEngine, Scene, TransformNode, Vector3, type AnimationGroup } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterAnimator } from '@/lib/babylon/anim/CharacterAnimator';
import { registerAuthoredClips } from '@/lib/babylon/anim/authored';
import { installSafePlay } from '@/lib/babylon/anim/clipRegistry';
import { neverBindPose } from '@/lib/babylon/anim/importSanitizer';
import { HERO_CAPTURE, installOpponentMotion } from '@/lib/babylon/anim/opponentMotion';
import { gateContainerRig } from '@/lib/babylon/anim/rigNormalize';
import type { MoveInput } from '../contracts';
import { MOVES } from '@/lib/babylon/core/HordeDynamics';
import { aimTurn, forceLockFeet, STRIKE_READS } from '../combat/fightLook';
import { fightStateOf } from '../combat/fightState';
import { MONSTERS } from '../combat/monsters/defs';
import { ADVENTURE_MOVES } from '../combat/strings';
import { bindMovementView } from '../movement/view';
import { createSandbox } from '../world/sandboxSetup';

let scene: Scene, engine: NullEngine, animator: CharacterAnimator, groups: AnimationGroup[];
beforeAll(async () => {
  engine = new NullEngine();
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  scene = new Scene(engine); scene.useConstantAnimationDeltaTime = true; scene.metadata = { felModeId: 'adventure' };
  new FreeCamera('c', new Vector3(0, 1.5, -4), scene);
  const c = await LoadAssetContainerAsync(`data:model/gltf-binary;base64,${readFileSync('public/models/fel-hero.glb').toString('base64')}`, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } } as never);
  gateContainerRig(c, 'fel-hero.glb'); c.addAllToScene();
  for (const g of c.animationGroups) g.stop();
  animator = new CharacterAnimator(scene, c.animationGroups);
  registerAuthoredClips(animator, scene, c.skeletons[0]);
  neverBindPose(animator, 'idle_stand'); installSafePlay(animator, 'adventure');
  installOpponentMotion(animator, scene, c.skeletons[0], undefined, HERO_CAPTURE);
  groups = scene.animationGroups;
}, 120_000);
afterAll(() => { scene.dispose(); engine.dispose(); });

type In = Partial<Pick<MoveInput, 'attackLight' | 'attackHeavy' | 'guardHeld' | 'dash' | 'lock' | 'magic'>> & { y?: number };
/** The player alone, driven by `press`; the clip with the most weight on the body, frame by frame. */
function fight(frames: number, press: (f: number) => In | null) {
  const { host } = createSandbox({ seed: 3 }), p = host.player, pose = new TransformNode('pose', scene);
  for (const a of [...host.world.actors.values()]) if (a.kind === 'monster') host.despawn(a.id);
  const view = bindMovementView({ animator, poseNode: pose, actor: () => p, telemetry: () => host.movement.inspect(p.id), clock: () => host.tSec });
  let f = 0;
  host.setInputSource(p.id, (o) => { const i = press(f) ?? {}; o.move.x = 0; o.move.y = i.y ?? 0; o.camYaw = 0; o.attackLight = !!i.attackLight; o.attackHeavy = !!i.attackHeavy; o.guardHeld = !!i.guardHeld; o.dash = !!i.dash; o.lock = !!i.lock; o.magic = !!i.magic; });
  const rows: { f: number; top: string; move: string | null; mt: number; guard: boolean; cast: boolean; roll: number }[] = [];
  for (; f < frames; f++) {
    host.tick(); view.sync(1 / 60); scene.render();
    const on = groups.filter((g) => g.isPlaying).map((g) => [g.name, CharacterAnimator.weightOf(g)] as const).map(([n, w]) => [n, w < 0 ? 1 : w] as const).sort((a, b) => b[1] - a[1]);
    const fs = fightStateOf(p);
    rows.push({ f, top: on[0]?.[0] ?? 'none', move: fs.move?.id ?? null, mt: fs.moveT, guard: fs.guardWasHeld, cast: !!host.magic.castingOf(p.id), roll: fs.rollSec });
  }
  view.dispose(); pose.dispose();
  return rows;
}
const FIGHT = /^(karate_|jab|hook|uppercut|high_kick|roundhouse)/;

describe('the fight clip is the one on the real body', () => {
  it('a string of three and a heavy: from the third frame of each swing to its end the body is in a strike, never back in the idle', () => {
    const rows = fight(170, (f) => (f === 20 || f === 34 || f === 48 ? { attackLight: true } : f === 110 ? { attackHeavy: true } : null));
    const sw = rows.filter((r) => r.move && r.mt > 0.05);
    expect(sw.length).toBeGreaterThan(60);
    expect(sw.filter((r) => !FIGHT.test(r.top)).map((r) => `${r.f} ${r.move} ${r.top}`)).toEqual([]);
    expect(rows[rows.length - 1].top).toBe('bball_idle_stand');   // and it does go back afterwards
  });
  it('guard and cast hold the body for as long as they last', () => {
    const rows = fight(120, (f) => (f >= 20 && f < 60 ? { guardHeld: true } : f === 90 ? { magic: true } : null));
    expect(rows.filter((r) => r.guard && r.f > 26).map((r) => r.top).filter((t) => t !== 'karate_block')).toEqual([]);
    const cast = rows.filter((r) => r.cast); expect(cast.length).toBeGreaterThan(5); expect(cast[cast.length - 1].top).toBe('karate_cast_throw');
  });
  it('the roll and the backstep stay on the floor (the shared duck went 14 cm through it)', () => {
    const feet = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftHand', 'RightHand'].map((n) => scene.getTransformNodeByName(n)!);
    const lowest = (name: string): number => {
      const g = animator.groupFor(name)!; let low = 9;
      animator.play(name, { fadeSec: 0, restart: true }); g.setWeightForAllAnimatables(1); g.pause();
      for (let i = 0; i <= 20; i++) { g.goToFrame(g.from + (i / 20) * (g.to - g.from)); scene.render(); for (const n of feet) { n.computeWorldMatrix(true); low = Math.min(low, n.getAbsolutePosition().y); } }
      return low;
    };
    for (const n of ['karate_ground_roll', 'karate_ground_lean']) expect(lowest(n), n).toBeGreaterThan(-0.03);
    expect(lowest('karate_roll')).toBeLessThan(-0.08);   // the ruler sees the old fault
  });
  it('every strike points at the foe on its hit frame (the cross landed 37 degrees beside it, the back kick faced away)', () => {
    const root = Vector3.Zero(), deg = (r: number) => Math.atan2(Math.sin(r), Math.cos(r)) * 57.3;
    for (const m of Object.values(ADVENTURE_MOVES)) {
      const book = MOVES[m.id], read = STRIKE_READS[book.clip], g = animator.groupFor(book.clip)!, limb = scene.getTransformNodeByName(read.limb)!;
      animator.play(book.clip, { fadeSec: 0, restart: true }); g.setWeightForAllAnimatables(1); g.pause();
      g.goToFrame(g.from + (read.contactSec / read.clipSec) * (g.to - g.from)); scene.render(); limb.computeWorldMatrix(true);
      const p = limb.getAbsolutePosition(), own = Math.atan2(p.x - root.x, p.z - root.z);
      const turn = aimTurn((-read.bearDeg * Math.PI) / 180, ((book.spinDeg ?? 0) * Math.PI) / 180, m.startupSec, m.startupSec, book.spinSec ?? 0.45);
      expect(Math.abs(deg(own + turn)), `${m.id} ${deg(own).toFixed(0)}`).toBeLessThan(15);
      const end = aimTurn((-read.bearDeg * Math.PI) / 180, ((book.spinDeg ?? 0) * Math.PI) / 180, 9, m.startupSec, book.spinSec ?? 0.45);
      if ((book.spinDeg ?? 0) % 360 === 0) expect(Math.abs(deg(end)), m.id).toBeLessThan(0.01);   // and it ends facing the foe
    }
  });
  it('the top half adds nothing up: a guard on the run turned to the side holds one twist, and lets go of it all', () => {
    const { host } = createSandbox({ seed: 3 }), p = host.player, pose = new TransformNode('pose2', scene);
    for (const a of [...host.world.actors.values()]) if (a.kind === 'monster') host.despawn(a.id);
    const view = bindMovementView({ animator, poseNode: pose, actor: () => p, telemetry: () => host.movement.inspect(p.id), clock: () => host.tSec });
    const bones = ['Hips', 'Spine', 'Spine1', 'Spine2'].map((n) => scene.getTransformNodeByName(n)!);
    /** The chest's turn over the hips (rad, about the upright), from the shoulders and the hip joints. */
    const twist = (): number => {
      const line = (a: string, b: string) => { const l = scene.getTransformNodeByName(a)!, r = scene.getTransformNodeByName(b)!; for (const n of bones) n.computeWorldMatrix(true); l.parent!.computeWorldMatrix(true); r.parent!.computeWorldMatrix(true); l.computeWorldMatrix(true); r.computeWorldMatrix(true); const d = r.getAbsolutePosition().subtract(l.getAbsolutePosition()); return Math.atan2(d.x, d.z); };
      const d = line('LeftArm', 'RightArm') - line('LeftUpLeg', 'RightUpLeg'); return Math.atan2(Math.sin(d), Math.cos(d));
    };
    let f = 0; host.setInputSource(p.id, (o) => { o.camYaw = 0; o.move.x = 0; o.move.y = f > 200 ? 0 : 1; o.guardHeld = false; });
    forceLockFeet(true);
    const was: number[] = [], held: number[] = [], after: number[] = [];
    for (; f < 420; f++) {
      if (f === 60) { host.spawnMonster(MONSTERS.brute, 'far', { x: p.pos.x + 9, y: p.pos.y, z: p.pos.z }); p.lock = { actorId: 'far', sinceSec: 0, hard: true }; }
      if (f >= 60 && f < 200) { const b = host.world.actors.get('far')!; b.pos.x = p.pos.x + 9; b.pos.z = p.pos.z; b.stunSec = 0.3; }   // the foe is off to the side of the way it runs
      if (f === 200) { p.lock = null; host.despawn('far'); }
      host.tick(); view.sync(1 / 60); scene.render();
      if (f > 30 && f < 60) was.push(twist()); if (f > 90 && f < 200) held.push(twist()); if (f > 380) after.push(twist());
    }
    forceLockFeet(null); view.dispose(); pose.dispose();
    const spread = (v: number[]) => Math.max(...v) - Math.min(...v);
    expect(Math.max(...held.map(Math.abs))).toBeGreaterThan(0.5);   // it does turn
    expect(spread(held), `held ${held.filter((_, i) => i % 20 === 0).map((x) => x.toFixed(2))}`).toBeLessThan(spread(was) + 0.7);
    expect(Math.max(...held.map(Math.abs))).toBeLessThan(1.7);
    expect(spread(after)).toBeLessThan(0.2);
  });
});
