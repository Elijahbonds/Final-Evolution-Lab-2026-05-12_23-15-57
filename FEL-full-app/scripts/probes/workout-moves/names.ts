// lane/workout-moves (2026-12-29): the approved exercises that show each of these loops (the names screens.mts --demo wants).
//   npx tsx scripts/probes/workout-moves/names.ts <clip> …
import { demoFor } from '../../../lib/library/demo';
import { loadLibraryFiles } from '../../../lib/library/files';
const want = process.argv.slice(2), by: Record<string, string[]> = {};
for (const e of loadLibraryFiles()) { const d = demoFor(e) as { clip?: string } | null; if (e.review.status === 'approved' && d?.clip && want.includes(d.clip)) (by[d.clip] ??= []).push(e.name); }
for (const c of want) console.log(c, by[c]?.length ?? 0, (by[c] ?? []).slice(0, 4).join(' | '));
