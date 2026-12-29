// The frame table of every Adventure strike: npx tsx scripts/probes/fight-moves/table.ts
import { ADVENTURE_MOVES, swingSec } from '../../../lib/babylon/adventure/combat/strings';
import { MOVES, lungeFor } from '../../../lib/babylon/core/HordeDynamics';
import { STRIKE_READS } from '../../../lib/babylon/adventure/combat/fightLook';
const f = (s: number) => Math.round(s * 60);
console.table(Object.values(ADVENTURE_MOVES).map((m) => { const b = (MOVES as any)[m.id], r = STRIKE_READS[b.clip]; let gap = 0; for (let d = 0; d < 6; d += 0.05) { const l = lungeFor(d, b); if (d - l <= m.range) gap = Math.max(gap, d - l); }
 return { id: m.id, clip: b.clip, startF: f(m.startupSec), activeF: f(m.activeSec), recF: f(m.recoverySec), cancelF: f(m.cancelAtSec), totalF: f(swingSec(m)), dmg: m.dmg, hitAreaM: m.range, limbM: r.reachM, stopsAt: +(m.range * 0.7).toFixed(2), airGapAtStop: +(m.range * 0.7 - r.reachM).toFixed(2), farthestGap: +(gap - r.reachM).toFixed(2), lunge: m.lunge, arc: m.arcDeg }; }));
