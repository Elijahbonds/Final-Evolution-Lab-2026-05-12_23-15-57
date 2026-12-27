// lane/city-c3 (2026-12-15; city-c2's kit with C3's views): phone pictures of C3's service doors' cards, the map, and the "Back to
// the city" chip. lane/city-c2's header follows.
// lane/city-c2 (2026-12-15): phone pictures of C2's doors, arches, ways back and the chip, on the real pages (ui-build.mjs's
// ui.html: the city page with its Babylon stage, no Next). The player walks into a ring by the city's probe seam (window.__CITY__,
// loopback only) and the shot waits for the card the walk-up rule raises. Read-only: writes JPGs and a JSONL.
//   PORT=3973 /home/user/wt/gate-run.sh 900 node scripts/probes/city-c3/ui-shots.mjs <site> <outDir> <views> [phone|landscape]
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
const PORT = process.env.PORT ?? '3973';
const FEEL = process.env.FEEL ?? '';

// walk: the point to walk to (a ring); card: the selector the shot waits for
const VIEWS = {
  'svc-bazaar': { view: 'city', q: 'spot=mk.bazaar', walk: 'mk.bazaar', card: '[data-testid="city-service-open"]' },
  'svc-store': { view: 'city', q: 'spot=mk.store', walk: 'mk.store', card: '[data-testid="city-service-open"]' },
  'svc-fuel': { view: 'city', q: 'spot=mk.fuel', walk: 'mk.fuel', card: '[data-testid="city-service-open"]' },
  'svc-gym': { view: 'city', q: 'spot=dl.gym', walk: 'dl.gym', card: '[data-testid="city-service-open"]' },
  'svc-recovery': { view: 'city', q: 'spot=dl.recovery', walk: 'dl.recovery', card: '[data-testid="city-service-open"]' },
  'svc-office': { view: 'cityflags', q: 'spot=dl.coachoffice', walk: 'dl.coachoffice', card: '[data-testid="city-service-open"]' },
  'svc-callboard': { view: 'city', q: 'spot=xr.board', walk: 'xr.board', card: '[data-testid="city-service-open"]' },
  'svc-inkstand': { view: 'city', q: 'spot=xr.inkstand', walk: 'xr.inkstand', card: '[data-testid="city-service-open"]' },
  // owner 2026-12-26 ("Show 'Opens soon'"): doors to closed rooms. The Print Shop's pages are all closed (a card with no button);
  // the Hall of Banners has one closed page and one open one; soon-press-enter presses Enter and must go nowhere (rec.nav null).
  'soon-press': { view: 'city', q: 'spot=mk.press', walk: 'mk.press', card: '[data-testid="city-door-soon"]' },
  'soon-press-enter': { view: 'city', q: 'spot=mk.press', walk: 'mk.press', card: '[data-testid="city-door-soon"]', press: 'Enter' },
  'soon-inkstand': { view: 'city', q: 'spot=xr.inkstand', walk: 'xr.inkstand', card: '[data-testid="city-door-soon"]' },
  'soon-bazaar': { view: 'city', q: 'spot=mk.bazaar', walk: 'mk.bazaar', card: '[data-testid="city-door-soon"]' },
  'svc-open': { view: 'city', q: 'spot=mk.bazaar', walk: 'mk.bazaar', card: '[data-testid="city-service-open"]', click: '[data-testid="city-service-open"]' },
  'svc-off': { view: 'city', q: 'spot=mk.bazaar', feel: { 'city.services': 0 }, walk: 'dark.mk.bazaar', card: '[data-testid="city-arch"]' },
  'map-services': { view: 'city', q: 'at=market', key: 'm', card: '[data-testid^="city-map-service-"]' },
  'chip-query': { view: 'chip', path: '/market', q: 'from=city&spot=mk.bazaar', card: '[data-testid="city-back-chip"]' },
  'chip-mark': { view: 'chip', path: '/wallet/history', mark: 'mk.ledger', card: '[data-testid="city-back-chip"]' },
  'chip-none': { view: 'chip', path: '/market', card: 'p' },
  'chip-off': { view: 'chip', path: '/market', q: 'from=city&spot=mk.bazaar', feel: { 'city.services': 0 }, card: 'p' },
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
    if (V.view === 'city' || V.view === 'cityflags') {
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
    if (V.press) { await page.keyboard.press(V.press); await page.waitForTimeout(800); }
    await page.waitForTimeout(700);
    rec.state = await page.evaluate(() => window.__CITY__?.state?.() ?? null);
    rec.soon = await page.evaluate(() => [...document.querySelectorAll('[data-testid="city-door-soon"]')].map((p) => p.textContent.trim()));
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
