// GROUP-SESSIONS (2026-12-29): pictures of what the 2026-12-29 phase added, at 390x844, 844x390 and 1440x900:
// the athlete's screen counting from the made-up camera, the station's demo on the library's stage, the video
// question and "Camera on", the coach's start screen with the ask ticked, and the board with picture tiles (test
// cards drawn by ./entry-live.tsx). Then contact sheets, each under 4000 px on both sides.
//   npx tsx scripts/probes/group-sessions/shots-live.mts <outDir> [--port=3689] [--only=<name part>]
// A reading (overflow, small tap targets, low contrast) points at a picture; it is never a finding by itself.
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRig } from '../../a11y/rig.mts';
import { AUDIT, SIZES, type SizeId } from '../visual-pass/lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? '/tmp/group-sessions-live');
const PORT = Number(process.argv.find((a) => a.startsWith('--port='))?.slice(7) ?? 3689);
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? '';
const SITE = path.join(OUT, 'site');
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'sheets'), { recursive: true });

// 95 s: block 1, the second visit, 25 s into the work. 55 s: the first move, 5 s in. 0: before Start.
type Scene = { name: string; scene: string; wait?: 'demo' | 'video'; sizes?: SizeId[] };
const SCENES: Scene[] = [
  { name: 'athlete-camera-work', scene: 'view=athlete&who=a2&cam=a2&at=95&freeze=1' },
  { name: 'athlete-demo-move', scene: 'view=athlete&who=a2&demo=1&at=55&freeze=1', wait: 'demo' },
  { name: 'athlete-demo-waiting', scene: 'view=athlete&who=a1&demo=1&freeze=1', wait: 'demo' },
  { name: 'athlete-video-asked', scene: 'view=athlete&who=a5&video=1&at=95&freeze=1' },
  { name: 'athlete-video-on', scene: 'view=athlete&who=a1&video=1&at=95&freeze=1' },
  { name: 'athlete-under18-no-video', scene: 'view=athlete&who=a8&video=1&at=95&freeze=1' },
  { name: 'coach-start-ask-ticked', scene: 'view=coach&video=1&cards=1&freeze=1' },
  { name: 'coach-board-work', scene: 'view=coach&at=95&freeze=1' },
  { name: 'coach-board-video', scene: 'view=coach&video=1&cards=1&at=95&freeze=1', wait: 'video' },
  { name: 'coach-board-video-open-tile', scene: 'view=coach&video=1&cards=1&at=95&freeze=1&focus=a1', wait: 'video' },
];
const ALL: SizeId[] = ['phone', 'side', 'desk'];

