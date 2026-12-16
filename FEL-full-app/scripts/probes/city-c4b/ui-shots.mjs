// lane/city-c4b (2026-12-16; city-c3's kit with C4B's views; port 3903). lane/city-c3 (2026-12-15; city-c2's kit with C3's views): phone pictures of C3's service doors' cards, the map, and the "Back to
// the city" chip. lane/city-c2's header follows.
// lane/city-c2 (2026-12-15): phone pictures of C2's doors, arches, ways back and the chip, on the real pages (ui-build.mjs's
// ui.html: the city page with its Babylon stage, no Next). The player walks into a ring by the city's probe seam (window.__CITY__,
// loopback only) and the shot waits for the card the walk-up rule raises. Read-only: writes JPGs and a JSONL.
//   PORT=3903 /home/user/wt/gate-run.sh 900 node scripts/probes/city-c4b/ui-shots.mjs <site> <outDir> <views> [phone|landscape]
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
const PORT = process.env.PORT ?? '3903';
const FEEL = process.env.FEEL ?? '';

// walk: the point to walk to (a ring); card: the selector the shot waits for
const VIEWS = {
  // lane/city-c4b: the cards, the Nexus and the house screens (FEEL='{"city.cards":1,"city.nexus":1,"city.promos":1}')
  'hall': { view: 'city', q: 'spot=ev.hall', walk: 'ev.hall', card: '[data-testid="city-service-open"]' },
  'walls': { view: 'city', q: 'spot=ev.walls', walk: 'ev.walls', card: '[data-testid="city-service-open"]' },
  'print': { view: 'city', q: 'spot=ev.print', walk: 'ev.print', card: '[data-testid="city-service-open"]' },
  'kiosks': { view: 'city', q: 'spot=ev.kiosks', walk: 'ev.kiosks', card: '[data-testid="city-service-open"]' },
  'teachers': { view: 'city', q: 'spot=ev.teachers', walk: 'ev.teachers', card: '[data-testid="city-service-open"]' },
  'madeby': { view: 'city', q: 'spot=ev.madeby', walk: 'ev.madeby', card: '[data-testid="city-service-soon"]' },
  'campus': { view: 'city', q: 'spot=nx.campus', walk: 'nx.campus', card: '[data-testid="city-service-open"]' },
  'classroom': { view: 'city', q: 'spot=nx.classroom', walk: 'nx.classroom', card: '[data-testid="city-service-open"]' },
  'helpdesk': { view: 'city', q: 'spot=nx.helpdesk', walk: 'nx.helpdesk', card: '[data-testid="city-service-open"]' },
  'buildfloor': { view: 'city', q: 'spot=nx.buildfloor', walk: 'nx.buildfloor', card: '[data-testid="city-service-soon"]' },
  'buildfloor-studio': { view: 'citystudio', q: 'spot=nx.buildfloor', walk: 'nx.buildfloor', card: '[data-testid="city-service-open"]' },
  'arcade': { view: 'city', q: 'spot=nx.arcade', walk: 'nx.arcade', card: '[data-testid="city-service-soon"]' },
  'house': { view: 'citystudio', q: 'spot=bc.house', walk: 'bc.house', card: '[data-testid="city-service-open"]' },
  'showboard': { view: 'city', q: 'spot=bc.showboard', walk: 'bc.showboard', card: '[data-testid="city-promo"]' },
  'tallscreen': { view: 'city', q: 'spot=xr.tallscreen', walk: 'xr.tallscreen', card: '[data-testid="city-promo"]' },
  'billboard': { view: 'city', q: 'spot=xr.billboards.square', walk: 'xr.billboards.square', card: '[data-testid="city-promo"]' },
  'stoppanel': { view: 'city', q: 'spot=xr.stoppanels.market', walk: 'xr.stoppanels.market', card: '[data-testid="city-promo"]' },
  'promo-open': { view: 'city', q: 'spot=xr.stoppanels.market', walk: 'xr.stoppanels.market', card: '[data-testid="city-promo"]', click: '[data-testid="city-service-open"]' },
  'off': { view: 'city', q: 'spot=ev.hall', feel: { 'city.cards': 0, 'city.nexus': 0, 'city.promos': 0 }, walk: 'dark.ev.hall', card: '[data-testid="city-arch"]' },
  'map': { view: 'city', q: 'at=crossroads', key: 'm', card: '[data-testid="city-map-service-ev.hall"]' },
  'chip-print': { view: 'chip', path: '/profile/edit', q: 'from=city&spot=ev.print', card: '[data-testid="city-back-chip"]' },
  'chip-promo': { view: 'chip', path: '/learn', q: 'from=city&spot=xr.billboards.square', card: '[data-testid="city-back-chip"]' },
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
  // lane/city-c3: a return mark left by a service door (a sign-in in between dropped the query)
  if (V.mark) await ctx.addInitScript({ content: `try { sessionStorage.setItem('fel.city.return', JSON.stringify({ spot: ${JSON.stringify(V.mark)}, route: ${JSON.stringify(V.path)}, at: Date.now() - 60000 })); } catch {}` });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  const rec = { name, prof, errs };
  try {
    await page.goto(`http://127.0.0.1:${PORT}/ui.html?${qs}`, { waitUntil: 'load', timeout: 60000 });
    if (V.view === 'city' || V.view === 'cityflags' || V.view === 'citystudio') {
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
    await page.waitForSelector(V.card, { state: 'visible', timeout: 120000 });
    if (V.click) { await page.click(V.click); await page.waitForTimeout(800); }
    await page.waitForTimeout(700);
    rec.state = await page.evaluate(() => window.__CITY__?.state?.() ?? null);
    rec.links = await page.evaluate(() => [...document.querySelectorAll('a[data-testid], button[data-testid]')].map((a) => ({ id: a.getAttribute('data-testid'), href: a.getAttribute('href'), text: a.textContent.trim().slice(0, 60) })).slice(0, 30));
    rec.nav = await page.evaluate(() => window.__nav ?? null);
    rec.chip = await page.evaluate(() => { const a = document.querySelector('[data-testid="city-back-chip"]'); return a ? { href: a.getAttribute('href'), text: a.textContent.trim() } : null; });
    rec.mark = await page.evaluate(() => { try { return sessionStorage.getItem('fel.city.return'); } catch { return null; } });
    const file = path.join(out, `${name}-${prof}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
    rec.file = file; say('shot');
  } catch (e) {
    rec.fail = String(e.message ?? e).slice(0, 300); say(`FAIL ${rec.fail}`);
    try { rec.state = await page.evaluate(() => window.__CITY__?.state?.() ?? null); } catch { /* */ }
    try { await page.screenshot({ path: path.join(out, `${name}-${prof}-fail.jpg`), type: 'jpeg', quality: 60 }); } catch { /* */ }
  }
  rows.push(rec);
  fs.appendFileSync(path.join(out, 'ui-shots.jsonl'), JSON.stringify(rec) + '\n');   // a row as it lands (a hold can end mid-list)
  await ctx.close();
}
await browser.close(); stop();
