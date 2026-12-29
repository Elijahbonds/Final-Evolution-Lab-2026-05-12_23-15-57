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
    const at = (f: number, b: string) => { const k = (f * B + (FORM_BONES as readonly string[]).indexOf(b)) * 3; return [o.p[k], o.p[k + 1], o.p[k + 2]]; }, deg: number[] = [];
    for (const s of ['Left', 'Right']) { let most = 0; for (let f = 0; f < o.n; f++) { const e = at(f, `${s}ForeArm`), a = at(f, `${s}Arm`).map((v, i) => v - e[i]), b = at(f, `${s}Hand`).map((v, i) => v - e[i]); most = Math.max(most, (Math.acos(Math.max(-1, Math.min(1, a.reduce((q, v, i) => q + v * b[i], 0) / Math.hypot(...a) / Math.hypot(...b)))) * 180) / Math.PI); } deg.push(Math.round(most)); }
    all[c].LeftElbow = deg[0]; all[c].RightElbow = deg[1];   // (the straightest each elbow gets, degrees; 180 is a straight arm)
  }
  fs.writeFileSync(out, JSON.stringify(all)); process.exit(0);
})();
