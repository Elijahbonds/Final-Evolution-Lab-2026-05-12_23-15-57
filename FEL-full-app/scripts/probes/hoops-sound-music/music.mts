// lane/hoops-sound (2026-12-08): THE COURT MUSIC AND THE BOOTH, MEASURED. How loud the music sits under the MC and the crowd at each
// level, what it costs a phone (notes and Web Audio nodes a second, full against the phone arrangement), and two listenable
// stretches (a 1v1 at Venice, a 3v3 on the Rooftop) with the music, the crowd, the MC and the booth's captions.
//   node scripts/probes/hoops-sound-music/music.mts build <outDir>
//   /home/user/wt/gate-run.sh 600 npx tsx scripts/probes/hoops-sound-music/music.mts run <outDir> <port> <evidenceDir>
// Loudness is ffmpeg's EBU R128 meter (integrated LUFS, true peak) on the rendered WAVs; the clips are also written as OGG.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const APP = path.resolve(import.meta.dirname, '../../..');
const [cmd, outDir, port = '3957', evDir = outDir] = process.argv.slice(2);

function wav(file: string, b64: string): void {
  const data = Buffer.from(b64, 'base64'), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(44100 * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}
/** Integrated loudness (LUFS) and true peak (dBTP) of a WAV, from `skip` seconds in. */
function r128(file: string, skip = 0): { lufs: number; tp: number } {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-ss', String(skip), '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const s = r.stderr.slice(r.stderr.lastIndexOf('Summary:'));
  const lufs = Number(/I:\s+(-?[\d.]+|-inf) LUFS/.exec(s)?.[1] ?? NaN), tp = Number(/Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(s)?.[1] ?? NaN);
  return { lufs, tp };
}

if (cmd === 'build') {
  const esbuild = createRequire(import.meta.url)('esbuild');
  fs.mkdirSync(outDir, { recursive: true });
  await esbuild.build({
    absWorkingDir: APP, entryPoints: [path.join(import.meta.dirname, 'music-entry.ts')], bundle: true, format: 'iife', platform: 'browser', target: 'es2020',
    tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error', outfile: path.join(outDir, 'music.js'),
  });
  fs.writeFileSync(path.join(outDir, 'music.html'), '<!doctype html><meta charset="utf-8"><script src="music.js"></script>');
  console.log('built', outDir);
} else if (cmd === 'run') {
  fs.mkdirSync(evDir, { recursive: true });
  const srv = spawn('node', [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), outDir, port], { stdio: 'ignore' });
  const out: Record<string, unknown> = {};
  try {
    await new Promise((r) => setTimeout(r, 1500));
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? chromiumExe(), args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    // a fresh page per job: one page that rendered every job ran out of memory on the second stretch (each hands back ~8 MB of PCM)
    const run = async (job: string) => {
      const p = await b.newPage();
      p.on('pageerror', (e) => console.error('page:', e.message));
      await p.goto(`http://127.0.0.1:${port}/music.html`);
      const call = (j: string) => p.evaluate((x) => (window as unknown as { __RUN: (j: string) => Promise<Record<string, unknown>> }).__RUN(x), j) as Promise<Record<string, unknown>>;
      await call('warm');
      try { return await call(job); } finally { await p.close(); }
    };
    const jobs = [...[0, 1, 2, 3].flatMap((l) => [`level:${l}:full`, `level:${l}:lite`]), 'bed', 'mc', 'stretch:ones', 'stretch:ones:nomusic', 'stretch:threes', 'stretch:threes:nomusic'];
    for (const job of jobs) {
      const r = await run(job);
      const file = path.join(evDir, `${job.replace(/:/g, '-')}.wav`);
      wav(file, r.pcm as string); delete r.pcm;
      r.loud = r128(file, job.startsWith('level') ? 3 : 0);
      if (job.startsWith('stretch')) {
        spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-c:a', 'libvorbis', '-q:a', '4', file.replace(/\.wav$/, '.ogg')]);
        const said = r.said as { t: number; who: string; text: string; how: string }[];
        fs.writeFileSync(file.replace(/\.wav$/, '.captions.txt'), said.map((x) => `${x.t.toFixed(1).padStart(5)} s  ${x.who.padEnd(10)} ${x.text}   [${x.how}]`).join('\n') + '\n');
      }
      out[job] = r;
      console.log(job.padEnd(24), JSON.stringify(r.loud), `render ${r.ms} ms`, r.perSec ? JSON.stringify(r.perSec) : '');
    }
    await b.close();
  } finally { srv.kill(); }
  fs.writeFileSync(path.join(evDir, 'music-probe.json'), JSON.stringify(out, null, 1));
} else { console.error('usage: music.mts build <outDir> | run <outDir> <port> <evidenceDir>'); process.exit(2); }
