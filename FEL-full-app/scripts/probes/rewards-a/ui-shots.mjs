// lane/rewards-a (L4 rw4, L8): phone pictures of the real end screen before and after, from ui-build.mjs's static site.
// Read-only: writes PNGs and a JSON of what each picture showed.
//   PORT=3951 /home/user/wt/gate-run.sh 900 node scripts/probes/rewards-a/ui-shots.mjs <site> <outDir>
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
const [site, out] = process.argv.slice(2);
if (!site || !out) { console.error('usage: ui-shots.mjs <site> <outDir>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3951';
const SHOTS = [
  { name: 'end-card-before', q: `feel=${encodeURIComponent(JSON.stringify({ 'rewards.endCardProfileShards': 1 }))}` },
  { name: 'end-card-after', q: '' },
  { name: 'end-card-share-fel', q: 'side=1' },
];
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));
const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium/chrome-linux64/chrome'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const rows = [];
for (const s of SHOTS) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/ui.html?${s.q}`, { waitUntil: 'load' });
  await page.waitForSelector('[data-end-slot]', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const seen = await page.evaluate(() => ({
    shardsProp: window.__shards,
    shardsTile: [...document.querySelectorAll('*')].some((e) => e.children.length === 0 && /^Shards$/i.test((e.textContent || '').trim())),
    shareFel: !!document.querySelector('[data-testid="share-fel-button"]'),
    friendsLine: document.querySelector('[data-testid="friends-brought"]')?.textContent ?? null,
    fetches: window.__fetches ?? [],
  }));
  const file = path.join(out, `${s.name}.png`);
  // the side cards sit in the card's own scroll area: bring Share FEL into view so the picture shows it
  const card = s.q.includes('side=1') ? await page.$('[data-testid="share-fel-end"]') : null;
  if (card) { await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); }
  await page.screenshot({ path: file, fullPage: true });
  rows.push({ shot: s.name, query: s.q, file, ...seen, errors });
  console.log(s.name, JSON.stringify(seen), errors.length ? errors : '');
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(out, 'end-card-shots.json'), JSON.stringify(rows, null, 2));
stop();
process.exit(0);
