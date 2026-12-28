// workout-moves lane: which exercises play these loops.   npx tsx scripts/probes/workout-moves/who.ts <loop…>
import { demoFor } from '../../../lib/library/demo';
import { loadLibraryFiles } from '../../../lib/library/files';
const all = loadLibraryFiles();
for (const c of process.argv.slice(2)) console.log(c, '|', all.filter((e) => demoFor(e)?.clip === c).map((e) => `${e.name}${e.review.status === 'approved' ? '' : '*'}`).join(' | '));
