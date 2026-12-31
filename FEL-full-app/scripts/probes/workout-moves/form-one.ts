// The form guard's reading of a few loops, both bodies, with where the worst of each fault is.   npx tsx scripts/probes/workout-moves/form-one.ts <clip> …
import { loadFormRig } from '../library-audit/form-rig';
import { readForm } from '../../../lib/babylon/anim/authored/clipForm';
import { DEMO_PROPS, PROP_SHAPES } from '../../../lib/library/demo';
(async () => {
  for (const b of ['male', 'female'] as const) { const r = await loadFormRig(b); for (const c of process.argv.slice(2)) { const g = r.rig.build(c)!, x = readForm(r.body, r.loop(g), (DEMO_PROPS[c] ? PROP_SHAPES[DEMO_PROPS[c]] : []) as never); g.dispose();
    const f = (v: number) => v.toFixed(2); console.log(b, c.padEnd(22), 'slide', f(x.footSlide), x.footSlideAt, '| hand', f(x.handSlide), x.handSlideAt, '| sink', f(x.sink), x.sinkAt, '| float', f(x.floatSec), '| prop', f(x.prop), x.propAt, '| over', f(x.over), x.overAt, '| flip', f(x.flip), x.flipAt, '| jerk', f(x.jerk), x.jerkAt, '| kick', f(x.kick), x.kickAt); } }
  process.exit(0);
})();
