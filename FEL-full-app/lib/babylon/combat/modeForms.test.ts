// lane/fight-moves (2026-12-28): the new strikes and dodges in the horde, versus, mixed, Showdown and Duel (modeForms.ts).
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, LoadAssetContainerAsync, NullEngine, Scene, Vector3, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { CharacterAnimator } from '../anim/CharacterAnimator';
import { registerAuthoredClips } from '../anim/authored';
import { applyInertialBlend } from '../anim/inertialize';
import { installSafePlay } from '../anim/clipRegistry';
import { CombatAnimTree, type CombatAnimInput } from '../anim/combatTree';
import { GroundLock, lowHips, neverBindPose } from '../anim/importSanitizer';
import { HERO_CAPTURE, installOpponentMotion } from '../anim/opponentMotion';
import { gateContainerRig } from '../anim/rigNormalize';
import { MOVES } from '../core/HordeDynamics';
import { evadePicture, evadeWay, MODE_DODGES_V1, MODE_STRIKES_V1, FOE_HALF_M, modeDodgesOn, modeStrikesOn, outOfDodge, outOfRoll, REACH_MAX_M, REACH_NEAR_M, reachDist, reachStep } from './modeForms';
import { STRIKE_READS } from './strikeReads';
import { setRunningMode } from '../core/runningMode';

const on = (id: string): void => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, 1); };
afterEach(() => { for (const id of ['combat.modeStrikesV1', 'combat.modeDodgesV1']) resetFeelOverride(id); setFeelUser(false); });

describe('on by the owner (2026-12-29), with a way back', () => {
  it('both knobs are 1; at 0 nothing steps and no dodge changes its clip', () => {
    expect([MODE_STRIKES_V1, MODE_DODGES_V1]).toEqual([1, 1]); expect(evadeWay(1, 0, 0)).toBeCloseTo(Math.PI / 2);
    for (const id of ['combat.modeStrikesV1', 'combat.modeDodgesV1']) { setFeelUser(true); setFeelSession(null); setFeelOverride(id, 0); }
    expect(evadeWay(1, 0, 0)).toBeUndefined();
    expect(reachDist({ x: 0, z: 0 }, { x: 0, z: 1.2 }, 2)).toBeUndefined();
  });
});

describe('Karate Endless is locked (owner, 2026-12-29)', () => {
  afterEach(() => setRunningMode(null));
  const answers = (): unknown[] => [modeStrikesOn(), modeDodgesOn(), evadeWay(1, 0, 0), reachDist({ x: 0, z: 0 }, { x: 0, z: 1.2 }, 2)];
  it('with the knobs at 1 its strikes and dodges answer as they do at 0, and the other four fight modes answer yes', () => {
    for (const id of ['combat.modeStrikesV1', 'combat.modeDodgesV1']) on(id);
    setRunningMode('karate'); expect(answers()).toEqual([false, false, undefined, undefined]);
    for (const id of ['karate-vs', 'showdown', 'duel', 'mixedcombat']) { setRunningMode(id); expect(answers(), id).toEqual([true, true, Math.PI / 2, 1.2]); }
    // off everywhere, as before: the same answers the locked mode gets
    for (const id of ['combat.modeStrikesV1', 'combat.modeDodgesV1']) setFeelOverride(id, 0);
    expect(answers()).toEqual([false, false, undefined, undefined]);
  });
  it('everything it takes from here stands behind those answers, and the look stack says which mode runs', () => {
    const src = readFileSync('lib/babylon/modes/KarateEndlessMode.ts', 'utf8'), lines = src.split('\n').filter((l) => !l.startsWith('import'));
    expect(/import \{ ([^}]+) \} from '\.\.\/combat\/modeForms'/.exec(src)?.[1]).toBe('evadeWay, modeStrikesOn, OUT_OF_ROLL_SEC, outOfDodge, reachDist');
    expect(src).toContain("modeId: 'karate'");
    for (const l of lines.filter((x) => /OUT_OF_ROLL_SEC|outOfDodge\(|queue\.push\(key, 'n', gameSec\); dyn\.queued\+\+; return; \}   \/\/ lane\/fight-moves/.test(x))) expect(l.indexOf('modeStrikesOn()'), l.slice(0, 120)).toBeGreaterThan(-1);
    expect(readFileSync('lib/babylon/core/lookStack.ts', 'utf8')).toMatch(/setRunningMode\(o\.modeId\);\n\s*scene\.metadata\.felModeId = o\.modeId;/);
  });
});

