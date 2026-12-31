// lane/world-on: the city asleep while you are on the Coast (world.seams). Nothing of it ticks there, and it is as before when you are back.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  DirectionalLight, FreeCamera, Mesh, MeshBuilder, NullEngine, RenderTargetTexture, Scene, ShadowGenerator, TransformNode, Vector3, type AbstractMesh,
} from '@babylonjs/core';
import { asleepIn, mountPlaceSleep } from './placeSleep';
import { mountShadowCache, WARMUP_MS } from '../scene/ShadowCache';

const ASKED = ['isReady', 'isEnabled', 'computeWorldMatrix', 'getWorldMatrix', 'getBoundingInfo', 'isInFrustum', 'getLOD', 'getTotalVertices'] as const;
/** Counts what is asked of these meshes from now on. */
function watch(meshes: readonly AbstractMesh[]): () => string[] {
  const asked: string[] = [];
  for (const m of meshes) for (const k of ASKED) {
    const was = (m as unknown as Record<string, (...a: unknown[]) => unknown>)[k];
    (m as unknown as Record<string, unknown>)[k] = function (this: unknown, ...a: unknown[]) { asked.push(`${m.name}.${k}`); return was.apply(this, a); };
  }
  return () => asked.splice(0);
}
const names = (l: readonly { name: string }[] | null | undefined): string[] => (l ?? []).map((m) => m.name);

let engine: NullEngine | null = null;
afterEach(() => { engine?.dispose(); engine = null; });

function world() {
  engine = new NullEngine();
  const scene = new Scene(engine); new FreeCamera('cam', new Vector3(0, 5, -10), scene);
  const hub = new TransformNode('venice_courts', scene), city = new TransformNode('city_root', scene), coast = new TransformNode('coast_place', scene);
  const box = (n: string, p: TransformNode | null): Mesh => { const m = MeshBuilder.CreateBox(n, { size: 1 }, scene); m.parent = p; return m; };
  const mine = [box('court', hub), box('house', city)], you = box('you', null), dock = box('dock', coast); mine.push(box('lamp', city));
  coast.setEnabled(false);
  const sun = new DirectionalLight('fel_sun', new Vector3(-0.5, -1, -0.3), scene); sun.position = new Vector3(15, 30, 9);
  const gen = new ShadowGenerator(512, sun); gen.useBlurExponentialShadowMap = true; gen.customAllowRendering = () => false;
  for (const m of [...mine, you, dock]) gen.addShadowCaster(m);
  let t = 0;
  const yes = (): boolean => true;
  const cache = mountShadowCache(scene, gen, sun, { copier: { ready: yes, save: yes, restore: yes, lost() {}, dispose() {} }, now: () => t });
  const frames = (n: number): void => { for (let i = 0; i < n; i++) { t += 16.7; you.position.x = Math.sin(t) * 0.5; scene.render(); } };
  cache.arm(); frames(Math.ceil(WARMUP_MS / 16.7) + 2);
  const sleep = mountPlaceSleep(scene);
  /** As CityMode crosses. */
  const cross = (away: boolean): void => { hub.setEnabled(!away); city.setEnabled(!away); coast.setEnabled(away); sleep.rest(away ? [hub, city] : [coast]); };
  return { scene, hub, city, coast, mine, you, dock, gen, cache, frames, sleep, cross, box, map: gen.getShadowMap() as RenderTargetTexture };
}

