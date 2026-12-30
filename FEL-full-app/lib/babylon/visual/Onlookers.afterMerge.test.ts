// lane/perf-carry (coast.townsfolkWaitMerge): Onlookers' opt-in `nextAfterMergeSec` — with oneBodyPerFrame, the next body is asked
// for only once the last one is merged into its one mesh (bodyMerge), or once the cap passes. Unset, the queue moves a frame after
// each body lands, exactly as before; a body with no merge (desktop) never waits.
import { describe, expect, it, vi } from 'vitest';
import { Vector3 } from '@babylonjs/core';

const roots: { name: string; position: Vector3; getChildMeshes: () => unknown[]; isDisposed: () => boolean }[] = [];
/** Each body's merge state, by root name (unset: 'off'). */
const state = new Map<string, 'off' | 'pending' | 'done'>();
vi.mock('../core/CharacterLibrary', () => ({
  CharacterLibrary: {
    spawn: async (_s: unknown, _u: unknown, o: { position: Vector3 }) => {
      const root = { name: `b${roots.length}`, position: o.position.clone(), getChildMeshes: () => [], isDisposed: () => false };
      roots.push(root);
      return { root, animator: { currentGroup: { pause: () => {}, restart: () => {} }, play: () => null }, dispose: () => {} };
    },
  },
}));
vi.mock('../core/bodyMerge', () => ({ bodyMergeState: (_s: unknown, r: { name: string }) => state.get(r.name) ?? 'off' }));

import { Onlookers } from './Onlookers';

/** A scene whose frames the test steps by hand. Like Babylon's Observable, a frame walks the live list: an observer added from inside
 *  the notify runs in the same frame (the hang this guards against). */
function fakeScene() {
  let next: (() => void)[] = [];
  const scene = { onBeforeRenderObservable: { addOnce: (cb: () => void) => { next.push(cb); } } };
  const frame = async (n = 1) => {
    for (let i = 0; i < n; i++) {
      const run = next;
      for (let k = 0; k < run.length; k++) { if (k > 1000) throw new Error('an observer re-added itself inside the notify'); run[k](); }
      next = [];
      await new Promise((r) => setTimeout(r, 0));
    }
  };
  return { scene, frame };
}
const spots = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 0, 1)];

describe('Onlookers nextAfterMergeSec', () => {
  it('unset: the next body comes a frame after the last lands, merged or not (as before)', async () => {
    roots.length = 0; state.clear();
    for (const n of ['b0', 'b1', 'b2']) state.set(n, 'pending');
    const { scene, frame } = fakeScene();
    const crowd = new Onlookers(scene as never, spots, '#2b3550', Vector3.Zero(), { oneBodyPerFrame: true });
    await frame(6);
    expect(roots.length).toBe(3);
    crowd.dispose();
  });

  it('set: the next body waits while the last one is still to merge, and comes once it has', async () => {
    roots.length = 0; state.clear();
    for (const n of ['b0', 'b1', 'b2']) state.set(n, 'pending');
    const { scene, frame } = fakeScene();
    const crowd = new Onlookers(scene as never, spots, '#2b3550', Vector3.Zero(), { oneBodyPerFrame: true, nextAfterMergeSec: 60 });
    await frame(8);
    expect(roots.length).toBe(1);
    state.set('b0', 'done');
    await frame(4);
    expect(roots.length).toBe(2);
    await frame(8);
    expect(roots.length).toBe(2);   // b1 has not merged
    state.set('b1', 'done');
    await frame(4);
    expect(roots.length).toBe(3);
    crowd.dispose();
  });

  it('nextAfter: the next body waits for it too, after the merge (lane/world-on)', async () => {
    roots.length = 0; state.clear();
    const { scene, frame } = fakeScene(), go: Array<() => void> = [];
    const crowd = new Onlookers(scene as never, spots, '#2b3550', Vector3.Zero(), { oneBodyPerFrame: true, nextAfterMergeSec: 60, nextAfter: () => new Promise((r) => { go.push(r); }) });
    await frame(8); expect(roots.length).toBe(1);
    go[0](); await frame(4); expect(roots.length).toBe(2); await frame(8); expect(roots.length).toBe(2);
    crowd.dispose();
  });

  it('set: a body with no merge (off: not the phone tier) does not hold the queue', async () => {
    roots.length = 0; state.clear();
    const { scene, frame } = fakeScene();
    const crowd = new Onlookers(scene as never, spots, '#2b3550', Vector3.Zero(), { oneBodyPerFrame: true, nextAfterMergeSec: 60 });
    await frame(6);
    expect(roots.length).toBe(3);
    crowd.dispose();
  });

  it('set: the cap lets the next body come even if the last never merges', async () => {
    roots.length = 0; state.clear();
    for (const n of ['b0', 'b1', 'b2']) state.set(n, 'pending');
    let now = 1000;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const { scene, frame } = fakeScene();
    const crowd = new Onlookers(scene as never, spots, '#2b3550', Vector3.Zero(), { oneBodyPerFrame: true, nextAfterMergeSec: 2 });
    await frame(6);
    expect(roots.length).toBe(1);
    now += 2100;
    await frame(4);
    expect(roots.length).toBe(2);
    spy.mockRestore();
    crowd.dispose();
  });

  it('a disposed crowd stops waiting and asks for nothing more', async () => {
    roots.length = 0; state.clear();
    for (const n of ['b0', 'b1', 'b2']) state.set(n, 'pending');
    const { scene, frame } = fakeScene();
    const crowd = new Onlookers(scene as never, spots, '#2b3550', Vector3.Zero(), { oneBodyPerFrame: true, nextAfterMergeSec: 60 });
    await frame(4);
    crowd.dispose();
    state.set('b0', 'done');
    await frame(6);
    expect(roots.length).toBe(1);
  });
});
