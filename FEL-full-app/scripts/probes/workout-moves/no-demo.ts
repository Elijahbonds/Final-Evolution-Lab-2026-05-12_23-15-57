// workout-moves lane: the approved exercises that have no demo, one line each: slug, name, category / family, gear and the start of its steps.
//   npx tsx scripts/probes/workout-moves/no-demo.ts [text to look for]
import { demoFor } from '../../../lib/library/demo';
import { loadLibraryFiles } from '../../../lib/library/files';
const want = (process.argv[2] ?? '').toLowerCase();
const rows = loadLibraryFiles().filter((e) => e.review.status === 'approved' && !demoFor(e)).map((e) => {
  const words = Object.values(e).filter((v): v is string[] => Array.isArray(v) && v.length > 0 && typeof v[0] === 'string' && v[0].length > 25)[0] ?? [];
  return `${e.name} [${e.family}|${e.variation}] ${e.equipment.join(',')} :: ${words.join(' ').slice(0, 230)}`;
}).filter((r) => r.toLowerCase().includes(want)).sort();
console.log(rows.join('\n') + `\n${rows.length}`);
