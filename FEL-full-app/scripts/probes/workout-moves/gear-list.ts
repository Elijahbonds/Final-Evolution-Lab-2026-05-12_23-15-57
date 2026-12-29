// workout-moves lane: every loop that draws gear, with which gear and how many exercises (approved / all).   npx tsx scripts/probes/workout-moves/gear-list.ts
import { demoFor } from '../../../lib/library/demo';
import { handGear } from '../../../lib/library/heldGearKnob';
import { loadLibraryFiles } from '../../../lib/library/files';
import { gearFor } from '../../../lib/babylon/library/heldGear';
const rows: Record<string, { a: string[]; n: number }> = {};
for (const e of loadLibraryFiles()) { const d = demoFor(e); if (!d) continue; const g = gearFor(d.clip, handGear(e)); if (!g) continue; const r = (rows[`${d.clip}@${g}`] ??= { a: [], n: 0 }); r.n++; if (e.review.status === 'approved') r.a.push(e.name); }
for (const [k, r] of Object.entries(rows).sort((x, y) => y[1].a.length - x[1].a.length || y[1].n - x[1].n)) console.log(`${k}\t${r.a.length}\t${r.n}\t${r.a.slice(0, 4).join(' | ')}`);
console.log(Object.keys(rows).length);
