// lane/workout-moves: where chosen joints and the lowest skin of a part go, frame by frame.  npx tsx …/form-trace.ts <body> <clip> <part,part…> [every]
import { FORM_BONES } from '../../../lib/babylon/anim/authored/clipForm';
import { loadFormRig } from './form-rig';
import type { Body } from './rig';
(async () => {
  const [body, clip, parts, every = '3'] = process.argv.slice(2), r = await loadFormRig(body as Body), g = r.rig.build(clip); if (!g) throw new Error(`no loop ${clip}`);
  const o = r.loop(g), B = FORM_BONES.length, S = r.body.skin.length, ix = parts.split(',').map((p) => (FORM_BONES as readonly string[]).indexOf(p));
  console.log('frame  ' + parts.split(',').map((p) => p.padEnd(26)).join('') + 'joint x,y,z cm; lowest skin cm; whole body lowest');
  for (let f = 0; f < o.n; f += +every) {
    const low = (b: number) => { let v = 9; for (let k = 0; k < S; k++) if (b < 0 || r.body.skin[k] === b) v = Math.min(v, o.s[(f * S + k) * 3 + 1]); return (v * 100).toFixed(1); };
    console.log(String(f).padEnd(7) + ix.map((b) => `${[0, 1, 2].map((k) => (o.p[(f * B + b) * 3 + k] * 100).toFixed(1)).join(',')} ; ${low(b)}`.padEnd(26)).join('') + low(-1));
  }
  process.exit(0);
})();
