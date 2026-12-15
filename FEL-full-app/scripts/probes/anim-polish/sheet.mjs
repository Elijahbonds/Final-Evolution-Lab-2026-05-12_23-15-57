// lane/anim-polish: the evidence pictures from two polish-ext.mjs runs (STRIPS=1), LEFT = before (knobs 0), RIGHT = after (knobs 1).
//   node scripts/probes/anim-polish/sheet.mjs <before-strips-dir> <after-strips-dir> <out-dir> [--mp4]
// ffmpeg only (no image library): for each strip, every frame cropped round the body that matters (its hips' place on screen, from
// meta.json), enlarged, before | after side by side; a JPG sheet of six rows and, with --mp4, a short clip of every frame.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const [before, after, out] = process.argv.slice(2); const mp4 = process.argv.includes('--mp4');
fs.mkdirSync(out, { recursive: true });
const MB = JSON.parse(fs.readFileSync(path.join(before, 'meta.json'), 'utf8')), MA = JSON.parse(fs.readFileSync(path.join(after, 'meta.json'), 'utf8'));
const HALF = { stop: 110, cut: 110, crossover: 95, jumper: 110, layup: 140, defense: 110 }; const CELL = 300;
const ff = (args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args]);
for (const [name, fb] of Object.entries(MB)) {
  const fa = MA[name]; if (!fa) continue;
  const n = Math.min(fb.length, fa.length); const half = Math.min(HALF[name] ?? 110, Math.floor(Math.min(fb[0].w, fb[0].h, fa[0].w, fa[0].h) / 2));   // (owner-picks-1208: never a crop taller than the frame — the layup's 280 on a 270-px rig view)
  const tmp = fs.mkdtempSync(path.join(out, `.${name}-`));
  for (let i = 0; i < n; i++) {
    const crop = (m) => { const [x, y] = m.at[0]; const cx = Math.round(Math.max(half, Math.min(m.w - half, x))), cy = Math.round(Math.max(half, Math.min(m.h - half, y - half * 0.35))); return `crop=${2 * half}:${2 * half}:${cx - half}:${cy - half},scale=${CELL}:${CELL}`; };
    ff(['-i', path.join(before, `${name}-${String(i).padStart(2, '0')}.jpg`), '-i', path.join(after, `${name}-${String(i).padStart(2, '0')}.jpg`),
      '-filter_complex', `[0]${crop(fb[i])},drawtext=text='before  f${fb[i].f}':x=6:y=6:fontcolor=yellow:fontsize=16[a];[1]${crop(fa[i])},drawtext=text='after':x=6:y=6:fontcolor=yellow:fontsize=16[b];[a][b]hstack,pad=iw+10:ih+6:0:0:black`,
      path.join(tmp, `${String(i).padStart(3, '0')}.png`)]);
  }
  const pick = [...Array(n).keys()].filter((_, k) => k % Math.max(1, Math.floor(n / 6)) === 0).slice(0, 6);
  ff([...pick.flatMap((k) => ['-i', path.join(tmp, `${String(k).padStart(3, '0')}.png`)]), '-filter_complex', `${pick.map((_, k) => `[${k}]`).join('')}vstack=inputs=${pick.length}`, '-q:v', '3', path.join(out, `${name}-before-after.jpg`)]);
  if (mp4) ff(['-framerate', '8', '-i', path.join(tmp, '%03d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', path.join(out, `${name}-before-after.mp4`)]);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('wrote', name, pick.length, 'rows,', n, 'frames');
}
