// lane/lock-swarm: the edge arrow (combat.edgeWarn, 0 by default).
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { afterEach, expect, it } from 'vitest';
import type { AdventureActor } from '../contracts';
import type { CombatSystem } from '../combat/index';
import { EDGE, bindSwarmView, edgePlace } from './swarmView';
import { EDGE_WARN_ON, forceLockSwarmForTests } from '../combat/swarmTuning';

afterEach(() => forceLockSwarmForTests(null));
it('sits on the side the enemy is on, inside the picture, and not at all when it can be seen', () => {
  const o = { x: 0, y: 0, turn: 0 }, half = Math.tan(0.4);
  expect(edgePlace(0, 0, 8, half, 1.78, o)).toBe(false);
  expect(edgePlace(9, 0, 3, half, 1.78, o)).toBe(true); expect(o.x).toBeCloseTo(EDGE.inset, 5); expect(o.turn).toBeCloseTo(0, 5);
  expect(edgePlace(-9, 0, 3, half, 1.78, o)).toBe(true); expect(o.x).toBeCloseTo(-EDGE.inset, 5);
  expect(edgePlace(0.2, -1, -4, half, 1.78, o)).toBe(true); expect(o.y).toBeCloseTo(-EDGE.inset, 5);
});
it('shows one arrow with one sound per wind-up from behind, none for one in front, nothing with the switch off', () => {
  const scene = new Scene(new NullEngine()), cam = new FreeCamera('c', new Vector3(0, 3, -7), scene); cam.setTarget(new Vector3(0, 1, 0)); scene.activeCamera = cam;
  const body = (id: string, z: number, kind = 'monster') => ({ id, kind, pos: { x: 0, y: 0, z }, height: 1.8, stats: { hp: { cur: 5, max: 5 } }, lock: null }) as unknown as AdventureActor;
  const actors = new Map([['me', body('me', 0, 'player')], ['front', body('front', 6)], ['back', body('back', -14)]]);
  const combat = { telegraphOf: () => ({ phase: 'windup', t01: 0.5 }), swarm: { memberOf: () => undefined } } as unknown as CombatSystem;
  forceLockSwarmForTests({ edgeWarn: false, swarm: false, lockAim: false });
  const heard: string[] = [], view = bindSwarmView({ scene, combat, actors, localPlayerId: 'me', onSound: (k, id) => heard.push(`${k} ${id}`) });
  expect(EDGE_WARN_ON).toBe(1); view.sync(0, false); expect(view.arrows).toBe(0); expect(scene.meshes.length).toBe(0);
  forceLockSwarmForTests({ edgeWarn: true, swarm: false, lockAim: false }); for (let k = 0; k < 5; k++) view.sync(k * 16, false);
  expect(view.arrows).toBe(1); expect(heard).toEqual(['warn back']);
  view.dispose(); expect(scene.meshes.length).toBe(0);
});
it('tells the lock how wide the picture is with the crowd rules off, upright and wide (lane/join-16)', () => {
  for (const [w, h] of [[1024, 512], [390, 844]] as const) {
    const scene = new Scene(new NullEngine({ renderWidth: w, renderHeight: h, textureSize: 512, deterministicLockstep: false, lockstepMaxSteps: 1 })), cam = new FreeCamera('c', new Vector3(0, 3, -7), scene); scene.activeCamera = cam;
    const me = { id: 'me', kind: 'player', pos: { x: 0, y: 0, z: 0 }, height: 1.8, stats: { hp: { cur: 5, max: 5 } }, lock: null } as unknown as AdventureActor, swarm = { viewHalfRad: 9, memberOf: () => undefined };
    forceLockSwarmForTests({ edgeWarn: true, swarm: false, lockAim: true }); const view = bindSwarmView({ scene, combat: { telegraphOf: () => null, swarm } as unknown as CombatSystem, actors: new Map([['me', me]]), localPlayerId: 'me' });
    view.sync(0, false); expect(swarm.viewHalfRad).toBeCloseTo(Math.atan(Math.tan(cam.fov / 2) * w / h), 5); view.dispose();
  }
});
it('shows the most urgent only: three at most on a wide screen, two on an upright one', () => {
  for (const [w, h, most] of [[1024, 512, 3], [390, 844, 2]] as const) {
    const scene = new Scene(new NullEngine({ renderWidth: w, renderHeight: h, textureSize: 512, deterministicLockstep: false, lockstepMaxSteps: 1 })), cam = new FreeCamera('c', new Vector3(0, 3, -7), scene); cam.setTarget(new Vector3(0, 1, 0)); scene.activeCamera = cam;
    const at: Record<string, number> = { a: 0.2, b: 0.9, c: 0.5, d: 0.7, e: 0.1 }, xs: Record<string, number> = { a: -30, b: 30, c: -30, d: -30, e: 30 };
    const body = (id: string, x: number, kind = 'monster') => ({ id, kind, pos: { x, y: 0, z: -9 }, height: 1.8, stats: { hp: { cur: 5, max: 5 } }, lock: null }) as unknown as AdventureActor;
    const actors = new Map<string, AdventureActor>([['me', { ...body('me', 0, 'player'), pos: { x: 0, y: 0, z: 0 } } as AdventureActor], ...Object.keys(at).map((id) => [id, body(id, xs[id])] as const)]);
    const combat = { telegraphOf: (id: string) => ({ phase: 'windup', t01: at[id] }), swarm: { memberOf: () => undefined } } as unknown as CombatSystem;
    forceLockSwarmForTests({ edgeWarn: true, swarm: false, lockAim: false }); const view = bindSwarmView({ scene, combat, actors, localPlayerId: 'me' }); view.sync(0, false); view.sync(16, false);
    expect(view.arrows).toBe(most);
    const on = scene.meshes.filter((m) => m.name.startsWith('adv_edge_') && m.isEnabled()).sort((p, q) => q.scaling.x - p.scaling.x);
    expect(on).toHaveLength(most); expect(on[0].position.x).toBeGreaterThan(0); expect(on[1].position.x).toBeLessThan(0);   // b (0.9) on the right, then d (0.7) on the left
    view.dispose();
  }
});