describe('a place put to sleep', () => {
  it('no frame asks anything of its meshes: not the engine\'s walk, not the shadow cache; switched off alone, both do', () => {
    const w = world();
    w.hub.setEnabled(false); w.city.setEnabled(false); w.frames(3);
    const asked = watch(w.mine);
    w.frames(3);
    expect(new Set(asked().map((q) => q.split('.')[0]))).toEqual(new Set(['court', 'house', 'lamp']));   // the control: off is not asleep
    w.sleep.rest([w.hub, w.city]); w.frames(3); asked();   // the crossing itself
    w.frames(60);
    expect(asked()).toEqual([]);
    expect(names(w.scene.getActiveMeshCandidates().data as AbstractMesh[])).toEqual(expect.arrayContaining(['you', 'dock']));
    expect(names(w.scene.meshes)).toEqual(expect.arrayContaining(['court', 'house', 'lamp']));   // still in the scene, to be found
  });

  it('back home it is as before: the engine\'s own list in its own order, every mesh drawn, the same casters baked and none of them made a mover, however often you fly', () => {
    const w = world(), own = w.scene.getActiveMeshCandidates, order = names(w.scene.meshes), was = w.cache.stats();
    const seen = names(w.scene.getActiveMeshes().data.slice(0, w.scene.getActiveMeshes().length)).sort();
    expect(seen).toEqual(expect.arrayContaining(['court', 'house', 'lamp', 'you']));
    for (let i = 0; i < 6; i++) { w.cross(true); w.frames(300); w.cross(false); w.frames(300); }
    expect(names(w.scene.getActiveMeshCandidates().data as AbstractMesh[])).toEqual(order.filter((n) => n !== 'dock'));   // now the Coast sleeps
    w.sleep.rest([]); expect(w.scene.getActiveMeshCandidates).toBe(own);
    expect(names(w.scene.meshes)).toEqual(order);
    const act = w.scene.getActiveMeshes();
    expect(names(act.data.slice(0, act.length)).sort()).toEqual(seen);
    const now = w.cache.stats();
    expect(now.state).toBe('cached');
    for (const n of ['court', 'house', 'lamp', 'dock']) expect(Object.keys(w.cache.movingByName()).join()).not.toContain(n);
    expect(now.moving).toBe(was.moving);
    expect(asleepIn(w.scene).size).toBe(0);
  });

  it('going and coming re-bake the shadows once each, so none of the city\'s lie on the Coast and none are missing at home', () => {
    const w = world(); w.dock.dispose(); w.frames(3);
    const b = w.cache.stats().bakes;
    w.cross(true); w.frames(20); expect(w.cache.stats().bakes).toBe(b + 1);
    w.cross(false); w.frames(20); expect(w.cache.stats().bakes).toBe(b + 2);
  });

  it('what is made meanwhile is drawn if it is the Coast\'s and asleep if it is the city\'s; what is let go is gone', () => {
    const w = world(); w.cross(true); w.frames(1);
    w.box('boat', w.coast); w.box('shed', w.city); w.dock.dispose(); w.frames(1);
    const l = names(w.scene.getActiveMeshCandidates().data as AbstractMesh[]);
    expect(l).toContain('boat'); expect(l).not.toContain('shed'); expect(l).not.toContain('dock');
  });

  it('heading home wakes the city while it is still out of sight (its shaders are asked for again), and that is not a blink', () => {
    const w = world();
    for (let i = 0; i < 6; i++) { w.cross(true); w.frames(20); const asked = watch([w.mine[1]]); w.sleep.rest([]); w.frames(5); expect(asked()).toContain('house.isReady'); w.cross(false); w.frames(300); }
    expect(Object.keys(w.cache.movingByName()).join()).not.toMatch(/court|house|lamp/);
  });

  it('a scene that puts nothing to sleep is left alone', () => {
    const w = world(); expect(Object.prototype.hasOwnProperty.call(w.scene, 'getActiveMeshCandidates')).toBe(true); expect(asleepIn(w.scene).size).toBe(0);
  });
});

describe('the city mode', () => {
  const src = readFileSync('lib/babylon/modes/CityMode.ts', 'utf8');
  it('every crossing and every frame says who sleeps: never the place you are in, nor one you are heading for; its own frame ends before anything of the city is asked', () => {
    expect(src).toMatch(/p === place \|\| host\.tSec - \(wantedAt\.get\(p\) \?\? -Infinity\) < AWAKE_AHEAD_SEC \? \[\] : p === 'city' \? \[hub\.root, view\.root\]/);
    expect(src).toMatch(/hub\.root\.setEnabled\(!away\); view\.root\.setEnabled\(!away\);\s+g\?\.show\(true\); guestNow = g; wantedAt\.clear\(\); tuckIn\(\);/);
    const frame = src.slice(src.indexOf('      frame(dt: number) {')), out = frame.slice(frame.indexOf('if (away) {'), frame.indexOf('const ask = cityUi.takeTravel()'));
    expect(out).toMatch(/seamEnd\?\.frame\(dt\); return; \}/);
    for (const k of ['life', 'react', 'events', 'worldAudio', 'two', 'together', 'home', 'street', 'hollows', 'sports', 'edges', 'rv', 'view']) expect(out).not.toMatch(new RegExp(`\\b${k}\\??\\.(frame|stream|update)`));
  });
});
