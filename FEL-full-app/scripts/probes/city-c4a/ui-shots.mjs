// lane/city-c4a (2026-12-16; city-c3's ui-shots.mjs with the arts' views and a walk through a room): phone pictures of the arts'
// doors and cards, "Go inside", the room's desk and way out, and the map, on the real city page (city-c3's ui-build.mjs and
// ui-entry.tsx: the city page with its Babylon stage, no Next). The player walks into a ring by the city's probe seam
// (window.__CITY__, loopback only) and the shot waits for the card the walk-up rule raises. Read-only: writes JPGs and a JSONL.
//   node scripts/probes/city-c3/ui-build.mjs <site>                         (under cpu-run.sh)
//   PORT=3935 /home/user/wt/gate-run.sh 900 node scripts/probes/city-c4a/ui-shots.mjs <site> <outDir> <views> [phone|landscape]
//   FEEL='{"city.arts":1,"city.artsRooms":1}' for the arts while the knobs ship 0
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
const PORT = process.env.PORT ?? '3935';
const FEEL = process.env.FEEL ?? '';

// walk: the point to walk to (a ring); card: the selector the shot waits for
const OPEN = '[data-testid="city-arts-open"]', ENTER = '[data-testid="city-arts-enter"]', EXIT = '[data-testid="city-room-exit"]';
const VIEWS = {
  'arts-studio': { view: 'city', q: 'spot=sr.studio', walk: 'sr.studio', card: OPEN },
  'arts-cypher': { view: 'city', q: 'spot=sr.cypher', walk: 'sr.cypher', card: OPEN },
  'arts-chair': { view: 'city', q: 'spot=sr.chair', walk: 'sr.chair', card: OPEN },
  'arts-rooftop': { view: 'city', q: 'spot=sr.rooftop', walk: 'sr.rooftop', card: OPEN },
  'arts-stage': { view: 'city', q: 'spot=ven.stage', walk: 'ven.stage', card: OPEN },
  'arts-screen': { view: 'city', q: 'spot=ven.screen', walk: 'ven.screen', card: OPEN },
  'arts-arcade': { view: 'city', q: 'spot=ven.arcade', walk: 'ven.arcade', card: OPEN },
  'arts-lawn': { view: 'city', q: 'spot=com.lawn', walk: 'com.lawn', card: OPEN },
  'arts-bandshell': { view: 'city', q: 'spot=com.bandshell', walk: 'com.bandshell', card: OPEN },
  'arts-clubhouse': { view: 'city', q: 'spot=com.clubhouse', walk: 'com.clubhouse', card: OPEN },
  'arts-drained': { view: 'city', q: 'spot=sr.theatre', feel: { 'world.lifeOn': 1 }, walk: 'sr.theatre', card: OPEN },
  'arts-open': { view: 'city', q: 'spot=sr.studio', walk: 'sr.studio', card: OPEN, click: OPEN },
  'arts-off': { view: 'city', q: 'spot=sr.studio', feel: { 'city.arts': 0 }, walk: 'dark.sr.studio', card: '[data-testid="city-arch"]' },
  // the room: the door's card, "Go inside" (the fade), the desk's card, then the way out and back on the street
  'room-studio': { view: 'city', q: 'spot=sr.studio', walk: 'sr.studio', card: ENTER, room: 'sr.studio' },
  'room-maker': { view: 'city', q: 'spot=sr.maker', walk: 'sr.maker', card: ENTER, room: 'sr.maker' },
  'room-arcade': { view: 'city', q: 'spot=ven.arcade', walk: 'ven.arcade', card: ENTER, room: 'ven.arcade' },
  'room-clubhouse': { view: 'city', q: 'spot=com.clubhouse', walk: 'com.clubhouse', card: ENTER, room: 'com.clubhouse' },
  'map-arts': { view: 'city', q: 'at=soundcheck', key: 'm', card: '[data-testid^="city-map-arts-"]' },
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
    if (V.room) {
      // the door's card with its "Go inside", then in: the desk's card, the way out, and back on the street beside the door
      const shot = async (tag) => { const f = path.join(out, `${name}-${tag}-${prof}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 80 }); (rec.files ||= []).push(f); (rec.at ||= {})[tag] = await page.evaluate(() => window.__CITY__?.state?.() ?? null); say(`shot ${tag}`); };
      await page.waitForTimeout(500); await shot('door');
      await page.click(ENTER);
      await page.waitForFunction((id) => window.__CITY__?.state?.().room === id, V.room, { timeout: 60000 });
      await page.waitForTimeout(900); await shot('in');
      const ring = async (id) => { const r = await page.evaluate((i) => window.__CITY__.spots().find((s) => s.id === i) ?? null, id); if (!r) throw new Error(`no ring ${id}`); await page.evaluate(([x, z]) => window.__CITY__.walkToPoint(x, z), [r.x, r.z]); };
      await ring(`room.${V.room}`);
      await page.waitForSelector(OPEN, { state: 'visible', timeout: 60000 });
      await page.waitForTimeout(700); await shot('desk');
      rec.deskLinks = await page.evaluate(() => [...document.querySelectorAll('a[data-testid], button[data-testid]')].map((a) => ({ id: a.getAttribute('data-testid'), href: a.getAttribute('href'), text: a.textContent.trim().slice(0, 60) })).slice(0, 30));
      await ring(`room.${V.room}.out`);
      await page.waitForSelector(EXIT, { state: 'visible', timeout: 60000 });
      await page.waitForTimeout(700); await shot('exit');
      await page.click(EXIT);
      await page.waitForFunction(() => window.__CITY__?.state?.().room === null, null, { timeout: 60000 });
      await page.waitForTimeout(1200);
    }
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
