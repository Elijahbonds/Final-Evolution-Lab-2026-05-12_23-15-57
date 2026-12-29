// LIBRARY clip fixes (2026-12-27): the guard's reading of a few loops on both kit bodies, in one process (a clip fix's quick loop).
//   npx tsx scripts/probes/library-audit/loop-read.ts <clip…>
// Per loop and body: what fails, the pop (speed, ratio, joint@frame), arm-in-trunk share and nearest, head, legs, planter, and
// the frames on which a wrist or elbow is inside the trunk gate (7 cm from the hips-to-neck line).
import { Vector3 } from '@babylonjs/core';
import { readLoop } from '../../../lib/babylon/anim/authored/clipQuality';
import { DEMO_PROPS } from '../../../lib/library/demo';
import { BODY_LIST, loadRig } from './rig';

async function main() {
  const clips = process.argv.slice(2);
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    for (const clip of clips) {
      const g = rig.build(clip); if (!g) { console.log(body, clip, 'does not build'); continue; }
      const fs = rig.frames(g); g.dispose();
      const r = readLoop(fs, rig.stand, DEMO_PROPS[clip] === 'preacher');
      const bad: string[] = [];
      fs.slice(0, -1).forEach((f, i) => {
        const ab = f.Neck.subtract(f.Hips);
        for (const j of ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm']) {
          const t = Math.min(1, Math.max(0, Vector3.Dot(f[j].subtract(f.Hips), ab) / ab.lengthSquared()));
          const d = Vector3.Distance(f[j], f.Hips.add(ab.scale(t)));
          if (d < 0.07) bad.push(`${i}:${j.replace('Left', 'L').replace('Right', 'R').replace('ForeArm', 'Elb').replace('Hand', 'Wri')}${d.toFixed(3)}`);
        }
      });
      // AT=12,60: the joints on those frames (x: + is the body's right; y up; z: + is ahead)
      for (const i of (process.env.AT ?? '').split(',').filter(Boolean).map(Number)) if (fs[i]) console.log(`         @${i} ${['Hips', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'].map((j) => `${j} ${fs[i][j].asArray().map((x) => x.toFixed(2)).join(',')}`).join(' | ')}`);
      if (process.env.HEAD === '1') fs.slice(0, -1).forEach((f, i) => {   // HEAD=1: each wrist against the skull's centre, and where both are
        const sk = f.Head.add(f.Head.subtract(f.Neck).normalize().scale(0.08));
        for (const h of ['LeftHand', 'RightHand']) { const d = Vector3.Distance(f[h], sk); if (d < 0.075 && i % 3 === 0) console.log(`         head ${i} ${h} ${d.toFixed(3)} wrist ${f[h].asArray().map((x) => x.toFixed(2))} skull ${sk.asArray().map((x) => x.toFixed(2))} neck ${f.Neck.asArray().map((x) => x.toFixed(2))} shoulders ${f.LeftArm.asArray().map((x) => x.toFixed(2))} / ${f.RightArm.asArray().map((x) => x.toFixed(2))}`); }
      });
      console.log(`${body.padEnd(6)} ${clip.padEnd(30)} fails [${r.fails.join(',')}] frames ${r.frames} pop ${r.pop.toFixed(1)} x${r.ratio.toFixed(1)} ${r.popAt} peak ${r.peak.toFixed(1)} | trunk ${(r.trunk * 100).toFixed(0)}% ${r.trunkDeep.toFixed(3)} | head ${(r.head * 100).toFixed(0)}% ${r.headDeep.toFixed(3)} | legs ${(r.legs * 100).toFixed(0)}% ${r.legsDeep.toFixed(3)} | planter ${r.planter.toFixed(2)} | seam ${r.seam.toFixed(3)}${bad.length ? `\n         in trunk: ${bad.slice(0, 14).join(' ')}${bad.length > 14 ? ` … (${bad.length})` : ''}` : ''}`);
    }
    rig.dispose();
  }
}
void main();
