// owner 2026-12-26: the Dunk Contest's second place, a dark packed gym (dunk.gym). The off value, who is offered it, the pick, the hall's plan
// against the public court and the Dunk's own rim, and the hall on a real scene (draws, what is taken down with it).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MeshBuilder, NullEngine, PBRMaterial, StandardMaterial, Scene, TransformNode } from '@babylonjs/core';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { FULL_COURT } from '../hoops/fullcourt/court';
import { buildGymProp, buildHoopsGym, spareFromGymSpot, drawGymFloor, GYM_PAINT } from '../court/HoopsGym';
import { cornerPanes, cornerRideFor, GLASS } from '../core/DunkParkour';
import { MOODS } from '../scene/moods';
import { isCourtLocationId } from './courtLocations';
import { DUNK_GYM, DUNK_GYM_HOUR, DUNK_GYM_ID, DUNK_GYM_MODES, DUNK_GYM_ON, DUNK_RIM_Z, gymPick, gymPicked, gymPlan, readGymPick } from './dunkGym';
import { VENUE_SPECS } from './venueSpecs';

const lin = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = (h: string): number => { const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

describe('the Dunk Contest\'s gym', () => {
  it('ships beside its knob, off; off, nothing is picked whatever the address or the memory says', () => {
    expect(FEEL_KNOB_BY_ID.get('dunk.gym')?.def).toBe(DUNK_GYM_ON);
    for (const url of [null, 'gym', 'venice']) for (const stored of [null, 'gym']) expect(gymPicked(false, url, stored)).toBe(false);
    expect(readGymPick()).toBe(false); expect(gymPick()).toEqual({});
  });

  it('on: the beach still opens (nothing picked), the address wins over the memory, and the gym is the Dunk Contest\'s alone', () => {
    expect(gymPicked(true, null, null)).toBe(false); expect(gymPicked(true, 'gym', null)).toBe(true); expect(gymPicked(true, null, 'gym')).toBe(true);
    expect(gymPicked(true, 'venice', 'gym')).toBe(false); expect(gymPicked(true, 'rooftop', 'gym')).toBe(false);
    expect([...DUNK_GYM_MODES]).toEqual(['dunk']);
    expect(isCourtLocationId(DUNK_GYM_ID)).toBe(false);   // no other mode can open on it, whatever is remembered
    const splash = readFileSync('components/games/boot-splash.tsx', 'utf8');
    expect(splash).toContain('gym.offered ? [readyCourtLocations()[0], DUNK_GYM, ...readyCourtLocations().slice(1)] : readyCourtLocations()');   // Venice first, the gym second
  });

  it('the hall stands round a full public-rules court whose near rim is the Dunk\'s own', () => {
    const P = gymPlan(), hoop = (VENUE_SPECS.basketball_dunk.props as { kind: string; position: number[] }[]).find((p) => p.kind === 'hoop')!;
    expect(P.court.rimZ).toBe(hoop.position[2]); expect(DUNK_RIM_Z).toBe(hoop.position[2]);
    expect(P.court.maxZ - P.court.minZ).toBeCloseTo(FULL_COURT.LENGTH_M); expect(P.court.maxX - P.court.minX).toBe(FULL_COURT.WIDTH_M);
    expect(P.court.rimZ - P.court.minZ).toBeCloseTo(FULL_COURT.RIM_FROM_BASELINE_M);
    // four banks, one a side, each facing the court, none on the floor or on the corner surfaces the dunk uses
    expect(P.stands.length).toBe(4);
    for (const s of P.stands) expect((0 - s.x) * s.nx + (P.court.midZ - s.z) * s.nz).toBeGreaterThan(0);
    for (const p of cornerPanes(GLASS.halfX, -7.5)) expect(Math.abs(p.cx) + 3.5).toBeLessThan(Math.min(...P.stands.filter((s) => s.nx).map((s) => Math.abs(s.x))));
    for (const s of P.stands) { const deep = s.rows * P.step.depth; expect(Math.abs(s.nx ? s.x : s.z - P.court.midZ) + deep).toBeLessThanOrEqual((s.nx ? P.hall.maxX : (P.hall.maxZ - P.hall.minZ) / 2) + 1e-6); }
    expect(P.spot.at[2]).toBe(P.court.rimZ); expect(P.spot.from[1]).toBeLessThan(P.hall.height);
  });

  it('the corner surfaces are the same game: the bleachers stand where the bus does', () => {
    expect(cornerRideFor('gym').kind).toBe('bleachers'); expect(cornerRideFor('venice').kind).toBe('hoopbus');
  });

  it('it reads: the lines 3:1 and more on the wood and the paint area, the ball off the wood, the light from the camera\'s side; and the house is dark', () => {
    expect(ratio(GYM_PAINT.line, GYM_PAINT.wood)).toBeGreaterThan(4.4); expect(ratio(GYM_PAINT.line, GYM_PAINT.key)).toBeGreaterThan(4.4);
    expect(ratio('#cc6d35', GYM_PAINT.wood)).toBeGreaterThan(ratio('#cc6d35', '#1B7FB5'));   // the control: the blue court
    const L = DUNK_GYM_HOUR.light; expect(L.sunDir[0]).toBeLessThan(0); expect(L.sunDir[1]).toBeLessThan(0); expect(L.sunDir[2]).toBeLessThan(0);
    expect(L.exposure).toBeGreaterThanOrEqual(MOODS.indoorArena.exposure); expect(DUNK_GYM_HOUR.dusk).toBeNull();
    expect(lum(DUNK_GYM.environment!.skyTop)).toBeLessThan(0.01);
  });

  it('the floor is drawn for both ends of the court (five-on-five can move in): two lanes, two arcs, a centre circle', () => {
    const calls: string[] = [];
    const g = new Proxy({}, { get: (_t, k) => (...a: number[]) => { calls.push(String(k)); return k === 'createRadialGradient' ? { addColorStop: () => {} } : a; }, set: () => true }) as unknown as CanvasRenderingContext2D;
    drawGymFloor(g, 1024, 1664, 18.2, 31.2, 12.425);
    expect(calls.filter((c) => c === 'ellipse').length).toBe(5); expect(calls.filter((c) => c === 'strokeRect').length).toBe(3);
  });

  it('on a scene: five draws, one lamp, the spec\'s blue ground out of sight, everything gone with the venue; the corner props are one mesh each', () => {
    const engine = new NullEngine(), scene = new Scene(engine), root = new TransformNode('nexus_basketball_dunk', scene);
    const ground = MeshBuilder.CreateGround('venue_ground', { width: 16, height: 28 }, scene); ground.parent = root; ground.material = new PBRMaterial('nexus_groundMat', scene);
    const h = buildHoopsGym(scene, root);
    expect(h.draws).toBe(5); expect(scene.meshes.filter((m) => m.name.startsWith('hoops_gym')).length).toBe(5); expect(scene.lights.length).toBe(1);
    expect(ground.isVisible).toBe(false);
    // the spotlight stays off a StandardMaterial (it reads the lamp's units raw: the judges' cloth went white), once each, and on the players
    const cloth = MeshBuilder.CreateBox('jt_front', {}, scene); cloth.material = new StandardMaterial('jt_cloth', scene); const body = MeshBuilder.CreateBox('body', {}, scene); body.material = new PBRMaterial('skin', scene);
    expect(spareFromGymSpot(scene)).toBe(1); expect(spareFromGymSpot(scene)).toBe(0); expect(scene.lights[0].excludedMeshes).toContain(cloth); expect(scene.lights[0].excludedMeshes).not.toContain(body);
    for (const k of ['bleachers', 'pads'] as const) { const p = buildGymProp(scene, k); expect(p.getChildMeshes().length, k).toBe(1); p.dispose(); }
    root.dispose();
    expect(scene.meshes.filter((m) => m.name.startsWith('hoops_gym')).length).toBe(0); expect(scene.lights.length).toBe(0);
    expect(scene.materials.filter((m) => m.name.startsWith('hoops_gym')).map((m) => m.name)).toEqual([]);   // (its two textures need a canvas, which a headless scene has not)
    engine.dispose();
  });
});
