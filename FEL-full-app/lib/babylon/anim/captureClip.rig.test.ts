// lane/motion-bar — GATE 0 and the captured moves on the REAL bodies (NullEngine): today's player and the finished one-piece player.
// Knob 0 is the game as it was; a move on trial needs level 2; a captured clip has the length of the clip it replaces (no timing of
// the game's changes), passes the clip checks the capture tool uses, and has the dunking hand over the head at the slam's moment.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, NullEngine, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from './rigNormalize';
import { CharacterAnimator } from './CharacterAnimator';
import { registerAuthoredClips } from './authored';
import { CAPTURED_MOVES } from './authored/capturedMoves';
import { HERO_CAPTURE, installOpponentMotion, variantFor } from './opponentMotion';
import { CAPTURE_PARENT } from './captureClip';
import { readyOwnMoves } from './ownMoves';
import { isVersion, moveOf } from './moveVersions';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { clipChecks, LIMITS, popsIn, type JointTrack } from '../../../scripts/mocap/clip-checks.mts';

const NAMES = Object.keys(CAPTURED_MOVES), MOVES = NAMES.filter((n) => !isVersion(n));   // a version ("<move>~2") is another take of a move
const BODIES = ['fel-hero.glb', 'players/hero-one/hero-one.glb'];
afterEach(() => resetFeelOverride('anim.captureMovesOn'));

