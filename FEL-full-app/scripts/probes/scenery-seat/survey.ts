// scenery-seat: where every piece of Aero Aces scenery stood and where it stands now (art.scenerySeat). No browser.
//   npx tsx scripts/probes/scenery-seat/survey.ts          env: PYLONS=1 prints the ground across the track at each gate
import { aeroCircuits, locate } from '../../../lib/babylon/racing/aeroCircuits';
import { sceneryFor } from '../../../lib/babylon/racing/aeroWorlds';
import { KIT_SIZE, groundAt, kindOf, seatAt, seatScenery, terrainGrid, type SeatReport } from '../../../lib/babylon/racing/aeroScenery';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

setFeelUser(true); setFeelSession(null);
const deg = (s: number) => Math.round((Math.atan(s) * 180) / Math.PI);
for (const c of aeroCircuits()) {
  setFeelOverride('art.scenerySeat', 0); setFeelOverride('art.tintedPlacesOwn', 0);
  const was = sceneryFor(c), g = terrainGrid(c), r: SeatReport = { stayed: 0, slid: 0, leftOut: {}, farthest: 0 }, t0 = performance.now();
  const now = seatScenery(c, was, r), ms = performance.now() - t0;
  const slopes = was.map((p) => seatAt(g, p.at[0], p.at[2], KIT_SIZE[p.model][0] * (p.scale ?? 1), false, 0).slope);
  console.log(`${c.theme}: ${was.length} pieces, ${slopes.filter((s) => s > 0.73).length} on ground over 36 degrees, steepest ${deg(Math.max(...slopes))}; now ${now.length}: ${r.stayed} stayed, ${r.slid} slid (farthest ${r.farthest} m), left out ${JSON.stringify(r.leftOut)}, ${ms.toFixed(0)} ms`);
  const by: Record<string, Record<string, number>> = {};
  for (const p of now) {
    const at = locate(c.line, p.at[0], p.at[2]), d = Math.hypot(p.at[0] - at.point.x, p.at[2] - at.point.z) - c.corridor;
    const b = d < 7 ? 'edge 0-7' : d < 26 ? 'wall 7-26' : d < 45 ? 'rim 26-45' : 'far';
    const k = (by[kindOf(p.model)] ??= {}); k[b] = (k[b] ?? 0) + 1;
  }
  console.log('   metres past the corridor:', JSON.stringify(by));
  if (process.env.PYLONS) for (const p of was.filter((q) => kindOf(q.model) === 'pylon').slice(0, 8)) {
    const yaw = p.yaw ?? 0, sd = p.model.endsWith('Red') ? -1 : 1;
    console.log('   ', p.model, [-5.5, -5, -4.5, -4, -3, -2, 0].map((o) => { const x = p.at[0] + Math.cos(yaw) * sd * o, z = p.at[2] - Math.sin(yaw) * sd * o, s = seatAt(g, x, z, 0.39 * 7, false, 0), l = locate(c.line, x, z); return `${(Math.abs(l.lateral) - c.corridor).toFixed(1)}: ${s.slope.toFixed(2)}/${s.sink.toFixed(1)}/${groundAt(g, x, z).toFixed(0)}`; }).join('  '));
  }
}
process.exit(0);
