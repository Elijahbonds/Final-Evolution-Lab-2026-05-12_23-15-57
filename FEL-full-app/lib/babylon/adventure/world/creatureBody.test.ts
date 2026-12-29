// lane/models-c (models pass phase 2, art.creatureBodyV1): one body per creature, everywhere. With the knob at 0 the modes' hook builds
// the A2 capsule exactly as before; on, the partner wears its garden body (its species' shape, line, tint and accessory) as ONE mesh,
// drawn inside the capsule the game tests against, and it moves itself from the actor (speed, the air, a landing).
import { describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3, VertexBuffer, type AbstractMesh } from '@babylonjs/core';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { KAELOR_FINISHES } from '@/lib/sanctuary/kaelorLine';
import type { AdventureActor, AdventureSave, PartnerDef } from '../contracts';
import { buildCreatureBody } from './view';
import {
  ART_CREATURE_BODY_V1, ROAD_SIZE, buildRoadCreatureBody, landingPop, partnerCreatureBody, partnerRoadSpec, roadMotion, standInReach, stepRoadMotion,
  zoneCreatureBody, zoneCreatureRoadSpec, type RoadCreatureBody,
} from './creatureBody';

const withKnobs = <T,>(v: Record<string, number>, f: () => T): T => {
  setFeelUser(true); setFeelSession(null);
  for (const [k, x] of Object.entries(v)) setFeelOverride(k, x);
  try { return f(); } finally { for (const k of Object.keys(v)) resetFeelOverride(k); setFeelUser(false); }
};
const scene = (): Scene => { const sc = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 2, -8), sc); return sc; };
const actor = (id: string): AdventureActor => ({
  id, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, grounded: true, radius: 0.4, height: 1.8,
} as unknown as AdventureActor);
const pup = (stage: number, speciesId = 'cinderpup'): PartnerDef => ({ kind: 'creature', element: 'fire', name: 'Pup', creature: { speciesId, stage } } as unknown as PartnerDef);
const save = (tint: string, accessory: string): AdventureSave => ({ story: { flags: { 'sanctuary.look': `${tint}|${accessory}` } } } as unknown as AdventureSave);

/** How far any vertex of a body stands from its own axis, how high and how low (m, in the world, whatever its scales). */
const extent = (b: { meshes: AbstractMesh[]; root: { position: Vector3 } }): { reach: number; top: number; bottom: number } => {
  let reach = 0, top = -Infinity, bottom = Infinity;
  for (const m of b.meshes) {
    const p = m.getVerticesData(VertexBuffer.PositionKind)!, w = m.computeWorldMatrix(true);
    for (let i = 0; i < p.length; i += 3) { const v = Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), w); reach = Math.max(reach, Math.hypot(v.x - b.root.position.x, v.z - b.root.position.z)); top = Math.max(top, v.y); bottom = Math.min(bottom, v.y); }
  }
  return { reach, top, bottom };
};

