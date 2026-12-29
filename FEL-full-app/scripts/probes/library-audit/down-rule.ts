// FOOT PLANTER, the "body is down" rule (2026-12-27): for EVERY authored clip on both kit bodies, each foot's contact over two
// laps (FootPlanting.stepContact on the clip's ankle, as the layer reads it), with each frame's knee and pelvis height.
//   npx tsx scripts/probes/library-audit/down-rule.ts <out.json>
// Out: per clip and body, per frame: [plantedL, plantedR, kneeL, kneeR, hips] (heights in metres over the root).
import fs from 'node:fs';
import { DEFAULT_CONTACT, stepContact, type ContactState } from '../../../lib/babylon/anim/FootPlanting';
import { BODY_LIST, loadRig } from './rig';
async function main() {
  const out = process.argv[2];
  const rows: { clip: string; body: string; lib: boolean; f: number[][] }[] = [];
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    for (const clip of rig.allNames()) {
      let g = null; try { g = rig.buildAny(clip); } catch { g = null; }
      if (!g) continue;
      const fr = rig.frames(g); g.dispose();
      const m = Math.max(1, fr.length - 1);
      const st: ContactState[] = [{ planted: false, pin: { x: 0, y: 0, z: 0 } }, { planted: false, pin: { x: 0, y: 0, z: 0 } }];
      const f: number[][] = [];
      for (let k = 0; k < 2 * m; k++) {
        const q = fr[k % m];
        (['Left', 'Right'] as const).forEach((s, i) => { const a = q[`${s}Foot`]; st[i] = stepContact(st[i], a.y, { x: a.x, y: a.y, z: a.z }, DEFAULT_CONTACT); });
        if (k >= m) f.push([+st[0].planted, +st[1].planted, +q.LeftLeg.y.toFixed(3), +q.RightLeg.y.toFixed(3), +q.Hips.y.toFixed(3)]);
      }
      rows.push({ clip, body, lib: clip.startsWith('ex_'), f });
    }
    rig.dispose();
  }
  fs.writeFileSync(out, JSON.stringify(rows));
  console.log(rows.length, 'rows', rows.filter((r) => !r.lib).length, 'non-library');
}
void main();
