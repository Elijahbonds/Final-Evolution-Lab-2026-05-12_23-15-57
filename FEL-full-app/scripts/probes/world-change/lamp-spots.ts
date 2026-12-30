// Where the old lamps may stand on Palm Key (lane/world-change): every 1 m, dry level ground clear of everything. Prints a spread of them.
import { ISLANDS, deckAt, terrainY, zoneProps } from '@/lib/adventure/coast/zoneLayout';
import { ALL_SPOTS, buildingTopAt } from '@/lib/adventure/coast/zoneTown';
import { COAST_EVENT_SPOTS, COAST_STORY_ANCHORS } from '@/lib/adventure/coast/coastGround';
import { ZONE_CREATURES } from '@/lib/adventure/coast/zoneCreatures';
import { richProps } from '@/lib/adventure/coast/zoneDressing';
import { RUIN_AT, coastThings } from '@/lib/adventure/coast/zoneBreaks';
const [px, pz] = ISLANDS[0].at, ok: [number, number, number][] = [];
for (let x = px - 34; x <= px + 34; x++) for (let z = pz - 34; z <= pz + 34; z++) {
  const y = terrainY(x, z); if (y < 0.9 || deckAt(x, z) || buildingTopAt(x, z) !== null) continue;
  if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => Math.abs(terrainY(x + a, z + b) - y) > 0.25)) continue;
  if ([...zoneProps(), ...richProps()].some((p) => Math.hypot(p.x - x, p.z - z) < 2.6) || coastThings().some((t) => Math.hypot(t.x - x, t.z - z) < 2.8) || Math.hypot(RUIN_AT[0] - x, RUIN_AT[1] - z) < 8) continue;
  if (ALL_SPOTS.some((s) => Math.hypot(s.at[0] - x, s.at[1] - z) < s.radius + 2) || [...COAST_EVENT_SPOTS, ...COAST_STORY_ANCHORS].some((s) => Math.hypot(s.at[0] - x, s.at[1] - z) < s.r + 2) || ZONE_CREATURES.some((c) => Math.hypot(c.home[0] - x, c.home[1] - z) < c.wanderR + 1)) continue;
  ok.push([x, z, y]);
}
const out: typeof ok = []; for (const q of [...ok].sort((a, b) => Math.hypot(b[0] - px, b[1] - pz) - Math.hypot(a[0] - px, a[1] - pz))) if (out.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > 11)) out.push(q);
console.log(ok.length, 'spots;', JSON.stringify(out.map((q) => q.map((v) => +v.toFixed(2)))));