describe.each(BODIES)('captured moves on %s', (file) => {
  let scene: Scene, sk: Skeleton, roots: TransformNode[], gate = false; const bind: [TransformNode, Quaternion, Vector3][] = [];
  beforeAll(async () => {
    await readyOwnMoves(true);
    scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1.5, -4), scene); scene.metadata = { felModeId: 'onevone' };
    const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(process.cwd(), 'public', 'models', file)).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
    gate = gateContainerRig(c, file); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
    sk = c.skeletons[0]; roots = c.rootNodes as TransformNode[];
    for (const b of sk.bones) { const n = b.getTransformNode()!; bind.push([n, (n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation)).clone(), n.position.clone()]); }
  }, 120_000);
  /** What a body has at a knob level; `older`: with the clip that plays today for each move, its older capture included. */
  const clips = (level: number, older = false): Map<string, AnimationGroup> => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.captureMovesOn', level);
    const an = new CharacterAnimator(scene, []); registerAuthoredClips(an, scene, sk, undefined, (n) => NAMES.includes(n)); if (older) installOpponentMotion(an, scene, sk, undefined, HERO_CAPTURE);
    const got = new Map((an as unknown as { groups: Map<string, AnimationGroup> }).groups); if (older) for (const n of MOVES) got.set(n, got.get(variantFor(n, an.clipNames))!);
    for (const [n, g] of an.versions?.all() ?? []) got.set(n, g); return got;
  };
  const secs = (g: AnimationGroup) => (g.to - g.from) / g.targetedAnimations[0].animation.framePerSecond;
  const track = (g: AnimationGroup): JointTrack => {
    const t: JointTrack = { fps: 60, names: bind.map(([n]) => n.name), p: [], q: [] };
    for (let f = 0; f <= Math.round(secs(g) * 60); f++) {
      for (const [n, q, p] of bind) { n.rotationQuaternion = q.clone(); n.position.copyFrom(p); }
      for (const ta of g.targetedAnimations) (ta.target as Record<string, unknown>)[ta.animation.targetProperty] = (ta.animation.evaluate(Math.min(secs(g), f / 60) * ta.animation.framePerSecond) as Quaternion).clone();
      for (const r of roots) { r.computeWorldMatrix(true); for (const d of r.getDescendants(false)) (d as TransformNode).computeWorldMatrix?.(true); }
      t.p.push(bind.map(([n]) => { const v = n.getAbsolutePosition(); return [v.x, v.y, v.z]; })); t.q.push(bind.map(([n]) => { const q = n.rotationQuaternion!; return [q.x, q.y, q.z, q.w]; }));
    }
    return t;
  };

  it('is a rig the captures fit: Gate 0 passes and every bone of the table is there', () => {
    expect(gate).toBe(true);
    const have = sk.bones.map((b) => b.name.replace(/^mixamorig:?/, ''));
    for (const m of Object.values(CAPTURED_MOVES)) for (const b of m.bones) { expect(have).toContain(b); expect(CAPTURE_PARENT).toHaveProperty(b); }
  });

  it('knob 0 and level 1 leave a move on trial out; level 2 plays it, at the length of the clip that plays today', () => {
    const off = clips(0), today = clips(0, true), passed = clips(1), trial = clips(2);
    for (const n of MOVES) {
      const keys = (g: AnimationGroup) => g.targetedAnimations.map((t) => t.animation.getKeys().length).join();
      if (!off.has(n)) expect(passed.has(n), n).toBe(false);   // a contest trick with no clip of its own today: an older capture stands in for it
      else if (CAPTURED_MOVES[n].set === 2) expect(keys(passed.get(n)!), n).toBe(keys(off.get(n)!));
      expect(trial.get(n)!.targetedAnimations.length, n).toBe(CAPTURED_MOVES[n].upper ? off.get(n)!.targetedAnimations.length : CAPTURED_MOVES[n].bones.length + 1);   // every bone, and the hips' place
      if (CAPTURED_MOVES[n].way) { expect(off.get(n) ?? passed.get(n) ?? today.get(n), n).toBeUndefined(); continue; }   // a whole take with its own path (core/WholeDunk) stands in for no clip: there is no length to keep
      expect(secs(trial.get(n)!), n).toBeCloseTo(secs((today.get(n) ?? today.get(n.replace('dunk_', 'dunk_mc_')))!), 3);
    }
    for (const n of NAMES.filter(isVersion)) { expect(off.has(n), n).toBe(false); expect(secs(trial.get(n)!), n).toBeCloseTo(secs(trial.get(moveOf(n))!), 3); }
  });

  it('in a game the captured move is what plays: its older pose-key capture steps aside at level 2 and stands in below it', () => {
    const plays = (level: number) => {
      setFeelUser(true); setFeelSession(null); setFeelOverride('anim.captureMovesOn', level);
      const an = new CharacterAnimator(scene, []); registerAuthoredClips(an, scene, sk, undefined, (n) => NAMES.includes(n)); installOpponentMotion(an, scene, sk, undefined, HERO_CAPTURE); return variantFor('dunk_finish_power', an.clipNames);
    };
    expect(plays(0)).toBe('dunk_mc_power'); expect(plays(1)).toBe('dunk_mc_power'); expect(plays(2)).toBe('dunk_finish_power');
  });

  it('every captured move passes the clip checks', () => {
    const trial = clips(2), today = clips(0);   // (an arms-only capture stands on today's own legs: they are held to what they are today)
    for (const n of NAMES) { const legs = CAPTURED_MOVES[n].upper ? clipChecks(track(today.get(n)!), true, CAPTURED_MOVES[n].floor) : null, c = clipChecks(track(trial.get(n)!), /[lrb]/.test(CAPTURED_MOVES[n].floor), CAPTURED_MOVES[n].floor); for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) if (LIMITS[k].max !== null) expect(c[k], `${n}: ${LIMITS[k].what}`).toBeLessThanOrEqual(Math.max(LIMITS[k].max!, legs?.[k] ?? 0)); }
  });

  it('every slam: the dunking hand is well over the head when the ball leaves it, 0.55 of the way through the clip', () => {
    const trial = clips(2);
    for (const n of NAMES.filter((x) => /^dunk_(finish|double_clutch)/.test(x))) {
      const t = track(trial.get(n)!), f = Math.round((t.p.length - 1) * 0.55), at = (b: string) => t.p[f][t.names.indexOf(b)][1];
      expect(Math.max(at('RightHand'), at('LeftHand')) - at('Head'), n).toBeGreaterThan(0.12);
    }
  });
});

describe('the pop test itself', () => {
  it('sees one bone jumping in one frame, and not a fast move that builds and fades', () => {
    expect(popsIn([50, 50, 50, 50, 50, 50, 50, 3500, 50, 50, 50, 50, 50, 50, 50])).toEqual([1, 1]);
    expect(popsIn([50, 200, 500, 900, 1400, 1900, 2200, 2300, 2200, 1900, 1400, 900, 500, 200, 50])).toEqual([0, 0]);
  });
});
