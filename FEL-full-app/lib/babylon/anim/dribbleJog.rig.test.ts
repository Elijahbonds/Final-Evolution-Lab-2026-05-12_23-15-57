// H-06-DRIBBLE-JOG (regrade 2026-10-20): "any drive → [FEL-ANIM] MISSING CLIP "bball_dribble_jog"" (1v1, 3v3).
// The clip is not missing: the jog is the CMU 78_10 capture `bball_mc_dribble_jog`, which every hoops hero builds (HERO_CAPTURE) and
// plays for the tree's `bball_dribble_jog` through installOpponentMotion's swap. But the swap wrapped play / setPlaybackScale /
// durationOf / freezeAtEnd and not groupFor — the lookup the legs layer (MoveLegs) and the dip (MoveDip) are mounted with in 1v1 and 3v3.
// So a handle move thrown on a drive bound its legs to `groupFor('bball_dribble_jog')`: no clip of that name on the rig, no alias, the
// resolver's MISSING CLIP and its fallback (the fighter's guard) under the crossover; and `bball_dribble_run` resolved through its alias
// to the generic `run`, not the dribbling sprint the body was playing.
//
// Here: the forge hero built the way CharacterLibrary spawns it in a 1v1 (authored clips, the safe-play guard, the hero captures, then
// the modes' right-handed mirror and left twins). Every ball-carrying locomotion state the tree can choose resolves — through play AND
// through groupFor — to the same clip, a dribbling capture this rig owns; a crossover on a jog-speed drive runs the legs off that clip;
// and nothing logs MISSING CLIP.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterAnimator } from './CharacterAnimator';
import { registerAuthoredClips } from './authored';
import { neverBindPose } from './importSanitizer';
import { installSafePlay } from './clipRegistry';
import { installOpponentMotion, HERO_CAPTURE, variantFor } from './opponentMotion';
import { rightHandHoops, leftDribbleTwins } from './hoopsHand';
import { BasketballAnimTree, chooseBasketballClip, type AnimTreeInput } from './basketballTree';
import { MoveLegs } from './moveLegs';
import { missingClipList } from './clipResolver';

let engine: NullEngine; let scene: Scene; let sk: Skeleton; let animator: CharacterAnimator;
const errors: string[] = [];
beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { errors.push(a.map(String).join(' ')); });
  vi.spyOn(console, 'info').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
  engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  scene = new Scene(engine); scene.useConstantAnimationDeltaTime = true;
  scene.metadata = { felModeId: 'onevone' };   // what ModeHarness stamps before the spawn: the hoops scope
  new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync('public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop();
  sk = r.skeletons[0];
  // CharacterLibrary's order for the hero
  animator = new CharacterAnimator(scene, r.animationGroups);
  registerAuthoredClips(animator, scene, sk);
  neverBindPose(animator, 'idle_stand');
  installSafePlay(animator, 'onevone');
  installOpponentMotion(animator, scene, sk, undefined, HERO_CAPTURE);
  // …then OneVOneMode's / ThreeVThreeMode's, after the spawn
  rightHandHoops(animator, sk);
  leftDribbleTwins(animator, sk);
}, 180000);
afterAll(() => { scene?.dispose(); engine?.dispose(); vi.restoreAllMocks(); });

const BASE: AnimTreeInput = { speed01: 0, speedMps: 0, crossover: false, hasBall: true, shooting: false, dunking: false, driving: false, defending: false, bracing: false, staggered: false, nearestDefender: 9 };
/** Every ball-carrying locomotion input a drive passes through: the gears up to the sprint, driving or not, either hand. */
function* carrying(): Generator<AnimTreeInput> {
  for (const speed01 of [0.2, 0.3, 0.45, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) for (const driving of [false, true]) for (const ballHand of ['right', 'left'] as const)
    yield { ...BASE, speed01, speedMps: speed01 * 6.4, driving, ballHand };
}
const missingJog = () => errors.filter((m) => /MISSING CLIP/.test(m));

describe('H-06: a drive plays a real dribbling clip on the hero rig — never MISSING CLIP', () => {
  it('the hero rig owns the jog capture (78_10) and the sprint (78_06); the drive state is the dribbling sprint, the jog gear the jog', () => {
    expect(animator.clipNames.has('bball_mc_dribble_jog')).toBe(true);
    expect(animator.clipNames.has('bball_mc_dribble_run')).toBe(true);
    expect(chooseBasketballClip({ ...BASE, speed01: 0.6, speedMps: 3.84 }).state).toBe('speed_dribble');
    expect(variantFor(chooseBasketballClip({ ...BASE, speed01: 0.6, speedMps: 3.84 }).clip, animator.clipNames)).toBe('bball_mc_dribble_jog');
    expect(variantFor(chooseBasketballClip({ ...BASE, speed01: 0.9, speedMps: 5.76, driving: true }).clip, animator.clipNames)).toBe('bball_mc_dribble_run');
  });

  it('every carrying locomotion state resolves, through play AND through groupFor (the legs layer\'s and the dip\'s lookup), to the same owned dribbling clip', () => {
    const seen = new Set<string>();
    for (const i of carrying()) {
      const c = chooseBasketballClip(i);
      const played = variantFor(c.clip, animator.clipNames);
      const g = animator.groupFor(c.clip);
      seen.add(`${c.state}:${c.clip}→${g?.name}`);
      expect(animator.clipNames.has(played), `${c.state} → ${c.clip} → ${played} owned`).toBe(true);
      expect(g, `${c.state} → ${c.clip}: groupFor finds a group`).not.toBeNull();
      expect(g!.name, `${c.state} → ${c.clip}: groupFor is the clip play() plays`).toBe(played);
      expect(g!.name, `${c.state} → ${c.clip}: a dribbling capture (or its left twin), never the guard / the generic run`).toMatch(/^bball_(mc_dribble_(walk|jog|run)|dribble_(walk|jog|run)_left)$/);
      animator.play(c.clip, { loop: true, fadeSec: 0 });
      expect(g!.isPlaying, `${c.state} → ${c.clip}: play() starts that very group`).toBe(true);
    }
    expect([...seen].some((s) => s.startsWith('speed_dribble:bball_dribble_jog→bball_mc_dribble_jog'))).toBe(true);
    expect([...seen].some((s) => s.startsWith('drive:bball_dribble_run→bball_mc_dribble_run'))).toBe(true);
    expect(missingJog()).toEqual([]);
  });

  it('a crossover thrown on a jog-speed drive runs its legs off the jog capture, and nothing logs MISSING CLIP', () => {
    const tree = new BasketballAnimTree(animator);
    const legs = MoveLegs.for(scene, sk, (n) => animator.groupFor(n));   // mounted exactly as OneVOneMode / ThreeVThreeMode mount it
    tree.attachLegs(legs);
    const JOG: AnimTreeInput = { ...BASE, speed01: 0.6, speedMps: 3.84, dtSec: 1 / 60 };
    for (let k = 0; k < 30; k++) { tree.update(JOG); scene.render(); }
    tree.beat('bball_crossover_left', { fadeSec: 0.08 });
    for (let k = 0; k < 20; k++) { tree.update(JOG); scene.render(); }
    expect(legs.loopClip).toBe('bball_dribble_jog');
    expect(legs.weight, 'the legs layer is running the loop under the move').toBeGreaterThan(0.5);
    expect(animator.groupFor(legs.loopClip!)!.name).toBe('bball_mc_dribble_jog');
    legs.dispose();
    expect(missingJog()).toEqual([]);
    expect(missingClipList().filter((n) => n.startsWith('bball_dribble_'))).toEqual([]);
  });
});
