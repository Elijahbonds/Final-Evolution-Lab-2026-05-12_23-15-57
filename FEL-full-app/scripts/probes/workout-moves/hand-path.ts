// Where the hands (and hips, feet) go in a loop, body frame, metres: does a guided bar stay on its rails, does a cable have somewhere to come from?
//   npx tsx scripts/probes/workout-moves/hand-path.ts <clip> …
import { loadFormRig } from '../library-audit/form-rig';
import { FORM_BONES } from '../../../lib/babylon/anim/authored/clipForm';
(async () => {
  const r = await loadFormRig('male'), f = (v: number) => v.toFixed(2).padStart(5), B = (n: string) => FORM_BONES.indexOf(n as never);
  const BOTH = process.env.BOTH === '1';
  for (const c of process.argv.slice(2)) {
    const g = r.rig.build(c); if (!g) { console.log(c, 'MISSING'); continue; } const l = r.loop(g), J = FORM_BONES.length;
    const span = (n: string) => [0, 1, 2].map((a) => { let lo = 9, hi = -9; for (let k = 0; k < l.n; k++) { const v = l.p[(k * J + B(n)) * 3 + a]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return `${f(lo)}..${f(hi)}`; }).join(' ');
    console.log(c.padEnd(26), `${l.n}f`, ...(BOTH ? ['L hand', span('LeftHand'), '| L foot', span('LeftFoot'), '|'] : []), 'R hand', span('RightHand'), '| hips', span('Hips'), '| R foot', span('RightFoot'), '| neck', span('Neck')); g.dispose();
  }
  process.exit(0);
})();
