// GROUP-SESSIONS (2026-12-26): pictures of the coach's board and the athlete's screen, mid-session and at the recap,
// with a reading of each (overflow, tap targets under 44 px, low contrast). A reading points at a picture; it is never
// a finding by itself.
//   npx tsx scripts/probes/group-sessions/shots.mts <outDir> [--port=3688]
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
const OUT = path.resolve(process.argv[2] ?? '/tmp/group-sessions');
const PORT = Number(process.argv.find((a) => a.startsWith('--port='))?.slice(7) ?? 3688);
const SITE = path.join(OUT, 'site');
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });

// 95 s: block 1, the second visit, 25 s into the work. 1705 s: block 2, 5 s into the work of its fourth visit.
const SHOTS: { name: string; size: SizeId; scene: string }[] = [
  { name: 'coach-side-work', size: 'side', scene: 'view=coach&at=95&freeze=1' },
  { name: 'coach-desk-work', size: 'desk', scene: 'view=coach&at=95&freeze=1&drop=a3' },
  { name: 'coach-desk-block2', size: 'desk', scene: 'view=coach&at=1725&freeze=1' },
  { name: 'coach-desk-focus', size: 'desk', scene: 'view=coach&at=1725&freeze=1&focus=a2' },
  { name: 'coach-side-focus', size: 'side', scene: 'view=coach&at=95&freeze=1&focus=a2' },
  { name: 'coach-side-recap', size: 'side', scene: 'view=coach&end=1&freeze=1' },
  { name: 'coach-desk-recap', size: 'desk', scene: 'view=coach&end=1&freeze=1' },
  { name: 'athlete-phone-work', size: 'phone', scene: 'view=athlete&who=a2&at=95&freeze=1' },
  { name: 'athlete-side-work', size: 'side', scene: 'view=athlete&who=a2&at=95&freeze=1' },
  { name: 'athlete-phone-move', size: 'phone', scene: 'view=athlete&who=a2&at=115&freeze=1' },
  { name: 'athlete-phone-jump', size: 'phone', scene: 'view=athlete&who=a1&at=1575&freeze=1' },
  { name: 'athlete-phone-notscored', size: 'phone', scene: 'view=athlete&who=a5&at=40&freeze=1' },
  { name: 'athlete-phone-recap', size: 'phone', scene: 'view=athlete&who=a2&end=1&freeze=1' },
  { name: 'athlete-side-recap', size: 'side', scene: 'view=athlete&who=a2&end=1&freeze=1' },
];

if (!fs.existsSync(path.join(SITE, 'pages.js')) || process.env.REBUILD === '1') {
  await buildRig(SITE, { entry: path.join(HERE, 'entry.tsx'), fontBase: '/__fonts', external: ['@mediapipe/tasks-vision'], nodeEnv: 'production' });
  fs.mkdirSync(path.join(SITE, '__fonts'), { recursive: true });
  for (const f of fs.readdirSync(path.join(APP, 'app/fonts'))) fs.copyFileSync(path.join(APP, 'app/fonts', f), path.join(SITE, '__fonts', f));
}
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox'] });
const reads: Record<string, unknown> = {};
for (const s of SHOTS) {
  const ctx = await browser.newContext(SIZES[s.size]);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${base}#${s.scene}`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 120000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, 'shots', `${s.name}.png`), timeout: 60000 });
  const a = (await page.evaluate(AUDIT)) as Record<string, unknown>;
  reads[s.name] = { errors, overflowX: a.overflowX, docH: a.docH, vh: a.vh, tinyTap: a.tinyTap, small: a.small, lowContrast: a.lowContrast, err: await page.evaluate(() => document.body.dataset.a11yError ?? null) };
  console.log(s.name, 'overflowX', a.overflowX, 'tinyTap', a.tinyTapCount, 'small', a.smallCount, 'lowContrast', a.lowContrastCount, errors.length ? `ERRORS ${errors[0]}` : '');
  await ctx.close();
}
fs.writeFileSync(path.join(OUT, 'read.json'), JSON.stringify(reads, null, 1));
await browser.close();
server.kill();
process.exit(0);