if (!fs.existsSync(path.join(SITE, 'pages.js')) || process.env.REBUILD === '1') {
  await buildRig(SITE, { entry: path.join(HERE, 'entry-live.tsx'), fontBase: '/__fonts', external: ['@mediapipe/tasks-vision'], nodeEnv: 'production' });
  fs.mkdirSync(path.join(SITE, '__fonts'), { recursive: true });
  for (const f of fs.readdirSync(path.join(APP, 'app/fonts'))) fs.copyFileSync(path.join(APP, 'app/fonts', f), path.join(SITE, '__fonts', f));
}
// (this server also answers from public/, which is where the library's stage finds its models)
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const reads: Record<string, unknown> = {};
const made: { name: string; size: SizeId; file: string }[] = [];
for (const s of SCENES) {
  if (ONLY && !s.name.includes(ONLY)) continue;
  for (const size of s.sizes ?? ALL) {
    const name = `${s.name}-${size}`;
    const ctx = await browser.newContext(SIZES[size]);
    const page = await ctx.newPage();
    const errors: string[] = [];
    const missing: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
    page.on('response', (r) => { if (r.status() >= 400) missing.push(`${r.status()} ${new URL(r.url()).pathname}`); });
    await page.goto(`${base}#${s.scene}`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 120000 });
    let waited: string | null = null;
    if (s.wait === 'demo') {
      // the library's stage says where it is on its own canvas
      waited = await page.waitForFunction(() => {
        const st = document.querySelector('[data-gs-demo]')?.getAttribute('data-gs-demo');
        return st && st !== 'loading' ? st : false;
      }, null, { timeout: 90000 }).then((v) => String(v.jsonValue ? 'settled' : 'settled')).catch(() => 'timeout');
      waited = `${waited}:${await page.evaluate(() => document.querySelector('[data-gs-demo]')?.getAttribute('data-gs-demo') ?? 'absent')}`;
      await page.waitForTimeout(1500);
    } else if (s.wait === 'video') {
      waited = await page.waitForFunction(() => [...document.querySelectorAll('video')].some((v) => v.videoWidth > 0), null, { timeout: 20000 }).then(() => 'playing').catch(() => 'no-frame');
      await page.waitForTimeout(600);
    } else await page.waitForTimeout(700);
    const file = path.join(OUT, 'shots', `${name}.png`);
    await page.screenshot({ path: file, timeout: 60000 });
    const a = (await page.evaluate(AUDIT)) as Record<string, unknown>;
    const facts = await page.evaluate(() => ({
      videos: [...document.querySelectorAll('video')].map((v) => ({ w: v.videoWidth, h: v.videoHeight, boxW: Math.round(v.getBoundingClientRect().width), boxH: Math.round(v.getBoundingClientRect().height) })),
      demo: document.querySelector('[data-gs-demo]')?.getAttribute('data-gs-demo') ?? null,
      clip: document.querySelector('[data-gs-demo]')?.getAttribute('data-gs-demo-clip') ?? null,
      askStart: document.querySelector('[data-gs-ask-start]')?.getAttribute('aria-checked') ?? null,
      err: document.body.dataset.a11yError ?? null,
    }));
    reads[name] = { errors, missing: missing.slice(0, 8), waited, ...facts, overflowX: a.overflowX, docH: a.docH, vh: a.vh, tinyTap: a.tinyTap, small: a.small, lowContrast: a.lowContrast };
    console.log(name, 'overflowX', a.overflowX, 'docH', a.docH, 'tinyTap', a.tinyTapCount, 'small', a.smallCount, 'lowContrast', a.lowContrastCount, waited ?? '', facts.videos.length ? `videos ${facts.videos.length}` : '', errors.length ? `ERRORS ${errors[0]}` : '', missing.length ? `MISSING ${missing[0]}` : '');
    made.push({ name, size, file });
    await ctx.close();
  }
}
fs.writeFileSync(path.join(OUT, 'read.json'), JSON.stringify(reads, null, 1));

// Contact sheets: one per screen size, every picture at a fixed CSS width with its name under it.
const CELL: Record<SizeId, { w: number; h: number; cols: number }> = { phone: { w: 390, h: 844, cols: 5 }, side: { w: 844, h: 390, cols: 2 }, desk: { w: 1200, h: 750, cols: 2 } };
for (const size of ALL) {
  const shots = made.filter((m) => m.size === size);
  if (!shots.length) continue;
  const c = CELL[size];
  const perSheet = size === 'phone' ? 10 : size === 'side' ? 10 : 6;
  for (let i = 0, n = 1; i < shots.length; i += perSheet, n++) {
    const part = shots.slice(i, i + perSheet);
    const html = `<!doctype html><body style="margin:0;background:#111;color:#ddd;font:14px sans-serif"><div style="display:grid;grid-template-columns:repeat(${c.cols},${c.w}px);gap:12px;padding:12px;width:max-content">${part.map((p) => `<figure style="margin:0"><img src="file://${p.file}" style="display:block;width:${c.w}px;height:${c.h}px"><figcaption style="padding:4px 0 6px">${p.name}</figcaption></figure>`).join('')}</div></body>`;
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const tmp = path.join(OUT, `sheet-${size}-${n}.html`);
    fs.writeFileSync(tmp, html);
    await page.goto(`file://${tmp}`, { waitUntil: 'load' });
    const box = await page.evaluate(() => { const d = document.body.firstElementChild!.getBoundingClientRect(); return { w: Math.ceil(d.width), h: Math.ceil(d.height) }; });
    if (box.w >= 4000 || box.h >= 4000) console.log(`SHEET TOO BIG ${size}-${n} ${box.w}x${box.h}`);
    await page.setViewportSize({ width: box.w, height: box.h });
    const file = path.join(OUT, 'sheets', `group-live-${size}-${n}.png`);
    await page.screenshot({ path: file });
    console.log('sheet', file, `${box.w}x${box.h}`);
    await ctx.close();
  }
}
await browser.close();
server.kill();
process.exit(0);
