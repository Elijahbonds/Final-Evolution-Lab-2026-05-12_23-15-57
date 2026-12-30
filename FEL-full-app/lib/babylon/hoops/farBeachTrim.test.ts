import { afterEach, describe, expect, it } from 'vitest';
import { MeshBuilder, NullEngine, Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
import { mountFarBeachTrim } from './farBeachTrim';
import { THIN_HIDE_MASK } from '../scene/thinLodBatch';
import { CALLOUT_SPOT, CALLOUT_SPOT_BEHIND, calloutCss } from '../premium/juiceStyles';

let engine: NullEngine | null = null;
afterEach(() => engine?.dispose());
describe('the far beach props of 3v3 from behind the play', () => {
  it('go only while that view is up, and come back exactly; the shops, the sand, the sea and the court stay', () => {
    engine = new NullEngine(); const scene = new Scene(engine); new UniversalCamera('c', new Vector3(0, 6, 14), scene);
    const box = (n: string, x: number, z: number, w = 2) => { const m = MeshBuilder.CreateBox(n, { width: w, height: 2, depth: w }, scene); m.position.set(x, 1, z); m.computeWorldMatrix(true); return m; };
    const flag = box('flag', 21, -40), hut = box('hut', 30, -46, 4), shops = box('shops', 0, -24, 6), sand = box('sand', 114, -64, 100), ball = box('ball', 0, 3, 0.3);
    flag.layerMask = 0x0ffffff1; let on = false; const all = [flag, hut, shops, sand, ball], masks = () => all.map((m) => m.layerMask), before = masks();
    const t = mountFarBeachTrim(scene, () => on); const draw = (n: number) => { for (let i = 0; i < n; i++) scene.render(); };
    draw(40); expect(masks()).toEqual(before);
    on = true; draw(40); expect(t.hidden).toBe(2); expect([flag.layerMask, hut.layerMask]).toEqual([THIN_HIDE_MASK, THIN_HIDE_MASK]); expect(masks().slice(2)).toEqual(before.slice(2));
    const late = box('late', -20, -44); draw(31); expect(late.layerMask).toBe(THIN_HIDE_MASK);
    on = false; draw(1); expect(masks()).toEqual(before); expect(late.layerMask).not.toBe(THIN_HIDE_MASK);
    on = true; draw(31); t.dispose(); expect(masks()).toEqual(before); scene.dispose();
  });
});
describe('the message pill', () => {
  it('stands where it always did, and beside the backboard from behind the play in 3v3', () => {
    expect(calloutCss('#fff')).toContain(`left:${CALLOUT_SPOT.left}%;top:${CALLOUT_SPOT.top}%;transform:translate(-50%,-50%)`);
    expect([CALLOUT_SPOT.left, CALLOUT_SPOT.top]).toEqual([50, 68]);
    expect(calloutCss('#fff', CALLOUT_SPOT_BEHIND)).toContain('left:27%;top:24%;transform:translate(-50%,-50%)');
  });
});
