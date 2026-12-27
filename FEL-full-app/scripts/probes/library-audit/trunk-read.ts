// LIBRARY slice 3 (2026-12-26): where the wrists and elbows are against the trunk on a loop, for fixing "arm in the trunk".
//   npx tsx scripts/probes/library-audit/trunk-read.ts <clip> [every=6]
// Per frame and arm joint: metres from the hips-to-neck line (the guard's gate is 0.07; a trunk is ~0.11 deep, ~0.16 wide),
// and that offset split into AHEAD of the trunk (its front), to the body's RIGHT, and ALONG the line (0 hips, 1 neck).
import { Vector3 } from '@babylonjs/core';
import { BODY_LIST, loadRig } from './rig';

async function main() {
  const [clip, every = '6'] = process.argv.slice(2);
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    const g = rig.build(clip); if (!g) { console.log(body, 'does not build'); continue; }
    const fs = rig.frames(g);
    let inside = 0;
    fs.slice(0, -1).forEach((f, i) => {
      const a = f.Hips, ab = f.Neck.subtract(a), up = ab.normalizeToNew();
      const right = f.RightArm.subtract(f.LeftArm).normalize(), front = Vector3.Cross(right, up).normalize();
      const row: string[] = []; let bad = false;
      for (const j of ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm']) {
        const t = Math.min(1, Math.max(0, Vector3.Dot(f[j].subtract(a), ab) / ab.lengthSquared()));
        const off = f[j].subtract(a.add(ab.scale(t))), d = off.length();
        if (d < 0.07) bad = true;
        row.push(`${j.replace('Left', 'L').replace('Right', 'R').replace('ForeArm', 'Elb').replace('Hand', 'Wri')} ${d.toFixed(3)}${d < 0.07 ? '!' : ' '} a${Vector3.Dot(off, front).toFixed(2)} r${Vector3.Dot(off, right).toFixed(2)} t${t.toFixed(2)}`);
      }
      if (bad) inside++;
      if (i % Number(every) === 0) console.log(body.padEnd(6), String(i).padStart(3), row.join(' | '));
    });
    console.log(`${body}: an arm inside the trunk on ${inside} of ${fs.length - 1} frames (${((100 * inside) / (fs.length - 1)).toFixed(0)}%)`);
    g.dispose(); rig.dispose();
  }
}
void main();
