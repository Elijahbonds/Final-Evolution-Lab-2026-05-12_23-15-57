// EACH WORLD'S PROPS AT THAT WORLD'S PLACES (lane/scenery-seat, 2026-12-24; Feel panel `art.dressPlacesOwn`). A later world's masters are clones of
// the first world's and shared its geometry; Babylon keeps thin-instance places on the GEOMETRY, so one set was drawn at the other's. Headless,
// on the real kit files and the real worlds.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// the NullEngine has no canvas to paint the ground textures on (dress.test.ts does the same)
vi.mock('../../visual/groundTextures', () => ({ groundTexture: () => null }));
import { FreeCamera, NullEngine, Scene, SceneLoader, Vector3, type Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { dressPlan, DRESS_PLACES_OWN, mountWorldDress } from './dress';
import { buildStoryMap } from './story/storyMap';
import { buildHub } from './hub/hub';
import { buildWorld1 } from './ch1/world1';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const realI = SceneLoader.ImportMeshAsync.bind(SceneLoader);
beforeEach(() => {
  vi.spyOn(SceneLoader, 'ImportMeshAsync').mockImplementation(((_n: string, root: string, f: string, sc: Scene) =>
    realI('', '', 'data:model/gltf-binary;base64,' + readFileSync(path.resolve('public', `${root}${f}`.replace(/^\//, ''))).toString('base64'), sc, undefined, '.glb')) as never);
});
afterEach(() => { vi.restoreAllMocks(); setFeelUser(false); });

/** Every prop mesh: where the GPU draws its copies, beside where they were put. */
async function props(own: 0 | 1) {
  setFeelUser(true); setFeelSession(null); setFeelOverride('art.dressPlacesOwn', own);
  const engine = new NullEngine();
  engine.getCaps().instancedArrays = true;   // the headless engine says no, and then nothing is uploaded at all
  const scene = new Scene(engine);
  new FreeCamera('cam', new Vector3(0, 5, -12), scene);
  const worlds = [...buildStoryMap([buildHub(), buildWorld1()]).worlds.values()];
  const n = await mountWorldDress(scene, worlds).loadProps();
  type Store = { matrixData: Float32Array; matrixBuffer: unknown };
  const all = (scene.meshes as Mesh[]).filter((m) => /^dress_prop_/.test(m.name) && m.thinInstanceCount > 0), store = (m: Mesh) => (m as unknown as { _thinInstanceDataStorage: Store })._thinInstanceDataStorage;
  const at = (m: Mesh) => Array.from({ length: m.thinInstanceCount }, (_, i) => `${store(m).matrixData[i * 16 + 12].toFixed(1)},${store(m).matrixData[i * 16 + 14].toFixed(1)}`).join(' ');
  const list = all.map((m) => {   // the places the GPU reads are the buffer on the geometry: whose is it?
    const buf = (m.geometry!.getVertexBuffer('world3') as unknown as { _buffer: unknown })._buffer, whose = all.find((o) => store(o).matrixBuffer === buf);
    return { name: m.name, copies: m.thinInstanceCount, drawn: whose ? at(whose) : 'nobody', put: at(m) };
  });
  return { scene, worlds, n, list };
}

describe('a model two worlds use', () => {
  it('is drawn in each world where that world put it', async () => {
    const { scene, worlds, n, list } = await props(1);
    expect(n).toBe(worlds.reduce((s, w) => s + dressPlan(w).length, 0));
    expect(list.length).toBeGreaterThan(5);
    expect(list.filter((m) => m.drawn !== m.put)).toEqual([]);
    const all = list.flatMap((m) => m.drawn.split(' ').map((q) => q.split(',').map(Number)));
    for (const w of worlds) for (const p of dressPlan(w)) expect(all.some(([x, z]) => Math.abs(x - p.x) < 0.11 && Math.abs(z - p.z) < 0.11), `${w.id} ${p.model}`).toBe(true);
    scene.dispose();
  }, 30000);
  it('as it was (0): one world\'s set is drawn at the other\'s places', async () => {
    const { scene, list } = await props(0);
    const wrong = list.filter((m) => m.drawn !== m.put);
    if (process.env.SHOW) process.stdout.write(wrong.map((m) => `${m.name} ×${m.copies}: put ${m.put.slice(0, 80)} drawn ${m.drawn.slice(0, 80)}`).join('\n') + '\n');
    expect(wrong.length).toBeGreaterThan(3);
    scene.dispose();
  }, 30000);
  it('ships beside its constant', () => { expect([0, 1]).toContain(DRESS_PLACES_OWN); });
});
