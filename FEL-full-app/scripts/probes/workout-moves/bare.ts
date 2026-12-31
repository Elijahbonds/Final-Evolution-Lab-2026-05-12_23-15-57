// lane/workout-moves (2026-12-29): approved exercises done with a barbell, dumbbells or a kettlebell whose loop shows EMPTY hands, by loop.
//   npx tsx scripts/probes/workout-moves/bare.ts
import { demoFor } from '../../../lib/library/demo';
import { loadLibraryFiles } from '../../../lib/library/files';
import { gearFor, holdOf } from '../../../lib/babylon/library/heldGear';
const by: Record<string, string[]> = {}; let n = 0, all = 0;
for (const e of loadLibraryFiles()) {
  if (e.review.status !== 'approved' || !e.equipment.some((q) => /^(barbell|dumbbell|kettlebell|ez-bar|trap-bar)$/.test(q))) continue;
  const d = demoFor(e) as { clip?: string } | null; if (!d?.clip) continue; all++;
  if (gearFor(d.clip, e.equipment)) continue;
  const h = holdOf(d.clip); (by[`${d.clip}${h ? ` (holds: ${h.kind}${h.fixed ? ', fixed' : ''}${h.grip !== undefined ? `, grip ${h.grip}` : ''})` : ''}`] ??= []).push(`${e.name} [${e.equipment}]`); n++;
}
for (const [c, l] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) console.log(l.length, c, '::', l.slice(0, 3).join(' | '));
console.log(`${n} of ${all} approved exercises with a weight show empty hands`);
