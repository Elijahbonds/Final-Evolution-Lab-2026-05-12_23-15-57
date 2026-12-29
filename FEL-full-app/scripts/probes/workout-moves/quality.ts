// lane/workout-moves: library-clip-quality's reading of a few loops, with the contact pass as listed or --keep=<parts>.   npx tsx …/quality.ts [--keep=] clip…
import { readLoop } from '../../../lib/babylon/anim/authored/clipQuality';
import { KEEP, type KeepPart } from '../../../lib/babylon/anim/authored/exerciseKeep';
import { DEMO_PROPS } from '../../../lib/library/demo';
import { BODY_LIST, loadRig } from '../library-audit/rig';
(async () => {
  const keep = process.argv.find((a) => a.startsWith('--keep='))?.slice(7), names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (keep !== undefined) for (const c of names) KEEP[c] = keep.split(',').filter(Boolean) as KeepPart[];
  for (const b of BODY_LIST) { const rig = await loadRig(b); for (const c of names) { const g = rig.build(c); if (!g) { console.log(c, 'does not build'); continue; } const r = readLoop(rig.frames(g), rig.stand, DEMO_PROPS[c] === 'preacher'); console.log(`${keep ?? 'listed'} ${c} ${b} [${r.fails}] pop ${r.pop.toFixed(1)} x${r.ratio.toFixed(1)} ${r.popAt} seam ${r.seam.toFixed(3)} trunk ${r.trunk.toFixed(2)}`); } }
  process.exit(0);
})();
