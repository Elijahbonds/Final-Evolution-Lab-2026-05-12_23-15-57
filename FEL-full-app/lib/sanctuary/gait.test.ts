// lane/models-c (models pass phase 3, art.creatureGait): feet that plant. The bar (docs/MODELS-PASS-AUDIT.md §5 phase 3): every shape and
// stage slides under 10 % at its walk and its run, measured on the real body's feet (gaitMeasure.ts), while today's sine (the knob at 0)
// still slides as the audit found (the control, so the measure is shown to see a slide when there is one).
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { animateBody, buildGardenBody } from './body';
import { ART_CREATURE_GAIT, footAt, gaitOut, gaitStep, newGait, slideShare, strideFor } from './gait';
import { measureSlide } from './gaitMeasure';

const scene = (): Scene => new Scene(new NullEngine());
const SPEED = { quad: { walk: 1.3, run: 4.2 }, strider: { walk: 1.5, run: 4.8 }, round: { walk: 0.9, run: 3.0 } } as const;   // roster.ts SHAPE_SPEED

describe('gait.ts: the planted gait', () => {
  it('ships 1 (phase 10, measured): a body built by default plants its feet, and 0 (gait false) keeps the sine exactly', () => {
    expect(ART_CREATURE_GAIT).toBe(1);
    const sc = scene();
    expect(buildGardenBody(sc, { id: 'a', shape: 'quad', element: 'fire', stage: 1 }).gait).not.toBeNull();
    expect(buildGardenBody(sc, { id: 'b', shape: 'quad', element: 'fire', stage: 1, gait: false }).gait).toBeNull();
    expect(buildGardenBody(sc, { id: 'c', shape: 'quad', element: 'fire', stage: 1, gait: true }).gait).not.toBeNull();
  });

  it('a stance foot moves back at exactly the ground speed; a swing foot lifts and comes forward', () => {
    const { stride, duty, freq } = strideFor(0.3, 1.5);
    expect(duty).toBeGreaterThan(0.38); expect(duty).toBeLessThanOrEqual(0.62);
    // in stance the foot's place falls by stride over duty of a step: its speed is stride·freq/duty = v
    expect((stride * freq) / duty).toBeCloseTo(1.5, 6);
    const a = footAt(0.1, duty, stride), b = footAt(0.2, duty, stride);
    expect((a.x - b.x) / (0.1 / freq)).toBeCloseTo(1.5, 6);
    expect(a.up).toBe(0);
    expect(footAt(duty + (1 - duty) / 2, duty, stride).up).toBeCloseTo(1, 6);
    // faster: a longer stride and less of it on the ground
    expect(strideFor(0.3, 4).stride).toBeGreaterThan(stride);
    expect(strideFor(0.3, 4).duty).toBeLessThan(duty);
  });

  it('every shape and stage slides under 10 % at its walk and its run (the sine, the control, slides as the audit found)', () => {
    const sc = scene();
    const rows: string[] = [];
    for (const shape of ['quad', 'strider', 'round'] as const) {
      for (const stage of [0, 1, 2]) {
        for (const branch of shape === 'round' ? [null] : [null, 'swift' as const]) {
          for (const g of ['walk', 'run'] as const) {
            const v = SPEED[shape][g];
            const spec = { shape, element: 'fire' as const, stage, branch };
            const now = measureSlide(sc, { ...spec, gait: true }, v).slide;
            const was = measureSlide(sc, { ...spec, gait: false }, v).slide;
            rows.push(`${shape} s${stage}${branch ? ' swift' : ''} ${g}: ${(was * 100).toFixed(0)} % -> ${(now * 100).toFixed(1)} %`);
            expect(now, rows[rows.length - 1]).toBeLessThan(0.1);
            if (shape === 'quad') expect(was, `control ${rows[rows.length - 1]}`).toBeGreaterThan(0.3);
          }
        }
      }
    }
    expect(rows.length).toBe(30);
  });

  it('it leans into a turn and the head leads it; standing still, the legs stand straight', () => {
    const st = newGait(), out = gaitOut(4);
    for (let i = 0; i <= 30; i++) gaitStep(st, out, 'quad', i / 60, 3, i * 0.02, 0.25);   // turning right at 1.2 rad/s
    expect(out.lean).toBeLessThan(0);
    expect(out.headYaw).toBeGreaterThan(0);
    const still = newGait(), o2 = gaitOut(4);
    for (let i = 0; i <= 10; i++) gaitStep(still, o2, 'quad', i / 60, 0, 0, 0.25);
    expect(o2.angle).toEqual([0, 0, 0, 0]);
    expect(o2.lift).toEqual([1, 1, 1, 1]);
    expect(o2.moving).toBe(false);
  });

  it('on the body: the gait drives the legs while moving and leaves the acts their own poses', () => {
    const sc = scene();
    const b = buildGardenBody(sc, { id: 'g', shape: 'strider', element: 'wind', stage: 2, gait: true });
    for (let i = 0; i < 20; i++) { b.root.position.z = i * 0.05; b.root.computeWorldMatrix(true); animateBody(b, 'wander', i / 60, 0, 3, 0); }
    expect(b.legs.some((l) => Math.abs(l.rotation.x) > 0.05)).toBe(true);
    animateBody(b, 'sit', 1, 0, 0, 0);
    expect(b.legs.every((l) => l.scaling.y === 1)).toBe(true);
    // the slide measure itself: a foot that never moves reads 0, one that moves with the body reads 1
    const still = Array.from({ length: 10 }, () => [{ x: 0, y: 0, z: 0 }]);
    const along = Array.from({ length: 10 }, (_, k) => [{ x: 0, y: 0, z: k / 60 }]);
    expect(slideShare(still, 1 / 60, 1, 0.01)).toBe(0);
    expect(slideShare(along, 1 / 60, 1, 0.01)).toBeCloseTo(1, 6);
  });
});
