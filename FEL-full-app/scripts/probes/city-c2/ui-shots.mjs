// lane/city-c2 (2026-12-15): phone pictures of C2's doors, arches, ways back and the chip, on the real pages (ui-build.mjs's
// ui.html: the city page with its Babylon stage, no Next). The player walks into a ring by the city's probe seam (window.__CITY__,
// loopback only) and the shot waits for the card the walk-up rule raises. Read-only: writes JPGs and a JSONL.
//   PORT=3965 /home/user/wt/gate-run.sh 900 node scripts/probes/city-c2/ui-shots.mjs <site> <outDir> <views> [phone|landscape]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
const [site, out, viewArg = '', profArg = 'phone'] = process.argv.slice(2);
if (!site || !out || !viewArg) { console.error('usage: ui-shots.mjs <site> <outDir> <views> [profiles]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3965';
const FEEL = process.env.FEEL ?? '';

// walk: the point to walk to (a ring); card: the selector the shot waits for
const VIEWS = {
  'door-courts': { view: 'city', q: 'spot=com.courts', walk: 'com.courts', card: '[data-testid="city-door-open"]' },
  'party-courts': { view: 'city', q: 'spot=com.courts&party=1', walk: 'com.courts', card: '[data-testid="city-party"]' },
  'door-blossom': { view: 'city', q: 'spot=com.blossom', walk: 'com.blossom', card: '[data-testid="city-door-open"]' },
  'door-gym': { view: 'city', q: 'spot=fh.lanterngym', walk: 'fh.lanterngym', card: '[data-testid="city-door-open"]' },   // alive: world.lifeOn 0 (shipped)
  'door-physics': { view: 'city', q: 'spot=fh.lanterngym', walk: 'fh.physics', card: '[data-testid="city-walkup"]' },
  'door-garden': { view: 'city', q: 'spot=sts.gardengate', walk: 'sts.gardengate', card: '[data-testid="city-door-open"]' },
  'arch-crossroads': { view: 'city', q: 'at=crossroads', walk: 'dark.xr.station', card: '[data-testid="city-arch"]' },
  'arch-gate': { view: 'city', q: 'at=crossroads', walk: 'xr.gate.lantern', card: '[data-testid="city-arch"]' },
  'arch-soundcheck': { view: 'city', q: 'at=soundcheck', walk: 'dark.sr.records', card: '[data-testid="city-arch"]' },
  'arch-menu': { view: 'city', q: 'at=crossroads', walk: 'dark.xr.station', card: '[data-testid="city-arch"]', click: '[data-testid="city-arch-menu"]' },
  'map-doors': { view: 'city', q: 'spot=com.courts', key: 'm', card: '[data-testid^="city-map-door-"]' },
  'chip-on': { view: 'chips', feel: { 'city.playChip': 1 }, card: '[data-testid="play-city-entry"]' },
  'chip-off': { view: 'chips', card: '[data-testid="play-party-entry"]' },
  'exit-sanctuary': { view: 'sanctuary', q: 'from=city&spot=sts.gardengate', card: '[data-testid="sanctuary-back-city"]' },
  'exit-end': { view: 'end', path: '/play/onevone', q: 'from=city&spot=com.courts', card: '[data-testid="end-back-to-city"]', click: '[data-testid="end-back-to-city"]' },
};
const PROFILES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  landscape: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));
const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium/chrome-linux64/chrome'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const SEED = `{ let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }`;
const rows = [];
for (const name of viewArg.split(',')) for (const prof of profArg.split(',')) {
  const V = VIEWS[name];
  if (!V) { console.log(`no view ${name}`); continue; }
  const T0 = Date.now(); const say = (m) => console.log(`[${name} ${prof} ${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
  const ctx = await browser.newContext(PROFILES[prof]);
  await ctx.addInitScript({ content: SEED });
  const feel = { ...(FEEL ? JSON.parse(FEEL) : {}), ...(V.feel ?? {}) };
  const qs = [`view=${V.view}`, 'agent=1', 'tier=mobile', V.q, Object.keys(feel).length ? `feel=${encodeURIComponent(JSON.stringify(feel))}` : ''].filter(Boolean).join('&');
  // a page that reads its own route (the end screen's way back) is shown at that route, on the same page
  if (V.path) await ctx.addInitScript({ content: `try { history.replaceState(null, '', ${JSON.stringify(V.path)} + location.search); } catch {}` });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  const rec = { name, prof, errs };
  try {
    await page.goto(`http://127.0.0.1:${PORT}/ui.html?${qs}`, { waitUntil: 'load', timeout: 60000 });
    if (V.view === 'city') {
      await page.waitForFunction(() => !!window.__CITY__, null, { timeout: 180000 });
      say('city up');
      await page.waitForTimeout(1500);
      if (V.walk) {
        const ring = await page.evaluate((id) => window.__CITY__.spots().find((s) => s.id === id) ?? null, V.walk);
        if (!ring) throw new Error(`no ring ${V.walk}`);
        rec.ring = ring;
        await page.evaluate(([x, z]) => window.__CITY__.walkToPoint(x, z), [ring.x, ring.z]);
      }
      if (V.key) await page.keyboard.press(V.key);
    }
    // the end card's way back is under "More" since ui.endActionsMore (2026-12-29): open it first when it is there
    if (V.view === 'end') { await page.waitForSelector('[data-end-screen]', { timeout: 120000 }); const more = page.locator('[data-end-focus="more"]'); if (await more.count()) { await page.waitForTimeout(1200); await more.click(); } }
    await page.waitForSelector(V.card, { state: 'visible', timeout: 120000 });
    if (V.click) { await page.click(V.click); await page.waitForTimeout(800); }
    await page.waitForTimeout(700);
    rec.state = await page.evaluate(() => window.__CITY__?.state?.() ?? null);
    rec.links = await page.evaluate(() => [...document.querySelectorAll('a[data-testid], button[data-testid]')].map((a) => ({ id: a.getAttribute('data-testid'), href: a.getAttribute('href'), text: a.textContent.trim().slice(0, 60) })).slice(0, 30));
    rec.nav = await page.evaluate(() => window.__nav ?? null);
    const file = path.join(out, `${name}-${prof}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
    rec.file = file; say('shot');
  } catch (e) {
    rec.fail = String(e.message ?? e).slice(0, 300); say(`FAIL ${rec.fail}`);
    try { await page.screenshot({ path: path.join(out, `${name}-${prof}-fail.jpg`), type: 'jpeg', quality: 60 }); } catch { /* */ }
  }
  rows.push(rec);
  fs.appendFileSync(path.join(out, 'ui-shots.jsonl'), JSON.stringify(rec) + '\n');   // a row as it lands (a hold can end mid-list)
  await ctx.close();
}
await browser.close(); stop();