describe('art.creatureBodyV1: the garden body on the road', () => {
  it('lane/creature-size: as big as the capsule it replaces, never past its reach, inside its actor (every species, stage, line, frame)', () => {
    const sc = scene();
    for (const kaelor of [0, 1]) for (const sp of ['cinderpup', 'strideraptor', 'gardenite']) for (const stage of [0, 1, 2]) for (const solid of [1.8, 1.4]) {   // 1.4: a summon in the Battle Royale
      const a = { ...actor(`s_${sp}${stage}`), height: solid } as AdventureActor;
      const old = buildCreatureBody(sc, a, 'fire', stage);
      sc.render();
      const was = extent(old);
      old.dispose();
      expect(was.reach).toBeCloseTo(standInReach(stage), 1);
      withKnobs({ 'art.creatureBodyV1': 1, 'art.kaelorLine': kaelor }, () => {
        const b = partnerCreatureBody(sc, a, pup(stage, sp), stage, null) as RoadCreatureBody;
        sc.render();
        const now = extent(b), id = `${sp} ${stage} ${kaelor} ${solid}`;
        expect(now.top, `${id} as tall`).toBeGreaterThanOrEqual(was.top);
        expect(now.top, `${id} inside its actor`).toBeLessThanOrEqual(solid * 1.03);   // its breath
        expect(now.reach, `${id} reach`).toBeLessThanOrEqual(kaelor && stage === 2 ? 1.05 : standInReach(stage) * 1.01);   // Kaelor's frame: the road limit it was built to
        expect(now.bottom, `${id} feet`).toBeGreaterThanOrEqual(-0.02);
        b.dispose();
      });
    }
    expect(sc.meshes.length).toBe(0);
  });

  it('lane/creature-size: Kaelor wings are never drawn smaller than the garden draws them, in every finish, and stay inside 1.05 m', () => {
    withKnobs({ 'art.creatureBodyV1': 1, 'art.kaelorLine': 1 }, () => {
      const sc = scene();
      for (const sp of ['cinderpup', 'strideraptor', 'gardenite']) for (const branch of ['war', 'swift', 'sage', null] as const) {
        const b = buildRoadCreatureBody(sc, actor(`w_${sp}_${branch}`), { ...partnerRoadSpec(pup(2, sp), null), branch, kaelor: { opened: [...KAELOR_FINISHES] } }, 2);
        sc.render();
        const { x } = b.garden.root.scaling, id = `${sp} ${branch}`;
        expect(b.garden.wings[0].scaling.x * x, `${id} wing`).toBeGreaterThanOrEqual(0.999);
        expect(extent(b).reach, `${id} reach`).toBeLessThanOrEqual(1.05);
        expect(extent(b).top, `${id} as tall as the capsule`).toBeGreaterThanOrEqual(1.2);   // the capsule stand-in's top at stage 2
        b.dispose();
      }
    });
  });

  it('lane/creature-size: the bigger body still plants its feet (the gait reads the road size) and lands inside its reach', () => {
    for (const [kaelor, limit] of [[0, standInReach(2)], [1, 1.05]] as const) withKnobs({ 'art.creatureBodyV1': 1, 'art.kaelorLine': kaelor }, () => {
      const sc = scene();
      const a = actor('land');
      const b = partnerCreatureBody(sc, a, pup(2), 2, null) as RoadCreatureBody;
      sc.render();
      expect(Math.hypot(b.garden.root.getWorldMatrix().m[8], b.garden.root.getWorldMatrix().m[10])).toBeCloseTo(ROAD_SIZE.quad.xz, 5);   // what gaitPose divides the stride by
      a.grounded = false; for (let i = 0; i < 12; i++) sc.render();
      a.grounded = true;
      for (let i = 0; i < 15; i++) { sc.render(); expect(extent(b).reach).toBeLessThanOrEqual(limit * 1.02); }
      b.dispose();
    });
  });

  // lane/creature-size: the owner turned it on (2026-12-22, "Scale up, then on"); 0 is still today's capsule, so the test sets it
  it('ships 1, and at 0 the hook builds the A2 capsule exactly (the same parts, sizes and places)', () => withKnobs({ 'art.creatureBodyV1': 0 }, () => {
    expect(ART_CREATURE_BODY_V1).toBe(1);
    const sc = scene();
    for (const stage of [0, 1, 2]) {
      const a = buildCreatureBody(sc, actor(`a${stage}`), 'fire', stage);
      const b = partnerCreatureBody(sc, actor(`a${stage}`), pup(stage), stage, null);
      expect(b.meshes.map((m) => m.name)).toEqual(a.meshes.map((m) => m.name));
      expect(b.meshes.map((m) => m.getTotalVertices())).toEqual(a.meshes.map((m) => m.getTotalVertices()));
      expect(b.meshes.map((m) => m.position.asArray())).toEqual(a.meshes.map((m) => m.position.asArray()));
      a.dispose(); b.dispose();
    }
    const z0 = buildCreatureBody(sc, actor('z'), 'water', 1), z1 = zoneCreatureBody(sc, actor('z'), 'shellhopper', 'water', 1);
    expect(z1.meshes.map((m) => m.getTotalVertices())).toEqual(z0.meshes.map((m) => m.getTotalVertices()));
  }));

  it('on: the partner is ONE mesh, inside its capsule, under the pose the movement view tilts', () => {
    withKnobs({ 'art.creatureBodyV1': 1 }, () => {
      const sc = scene();
      for (const [sp, shape] of [['cinderpup', 'quad'], ['strideraptor', 'strider'], ['gardenite', 'round']] as const) {
        for (const stage of [0, 1, 2]) {
          const a = actor(`p_${sp}${stage}`);
          const b = partnerCreatureBody(sc, a, pup(stage, sp), stage, null) as RoadCreatureBody;
          expect(b.meshes.length).toBe(1);
          expect(b.garden.shape).toBe(shape);
          expect(b.meshes[0].parent?.parent).toBe(b.pose);   // root → pose → the garden root → the mesh
          expect(b.pose.parent).toBe(b.root);
          // drawn inside the capsule the game tests against (the partner's radius and height), at rest and mid-stride
          sc.render();
          const p = b.meshes[0].getVerticesData(VertexBuffer.PositionKind)!;
          let r = 0, top = 0, bottom = Infinity;
          for (let i = 0; i < p.length; i += 3) { r = Math.max(r, Math.hypot(p[i], p[i + 2])); top = Math.max(top, p[i + 1]); bottom = Math.min(bottom, p[i + 1]); }
          const { x, y } = b.garden.root.scaling;   // lane/creature-size: girth and height may differ (the strider)
          expect(top * y, `${sp} ${stage}`).toBeLessThanOrEqual(a.height);
          expect(bottom * y).toBeGreaterThanOrEqual(-0.02);
          expect(r * x, `${sp} ${stage} reach`).toBeLessThanOrEqual(1.05);   // the capsule stand-in's own reach (its 1.6 m length / 2 at stage 2, wings 1.0)
          b.dispose();
        }
      }
      expect(sc.meshes.length).toBe(0);
      expect(sc.transformNodes.length).toBe(0);
    });
  });

  it('on: the save gives the road body the garden look (tint and accessory); a bot partner (no save) its species default', () => {
    withKnobs({ 'art.creatureBodyV1': 1 }, () => {
      const s = partnerRoadSpec(pup(1), save('coral', 'scarf'));
      expect(s.shape).toBe('quad');
      expect([s.tint, s.accessory]).toEqual(['#f08a7e', 'scarf']);
      withKnobs({ 'sanctuary.tintOn': 0, 'sanctuary.accessoriesOn': 0 }, () => {
        const off = partnerRoadSpec(pup(1), save('coral', 'scarf'));
        expect([off.tint, off.accessory]).toEqual([null, null]);   // the garden's own switches rule the road too
      });
      setFeelUser(true); setFeelOverride('art.creatureBodyV1', 1);
      const none = partnerRoadSpec(pup(1), null);
      expect([none.tint, none.accessory]).toEqual([null, null]);
      expect(partnerRoadSpec(pup(1, 'strideraptor')).shape).toBe('strider');
      expect(zoneCreatureRoadSpec('shellhopper', 'water').shape).toBe('round');
      expect(zoneCreatureRoadSpec('reefstone', 'earth').shape).toBe('quad');
      expect(zoneCreatureRoadSpec('nobody', 'earth').shape).toBe('quad');
    });
  });

  it('on: it moves itself from the actor: a walk when it moves, a tuck in the air, a squash on landing', () => {
    withKnobs({ 'art.creatureBodyV1': 1 }, () => {
      const sc = scene();
      const a = actor('mover');
      const b = partnerCreatureBody(sc, a, pup(1), 1, null) as RoadCreatureBody;
      const legX = () => b.garden.legs.map((l) => l.rotation.x);
      sc.render(); sc.render();
      const still = legX();
      a.vel.x = 3;
      for (let i = 0; i < 30; i++) { b.root.position.x += 0.05; sc.render(); }
      expect(b.motion.speed).toBeGreaterThan(1);
      expect(legX()).not.toEqual(still);
      a.grounded = false;
      for (let i = 0; i < 10; i++) sc.render();
      expect(b.motion.air).toBe(true);
      a.grounded = true;
      sc.render();
      expect(b.motion.landSec).toBeLessThan(0.2);
      b.dispose();
    });
    // the pure parts: a teleport reads no speed; the squash eases in and out
    const m = roadMotion();
    stepRoadMotion(m, 1 / 60, 0, 0, 0, null);
    stepRoadMotion(m, 1 / 60, 50, 0, 0, null);
    expect(m.speed).toBe(0);
    expect(landingPop(0)).toBe(1);
    expect(landingPop(0.1)).toBeLessThan(0.8);
    expect(landingPop(5)).toBe(1);
    expect(landingPop(Infinity)).toBe(1);
  });

  it('on: a road body is built from any spec (the Coast creatures), one mesh', () => {
    withKnobs({ 'art.creatureBodyV1': 1 }, () => {
      const sc = scene();
      const road = buildRoadCreatureBody(sc, actor('r'), { shape: 'quad', element: 'fire' }, 2);
      expect(road.meshes.length).toBe(1);
      road.dispose();
      const z = zoneCreatureBody(sc, { id: 'coast_c_x' } as AdventureActor, 'embergull', 'fire', 1) as RoadCreatureBody;
      expect([z.meshes.length, z.garden.shape]).toEqual([1, 'strider']);
      z.root.position.set(0.1, 0, 0); sc.render(); z.root.position.set(0.2, 0, 0); sc.render();   // no actor: the root's own motion
      expect(z.motion.speed).toBeGreaterThan(0);
      z.dispose();
    });
  });
});
