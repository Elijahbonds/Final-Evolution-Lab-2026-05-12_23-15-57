// FIGHT-MOVES: what a blow does to the foe that takes it, on the real host: how high it goes, how far, and for how long it is stunned and "in the air".
import { createSandbox } from '../../../lib/babylon/adventure/world/sandboxSetup';
import { fightStateOf } from '../../../lib/babylon/adventure/combat/fightState';
for (const type of ['swarm.1', 'skitter.1', 'caster.1', 'brute.1']) for (const [name, keys] of Object.entries({ 'jab cross uppercut': [[20, 'L'], [34, 'L'], [48, 'L']], 'heavy': [[20, 'H']], 'heavy hammer': [[20, 'H'], [44, 'H']] } as Record<string, [number, string][]>)) {
  const { host } = createSandbox({ seed: 3 }), p = host.player, foe = host.world.actors.get(type)!;
  for (const a of [...host.world.actors.values()]) if (a.kind === 'monster' && a !== foe) host.despawn(a.id);
  p.pos.x = 0; p.pos.z = 60; foe.stats.hp.max = foe.stats.hp.cur = 900; let f = 0, high = 0, air = 0, stun = 0, far = 0; const out: string[] = []; const st = new Set<string>();
  host.bus.on('damage', (e) => { if (e.targetId === foe.id) out.push(`${(e.via ?? '').split('+')[0]}${e.launch ? ' LAUNCH' : ''} ${e.outcome}`); });
  host.setInputSource(p.id, (o) => { const k = keys.find((x) => x[0] === f)?.[1]; o.attackLight = k === 'L'; o.attackHeavy = k === 'H'; });
  for (; f < 140; f++) { if (f < 18) { foe.pos.x = 0; foe.pos.y = 0; foe.pos.z = 61.5; } foe.stunSec = f < 20 ? 0.3 : foe.stunSec; host.tick(); if (f > 20) { high = Math.max(high, foe.pos.y); far = Math.max(far, foe.pos.z - 61.5); st.add(foe.state); } if (fightStateOf(foe).airSec > 0) air++; if (foe.stunSec > 0 && f > 20) stun++; }
  console.log(type.padEnd(10), name.padEnd(20), `up ${high.toFixed(2)} m, back ${far.toFixed(2)} m, "air" ${air} frames, stunned ${stun}, states ${[...st].join('/')} |`, out.join(', '));
}
process.exit(0);
