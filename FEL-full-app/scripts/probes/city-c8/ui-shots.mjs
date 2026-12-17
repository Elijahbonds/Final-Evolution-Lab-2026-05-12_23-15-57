// lane/city-c8 (2026-12-16; city-c5's ui-shots.mjs with the life places' views): phone pictures of the five life places and their cards,
// the court doors' life lines (who is here, the poster, the trophy case), the people at the courts and the square, the drained Radio
// Tower and the off look, on the real city page (city-c3's ui-build.mjs and ui-entry.tsx). The player walks into a ring by the city's
// probe seam (window.__CITY__, loopback only) and the shot waits for the card the walk-up rule raises. Read-only: writes JPGs and a
// JSONL. The static page has no API: a view with `fixture` answers /api/city/life and /api/signature with the RIG FIXTURE below
// (made-up cards, slugs rig-*), so the picture shows the frames painted and the buttons; without it the walls stand empty.
//   node scripts/probes/city-c3/ui-build.mjs <site>                         (under cpu-run.sh)
//   PORT=3917 /home/user/wt/gate-run.sh 900 node scripts/probes/city-c8/ui-shots.mjs <site> <outDir> <views> [phone|landscape|desktop]
//   FEEL='{"city.lifeNpcs":1}' forces the life on (it ships 1; a view's own feel wins, e.g. life-off's 0)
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
const PORT = process.env.PORT ?? '3917';
const FEEL = process.env.FEEL ?? '';

// walk: the point to walk to (a ring); card: the selector the shot waits for
const LINE = '[data-testid="city-life-line"]', COURT = '[data-testid="city-life-court"]';
const card = (slug, name, accent, mode, topScore) => ({ slug, displayName: name, accent, mode, topScore, prq: 400 + topScore });
const FIXTURE = {
  legends: { onevone: card('rig-ones-king', 'Rig Ones', '#E0B24A', 'onevone', 21), dunk: card('rig-flight-king', 'Rig Flight', '#22B8C9', 'dunk', 97), threepoint: card('rig-arc-king', 'Rig Arc', '#D2453A', 'threepoint', 64) },
  fame: [card('rig-plate-one', 'Rig Plate One', '#A855F7', 'dunk', 90), card('rig-plate-two', 'Rig Plate Two', '#10B981', 'threepoint', 60), card('rig-plate-three', 'Rig Plate Three', '#F59E0B', 'onevone', 19)],
  named: {},
};
const SIGNATURE = { authed: false, signatures: [
  { mode: 'dunkContest', modeLabel: 'Dunk Contest', modifier: { key: 'k', name: 'Low Rim', blurb: '' }, targetScore: 84, leaderboard: [{ rank: 1, name: 'NOT SHOWN', score: 91 }] },
  { mode: 'threePoint', modeLabel: 'Three-Point', modifier: { key: 'k', name: 'Moving Racks', blurb: '' }, targetScore: 61, leaderboard: [] },
] };
const VIEWS = {
  'life-legends': { view: 'city', q: 'spot=ven.legends', walk: 'ven.legends', card: LINE, fixture: true },
  'life-legends-empty': { view: 'city', q: 'spot=ven.legends', walk: 'ven.legends', card: '[data-testid="city-life-empty"]' },
  'life-fame': { view: 'city', q: 'spot=ven.walkoffame', walk: 'ven.walkoffame', card: LINE, fixture: true },
  'life-voices': { view: 'city', q: 'spot=ev.voices', walk: 'ev.voices', card: '[data-testid="city-life-empty"]', fixture: true },
  'life-radio': { view: 'city', q: 'spot=sr.radio', walk: 'sr.radio', card: LINE },
  'life-radio-drained': { view: 'city', q: 'spot=sr.radio&city.life=0', walk: 'sr.radio', card: '[data-testid="city-life-drained"]' },   // city-c7's one-load preview: every story place drained
  'life-portals': { view: 'city', q: 'spot=com.portals', walk: 'com.portals', card: '[data-testid="city-life-empty"]', fixture: true },
  'life-open-card': { view: 'city', q: 'spot=ven.legends', walk: 'ven.legends', card: '[data-testid="city-life-king-dunk"]', click: '[data-testid="city-life-king-dunk"]', fixture: true },
  'court-commons': { view: 'city', q: 'spot=com.courts&daypart=evening', walk: 'com.courts', card: COURT, fixture: true },
  'court-blossom': { view: 'city', q: 'spot=com.blossom&daypart=morning', walk: 'com.blossom', card: COURT, fixture: true },
  // the people, no card up: standing beside the door, looking at the courts (or the fountain)
  // (`look`: the player walks toward that point first, so the camera behind faces the people)
  'people-courts': { view: 'city', q: 'spot=com.courts&daypart=evening', look: [320, 33], people: true, wait: 3000 },
  'people-square': { view: 'city', q: 'at=crossroads&daypart=evening', look: [608, 26], people: true, wait: 3000 },
  'people-blossom': { view: 'city', q: 'spot=com.blossom&daypart=morning', look: [256, 90], people: true, wait: 3000 },
  'life-off': { view: 'city', q: 'spot=ev.voices', feel: { 'city.lifeNpcs': 0 }, walk: 'dark.ev.voices', card: '[data-testid="city-arch"]' },
  'set-dark': { view: 'city', q: 'at=crossroads', walk: 'dark.bc.set', card: '[data-testid="city-arch"]' },
};
const PROFILES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  landscape: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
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
  const qs = [`view=${V.view}`, 'agent=1', `tier=${prof === 'desktop' ? 'desktop' : 'mobile'}`, V.q, Object.keys(feel).length ? `feel=${encodeURIComponent(JSON.stringify(feel))}` : ''].filter(Boolean).join('&');
  // a page that reads its own route (the end screen's way back) is shown at that route, on the same page
  if (V.path) await ctx.addInitScript({ content: `try { history.replaceState(null, '', ${JSON.stringify(V.path)} + location.search); } catch {}` });
  // lane/city-c3: a return mark left by a service door (a sign-in in between dropped the query)
  if (V.mark) await ctx.addInitScript({ content: `try { sessionStorage.setItem('fel.city.return', JSON.stringify({ spot: ${JSON.stringify(V.mark)}, route: ${JSON.stringify(V.path)}, at: Date.now() - 60000 })); } catch {}` });
  const page = await ctx.newPage();
  if (V.fixture) {
    await page.route('**/api/city/life', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FIXTURE) }));
    await page.route('**/api/signature', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SIGNATURE) }));
  }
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
    if (V.card) await page.waitForSelector(V.card, { state: 'visible', timeout: 120000 });
    if (V.look) await page.evaluate(([x, z]) => window.__CITY__.walkToPoint(x, z), V.look);
    // the people: wait until their crowd is built (after 20 frames and the shared bake; slow on a DPR 3 SwiftShader page)
    if (V.people) await page.waitForFunction(() => (window.__CITY__?.state?.().life?.drawn ?? 0) > 0, null, { timeout: 240000, polling: 1000 });
    if (V.wait) await page.waitForTimeout(V.wait);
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
