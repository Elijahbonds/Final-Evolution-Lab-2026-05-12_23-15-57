// LIBRARY-AUDIT (2026-12-26, audit only): does the library's search find what a person types?
//   npx tsx scripts/probes/library-audit/search-quality.ts [out.json]
// 48 everyday queries (plain names, gym slang, abbreviations, typos, body parts, goals, equipment) run through the real engine
// (lib/library/search/engine.ts, the function the screen calls) twice: as an ATHLETE (approved entries only, what /train/library
// shows) and over the WHOLE library (drafts on, what a coach can see). A query passes when one of the first six results matches
// what the query is plainly asking for (a pattern on the entry's name, family, muscles or equipment). Also timed.
import fs from 'node:fs';
import { loadLibraryFiles } from '../../../lib/library/files';
import { buildIndex, search } from '../../../lib/library/search/engine';
import type { LibraryExercise } from '../../../lib/library/types';

type Want = (e: LibraryExercise) => boolean;
const name = (re: RegExp): Want => (e) => re.test(e.name) || re.test(e.family) || e.aliases.some((a) => re.test(a));
const muscle = (...m: string[]): Want => (e) => m.some((x) => (e.primaryMuscles as string[]).includes(x));
const kit = (q: string): Want => (e) => (e.equipment as string[]).includes(q);
const QUERIES: [string, string, Want][] = [
  ['plain', 'squat', name(/squat/i)], ['plain', 'push up', name(/push-?up/i)], ['plain', 'pull up', name(/pull-?up|chin-?up/i)], ['plain', 'deadlift', name(/deadlift/i)],
  ['plain', 'bench press', name(/bench press/i)], ['plain', 'plank', name(/plank/i)], ['plain', 'lunge', name(/lunge/i)], ['plain', 'bicep curl', name(/curl/i)],
  ['plain', 'calf raise', name(/calf raise/i)], ['plain', 'hip thrust', name(/hip thrust/i)], ['plain', 'box jump', name(/box jump/i)], ['plain', 'burpee', name(/burpee/i)],
  ['slang', 'rdl', name(/romanian/i)], ['slang', 'ohp', name(/overhead press|military press|shoulder press/i)], ['slang', 'skullcrusher', name(/skull|lying triceps/i)], ['slang', 'chin up', name(/chin-?up/i)],
  ['slang', 'good mornings', name(/good morning/i)], ['slang', 'farmers walk', name(/farmer/i)], ['slang', 'nordic', name(/nordic/i)], ['slang', 'face pull', name(/face pull/i)],
  ['slang', 'sit ups', name(/sit-?up/i)], ['slang', 'jumping jacks', name(/jumping jack/i)], ['slang', 'bulgarian', name(/bulgarian|rear-foot/i)], ['slang', 'pistol', name(/pistol/i)],
  ['typo', 'deadlfit', name(/deadlift/i)], ['typo', 'sqaut', name(/squat/i)], ['typo', 'pushup', name(/push-?up/i)], ['typo', 'lat pulldwon', name(/pulldown|pull-down/i)],
  ['typo', 'tricep extention', name(/triceps? extension/i)], ['typo', 'hamstrng curl', name(/leg curl|hamstring curl/i)],
  ['body', 'abs', muscle('abs', 'obliques', 'deep-core')], ['body', 'glutes', muscle('glutes', 'glute-med')], ['body', 'chest', muscle('chest')], ['body', 'shoulders', muscle('delts', 'rear-delts', 'rotator-cuff')],
  ['body', 'back', muscle('lats', 'mid-back', 'lower-back', 'traps')], ['body', 'legs', muscle('quads', 'hamstrings', 'glutes', 'calves')], ['body', 'core', muscle('abs', 'obliques', 'deep-core')], ['body', 'hamstrings', muscle('hamstrings')],
  ['goal', 'jump higher', (e) => (e.goals as string[]).includes('vertical')], ['goal', 'warm up', (e) => (e.goals as string[]).includes('warmup')], ['goal', 'stretch', (e) => e.category === 'mobility' || e.category === 'recovery'],
  ['goal', 'get faster', (e) => (e.goals as string[]).includes('speed')], ['goal', 'ankle mobility', (e) => (e.goals as string[]).includes('ankle') || /ankle/i.test(e.name)], ['goal', 'ball handling', (e) => (e.goals as string[]).includes('handles')],
  ['kit', 'dumbbell', kit('dumbbell')], ['kit', 'kettlebell swing', name(/swing/i)], ['kit', 'resistance band', kit('band')], ['kit', 'no equipment', (e) => e.equipment.length === 0],
];
const all = loadLibraryFiles();
const index = buildIndex(all);
const out: Record<string, unknown>[] = [];
const sum: Record<string, { n: number; athlete: number; whole: number }> = {};
let ms = 0;
for (const [kind, q, want] of QUERIES) {
  const t0 = performance.now();
  const a = search(index, q, {}, { drafts: false, youth: false, offset: 0, limit: 6, demosFirst: true });
  ms += performance.now() - t0;
  const w = search(index, q, {}, { drafts: true, youth: false, offset: 0, limit: 6, demosFirst: true });
  const row = { kind, q, athlete: a.hits.some((h) => want(h.entry)), whole: w.hits.some((h) => want(h.entry)), athleteTotal: a.total, wholeTotal: w.total, didYouMean: a.didYouMean, fallback: a.fallback,
    athleteTop: a.hits.slice(0, 3).map((h) => h.entry.name), wholeTop: w.hits.slice(0, 3).map((h) => h.entry.name) };
  out.push(row);
  (sum[kind] ??= { n: 0, athlete: 0, whole: 0 }).n++; if (row.athlete) sum[kind].athlete++; if (row.whole) sum[kind].whole++;
}
for (const r of out) if (!r.athlete || !r.whole) console.log('MISS', JSON.stringify(r));
console.log(JSON.stringify(sum), `athlete ${out.filter((r) => r.athlete).length}/${out.length}`, `whole ${out.filter((r) => r.whole).length}/${out.length}`, `mean ${(ms / QUERIES.length).toFixed(1)} ms a query (athlete, this box)`);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ sum, rows: out }, null, 1));
