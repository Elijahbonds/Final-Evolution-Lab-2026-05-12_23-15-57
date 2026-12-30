/** lane/travel, world.seams step 3: the travel button is your board on the Coast too. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine, Scene, TransformNode } from '@babylonjs/core';
import { boardRolls, mountCoastBoard } from './zoneBoard';
import { boardTopSpeed, rideTop, rideUi } from '@/lib/adventure/city/cityVehicles';
import { SQUARE } from '@/lib/adventure/city/cityLayout';
import { buildCoastWorld } from './zoneWorld';
import { Travel } from '@/lib/adventure/travel/travel';

describe('your board on the Coast', () => {
  let engine: NullEngine, scene: Scene, body: TransformNode; const played: string[] = [];
  beforeEach(() => { engine = new NullEngine(); scene = new Scene(engine); body = new TransformNode('b', scene); played.length = 0; rideUi.reset(); });
  afterEach(() => { rideUi.reset(); scene.dispose(); engine.dispose(); });
  const mount = () => mountCoastBoard(scene, body, { animator: { play: (n) => { played.push(n); return n; }, currentGroup: null }, body, model: new TransformNode('m', scene), clip: () => 'run' });
  const dock = buildCoastWorld({ town: true }).spawn.pos;

  it('rolls where you arrive and up the beach, not on the open sea', () => { expect(boardRolls(dock.x, dock.z)).toBe(true); expect(boardRolls(90, 0)).toBe(true); expect(boardRolls(-60, 150)).toBe(false); });
  it('one press takes it out at the skate pace, the water puts it away, a press puts it away', () => {
    const b = mount(), t = new Travel(() => ({ state: 'ground', grounded: true, pos: { x: dock.x, y: 0, z: dock.z }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, wantsFlight: false }) as never, rideUi);
    b.frame(1 / 60, dock.x, dock.z); expect(b.top()).toBeUndefined();
    t.press(); b.frame(1 / 60, dock.x, dock.z);
    expect(b.top()).toBe(boardTopSpeed()); expect(rideUi.getSnapshot().ride).toBe('board'); expect(played).toContain('board_ride_idle');
    b.frame(1 / 60, -60, 150); expect(b.top()).toBeUndefined(); expect(rideUi.getSnapshot()).toMatchObject({ ride: 'none', boardOk: false });
    b.frame(1 / 60, dock.x, dock.z); t.press(); b.frame(1 / 60, dock.x, dock.z); t.press(); b.frame(1 / 60, dock.x, dock.z);
    expect(b.top()).toBeUndefined(); b.dispose();
  });
  it('leaving the Coast takes the board with it: nothing is left under you', () => {
    const b = mount(); b.frame(1 / 60, dock.x, dock.z); rideUi.request('board'); b.frame(1 / 60, dock.x, dock.z);
    b.dispose(); expect(rideUi.getSnapshot().ride).toBe('none'); expect(body.getChildMeshes().length).toBe(0);
  });
  it('the city\'s square slows a board in the city only, not at the same numbers on the Coast', () => {
    const h = { inRoom: false, inVenicePark: false, peopleM: Infinity };
    expect(rideTop('board', SQUARE.x, SQUARE.z, h)).toBeLessThan(4); expect(rideTop('board', SQUARE.x, SQUARE.z, { ...h, open: true })).toBe(boardTopSpeed());
  });
});
