// LIBRARY clip fixes (2026-12-27): one digest per exercise loop on the male kit body (the motion guard's own digest: the same
// digest is the same motion). Run on two trees and diff the outputs to list exactly which loops a change moved.
//   npx tsx scripts/probes/library-audit/digests.ts > out.txt
import { CLIP_NAMES, loadRig } from './rig';

async function main() {
  const rig = await loadRig('male');
  for (const c of CLIP_NAMES) { const g = rig.build(c); console.log(c, g ? rig.digest(g) : 'does-not-build'); g?.dispose(); }
  rig.dispose();
}
void main();
