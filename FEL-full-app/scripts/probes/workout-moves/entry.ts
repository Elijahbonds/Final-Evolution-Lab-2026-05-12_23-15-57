// lane/workout-moves: what the library says about an exercise, beside the demo it shows.   npx tsx …/entry.ts "<name part>" …
import { loadLibraryFiles } from '../../../lib/library/files';
import { authoredDemoFor } from '../../../lib/library/demo';
const all = loadLibraryFiles();
for (const q of process.argv.slice(2)) for (const e of all.filter((x) => (q.startsWith('=') ? x.name === q.slice(1) : x.name.toLowerCase().includes(q.toLowerCase())))) {
  const d = authoredDemoFor(e), x = e as unknown as Record<string, unknown>;
  console.log(`${e.name} [${e.review.status}] ${e.family}/${e.variation} (${e.equipment.join(',')}) -> ${d ? d.clip + (d.hold != null ? '@' + d.hold : '') : 'cue card'}\n    ${JSON.stringify(x.cues ?? x.steps ?? x.howTo ?? Object.keys(x)).slice(0, 420)}`);
}
