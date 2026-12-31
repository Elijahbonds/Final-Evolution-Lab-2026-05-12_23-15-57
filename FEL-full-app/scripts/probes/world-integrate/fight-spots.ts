// Where the Coast's sparring ring may stand (lane/world-integrate): open, nearly level, dry ground, well away from people, animals, games and homes.
import { deckAt, terrainY, zoneProps } from '@/lib/adventure/coast/zoneLayout';
import { ALL_SPOTS, buildingTopAt } from '@/lib/adventure/coast/zoneTown';
import { COAST_EVENT_SPOTS, COAST_STORY_ANCHORS } from '@/lib/adventure/coast/coastGround';
import { ZONE_CREATURES } from '@/lib/adventure/coast/zoneCreatures';
import { COAST_PLOT } from '@/lib/homes/coastPlot';
import { richProps } from '@/lib/adventure/coast/zoneDressing';
import { coastThings } from '@/lib/adventure/coast/zoneBreaks';
const out: { x: number; z: number; step: number; clear: number }[] = [], R = 13, things = [...zoneProps(), ...richProps(), ...coastThings()];
for (let x = -180; x <= 178; x += 3) for (let z = -178; z <= 178; z += 3) {
  let lo = Infinity, hi = -Infinity, bad = false;
  for (let a = -R; a <= R && !bad; a += 2.6) for (let b = -R; b <= R; b += 2.6) { if (a * a + b * b > R * R) continue; const y = terrainY(x + a, z + b); if (y < 0.35 || deckAt(x + a, z + b) || buildingTopAt(x + a, z + b) !== null) { bad = true; break; } lo = Math.min(lo, y); hi = Math.max(hi, y); }
  if (bad || hi - lo > 1.4) continue;
  if (ALL_SPOTS.some((s) => Math.hypot(s.at[0] - x, s.at[1] - z) < s.radius + 26) || [...COAST_EVENT_SPOTS, ...COAST_STORY_ANCHORS].some((s) => Math.hypot(s.at[0] - x, s.at[1] - z) < s.r + 16)) continue;
  if (ZONE_CREATURES.some((c) => Math.hypot(c.home[0] - x, c.home[1] - z) < c.wanderR + 18) || Math.hypot(COAST_PLOT.site.x - x, COAST_PLOT.site.z - z) < 45) continue;
  const clear = Math.min(...things.map((p) => Math.hypot(p.x - x, p.z - z))); if (clear > 4) out.push({ x, z, step: +(hi - lo).toFixed(2), clear: +clear.toFixed(1) });
}
out.sort((a, b) => b.clear - a.clear); console.log(out.length, JSON.stringify(out.slice(0, 14)));
