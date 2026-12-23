// lane/models-c (models pass phase 4, art.foeBodiesV1): the story's foes and bosses as stand-ins that move. The bar (§5 phase 4): the
// knob at 0 builds today's primitives exactly; on, each foe is ONE mesh (no more than its placeholder), drawn inside the capsule the game
// tests against (a flyer no wider than its placeholder's wing), the Stillwarden's weak points sit where the def puts them with their
// centres outside the body's solids and nothing of the body in front of them, and it moves from the combat system's tell.
import { describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3, VertexBuffer, type AbstractMesh } from '@babylonjs/core';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import type { AdventureActor } from '../contracts';
import { MONSTERS } from '../combat/monsters/defs';
import { PLACEHOLDER_BOSS } from '../combat/bosses/defs';
import { WISP, CHAMPION } from './ch1/bestiary';
import { buildMonsterBody } from './view';
import { ART_FOE_BODIES_V1, attackLean, foeMotion, foeShape, insideSolids, type FoeBody, type FoeKind, type FoeTell } from './foeBodies';

const withKnobs = <T,>(v: Record<string, number>, f: () => T): T => {
  setFeelUser(true); setFeelSession(null);
  for (const [k, x] of Object.entries(v)) setFeelOverride(k, x);
  try { return f(); } finally { for (const k of Object.keys(v)) resetFeelOverride(k); setFeelUser(false); }
};
const scene = (): Scene => { const sc = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 3, -14), sc); return sc; };
const actor = (id: string, r: number, h: number, element: string | null = null): AdventureActor => ({
  id, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, grounded: true, radius: r, height: h,
  stats: { hp: { cur: 100, max: 100 }, element },
} as unknown as AdventureActor);

/** Every foe the story builds: A2's five at their defs' sizes, the Glint, Stonebanner and the Stillwarden. */
const FOES: Array<[string, FoeKind, number, number, string | null]> = [
  ...(['brute', 'skitter', 'caster', 'flyer', 'swarm'] as const).map((k) => [k, k, MONSTERS[k].radius, MONSTERS[k].height, MONSTERS[k].element] as [string, FoeKind, number, number, string | null]),
  ['glint', 'flyer', WISP.radius, WISP.height, 'light'], ['stonebanner', 'brute', CHAMPION.radius, CHAMPION.height, null],
  ['stillwarden', 'boss', PLACEHOLDER_BOSS.radius, PLACEHOLDER_BOSS.height, 'earth'],
];

