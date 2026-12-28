/** lane/travel survey: what the shipped movement does at the hand-overs a flowing trip needs. Headless; reads only.
 *  Run: npx tsx scripts/probes/travel/handover-faults.ts */
import { createMovementSystem } from '../../../lib/babylon/adventure/movement';
import { fakeWorld, makeActor, Runner } from '../../../lib/babylon/adventure/movement/testkit';
import { rideTop } from '../../../lib/adventure/city/cityVehicles';

type P = { x: number; y: number; z: number };
const sp = (v: P): number => Math.hypot(v.x, v.z);
function rig(ground: (x: number, z: number) => number, over: object = {}, rideTopOf?: () => number) {
  const world = fakeWorld({ ground }); const a = world.add(makeActor('p', 'player', over));
  const m = createMovementSystem({ localId: 'p', ...(rideTopOf ? { rideTopOf } : {}) });
  return { a, r: new Runner(world, [m]) };
}
// 1. off a ramp (8 m long, 2.4 m high, then a drop to 0), at a run and at the board's pace
for (const [name, top] of [['run', undefined], ['board 13 m/s', 13]] as const) {
  const ramp = (_x: number, z: number): number => (z > 40 && z < 48 ? (z - 40) * 0.3 : 0);
  const { a, r } = rig(ramp, {}, top ? () => top : undefined);
  let lipVy = NaN, apex = 0, lipSpeed = NaN;
  r.run(9, () => { r.input('p').move.y = 1; if (!top) r.input('p').dashHeld = false; if (a.pos.z > 47 && a.state === 'air' && Number.isNaN(lipVy)) { lipVy = a.vel.y; lipSpeed = sp(a.vel); } apex = Math.max(apex, a.pos.y); });
  console.log(`ramp, ${name}: speed at the lip ${lipSpeed.toFixed(1)} m/s, up speed ${lipVy.toFixed(2)} m/s, highest ${apex.toFixed(2)} m (lip 2.40)`);
}
// 2. landing fast
for (const v of [18, 32, 40]) {
  const { a, r } = rig(() => 0, { pos: { x: 0, y: 1, z: 0 }, vel: { x: 0, y: 0, z: v }, grounded: false, state: 'air' });
  let before = 0, after = NaN, next = NaN, prev = a.state;
  r.run(2, () => { r.input('p').move.y = 1; if (!Number.isNaN(after) && Number.isNaN(next)) next = sp(a.vel); if (prev === 'air' && a.state === 'ground' && Number.isNaN(after)) after = sp(a.vel); if (a.state === 'air') before = sp(a.vel); prev = a.state; });
  console.log(`landing at ${v}: last air tick ${before.toFixed(1)}, touchdown ${after.toFixed(1)}, one tick later ${next.toFixed(1)} m/s`);
}
// 3. jumping into the face of a building (12 m tall from z 6)
{
  const { a, r } = rig((_x, z) => (z > 6 ? 12 : 0), { pos: { x: 0, y: 0, z: 3 } });
  let jump = 0, worst = 0, py = a.pos.y;
  r.run(2.5, (t) => { const i = r.input('p'); i.move.y = 1; if (t > 0.1 && !jump) { i.jump = true; i.jumpHeld = true; jump = 1; } worst = Math.max(worst, a.pos.y - py); py = a.pos.y; });
  console.log(`jump at a 12 m wall: ends at y ${a.pos.y.toFixed(1)}, z ${a.pos.z.toFixed(1)}, biggest rise in one tick ${worst.toFixed(2)} m, state ${a.state}`);
}
// 4. the city board's own rule
const h = { inRoom: false, inVenicePark: false, peopleM: Infinity };
console.log('board on a flat street:', rideTop('board', 500, 0, { ...h, flat: true }), '; on any slope or ramp:', rideTop('board', 500, 0, { ...h, flat: false }));
