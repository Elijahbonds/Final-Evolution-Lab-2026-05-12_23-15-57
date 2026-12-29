// lane/fight-moves (2026-12-28): in the fight modes the damage landed before the blow was out. This plays every strike of the book through the modes'
// one tree on the hero's real skeleton, at each mode's own hit time, and looks at the fist or foot on the frame of the hit.
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, LoadAssetContainerAsync, NullEngine, Scene, Vector3, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { CharacterAnimator } from '../anim/CharacterAnimator';
import { registerAuthoredClips } from '../anim/authored';
import { installSafePlay } from '../anim/clipRegistry';
import { CombatAnimTree, type CombatAnimInput } from '../anim/combatTree';
import { neverBindPose } from '../anim/importSanitizer';
import { HERO_CAPTURE, installOpponentMotion } from '../anim/opponentMotion';
import { gateContainerRig } from '../anim/rigNormalize';
import { KARATE_ATTACKS } from '../core/FightCore';
import { attackFromMove, MOVES, STRIKE_TIMING } from '../core/HordeDynamics';
import { bookMoveset } from '../core/StrikeSystem';
import { paceStrike, STRIKE_READS, SwingFeed } from './strikeReads';

let scene: Scene, engine: NullEngine, animator: CharacterAnimator;
beforeAll(async () => {
  engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  scene = new Scene(engine); scene.useConstantAnimationDeltaTime = true; scene.metadata = { felModeId: 'karate_vs' }; new FreeCamera('c', new Vector3(0, 1.5, -4), scene);
  const c = await LoadAssetContainerAsync(`data:model/gltf-binary;base64,${readFileSync('public/models/fel-hero.glb').toString('base64')}`, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } } as never);
  gateContainerRig(c, 'fel-hero.glb'); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  animator = new CharacterAnimator(scene, c.animationGroups); registerAuthoredClips(animator, scene, c.skeletons[0]);
  neverBindPose(animator, 'karate_idle_stance'); installSafePlay(animator, 'karate_vs'); installOpponentMotion(animator, scene, c.skeletons[0], undefined, HERO_CAPTURE);
}, 120_000);
afterAll(() => { scene.dispose(); engine.dispose(); });
afterEach(() => { resetFeelOverride('combat.strikeSyncV1'); setFeelUser(false); });
const REST: CombatAnimInput = { speed01: 0, dashing: false, hasWeapon: false, striking: null, blocking: false, parryFlash: false, guardImpactFlash: false, hitBy: null, down: false, out: false, ulting: false };
type Move = (typeof MOVES)[keyof typeof MOVES];
const node = (n: string) => scene.getTransformNodeByName(n) as TransformNode;
/** One strike: how far the limb is out toward the foe on the hit frame against its furthest, how far off the front it points then, and how long the strike held the body. */
function swing(m: Move, hitSec: number) {
  const tree = new CombatAnimTree(animator); let ended = 0; tree.onSettle = () => { if (!ended) ended = f; };
  let f = 0; for (; f < 30; f++) { tree.update(REST); scene.render(); }
  const read = STRIKE_READS[m.clip], outs: number[] = []; let off = 0; const from = f;
  let on = true; tree.onSettle = () => { on = false; if (!ended) ended = f - from; };
  for (; f < from + 110; f++) {
    tree.update({ ...REST, striking: on ? m.weight : null, strikeClip: m.clip, strikeSpeed: m.speed, strikeHitSec: hitSec, strikeSeq: 1 }); scene.render();
    const n = node(read.limb); for (const k of ['Hips', 'Spine', 'Spine1', 'Spine2']) node(k).computeWorldMatrix(true); n.computeWorldMatrix(true);
    const p = n.getAbsolutePosition(); outs.push(p.z);   // toward the foe: the body faces +z
    if (f - from === Math.round(hitSec * 60)) off = Math.abs(Math.atan2(p.x, p.z) * 57.3);
  }
  return { out: outs[Math.round(hitSec * 60)], most: Math.max(...outs.slice(0, 40)), off, ended };
}
const HITS: Record<string, (m: Move) => number> = {
  horde: (m) => STRIKE_TIMING[m.weight].hitAt,
  versus: (m) => attackFromMove(m, KARATE_ATTACKS.punch ?? Object.values(KARATE_ATTACKS)[0]).startupMs / 1000,
  showdown: (m) => bookMoveset(KARATE_ATTACKS)[m.id].startupSec,
};

describe('strikes in the fight modes', () => {
  for (const mode of Object.keys(HITS)) it(`${mode}: the blow is out and points at the foe on the frame it lands`, () => {
    for (const m of Object.values(MOVES)) {
      const s = swing(m, HITS[mode](m)), late = STRIKE_READS[m.clip].reachM;
      expect(s.out, `${m.id} out ${s.out.toFixed(2)} of ${s.most.toFixed(2)}`).toBeGreaterThan(late * 0.7);
      expect(s.off, `${m.id} points off`).toBeLessThan(22);
    }
  });
  it('a strike holds the body as long as it did (a mode gives control back at the end of the clip)', () => {
    for (const m of Object.values(MOVES)) {
      const on = swing(m, HITS.versus(m)).ended;
      setFeelUser(true); setFeelSession(null); setFeelOverride('combat.strikeSyncV1', 0);
      const off = swing(m, HITS.versus(m)).ended; resetFeelOverride('combat.strikeSyncV1');
      expect(Math.abs(on - off), `${m.id} ${off} → ${on} frames`).toBeLessThanOrEqual(1);
    }
  });
  it('0 is as before, where the blow was not out yet', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('combat.strikeSyncV1', 0);
    expect(swing(MOVES.typhoon, 0.13).out).toBeLessThan(STRIKE_READS.karate_typhoon.reachM * 0.7);
  });
  it('the pace: the clip ends when it did, whatever the hit', () => {
    for (const m of Object.values(MOVES)) { const r = STRIKE_READS[m.clip], p = paceStrike(r, m.speed, 0.12); expect(0.12 + (r.clipSec - r.contactSec) / p.after).toBeCloseTo(r.clipSec / m.speed, 5); expect(p.after).toBeGreaterThan(0.3); }
  });
  it('Showdown and Duel say which strike it is, and that a chained one is new', () => {
    const feed = new SwingFeed(), set = bookMoveset(KARATE_ATTACKS), a = { move: set.jab }, b = { move: set.cross };
    const x = feed.read(a), y = feed.read(a), z = feed.read(b);
    expect(x.strikeClip).toBe('jab'); expect(z.strikeClip).toBe('karate_cross'); expect(y.strikeSeq).toBe(x.strikeSeq); expect(z.strikeSeq).not.toBe(x.strikeSeq); expect(feed.read(null)).toEqual({});
  });
});
