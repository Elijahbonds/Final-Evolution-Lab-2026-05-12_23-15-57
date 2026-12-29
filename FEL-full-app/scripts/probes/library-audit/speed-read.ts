// LIBRARY clip fixes (2026-12-28): WHERE a loop pops. The guard's pop is one number; this prints, per joint that spikes, the
// joint's speed (m/s) on the frames around the spike and where the joint is on them, so the key that causes it can be found.
//   npx tsx scripts/probes/library-audit/speed-read.ts <clip…>          (env BODY=male|female, TOP=3 spikes, SPAN=4 frames either side)
import { Vector3 } from '@babylonjs/core';
import { QUALITY_JOINTS } from '../../../lib/babylon/anim/authored/clipQuality';
import { loadRig, type Body } from './rig';

async function main() {
  const rig = await loadRig((process.env.BODY ?? 'male') as Body);
  const TOP = Number(process.env.TOP ?? 3), SPAN = Number(process.env.SPAN ?? 4);
  for (const clip of process.argv.slice(2)) {
    const g = rig.build(clip); if (!g) { console.log(clip, 'does not build'); continue; }
    const fs = rig.frames(g); g.dispose();
    const m = fs.length - 1;
    const spikes: { j: string; i: number; spike: number; ratio: number }[] = [];
    for (const j of QUALITY_JOINTS) {
      const v = Array.from({ length: m }, (_, i) => Vector3.Distance(fs[i + 1][j], fs[i][j]) * 30);
      let best = { j, i: 0, spike: 0, ratio: 0 };
      for (let i = 0; i < m; i++) { const nb = Math.max(v[(i - 2 + m) % m], v[(i + 2) % m]); if (v[i] - nb > best.spike) best = { j, i, spike: v[i] - nb, ratio: v[i] / (nb + 0.5) }; }
      spikes.push(best);
    }
    spikes.sort((a, b) => b.spike - a.spike);
    console.log(`${clip} (${m} frames, ${(m / 30).toFixed(2)} s)`);
    for (const s of spikes.slice(0, TOP)) {
      console.log(`  ${s.j} spike ${s.spike.toFixed(1)} x${s.ratio.toFixed(1)} at frame ${s.i} (t ${(s.i / 30).toFixed(2)} s)`);
      for (let d = -SPAN; d <= SPAN; d++) {
        const i = (s.i + d + m) % m;
        console.log(`    ${String(i).padStart(4)} t ${(i / 30).toFixed(3)}  v ${(Vector3.Distance(fs[i + 1][s.j], fs[i][s.j]) * 30).toFixed(1).padStart(5)}  at ${fs[i][s.j].asArray().map((x) => x.toFixed(2)).join(', ')}`);
      }
    }
  }
  rig.dispose();
}
void main();
