// LIBRARY-AUDIT (2026-12-26): one basic motion-quality reading for exercise loops on both kit bodies, printed for a person.
//   npx tsx scripts/probes/library-audit/clip-quality.ts <out.json | -> [clip…]
// The measures are lib/babylon/anim/authored/clipQuality.ts (read its header for what each one is and is not); the rig is
// ./rig.ts. The GUARD over the same readings is scripts/library-clip-quality-tests.ts: this probe is for reading a clip's
// numbers while you work on it (name the clips), or for the whole ranked table (name none).
// A clip this flags is a candidate; scripts/probes/visual-pass/stage-strips.mts on the same clip is the picture.
import fs from 'node:fs';
import { DOES_NOT_BUILD, FAIL_KINDS, readLoop, type Reading } from '../../../lib/babylon/anim/authored/clipQuality';
import { DEMO_PROPS } from '../../../lib/library/demo';
import { BODY_LIST, CLIP_NAMES, loadRig, type Body } from './rig';

type Row = Reading & { clip: string; body: Body };
export const line = (x: Row): string => `${x.score.toFixed(1).padStart(6)}  ${x.clip.padEnd(34)} ${x.body.padEnd(6)} [${x.fails.join(',')}] seam ${x.seam.toFixed(3)} pop ${x.pop.toFixed(2)} x${x.ratio.toFixed(1)} (${x.popAt}) peak ${x.peak.toFixed(1)} trunk ${(x.trunk * 100).toFixed(0)}% (${x.trunkDeep.toFixed(3)}) head ${(x.head * 100).toFixed(0)}% of ${(x.headNear * 100).toFixed(0)}% near (${x.headDeep.toFixed(3)}) legs ${(x.legs * 100).toFixed(0)}% of ${(x.legsNear * 100).toFixed(0)}% near (${x.legsDeep.toFixed(3)}) planter ${x.planter.toFixed(2)}${x.wander !== null ? ` wander ${x.wander.toFixed(3)}` : ''}`;

async function main() {
  const [outFile, ...only] = process.argv.slice(2);
  const all: Row[] = [];
  for (const body of BODY_LIST) {
    const rig = await loadRig(body), t0 = Date.now();
    for (const clip of CLIP_NAMES) {
      if (only.length && !only.includes(clip)) continue;
      const g = rig.build(clip);
      if (!g) { all.push({ ...DOES_NOT_BUILD, clip, body }); continue; }
      all.push({ ...readLoop(rig.frames(g), rig.stand, DEMO_PROPS[clip] === 'preacher'), clip, body });
      g.dispose();
    }
    console.error(`${body}: ${all.filter((x) => x.body === body).length} clips in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    rig.dispose();
  }
  if (outFile && outFile !== '-') fs.writeFileSync(outFile, JSON.stringify(all));
  const clips = [...new Set(all.map((x) => x.clip))];
  if (only.length) { for (const x of all) console.log(line(x)); return; }
  const failing = clips.filter((c) => all.some((y) => y.clip === c && y.fails.length));
  console.log(`clips ${clips.length}; clean on both bodies ${clips.length - failing.length}; failing a gate on either body ${failing.length}`);
  for (const k of FAIL_KINDS) console.log(`  ${k}: ${clips.filter((c) => all.some((y) => y.clip === c && y.fails.includes(k))).length}`);
  const worst = clips.map((c) => all.filter((x) => x.clip === c).sort((a, b) => b.score - a.score)[0]).sort((a, b) => b.score - a.score);
  for (const x of worst.slice(0, 40)) console.log(line({ ...x, fails: [...new Set(all.filter((y) => y.clip === x.clip).flatMap((y) => y.fails))] }));
}
void main();
