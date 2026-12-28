// LIBRARY clip fixes (2026-12-27): which loops CROSS their wrists (the left wrist on the body's right of the right wrist),
// for the "swapped sides" lead in docs/LIBRARY-VS-BAR.md. A number to pick the loops whose strip must be looked at; whether a
// cross is meant (hands on the chest, a hug stretch) is the picture's call, not this probe's.
//   npx tsx scripts/probes/library-audit/cross-read.ts [body=male] [clip…]
// Per loop: share of frames the wrists are crossed by more than 4 cm along the shoulder line, the deepest cross, the nearest a
// wrist or elbow comes to the hips-to-neck line, and the guard's fails.
import { Vector3 } from '@babylonjs/core';
import { readLoop } from '../../../lib/babylon/anim/authored/clipQuality';
import { CLIP_NAMES, loadRig, type Body } from './rig';

async function main() {
  const [body = 'male', ...only] = process.argv.slice(2);
  const rig = await loadRig(body as Body);
  const rows: { clip: string; share: number; deep: number; trunk: number; elbows: number; fails: string }[] = [];
  for (const clip of only.length ? only : CLIP_NAMES) {
    const g = rig.build(clip); if (!g) continue;
    const fs = rig.frames(g); g.dispose();
    let n = 0, deep = 0, elbows = 0;
    for (const f of fs.slice(0, -1)) {
      const right = f.RightArm.subtract(f.LeftArm).normalize();
      const d = Vector3.Dot(f.RightHand.subtract(f.LeftHand), right);
      if (d < -0.04) n++;
      deep = Math.min(deep, d);
      elbows = Math.min(elbows, Vector3.Dot(f.RightForeArm.subtract(f.LeftForeArm), right));
    }
    const r = readLoop(fs, rig.stand);
    if (n || only.length) rows.push({ clip, share: n / (fs.length - 1), deep, trunk: r.trunkDeep, elbows, fails: r.fails.join(',') });
  }
  rows.sort((a, b) => a.deep - b.deep);
  for (const r of rows) console.log(`${r.clip.padEnd(34)} crossed ${(r.share * 100).toFixed(0).padStart(3)}%  deepest ${r.deep.toFixed(2)} m  elbows ${r.elbows.toFixed(2)}  trunk ${r.trunk.toFixed(3)}  ${r.fails}`);
  console.log(`// ${rows.length} loops cross their wrists on ${body}`);
  rig.dispose();
}
void main();
