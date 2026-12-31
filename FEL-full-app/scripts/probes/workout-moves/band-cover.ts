// How much of the library can be done with a long band and an anchor or a partner (lib/library/longBand.ts), and which exercises shown today cannot.
//   npx tsx scripts/probes/workout-moves/band-cover.ts
import { loadLibraryFiles } from '../../../lib/library/files';
import { longBandFor, takesLongBand } from '../../../lib/library/longBand';
import type { LibraryExercise } from '../../../lib/library/types';
const d = loadLibraryFiles() as LibraryExercise[];
const rep = (l: string, a: LibraryExercise[]) => { const c: Record<string, number> = {}; for (const e of a) { const k = longBandFor(e)?.id ?? (e.equipment.includes('band') ? 'own' : 'none'); c[k] = (c[k] ?? 0) + 1; } const n = a.filter(takesLongBand).length; console.log(l, a.length, 'with a long band:', n, `${Math.round((100 * n) / a.length)}%`, JSON.stringify(c)); };
rep('all', d); const shown = d.filter((e) => e.review.status === 'approved'); rep('shown', shown);
const none: Record<string, string[]> = {}; for (const e of shown) if (!takesLongBand(e)) (none[e.family] ??= []).push(e.name);
for (const k of Object.keys(none)) console.log(k, none[k].length, none[k].slice(0, 4).join('; '));