describe('strikes', () => {
  it('a strike in range is drawn to where it touches, never past the foe; out of range it stays where it is', () => {
    on('combat.modeStrikesV1');
    for (const m of Object.values(MOVES)) for (let d = 0.6; d < 3; d += 0.1) {
      const seen = reachDist({ x: 0, z: 0 }, { x: d * 0.6, z: d * 0.8 }, m.range), r = STRIKE_READS[m.clip].reachM;
      if (d > m.range) { expect(seen).toBeUndefined(); continue; }
      const left = d - reachStep(seen!, r, 0.12); expect(left).toBeGreaterThanOrEqual(Math.min(d, REACH_NEAR_M, r + FOE_HALF_M) - 1e-6); expect(d - left).toBeLessThanOrEqual(REACH_MAX_M + 1e-6);
    }
  });
  it('out of a roll: light is the rising punch, heavy the rush, and the kick stays the kick', () => {
    expect([outOfRoll('A'), outOfRoll('Y'), outOfRoll('B')]).toEqual(['uppercutLink', 'rush', null]);
    expect([outOfDodge('A', 2), outOfDodge('A', 3.2), outOfDodge('Y', 3.2), outOfDodge('B', 3.2)]).toEqual(['uppercutLink', 'rush', 'rush', null]);   // the horde: nobody in the punch's reach
  });
  // a mode file mounts a scene and cannot be imported here: the two that rolled into an unseen strike must keep the press
  it('versus and mixed keep a press made in a roll', () => {
    for (const f of ['KarateVSMode.ts', 'MixedCombatMode.ts']) expect(readFileSync(`lib/babylon/modes/${f}`, 'utf8')).toContain('modeStrikesOn() && meEvade.rolling) { queuedKey = ');
  });
});

