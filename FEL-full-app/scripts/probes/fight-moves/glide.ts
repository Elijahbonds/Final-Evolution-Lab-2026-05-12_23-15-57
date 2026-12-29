// FIGHT-MOVES: how near a three-punch string ends to a foe held still (below 0 = the body went through it), by starting distance, middle to middle.
// npx tsx scripts/probes/fight-moves/glide.ts
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { createSandbox } from '../../../lib/babylon/adventure/world/sandboxSetup';
setFeelUser(true); setFeelSession(null);
for (const knob of [0, 1]) for (const type of ['brute.1', 'skitter.1']) {
  setFeelOverride('combat.strikeFormsV1', knob); const out: string[] = [];
  for (let far = 1.2; far < 4.05; far += 0.4) {
    const { host } = createSandbox({ seed: 3 }), p = host.player, foe = host.world.actors.get(type)!;
    for (const a of [...host.world.actors.values()]) if (a.kind === 'monster' && a !== foe) host.despawn(a.id);
    p.pos.x = 0; p.pos.z = 60; foe.pos.x = 0; foe.pos.z = 60 + far; let f = 0, near = Infinity;
    host.setInputSource(p.id, (o) => { o.attackLight = f === 20 || f === 34 || f === 48; });
    for (; f < 100; f++) { foe.pos.x = 0; foe.pos.z = 60 + far; foe.vel.x = foe.vel.z = 0; foe.stunSec = 0.3; foe.stats.hp.cur = foe.stats.hp.max; host.tick(); near = Math.min(near, foe.pos.z - p.pos.z); }
    out.push(near.toFixed(2).padStart(6));
  }
  console.log(knob ? 'forms' : 'today', type.padEnd(10), 'from 1.2 by 0.4:', out.join(' '));
}
process.exit(0);
