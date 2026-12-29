/** lane/travel: home from the Coast to a stop picked on the map: the city moves the camera a frame before you, and the haze must stay shut. */
import { expect, it } from 'vitest';
import { NullEngine, Scene, TargetCamera, Vector3 } from '@babylonjs/core';
import { Seam, setStagePort, type Within } from './seam';
import type { PlaceId } from './crossings';

it('the haze stays round the camera while the camera is already across the city', () => {
  const engine = new NullEngine(), pen = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
  engine.createCanvas = ((width: number, height: number) => ({ width, height, getContext: () => pen })) as never;
  const scene = new Scene(engine), cam = new TargetCamera('c', new Vector3(0, 3, 7), scene);
  const me = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, state: 'ground', warp: null };
  let at: PlaceId = 'coast';
  const within: Within = { at: () => at, want: () => {}, ready: () => true, broken: () => false, change: (to) => { at = to; }, landing: () => ({ pos: { x: -100, y: 0, z: -69 }, yaw: 0 }) };
  setStagePort(null);
  const s = new Seam('city', { player: me, playerId: 'p', movement: { inspect: () => undefined } } as never, scene, cam, { snapTo: (p: Vector3) => { cam.position.copyFrom(p); } } as never, null, within);
  s.ferry('city');
  for (let i = 0; i < 200 && at === 'coast'; i++) s.frame(1 / 60);
  cam.position.set(608, 3, 184);   // the city's fast travel, before the sim has moved you
  s.frame(1 / 60);
  const m = scene.getMeshByName('seam_cloud')!;
  expect(m.isVisible).toBe(true); expect(m.position.x).toBe(608); expect(m.scaling.x).toBeLessThan(2.5);
  s.dispose(); engine.dispose();
});