describe('dodges, on the hero', () => {
  let scene: Scene, engine: NullEngine, animator: CharacterAnimator;
  beforeAll(async () => {
    engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
    scene = new Scene(engine); scene.useConstantAnimationDeltaTime = true; scene.metadata = { felModeId: 'karate_vs' }; new FreeCamera('c', new Vector3(0, 1.5, -4), scene);
    const c = await LoadAssetContainerAsync(`data:model/gltf-binary;base64,${readFileSync('public/models/fel-hero.glb').toString('base64')}`, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } } as never);
    gateContainerRig(c, 'fel-hero.glb'); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
    animator = new CharacterAnimator(scene, c.animationGroups); registerAuthoredClips(animator, scene, c.skeletons[0]);
    neverBindPose(animator, 'karate_idle_stance'); installSafePlay(animator, 'karate_vs'); installOpponentMotion(animator, scene, c.skeletons[0], undefined, HERO_CAPTURE); applyInertialBlend(animator, 'measured');   // as the five modes build a body
  }, 120_000);
  afterAll(() => { scene.dispose(); engine.dispose(); });
  const REST: CombatAnimInput = { speed01: 0, dashing: false, hasWeapon: false, striking: null, blocking: false, parryFlash: false, guardImpactFlash: false, hitBy: null, down: false, out: false, ulting: false };
  const at = (n: string): Vector3 => { const t = scene.getTransformNodeByName(n) as TransformNode; for (let k: TransformNode | null = t, l: TransformNode[] = []; ; ) { if (k) { l.push(k); k = k.parent as TransformNode | null; } else { for (const x of l.reverse()) x.computeWorldMatrix(true); break; } } return t.getAbsolutePosition().clone(); };
  /** One dodge: the clip, and the furthest the body is turned (rad, + = its right as the picture has it), and how far it is turned once it is over. */
  function dodge(way: number | undefined, kind: 'rolling' | 'dashing', sec: number) {
    const tree = new CombatAnimTree(animator), face = (): number => { const l = at('LeftUpLeg'), r = at('RightUpLeg'); return Math.atan2(-(r.z - l.z), r.x - l.x); };
    for (let f = 0; f < 40; f++) { tree.update(REST); scene.render(); }
    const rest = face(); let most = 0, clip = '';
    const off = (): number => Math.atan2(Math.sin(face() - rest), Math.cos(face() - rest));
    for (let f = 0; f < 100; f++) {
      tree.update({ ...REST, [kind]: f < sec * 60, evadeWay: way, evadeSec: sec }); scene.render();
      if (f === 6) clip = animator.currentGroup?.name ?? '';
      if (f < 8 && Math.abs(off()) > Math.abs(most)) most = off();
    }
    return { clip, most, end: off() };
  }
  it('each way has its own body; the step is named for the side it goes to on this rig', () => {
    on('combat.modeDodgesV1');
    expect(dodge(0, 'rolling', 0.42).clip).toBe('karate_shoulder_roll');
    expect(dodge(Math.PI, 'rolling', 0.42).clip).toBe('karate_back_step');
    expect(dodge(0, 'dashing', 0.2).clip).toBe('karate_dash');
    expect(dodge(Math.PI, 'dashing', 0.2).clip).toBe('karate_back_step');
    const r = dodge(Math.PI / 2, 'rolling', 0.42).clip, l = dodge(-Math.PI / 2, 'dashing', 0.2).clip;
    expect([r, l].sort()).toEqual(['karate_side_step_left', 'karate_side_step_right']);
    expect(evadePicture('roll', 1.5, true).clip).toBe('karate_side_step_left');
    expect(evadePicture('roll', 1.5, false).clip).toBe('karate_side_step_right');
  });
  it('without the way (the knob at 0) the old clips play', () => {
    expect(dodge(undefined, 'rolling', 0.42).clip).toBe('karate_roll');
    expect(dodge(undefined, 'dashing', 0.2).clip).toMatch(/run|drive/);
  });
  it('a roll lies on the floor under the modes\' ground lock, and the lock holds again after it', () => {
    on('combat.modeDodgesV1');
    const tree = new CombatAnimTree(animator), root = scene.getTransformNodeByName('Hips') as TransformNode, lock = new GroundLock(scene); let top: TransformNode = root; while (top.parent) top = top.parent as TransformNode;
    for (let f = 0; f < 60; f++) { tree.update(REST); scene.render(); }
    lock.track(top, scene.skeletons[0]); let low = 9;
    for (let f = 0; f < 60; f++) { tree.update({ ...REST, rolling: f < 36, evadeWay: 0, evadeSec: 0.42 }); scene.render(); low = Math.min(low, at('Hips').y); }
    expect(low).toBeLessThan(0.2);   // 0.43 with the lock's clamp: the body hung in the air
    expect(lowHips.has(root)).toBe(false); lock.dispose();
  });
  it('a lunge aslant turns the body the way it goes, and back: nothing is left over after three', () => {
    on('combat.modeDodgesV1');
    const straight = dodge(0, 'dashing', 0.2), right = dodge(0.8, 'dashing', 0.2), left = dodge(-0.8, 'dashing', 0.2);
    expect(right.most - left.most).toBeGreaterThan(0.9);
    expect(Math.abs(straight.most)).toBeLessThan(0.6);
    for (const d of [right, left]) expect(Math.abs(d.end - straight.end)).toBeLessThan(0.05);
  });
  it('a strike is drawn in by the hit and is back after it, for one strike and for three in a row', () => {
    on('combat.modeStrikesV1');
    const tree = new CombatAnimTree(animator), m = MOVES.jab, z = (): number => at('Hips').z; let f = 0;
    const run = (n: number, i: Partial<CombatAnimInput>): number => { let far = -9; for (const to = f + n; f < to; f++) { tree.update({ ...REST, ...i }); scene.render(); far = Math.max(far, z()); } return far; };
    run(60, {}); const rest = z(), jab = { striking: m.weight, strikeClip: m.clip, strikeSpeed: m.speed, strikeHitSec: 0.1 } as const;
    const string = (dist?: number): number => { run(60, {}); let far = -9; for (let k = 0; k < 3; k++) far = Math.max(far, run(12, { ...jab, strikeSeq: ++seq, strikeDistM: dist })); return far; };
    let seq = 0; const step = string(1.6) - string();   // the captured punches move the hips themselves: only the difference is ours
    expect(step).toBeGreaterThan(0.5); expect(step).toBeLessThan(0.7);   // 1.6 m less 0.95
    run(4, { ...jab, strikeSeq: ++seq, strikeDistM: 1.6 }); expect(tree.drawnInM).toBeCloseTo(0.65, 2);   // on its way in: the other one leaves room already
    expect(reachDist({ x: 0, z: 0 }, { x: 0, z: 1.6 }, 2, tree.drawnInM)).toBeCloseTo(0.95, 2);
    run(60, {}); expect(tree.drawnInM).toBe(0); expect(Math.abs(z() - rest)).toBeLessThan(0.05);
  });
});
