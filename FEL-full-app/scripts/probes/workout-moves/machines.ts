// Every exercise shown today that uses a machine, a cable, a sled or a strongman's implement: its loop and the rig drawn round it. `!` marks one with neither.
//   npx tsx scripts/probes/workout-moves/machines.ts [all]
import { loadLibraryFiles } from '../../../lib/library/files';
import { demoClipFor, DEMO_PROPS } from '../../../lib/library/demo';
import { rigFor } from '../../../lib/library/rigs';
import type { LibraryExercise } from '../../../lib/library/types';
const KIT = ['machine', 'cable', 'sled', 'strongman', 'treadmill', 'bike'];
for (const e of loadLibraryFiles() as LibraryExercise[]) {
  if ((e.review.status !== 'approved' && process.argv[2] !== 'all') || !KIT.some((k) => e.equipment.includes(k as never))) continue;
  const clip = demoClipFor(e), rig = rigFor(e, clip); console.log([clip && rig ? ' ' : '!', e.equipment.join('+'), e.family, e.variation, e.name, clip ?? '-', rig?.key ?? '-', clip ? DEMO_PROPS[clip] ?? '' : ''].join('\t'));
}
