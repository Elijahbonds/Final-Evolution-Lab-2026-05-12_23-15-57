// lane/workout-moves: where the joints named are, frame by frame (m, the body's frame), to place a prop or read a pose.
//   npx tsx scripts/probes/workout-moves/joints.ts <clip> <male|female> <every nth frame> <bone…>
import { FORM_BONES } from '../../../lib/babylon/anim/authored/clipForm';
import { loadFormRig } from '../library-audit/form-rig';
(async () => {
  const [clip, body, nth, ...bones] = process.argv.slice(2), r = await loadFormRig(body as 'male'), o = r.loop(r.rig.build(clip)!), B = FORM_BONES.length;
  for (let f = 0; f < o.n; f += +nth) console.log(String(f).padStart(3), bones.map((b) => { const k = (f * B + (FORM_BONES as readonly string[]).indexOf(b)) * 3; return `${b} ${[0, 1, 2].map((i) => o.p[k + i].toFixed(2)).join(' ')}`; }).join('  | '));
  process.exit(0);
})();
