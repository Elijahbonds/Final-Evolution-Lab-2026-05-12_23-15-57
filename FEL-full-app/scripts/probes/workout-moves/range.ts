// lane/workout-moves: how far the hands, the feet and the hips travel in each loop (m, the box they move in), so a repair that freezes a loop shows.
//   npx tsx scripts/probes/workout-moves/range.ts <out.json> [part/parts]
import fs from 'node:fs';
import { FORM_BONES } from '../../../lib/babylon/anim/authored/clipForm';
import { CLIP_NAMES } from '../library-audit/rig';
import { loadFormRig } from '../library-audit/form-rig';
(async () => {
  const [out, part = '1/1'] = process.argv.slice(2), [i, n] = part.split('/').map(Number), r = await loadFormRig('male'), B = FORM_BONES.length, all: Record<string, Record<string, number>> = {};
  for (const c of CLIP_NAMES.filter((_, k) => k % n === i - 1)) {
    const g = r.rig.build(c); if (!g) continue; const o = r.loop(g); g.dispose();
    all[c] = Object.fromEntries(['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].map((b) => { const k = (FORM_BONES as readonly string[]).indexOf(b), lo = [9, 9, 9], hi = [-9, -9, -9]; for (let f = 0; f < o.n; f++) for (let a = 0; a < 3; a++) { const v = o.p[(f * B + k) * 3 + a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } return [b, +Math.hypot(...hi.map((v, a) => v - lo[a])).toFixed(3)]; }));
  }
  fs.writeFileSync(out, JSON.stringify(all)); process.exit(0);
})();
