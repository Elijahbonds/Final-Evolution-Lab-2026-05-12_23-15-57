// lane/world-integrate: what is about to be seen is drawn once ahead, one new look a frame, and nobody is told.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FreeCamera, MeshBuilder, MultiMaterial, NullEngine, Scene, StandardMaterial, SubMesh, TransformNode, Vector3, type Mesh } from '@babylonjs/core';
import { FIRST_DRAW_WAIT_FRAMES, firstDrawsOf } from './firstDraw';

const engines: NullEngine[] = [];
afterEach(() => { for (const e of engines.splice(0)) e.dispose(); });
function rig() {
  const engine = new NullEngine(); engines.push(engine);
  engine.enableScissor = () => {}; engine.disableScissor = () => {};   // the null engine has no clip
  const scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 0, -10), scene);
  const root = new TransformNode('place', scene); root.setEnabled(false);
  const drawn: string[] = [];
  const box = (name: string, mat: StandardMaterial | null): Mesh => { const m = MeshBuilder.CreateBox(name, {}, scene); m.parent = root; m.material = mat; const f = m.render.bind(m); m.render = ((...a: Parameters<Mesh['render']>) => { expect(m.isEnabled()).toBe(true); drawn.push(name); return f(...a); }) as Mesh['render']; return m; };
  return { engine, scene, root, drawn, box, mat: (n: string) => new StandardMaterial(n, scene) };
}

describe('the first draw, spread out', () => {
  it('one new look a frame, one draw for a shared look, and the place stays switched off', async () => {
    const { scene, root, drawn, box, mat } = rig(), a = mat('a'), f = firstDrawsOf(scene);
    const list = [box('one', a), box('same', a), box('two', mat('b')), box('three', mat('c'))]; let done = false;
    void f.add(list).then(() => { done = true; });
    for (let i = 0; i < 20 && !done; i++) { const n = drawn.length; scene.render(); await Promise.resolve(); expect(drawn.length - n).toBeLessThanOrEqual(1); expect(root.isEnabled(false)).toBe(false); }
    expect(drawn.length).toBe(3); expect(drawn).toContain('two'); expect(drawn).toContain('three'); expect([done, f.busy, f.ahead]).toEqual([true, false, 3]);
    await f.add(list); expect(drawn.length).toBe(3);   // known now: at once, nothing drawn
  });
  it('a joined body, one mesh with several looks, takes a frame for each', async () => {
    const { scene, drawn, box, mat } = rig(), m = box('body', null), multi = new MultiMaterial('m', scene); multi.subMaterials.push(mat('skin'), mat('shirt'), mat('shoes')); m.material = multi;
    m.subMeshes = []; for (let i = 0; i < 3; i++) new SubMesh(i, 0, 24, i * 12, 12, m); let done = false;
    void firstDrawsOf(scene).add([m]).then(() => { done = true; });
    for (let i = 0; i < 20 && !done; i++) { const n = drawn.length; scene.render(); await Promise.resolve(); expect(drawn.length - n).toBeLessThanOrEqual(1); }
    expect([done, drawn.length]).toEqual([true, 3]);
  });
  it('clips to one pixel, and lets go of the clip', () => {
    const { engine, scene, box, mat } = rig(), on = vi.spyOn(engine, 'enableScissor'), off = vi.spyOn(engine, 'disableScissor');
    void firstDrawsOf(scene).add([box('one', mat('a'))]); scene.render();
    expect(on).toHaveBeenCalledWith(0, 0, 1, 1); expect(off).toHaveBeenCalledTimes(1);
  });
  it('what play has drawn already is not drawn again', async () => {
    const { scene, root, drawn, box, mat } = rig(), a = mat('a'); root.setEnabled(true); const m = box('one', a);
    firstDrawsOf(scene); scene.render(); drawn.length = 0; root.setEnabled(false);
    await firstDrawsOf(scene).add([m]); expect(drawn).toEqual([]);
  });
  it('a shader that never comes is passed over, and the others do not wait for it', async () => {
    const { scene, drawn, box, mat } = rig(), stuck = box('stuck', mat('a')), fine = box('fine', mat('b')), f = firstDrawsOf(scene); stuck.isReady = () => false; let done = false;
    void f.add([stuck, fine]).then(() => { done = true; });
    scene.render(); scene.render(); expect(drawn).toEqual(['fine']);
    for (let i = 0; i <= FIRST_DRAW_WAIT_FRAMES + 2; i++) scene.render(); await Promise.resolve();
    expect([done, f.passed]).toEqual([true, 1]);
  });
  it('the scene closing lets every waiter go', async () => {
    const { scene, box, mat } = rig(); let done = false; void firstDrawsOf(scene).add([box('one', mat('a'))]).then(() => { done = true; });
    scene.dispose(); await Promise.resolve(); expect(done).toBe(true);
  });
});
