// FIGHT-MOVES: the other fight modes, strike by strike: when the clip has the fist or foot out against when the mode lands the hit, and how far off
// the target line it points then. Horde: STRIKE_TIMING.hitAt. Versus, mixed: AttackDef.startupMs. Showdown, duel: the moveset's startup.
//   npx tsx scripts/probes/fight-moves/modes.ts
import { MOVES, STRIKE_TIMING, attackFromMove } from '../../../lib/babylon/core/HordeDynamics';
import { KARATE_ATTACKS } from '../../../lib/babylon/core/FightCore';
import { bookMoveset } from '../../../lib/babylon/core/StrikeSystem';
import { STRIKE_READS } from '../../../lib/babylon/adventure/combat/fightLook';
const book = bookMoveset(KARATE_ATTACKS);
console.log('move           clip out ms | hit lands ms: horde  versus  showdown/duel | early(-)/late(+) at the hit: horde versus sd | points off deg | spin');
for (const m of Object.values(MOVES)) {
  const r = STRIKE_READS[m.clip], out = (r.contactSec / m.speed) * 1000, h = STRIKE_TIMING[m.weight].hitAt * 1000;
  let v = NaN; try { v = attackFromMove(m as never, KARATE_ATTACKS as never).startupMs; } catch { /* another shape */ }
  const s = (book[m.id]?.startupSec ?? NaN) * 1000, f = (x: number) => (Number.isFinite(x) ? x.toFixed(0) : '-').padStart(6);
  console.log(m.id.padEnd(14), f(out), '     |        ', f(h), f(v), f(s), '      |         ', f(h - out), f(v - out), f(s - out), '      |', String(Math.abs(r.bearDeg)).padStart(4), '    |', (m as { spinDeg?: number }).spinDeg ?? '');
}
process.exit(0);
