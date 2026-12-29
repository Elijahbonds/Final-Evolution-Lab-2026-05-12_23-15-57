// FIGHT-MOVES: how much air is left between the fist or foot and the foe's skin on the hit frame, from 1 to 3 m away, with today's step in and with
// the one of combat.strikeFormsV1. No picture. npx tsx scripts/probes/fight-moves/gap.ts
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { MOVES } from '../../../lib/babylon/core/HordeDynamics';
import { STRIKE_READS } from '../../../lib/babylon/adventure/combat/fightLook';
import { fightStateOf } from '../../../lib/babylon/adventure/combat/fightState';
import { createSandbox } from '../../../lib/babylon/adventure/world/sandboxSetup';
const KEYS: Record<string, [number, 'L' | 'H'][]> = { 'jab cross uppercut': [[20, 'L'], [34, 'L'], [48, 'L']], 'heavy hammer': [[20, 'H'], [44, 'H']] };
setFeelUser(true); setFeelSession(null);
for (const type of ['brute.1', 'skitter.1']) for (const knob of [0, 1]) {
  setFeelOverride('combat.strikeFormsV1', knob);
  for (const [name, keys] of Object.entries(KEYS)) {
    const got: Record<string, string[]> = {};
    for (const far of [1.0, 1.5, 2.0, 2.5, 3.0]) {
      const { host } = createSandbox({ seed: 3 }), p = host.player, foe = host.world.actors.get(type)!;
      for (const a of [...host.world.actors.values()]) if (a.kind === 'monster' && a !== foe) host.despawn(a.id);
      p.pos.x = 0; p.pos.z = 60; let f = 0, done = false; const at = 60 + far + foe.radius;
      host.setInputSource(p.id, (o) => { const k = keys.find((x) => x[0] === f)?.[1]; o.attackLight = k === 'L'; o.attackHeavy = k === 'H'; });
      for (; f < 110; f++) {
        foe.pos.x = 0; foe.pos.z = at; foe.vel.x = foe.vel.z = 0; foe.stunSec = 0.3; foe.stats.hp.cur = foe.stats.hp.max; fightStateOf(foe).airSec = 0;
        host.tick(); const fs = fightStateOf(p);
        if (fs.move && fs.moveHitDone && !done) (got[fs.move.id] ??= []).push((at - foe.radius - p.pos.z - STRIKE_READS[MOVES[fs.move.id].clip].reachM).toFixed(2).padStart(6));
        done = !!fs.move && fs.moveHitDone;
      }
    }
    for (const [m, g] of Object.entries(got)) console.log(type.padEnd(10), knob ? 'forms' : 'today', m.padEnd(9), 'air m from 1.0 1.5 2.0 2.5 3.0 m off:', g.join(' '));
  }
}
process.exit(0);
