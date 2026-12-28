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
  const heard: string[] = [], view = bindSwarmView({ scene, combat, actors, localPlayerId: 'me', onSound: (k, id) => heard.push(`${k} ${id}`) });
  expect(EDGE_WARN_ON).toBe(0); view.sync(0, false); expect(view.arrows).toBe(0); expect(scene.meshes.length).toBe(0);
  forceLockSwarmForTests({ edgeWarn: true }); for (let k = 0; k < 5; k++) view.sync(k * 16, false);
  expect(view.arrows).toBe(1); expect(heard).toEqual(['warn back']);
  view.dispose(); expect(scene.meshes.length).toBe(0);
});
