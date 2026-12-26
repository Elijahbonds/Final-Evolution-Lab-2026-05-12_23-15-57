#!/usr/bin/env -S npx tsx
/**
 * scripts/contact-system-tests.ts — Mode 1 Phase 4 proof (headless, real Havok).
 *
 *   A. Two dynamic player capsules driven at each other COLLIDE and stop —
 *      no clip-through, and the driver loses speed (contact costs momentum).
 *   B. A braced (box-out) defender displaced by the same drive moves far
 *      less than an unbraced one — mass matters.
 *   C. classifyContact thresholds: bump / hard / foul, incl. airborne shooter.
 *   D. lane/rig-bar, knob hoops.heldHeight: a body whose height the mode sets (a dunk, 520 ms of hang, the landing) is drawn at that height
 *      and stays down after it; a hop still falls; a hit in the air still pushes and still counts. At 0: the fall and the pop, as before.
 *
 * Run: npx tsx scripts/contact-system-tests.ts
 */

import fs from 'node:fs';
import path from 'node:path';

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, extra = '') => {
  c ? pass++ : fail++;
  console.log(`  ${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : ' ' + extra}`);
};

import { Vector3 } from '@babylonjs/core';
import { classifyContact } from '../lib/babylon/core/ContactSystem';

async function main() {
  const B = await import('@babylonjs/core');
  const { initPhysics, __setHavokWasmBinary } = await import('../lib/babylon/core/Physics');
  const { ContactSystem } = await import('../lib/babylon/core/ContactSystem');
  __setHavokWasmBinary(fs.readFileSync(
    path.resolve(__dirname, '../node_modules/@babylonjs/havok/lib/umd/HavokPhysics.wasm'),
  ));

  console.log('\nA. bodies collide with weight');
  const run = async (braceDefender: boolean) => {
    const engine = new B.NullEngine();
    engine.getDeltaTime = () => 1000 / 60;
    const scene = new B.Scene(engine);
    new B.ArcRotateCamera('cam', 0, 0, 10, B.Vector3.Zero(), scene);
    await initPhysics(scene);
    const cs = new ContactSystem();
    await cs.init(scene);

    let prevX = -3;
    const rootA = new B.TransformNode('a', scene);
    const rootB = new B.TransformNode('b', scene);
    rootA.position.set(-3, 0, 0);
    rootB.position.set(0, 0, 0);
    cs.addBody('driver', rootA);
    cs.addBody('defender', rootB);
    if (braceDefender) cs.brace('defender', true);

    // IMPULSE drive: the driver gets up to 5 m/s and then COASTS (no
    // sustained force) into the defender — a clean momentum-exchange read.
    // (A sustained wish is a mode-level stall concern, not a solver one.)
    for (let i = 0; i < 120; i++) {
      const coast = i >= 30;                       // ~0.5s of accel, then coast
      cs.drive('driver', coast ? Vector3.Zero() : new Vector3(5, 0, 0), 1 / 60);
      scene.render();
      prevX = rootA.position.x;
    }
    const gap = Vector3.Distance(rootA.position, rootB.position);
    const defMoved = rootB.position.x;
    const events = cs.drainContacts();
    const driverX = rootA.position.x;
    cs.dispose();
    scene.dispose();
    engine.dispose();
    return { gap, defMoved, driverX, events };
  };

  const unbraced = await run(false);
  ok(`no clip-through (gap ${unbraced.gap.toFixed(2)}m >= capsule diameter)`, unbraced.gap > 0.6);
  ok(`coasting driver stalls at contact (x=${unbraced.driverX.toFixed(2)} — no push-through)`, unbraced.driverX < 1.2);
  ok(`unbraced defender got moved (x=${unbraced.defMoved.toFixed(2)})`, unbraced.defMoved > 0.05);
  ok(`contact events were observed (${unbraced.events.length})`, unbraced.events.length > 0);

  console.log('\nB. box-out brace resists');
  const braced = await run(true);
  ok(`braced defender moves less (${braced.defMoved.toFixed(2)} vs ${unbraced.defMoved.toFixed(2)})`,
    braced.defMoved < unbraced.defMoved * 0.6);

  console.log('\nC. foul classification');
  ok('slow contact is a bump', classifyContact(1.5) === 'bump');
  ok('game-speed collision is hard contact', classifyContact(3.0) === 'hard');
  ok('high-speed hit on airborne shooter is a foul', classifyContact(4.5, { shooterAirborne: true }) === 'foul');
  ok('same speed on the floor is hard, not a foul', classifyContact(4.5) === 'hard');
  ok('reckless speed is a foul regardless', classifyContact(6.0) === 'foul');

  console.log('\nD. a height set by hand');
  const F = await import('../lib/feel-panel/feel'), { driveDunkY } = await import('../lib/babylon/core/Biomech');
  F.setFeelUser(true); F.setFeelSession(null);
  const fly = async (knob: number, bump: boolean) => {
    F.setFeelOverride('hoops.heldHeight', knob);
    const engine = new B.NullEngine(); engine.getDeltaTime = () => 1000 / 60; const scene = new B.Scene(engine); new B.ArcRotateCamera('cam', 0, 0, 10, B.Vector3.Zero(), scene); await initPhysics(scene);
    const ground = B.MeshBuilder.CreateGround('g', { width: 30, height: 30 }, scene); new B.PhysicsAggregate(ground, B.PhysicsShapeType.BOX, { mass: 0 }, scene);
    const cs = new ContactSystem(); await cs.init(scene); const me = new B.TransformNode('me', scene), foe = new B.TransformNode('foe', scene); me.position.set(0, 0, 3); foe.position.set(bump ? 1.6 : 9, 0, 3); cs.addBody('me', me); cs.addBody('foe', foe);
    const still = Vector3.Zero(); for (let i = 0; i < 20; i++) { cs.drive('me', still, 1 / 60); cs.drive('foe', still, 1 / 60); scene.render(); }
    let ms = 0, hang = 520, low = 0, pop = 0, step = 0, was = 0;
    for (let i = 0; i < 130; i++) {
      const up = ms < 550; let set = 0;
      if (up) { if (ms >= 0.62 * 550 && hang > 0) hang -= 1000 / 60; else ms += 1000 / 60; set = driveDunkY(Math.min(1, ms / 550)); me.position.y = set; cs.holdHeight('me'); } else cs.drive('me', still, 1 / 60);
      cs.drive('foe', bump ? new Vector3(-5, 0, 0) : still, 1 / 60); scene.render(); const y = me.position.y;
      if (up) low = Math.min(low, y - set); else pop = Math.max(pop, y); if (i) step = Math.max(step, Math.abs(y - was)); was = y;
    }
    const moved = Math.abs(me.position.x), hits = cs.drainContacts().length; cs.hop('me', 3); let top = 0, end = 9; for (let i = 0; i < 90; i++) { cs.drive('me', still, 1 / 60); scene.render(); top = Math.max(top, me.position.y); end = me.position.y; }
    cs.dispose(); scene.dispose(); engine.dispose(); return { low, pop, step, moved, hits, top, end };
  };
  const was = await fly(0, false), now = await fly(1, false), hitWas = await fly(0, true), hitNow = await fly(1, true);
  ok(`0: as before, drawn up to ${(-100 * was.low).toFixed(1)} cm low, ${(100 * was.pop).toFixed(1)} cm back up after landing`, was.low < -0.08 && was.pop > 0.08);
  ok(`1: drawn at the height that is set (${(1000 * now.low).toFixed(1)} mm) and down for good (${(1000 * now.pop).toFixed(1)} mm)`, now.low > -0.002 && now.pop < 0.005);
  let arc = 0; for (let ms = 1000 / 60; ms < 550 + 17; ms += 1000 / 60) arc = Math.max(arc, Math.abs(driveDunkY(Math.min(1, ms / 550)) - driveDunkY(Math.max(0, ms - 1000 / 60) / 550)));
  ok(`1: the landing does not snap (largest step ${(100 * now.step).toFixed(1)} cm a frame; the flight's own is ${(100 * arc).toFixed(1)})`, now.step <= arc + 0.001);
  ok(`a hop still goes up and comes down (${now.top.toFixed(2)} m, before ${was.top.toFixed(2)}; ends at ${now.end.toFixed(3)})`, Math.abs(now.top - was.top) < 0.03 && Math.abs(now.end) < 0.01);
  ok(`a hit in the air still pushes (${hitNow.moved.toFixed(2)} m, before ${hitWas.moved.toFixed(2)}) and still counts (${hitNow.hits}, before ${hitWas.hits})`, hitNow.moved > 0.05 && hitNow.hits > 0);
  F.setFeelOverride('hoops.heldHeight', 0); F.setFeelSession('UNKNOWN'); F.setFeelUser(false);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error('CONTACT TEST ERROR:', e); process.exit(2); });
