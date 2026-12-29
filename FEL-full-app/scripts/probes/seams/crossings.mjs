// lane/travel, world seams: how long each crossing takes today, and what a place weighs. Leaves and enters as the pages do.
//   ENTRY=../seams/entry.ts node scripts/probes/hoops-gap/build.mjs <site> seams
//   PORT=3997 node scripts/probes/seams/crossings.mjs <site> <out.json> <phone|desk> <place,place,...>
//   +place in the list builds it BEHIND the one playing and counts the playing one's long frames.
// The software renderer makes shader and texture work slower than any graphics chip; phone also slows the processor 4 times. Files come from this
// computer, so no download time is in it. Compare places with one another, not with a real phone. Read-only.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, out, kind = 'desk', list] = process.argv.slice(2), phone = kind === 'phone', PORT = process.env.PORT ?? '3997';
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 600));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage(); let bytes = 0;
page.on('response', (r) => { bytes += Number(r.headers()['content-length'] ?? 0); });
await page.goto(`http://127.0.0.1:${PORT}/seams.html?agent=1${phone ? '&touch=1' : ''}`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__go, null, { timeout: 120000 });
if (phone) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
const rows = [];
for (const m of list.split(',')) {
  bytes = 0;
  const r = await Promise.race([page.evaluate((q) => (q[0] === '+' ? window.__behind(q.slice(1)) : window.__cross(q)), m), new Promise((ok) => setTimeout(() => ok({ mode: m, err: 'over 150 s' }), 150000))]);
  rows.push({ ...r, fileMB: Math.round(bytes / 104857.6) / 10 }); console.log(kind, JSON.stringify(rows.at(-1)));
  fs.writeFileSync(out, JSON.stringify(rows, null, 1));
}
await b.close(); process.exit(0);
