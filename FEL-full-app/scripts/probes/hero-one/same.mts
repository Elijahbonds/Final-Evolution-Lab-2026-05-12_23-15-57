// hero-one: is the page at knob 0 the page it was before? The files each asked for, and the frozen frames pixel by pixel, beside the base
// commit against itself.   npx tsx same.mts <base dir> <zero dir> <base again dir>
import fs from 'node:fs';
import sharp from 'sharp';
const [A, Z, B] = process.argv.slice(2);
const req = (d: string): string[] => fs.readFileSync(`${d}/req-today.txt`, 'utf8').split('\n').filter(Boolean), a = req(A), z = req(Z);
console.log(`files asked for: base ${a.length}, at 0 ${z.length}; only at 0: ${z.filter((x) => !a.includes(x)).join(' ') || 'none'}; only in the base: ${a.filter((x) => !z.includes(x)).join(' ') || 'none'}`);
for (const s of ['play', 'waist']) for (const [n, d] of [['at 0', Z], ['base again', B]] as const) {
  const [p, q] = await Promise.all([A, d].map((x) => sharp(`${x}/portrait-${s}-today.png`).removeAlpha().raw().toBuffer())); let diff = 0, most = 0; for (let i = 0; i < p.length; i += 3) { const m = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); if (m) diff++; if (m > most) most = m; }
  console.log(`${s}, base vs ${n}: ${diff} of ${p.length / 3} pixels differ, by at most ${most} of 255`);
}
