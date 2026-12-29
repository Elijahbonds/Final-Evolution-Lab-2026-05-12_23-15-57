// QUALITY-P6: two tags of ./shots.mts side by side. For each scene and size: are the pictures the same pixels, and are the
// computed styles of every element the same? A scene that differs between two runs of the SAME source (a clock, a random
// pick) is found by comparing two "before" tags first; pass that list as --noisy so it is reported apart, not hidden.
//   npx tsx scripts/probes/quality-p6/compare.mts <outDir> <tagA> <tagB> [--noisy=<file.json>] [--save=<file.json>]
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

const OUT = path.resolve(process.argv[2]!);
const [A, B] = [process.argv[3]!, process.argv[4]!];
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const noisy = new Set<string>(arg('noisy') ? JSON.parse(fs.readFileSync(arg('noisy')!, 'utf8')) : []);
interface Row { size: string; scene: string; sha?: string; error?: string | null; elements?: number; buttons?: number }
const rows = (t: string) => new Map((JSON.parse(fs.readFileSync(path.join(OUT, `${t}.json`), 'utf8')) as Row[]).map((r) => [`${r.size}-${r.scene}`, r]));
const a = rows(A); const b = rows(B);

function pixels(k: string): number {
  const pa = PNG.sync.read(fs.readFileSync(path.join(OUT, A, `${k}.png`))); const pb = PNG.sync.read(fs.readFileSync(path.join(OUT, B, `${k}.png`)));
  if (pa.width !== pb.width || pa.height !== pb.height) return -1;
  let n = 0;
  for (let i = 0; i < pa.data.length; i += 4) if (pa.data[i] !== pb.data[i] || pa.data[i + 1] !== pb.data[i + 1] || pa.data[i + 2] !== pb.data[i + 2]) n += 1;
  return n;
}
const styles = (t: string, k: string) => JSON.parse(fs.readFileSync(path.join(OUT, t, `${k}.json`), 'utf8')) as string[];

let same = 0; let errored = 0; const differ: string[] = []; const noisyHit: string[] = [];
for (const [k, ra] of a) {
  const rb = b.get(k);
  if (!rb) continue;
  if (!ra.sha || !rb.sha) { errored += 1; continue; }
  const sa = styles(A, k); const sb = styles(B, k);
  const styleDiff = sa.length !== sb.length ? -1 : sa.filter((l, i) => l !== sb[i]).length;
  const px = ra.sha === rb.sha ? 0 : pixels(k);
  if (px === 0 && styleDiff === 0) { same += 1; continue; }
  const line = `${k}: pixels ${px === -1 ? 'SIZE CHANGED' : px}, elements with a different computed style ${styleDiff === -1 ? `COUNT ${sa.length} -> ${sb.length}` : styleDiff}`;
  if (noisy.has(k)) noisyHit.push(line); else differ.push(line);
}
console.log(`${A} vs ${B}: ${same} identical (pixels AND computed styles), ${differ.length} differ, ${noisyHit.length} differ on a scene that is not stable run to run, ${errored} not pictured`);
for (const l of differ) console.log('  DIFF  ', l);
for (const l of noisyHit) console.log('  noisy ', l);
if (arg('save')) fs.writeFileSync(arg('save')!, JSON.stringify([...differ, ...noisyHit].map((l) => l.split(':')[0])));
process.exit(differ.length ? 1 : 0);
