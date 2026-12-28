// scripts/footage/intake.mts — FOOTAGE TO MOTION, the intake (owner tool, 2026-12-26). A video file → an IntakeTake
// (lib/footage/types.ts): every picture's bodies from the SELF-HOSTED tracker (public/pose, the full model, up to four
// bodies), how far the background moved, and whether the picture is the one before it again.
//
// The pictures are cut with the machine's own `ffmpeg` into the OS temp folder and deleted afterwards; the tracker runs
// in the probes' headless browser and asks for nothing outside this machine (a request to any other host fails the run).
// No picture and no landmark is written inside the repository.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../probes/_chromium.mts';
import type { IntakeFrame, IntakeTake } from '../../lib/footage/types';

const ROOT = resolve(import.meta.dirname, '../..');
/** (fit) Two pictures are the same picture when their small grey copies differ by less than this (grey levels, 0–255). */
export const REPEAT_DIFF = 0.6;
export const BODIES = 4;

export interface IntakeOptions { move: string; from?: number; to?: number; crop?: string; model?: 'full' | 'lite'; log?: (s: string) => void }

function probe(video: string): { fps: number } {
  const out = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=nb_frames,duration,avg_frame_rate', '-of', 'json', video], { encoding: 'utf8' });
  const s = JSON.parse(out).streams?.[0] ?? {};
  const [a, b] = String(s.avg_frame_rate ?? '0/1').split('/').map(Number);
  const byCount = Number(s.nb_frames) / Number(s.duration);
  return { fps: Number.isFinite(byCount) && byCount > 0 ? byCount : b ? a / b : 0 };
}

export async function intake(video: string, o: IntakeOptions): Promise<IntakeTake> {
  const log = o.log ?? (() => {});
  if (!existsSync(video)) throw new Error(`No such file: ${video}`);
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { throw new Error('This tool cuts the video with ffmpeg, and ffmpeg is not on this machine. Install it, then run again.'); }
  const { fps } = probe(video);
  if (!(fps > 0)) throw new Error('Could not read the frame rate of this file.');
  const dir = mkdtempSync(join(os.tmpdir(), 'fel-footage-'));
  try {
    const cut = [...(o.from != null ? ['-ss', String(o.from)] : []), ...(o.to != null ? ['-t', String(o.to - (o.from ?? 0))] : [])];
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...cut, '-i', video, ...(o.crop ? ['-vf', `crop=${o.crop}`] : []), '-fps_mode', 'passthrough', '-q:v', '2', join(dir, '%06d.jpg')], { stdio: 'inherit' });
    const n = readdirSync(dir).filter((f) => f.endsWith('.jpg')).length;
    if (n < 4) throw new Error('The video has too few pictures to read.');
    log(`${n} pictures at ${fps.toFixed(1)} a second`);
    const TYPES: Record<string, string> = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm', '.jpg': 'image/jpeg' };
    const server = createServer((req, res) => {
      const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
      const f = p.startsWith('/mp/') ? join(ROOT, 'node_modules/@mediapipe/tasks-vision', p.slice(4)) : p.startsWith('/pose/') ? join(ROOT, 'public', p) : p.startsWith('/frames/') ? join(dir, p.slice(8)) : join(ROOT, 'scripts/footage', p);
      if (f.includes('..') || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f));
    });
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const page = await (await browser.newContext()).newPage();
      const outside: string[] = [];
      page.on('request', (q) => { if (!q.url().startsWith(url)) outside.push(q.url()); });
      await page.goto(`${url}/track.html`);
      await page.waitForFunction('window.__ready');
      await page.evaluate(([m, b]) => (window as unknown as { __init(m: string, b: number): Promise<boolean> }).__init(m as string, b as number), [o.model ?? 'full', BODIES]);
      const frames: IntakeFrame[] = [];
      let W = 0, H = 0;
      for (let a = 1; a <= n; a += 60) {
        const z = Math.min(n, a + 59);
        const part = await page.evaluate(([x, y, step]) => (window as unknown as { __run(a: number, b: number, s: number): Promise<{ W: number; H: number; bodies: IntakeFrame['bodies']; shift: [number, number]; diff: number }[]> }).__run(x, y, step), [a, z, 1000 / fps]);
        for (const f of part) { W = f.W; H = f.H; frames.push({ t: (frames.length * 1000) / fps, bodies: f.bodies, shift: f.shift, ...(f.diff < REPEAT_DIFF ? { repeat: true } : {}) }); }
        log(`tracked ${z} of ${n}`);
      }
      if (outside.length) throw new Error(`The tracker asked for something outside this machine (${outside[0]}). Nothing was kept.`);
      return { move: o.move, width: W, height: H, fps, frames };
    } finally { await browser.close(); server.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
