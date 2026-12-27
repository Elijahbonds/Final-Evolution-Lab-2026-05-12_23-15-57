// LIBRARY slice 3 (2026-12-26): a loop's joints in the world on chosen frames, for working on a clip.
//   npx tsx scripts/probes/library-audit/joints-read.ts <clip> <joint,joint,…> [every=10] [body=male]
import { loadRig, type Body } from './rig';
async function main() {
  const [clip, joints = 'Hips,Neck', every = '10', body = 'male'] = process.argv.slice(2);
  const rig = await loadRig(body as Body);
  const g = rig.build(clip); if (!g) { console.log('does not build'); return; }
  const fs = rig.frames(g);
  console.log('stand', joints.split(',').map((j) => `${j} ${rig.stand[j].x.toFixed(2)} ${rig.stand[j].y.toFixed(2)} ${rig.stand[j].z.toFixed(2)}`).join(' | '));
  fs.forEach((f, i) => { if (i % Number(every) === 0) console.log(String(i).padStart(3), joints.split(',').map((j) => `${j} ${f[j].x.toFixed(2)} ${f[j].y.toFixed(2)} ${f[j].z.toFixed(2)}`).join(' | ')); });
}
void main();
