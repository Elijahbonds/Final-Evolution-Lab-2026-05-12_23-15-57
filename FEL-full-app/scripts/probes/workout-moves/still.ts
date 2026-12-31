// lane/workout-moves (2026-12-29): the loops that stand still. The form and motion checks cannot see it (nothing slides, nothing jumps): the yoke carry
// passed both without taking a step. Prints each loop whose joints move under 3 cm AND whose bones turn under 3 degrees; a hold should be on it, a lift not.
//   npx tsx scripts/probes/workout-moves/still.ts <part 0..2>
import fs from 'node:fs';
import { FORM_BONES } from '../../../lib/babylon/anim/authored/clipForm';
import { loadFormRig } from '../library-audit/form-rig';
(async () => {
  const names = [...new Set(fs.readFileSync('lib/babylon/anim/clipRegistry.ts', 'utf8').match(/ex_\w+/g)!)].filter((_, i) => i % 3 === +process.argv[2]);
  const r = await loadFormRig('male'), B = FORM_BONES.length; let seen = 0;
  for (const c of names) {
    const g = r.rig.build(c); if (!g) continue; seen++;
    const o = r.loop(g); let far = 0, turn = 0; const w = o.r.length / (o.n * B);
    for (let b = 0; b < B; b++) for (let f = 1; f < o.n; f++) {
      far = Math.max(far, Math.hypot(...[0, 1, 2].map((a) => o.p[(f * B + b) * 3 + a] - o.p[b * 3 + a])));
      let d = 0; for (let a = 0; a < w; a++) d += o.r[(f * B + b) * w + a] * o.r[b * w + a];   // (a turn matrix, 9 numbers)
      turn = Math.max(turn, (Math.acos(Math.max(-1, Math.min(1, (d - 1) / 2))) * 180) / Math.PI);
    }
    if (far < 0.03 && turn < 3) console.log(c, `${far.toFixed(3)} m`, `${turn.toFixed(1)} deg`);
    g.dispose();
  }
  console.log(`looked at ${seen} loops`); process.exit(0);
})();