describe('art.foeBodiesV1: the story foes as stand-ins that move', () => {
  // lane/creature-size: the owner turned it on (2026-12-22, "Scale up, then on"); 0 is still the primitives, so the test sets it
  it('ships 1, and at 0 the hook builds the primitives exactly', () => withKnobs({ 'art.foeBodiesV1': 0 }, () => {
    expect(ART_FOE_BODIES_V1).toBe(1);
    const sc = scene();
    for (const [id, kind, r, h] of FOES) {
      const b = buildMonsterBody(sc, actor(id, r, h), kind);
      const want = kind === 'boss' ? 3 : kind === 'flyer' ? 2 : 1;
      expect(b.meshes.length, id).toBe(want);
      b.dispose();
    }
  }));

  it('on: each is ONE mesh, inside its capsule (a flyer no wider than its placeholder wing), and disposes clean', () => {
    withKnobs({ 'art.foeBodiesV1': 1 }, () => {
      const sc = scene();
      for (const [id, kind, r, h, el] of FOES) {
        const b = buildMonsterBody(sc, actor(id, r, h, el), kind, null) as FoeBody;
        expect(b.meshes.length, id).toBe(1);
        sc.render();
        const p = b.meshes[0].getVerticesData(VertexBuffer.PositionKind)!;
        let reach = 0, top = 0, bottom = Infinity;
        for (let i = 0; i < p.length; i += 3) { reach = Math.max(reach, Math.hypot(p[i], p[i + 2])); top = Math.max(top, p[i + 1]); bottom = Math.min(bottom, p[i + 1]); }
        const maxReach = kind === 'flyer' ? 2 * r : r;   // view.ts's flyer wing is 4 r wide
        expect(reach, `${id} reach ${reach.toFixed(2)} of ${maxReach}`).toBeLessThanOrEqual(maxReach * 1.001);
        expect(top, `${id} top`).toBeLessThanOrEqual(h * 1.03);   // its breath and a hover: 3 % at most
        expect(bottom, `${id} bottom`).toBeGreaterThanOrEqual(-0.01);
        b.dispose();
      }
      expect(sc.meshes.length).toBe(0);
      expect(sc.transformNodes.length).toBe(0);
    });
  });

  /** Vertices in the world, from the body's axis. */
  const extent = (b: { meshes: AbstractMesh[] }): { reach: number; top: number; bottom: number } => {
    let reach = 0, top = -Infinity, bottom = Infinity;
    for (const m of b.meshes) {
      const p = m.getVerticesData(VertexBuffer.PositionKind)!, w = m.computeWorldMatrix(true);
      for (let i = 0; i < p.length; i += 3) { const v = Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), w); reach = Math.max(reach, Math.hypot(v.x, v.z)); top = Math.max(top, v.y); bottom = Math.min(bottom, v.y); }
    }
    return { reach, top, bottom };
  };

  it('lane/creature-size: on, each stands as tall as the primitives it replaces, and walks without its feet in the ground or past the old reach', () => {
    const sc = scene();
    for (const [id, kind, r, h, el] of FOES) {
      const old = withKnobs({ 'art.foeBodiesV1': 0 }, () => buildMonsterBody(sc, actor(id, r, h, el), kind, null));
      sc.render();
      const was = extent(old);
      old.dispose();
      withKnobs({ 'art.foeBodiesV1': 1 }, () => {
        const a = actor(id, r, h, el);
        const b = buildMonsterBody(sc, a, kind, null) as FoeBody;
        sc.render();
        const tall = () => { const e = extent(b); return e.top - e.bottom; };
        let now = tall();
        if (kind === 'flyer') for (let i = 0; i < 60; i++) { sc.render(); now = Math.max(now, tall()); }   // a flyer flaps: its height over a second of it
        expect(now, `${id} as tall`).toBeGreaterThanOrEqual((was.top - was.bottom) * 0.95);
        a.vel.x = 3;
        for (let i = 0; i < 120; i++) {
          sc.render();
          const e = extent(b);
          if (kind !== 'flyer') expect(e.bottom, `${id} feet`).toBeGreaterThanOrEqual(-0.02);
          expect(e.reach, `${id} walking`).toBeLessThanOrEqual(Math.max(was.reach, r) * 1.06);   // the box's own corners stood 0.28 r past the solid
        }
        b.dispose();
      });
    }
    expect(sc.meshes.length).toBe(0);
  });

  it('the Stillwarden: each weak point where its def puts it, its centre outside the body, nothing of the body in front of it', () => {
    const shape = foeShape('boss', PLACEHOLDER_BOSS.radius, PLACEHOLDER_BOSS.height);
    const weak = shape.solids.filter((s) => s.weak);
    expect(weak.map((s) => s.c)).toEqual(PLACEHOLDER_BOSS.weakPoints.map((w) => [w.offset.x, w.offset.y, w.offset.z]));
    for (const w of PLACEHOLDER_BOSS.weakPoints) {
      const c: [number, number, number] = [w.offset.x, w.offset.y, w.offset.z];
      expect(insideSolids(shape, c), w.part).toBe(false);
      // facing out: away from the body's axis (and up, for the shoulder), the way clear of the body for 2 m
      const out = new Vector3(w.offset.x, w.part === 'shoulder' ? 0.6 : 0, w.offset.z).normalize();
      for (let t = 0.05; t <= 2; t += 0.05) expect(insideSolids(shape, [c[0] + out.x * t, c[1] + out.y * t, c[2] + out.z * t]), `${w.part} at ${t}`).toBe(false);
      // set IN the surface: the body is within the weak point's own radius (0.3 m) of its centre, behind it
      const back = new Vector3(-out.x, -out.y, -out.z);
      let hit = false;
      for (let t = 0; t <= 0.35; t += 0.01) if (insideSolids(shape, [c[0] + back.x * t, c[1] + back.y * t, c[2] + back.z * t])) hit = true;
      expect(hit, `${w.part} sits on the body`).toBe(true);
    }
    // the primitives today: the core is inside the capsule body (the audit's F4); here it is not
    expect(Math.hypot(0.9, 0)).toBeLessThan(PLACEHOLDER_BOSS.radius);
  });

  it('it moves from the tell: a wind-up lean back, a lunge on the strike, the recovery eased over the def recoverSec, a flinch when hit', () => {
    const m = foeMotion();
    const windup: FoeTell = { phase: 'windup', t01: 0.5, attackId: 'brute.overhead' };
    expect(attackLean(windup, m)).toBeLessThan(0);
    expect(attackLean({ ...windup, phase: 'strike', t01: 1 }, m)).toBeGreaterThan(0);
    m.recover = 0; m.recoverOf = 0.9;
    const early = attackLean(null, m);
    m.recover = 0.6;
    expect(attackLean(null, m)).toBeLessThan(early);
    m.recover = 1;
    expect(attackLean(null, m)).toBe(0);
    withKnobs({ 'art.foeBodiesV1': 1 }, () => {
      const sc = scene();
      let tell: FoeTell | null = null;
      const a = actor('b1', 0.9, 2.6);
      const b = buildMonsterBody(sc, a, 'brute', () => tell) as FoeBody;
      const body = b.nodes.get('body')!;
      sc.render();
      tell = { phase: 'windup', t01: 0.9, attackId: 'brute.overhead' };
      sc.render();
      expect(body.rotation.x).toBeLessThan(-0.2);
      expect(b.nodes.get('arm1')!.rotation.x).toBeLessThan(-1);
      tell = { phase: 'strike', t01: 1, attackId: 'brute.overhead' };
      sc.render();
      expect(body.rotation.x).toBeGreaterThan(0.2);
      tell = null;
      sc.render();
      expect(b.motion.recoverOf).toBe(MONSTERS.brute.attacks.find((x) => x.id === 'brute.overhead')!.recoverSec);
      (a.stats.hp as { cur: number }).cur = 60;
      sc.render();
      expect(b.motion.flinch).toBeLessThan(0.1);
      b.dispose();
    });
  });

  it('on: Chapter 2 storm tint (a material set from outside) paints the whole body, as it painted the primitives', () => {
    withKnobs({ 'art.foeBodiesV1': 1 }, () => {
      const sc = scene();
      const b = buildMonsterBody(sc, actor('storm.drizzle', 0.35, 0.9), 'swarm');
      expect(b.meshes[0].useVertexColors).toBe(true);
      const own = b.meshes[0].material;
      b.meshes[0].material = own!.clone('storm');
      sc.render();
      expect(b.meshes[0].useVertexColors).toBe(false);
      b.dispose();
    });
  });
});
