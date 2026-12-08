// lane/game-shots: the evidence pictures from two shots-ext.mjs runs (STRIPS=1), LEFT = before (knobs 0), RIGHT = after (defaults).
//   node scripts/probes/game-shots/sheet.mjs <before-strips-dir> <after-strips-dir> <out-dir> [<before.json> <after.json>] [--mp4]
// anim-polish/sheet.mjs's method (ffmpeg only): each strip frame cropped round the hero's hips, before | after side by side; a JPG sheet
// of six rows per segment and, with --mp4, a clip of every frame. With the two run files, each side is captioned with the shot the game
// played, its contest, its green and whether it went in (analyze-shots.mjs's read).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { segments } from './analyze-shots.mjs';
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const [before, after, out, bj, aj] = args; const mp4 = process.argv.includes('--mp4');
fs.mkdirSync(out, { recursive: true });
const MB = JSON.parse(fs.readFileSync(path.join(before, 'meta.json'), 'utf8')), MA = JSON.parse(fs.readFileSync(path.join(after, 'meta.json'), 'utf8'));
const SB = bj ? segments(JSON.parse(fs.readFileSync(bj, 'utf8'))) : {}, SA = aj ? segments(JSON.parse(fs.readFileSync(aj, 'utf8'))) : {};
const HALF = 150, CELL = 360;
const ff = (a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
const cap = (s) => (s ? `${s.shot}${s.contest !== null ? `  contest ${s.contest.toFixed(2)}` : ''}${s.green ? `  green +-${s.green} ms` : ''}${s.made === null ? '' : s.made ? '  IN' : '  miss'}` : '').replace(/[':\\]/g, ' ');
for (const [name, fb] of Object.entries(MB)) {
  const fa = MA[name]; if (!fa) continue;
  const n = Math.min(fb.length, fa.length);
  const tmp = fs.mkdtempSync(path.join(out, `.${name}-`));
  for (let i = 0; i < n; i++) {
    const crop = (m) => { const [x, y] = m.at[0]; const cx = Math.round(Math.max(HALF, Math.min(m.w - HALF, x))), cy = Math.round(Math.max(HALF, Math.min(m.h - HALF, y - HALF * 0.3))); return `crop=${2 * HALF}:${2 * HALF}:${cx - HALF}:${cy - HALF},scale=${CELL}:${CELL}`; };
    const tb = `before f${fb[i].f}  ${cap(SB[name])}`, ta = `after  ${cap(SA[name])}`;
    ff(['-i', path.join(before, `${name}-${String(i).padStart(2, '0')}.jpg`), '-i', path.join(after, `${name}-${String(i).padStart(2, '0')}.jpg`),
      '-filter_complex', `[0]${crop(fb[i])},drawtext=text='${tb}':x=6:y=6:fontcolor=yellow:fontsize=13:box=1:boxcolor=black@0.5[a];[1]${crop(fa[i])},drawtext=text='${ta}':x=6:y=6:fontcolor=yellow:fontsize=13:box=1:boxcolor=black@0.5[b];[a][b]hstack,pad=iw+10:ih+6:0:0:black`,
      path.join(tmp, `${String(i).padStart(3, '0')}.png`)]);
  }
  const pick = [...Array(n).keys()].filter((_, k) => k % Math.max(1, Math.floor(n / 6)) === 0).slice(0, 6);
  ff([...pick.flatMap((k) => ['-i', path.join(tmp, `${String(k).padStart(3, '0')}.png`)]), '-filter_complex', `${pick.map((_, k) => `[${k}]`).join('')}vstack=inputs=${pick.length}`, '-q:v', '3', path.join(out, `${name}-before-after.jpg`)]);
  if (mp4) ff(['-framerate', '8', '-i', path.join(tmp, '%03d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', path.join(out, `${name}-before-after.mp4`)]);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('wrote', name, pick.length, 'rows,', n, 'frames');
}
