import { AbstractMesh, Color3, Mesh, NullEngine, PBRMaterial, Scene } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { keepDye, standsOn, wearsGi } from './clothTailored';
import { FITS, wearFit } from './fits';
import { applyKit } from './kit';

const body = (gi: boolean) => {
  const scene = new Scene(new NullEngine()), mesh = (name: string, mat: string, felTailored?: object) => { const m = new Mesh(name, scene); m.material = new PBRMaterial(mat, scene); m.metadata = felTailored ? { felTailored } : null; return m; };
  const top = mesh('Kit_tops_top_tee', 'jersey.top_tee', gi ? { cloth: 'sweat', gi: true, dyed: true } : { cloth: 'tee' }), legs = mesh('Kit_shorts_pants_cargo', 'shorts.pants_cargo', gi ? { cloth: 'joggers', dyed: true } : { cloth: 'shorts' });
  const shoes = ['Kit_shoes_shoes_evo', 'Kit_shoes_shoes_flight'].map((n) => mesh(n, 'shoes.evo')); return { top, legs, shoes, all: [top, legs, ...shoes] as AbstractMesh[] };
};
describe('a gi is worn barefoot and keeps its colour (art.clothGi)', () => {
  it('no shoe shows under a gi, and none of them holds the body off the floor', () => {
    const b = body(true); applyKit(b.all, null, 'karate-vs'); expect(b.shoes.map((m) => m.isVisible)).toEqual([false, false]); expect(b.top.isVisible && b.legs.isVisible).toBe(true);
    expect(wearsGi(b.all)).toBe(true); expect(standsOn(b.all)).toEqual([b.top, b.legs]);
  });
  it('shoes a player picked stay on, and hold the body up', () => {
    const b = body(true); applyKit(b.all, { shoes: 'shoes_flight' }, 'karate-vs'); expect(b.shoes.map((m) => m.isVisible)).toEqual([false, true]); expect(standsOn(b.all)).toEqual(b.all);
  });
  it('any other clothes: shoes as ever', () => {
    const b = body(false); applyKit(b.all, null, 'karate-vs'); expect(b.shoes.filter((m) => m.isVisible)).toHaveLength(1); expect(standsOn(b.all)).toBe(b.all); expect(keepDye(b.all)).toBe(0);
  });
  it('the team colours of a rival go on their shoes and not on the red', () => {
    const b = body(true); wearFit({ meshes: b.all }, FITS[0]); for (const m of [b.top, b.legs]) expect((m.material as PBRMaterial).albedoColor.equals(Color3.White())).toBe(true);
    const c = body(false); wearFit({ meshes: c.all }, FITS[0]); expect((c.top.material as PBRMaterial).albedoColor.equals(Color3.White())).toBe(false);
  });
});
