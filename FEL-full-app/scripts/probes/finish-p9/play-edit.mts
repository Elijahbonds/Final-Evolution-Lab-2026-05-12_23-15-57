// finish pass phase 9 (docs/NEXUS-STUDIO.md §15): the Studio, played and edited live, and edited by touch — on the rig, at a phone
// (390 × 844, touch), through the REAL /studio page module (scripts/probes/_studio-easy-entry.tsx bundled by the a11y rig, Babylon
// bundled), served at /studio so the in-memory source accepts it. No server of the app's, no new dependency.
//
//   npx tsx scripts/probes/finish-p9/play-edit.mts <outDir> --build-only
//   /home/user/wt/gate-run.sh 900 npx tsx scripts/probes/finish-p9/play-edit.mts <outDir> [--port=3971] [--parts=live,overflow,touch,gizmo] [--live-sec=120]
//
// live      Play here on the live tiebreak (Tennis's tiebreak variant): an in-page player keeps the rally going; mid-rally the lamp's
//           colour is changed in the inspector; the frame after shows it while the rally goes on (rally count, the round's scene id,
//           jpgs before / after); 20 colour swaps with the round paused, then counted (meshes, materials, textures, the engine's
//           texture cache, particle systems, lights) against before; the mood changed (the round restarts and says so: jpg);
//           the editor (Phone tier) + the round's texture MB; a network log of the whole session (≥ --live-sec, default 120 s).
// overflow  scrollWidth at 390 on every track and every venue sheet, and while playing.
// touch     a touch-only session: place a stamp, move the group (a touch drag on the gizmo's ground handle), edit a colour, undo twice,
//           publish (the existing editor path: measure on Phone, check and download).
// gizmo     the gizmo's handles in screen pixels, with the touch knob off and on.
// Writes <outDir>/report.json and the jpgs.
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { chromium, type Browser, type Page, type BrowserContext } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { buildRig } from '../../a11y/rig.mts';

const ROOT = resolve(import.meta.dirname, '../../..');
const args = process.argv.slice(2);
const flag = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const OUT = resolve(args.filter((a) => !a.startsWith('--'))[0] ?? join(ROOT, '.finish-p9'));
const BUILD = join(OUT, '.build');
mkdirSync(OUT, { recursive: true });
if (args.includes('--build-only') || !existsSync(join(BUILD, 'index.html'))) {
  await buildRig(BUILD, { entry: join(ROOT, 'scripts/probes/_studio-easy-entry.tsx'), fontBase: '/__fonts', external: ['@mediapipe/tasks-vision'], nodeEnv: 'development' });
  console.log(`built → ${BUILD}`);
  if (args.includes('--build-only')) process.exit(0);
}
const PARTS = new Set((flag('parts') ?? 'live,overflow,touch,gizmo').split(','));
const LIVE_SEC = Number(flag('live-sec') ?? 120);

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2', '.env': 'application/octet-stream', '.hdr': 'application/octet-stream', '.webp': 'image/webp', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const server = createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (p.startsWith('/api/')) { res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"not_found"}'); return; }
  const file = p === '/studio' || p === '/studio/' ? join(BUILD, 'index.html') : p.startsWith('/__fonts/') ? join(ROOT, 'app/fonts', p.slice(9)) : existsSync(join(BUILD, p)) && p !== '/' ? join(BUILD, p) : join(ROOT, 'public', p);
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise<void>((r) => server.listen(Number(flag('port') ?? 0), '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const report: Record<string, unknown> = { at: new Date().toISOString(), origin: ORIGIN };
const save = () => writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));

const FORBIDDEN = [/\/api\/sessions(\/|\?|$)/, /\/api\/arena(\/|\?|$)/, /\/api\/wallet/, /\/api\/[^?]*score/i, /\/api\/challenge\//, /\/api\/signature(\/|\?|$)/, /\/api\/v1\/mp\//, /\/api\/story\/complete/, /\/api\/prq/i, /\/api\/leaderboard/i];

async function newPhone(browser: Browser): Promise<{ ctx: BrowserContext; page: Page; requests: Array<{ t: number; method: string; url: string }>; logs: string[] }> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, acceptDownloads: true });
  const page = await ctx.newPage();
  const requests: Array<{ t: number; method: string; url: string }> = [];
  const logs: string[] = [];
  const t0 = Date.now();
  page.on('request', (r) => requests.push({ t: Date.now() - t0, method: r.method(), url: r.url().replace(ORIGIN, '') }));
  page.on('console', (m) => { const t = m.text(); if (/FEL-TIER|NEXUS-STUDIO|error|Error/.test(t)) logs.push(t.slice(0, 220)); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${String(e).slice(0, 220)}`));
  await page.route('**/api/ai/status', (r) => r.fulfill({ json: { coach: 'coming_soon', studio: 'coming_soon' } }));
  return { ctx, page, requests, logs };
}
async function open(page: Page, q: string): Promise<void> {
  await page.goto(`${ORIGIN}/studio?fresh=1${q}`, { timeout: 120000 });
  await page.waitForFunction('document.body.dataset.a11yReady || document.body.dataset.a11yError', null, { timeout: 60000 });
  await page.waitForFunction('!!window.__NEXUS_STUDIO__ && !!window.__NEXUS_STUDIO__.currentStage', null, { timeout: 180000, polling: 250 });
  const guide = page.locator('button[aria-label="Close the guide"]');
  if (await guide.count()) await guide.first().tap().catch(() => guide.first().click());
  await page.waitForTimeout(500);
}
const vis = (page: Page, sel: string) => page.locator(sel).filter({ visible: true }).first();
async function tap(page: Page, sel: string, what: string, steps: string[]): Promise<boolean> {
  const l = vis(page, sel);
  if (!(await l.count())) { steps.push(`✗ ${what}: not on screen`); return false; }
  try { await l.scrollIntoViewIfNeeded({ timeout: 4000 }); await l.tap({ timeout: 15000 }); steps.push(`tap ${what}`); return true; }
  catch (e) { try { await l.dispatchEvent('click'); steps.push(`tap ${what} (by event: the rig's frames were starved)`); return true; } catch { steps.push(`✗ ${what}: ${String(e).split('\n')[0].slice(0, 100)}`); return false; } }
}
async function shot(page: Page, name: string): Promise<string | null> {
  const f = join(OUT, `${name}.jpg`);
  return page.screenshot({ path: f, type: 'jpeg', quality: 74, timeout: 120000 }).then(() => f, () => null);
}
const docState = `(() => { try { const p = JSON.parse(localStorage.getItem('fel.nexusStudio.v1') || 'null'); const v = p && p.venues.find((x) => x.id === p.activeVenueId); return v ? { saved: true, mood: v.mood, objects: v.objects.map((o) => ({ id: o.id, type: o.type, p: o.t.p, color: o.color ?? null, role: o.role ?? null })) } : { saved: false, mood: null, objects: [] }; } catch (e) { return { saved: false, error: String(e), objects: [] }; } })()`;

// ── the in-page player for the live tiebreak: swings on the timing meter, steers its feet under the ball ───────────────
const PLAYER = `(() => {
  if (window.__P9_PLAYER__) return 'already';
  const st = { swings: 0, crossings: 0, lastZ: 0, lastScore: '', rally: 0, rallies: [], samples: 0, dir: 1, calibrated: false };
  window.__P9_PLAYER__ = st;
  let armed = true, hold = 0, cal = null;
  setInterval(() => {
    const s = window.__NEXUS_STUDIO_PLAY__, dev = window.__FEL_DEV__;
    if (!s || !dev || !dev.scene || s.stats.phase !== 'playing') return;
    const bus = s.input; if (!bus) return;
    const hud = s.stats.hud || {};
    const ball = dev.scene.getMeshByName('ball'), hero = dev.hero && dev.hero();
    st.samples++;
    // calibrate once: which way does stick +x move the feet?
    if (!st.calibrated && hero) {
      if (!cal) { cal = { x: hero.position.x, n: 0 }; }
      bus.emit({ t: 'stick', side: 'L', x: 1, y: 0 }); cal.n++;
      if (cal.n > 20) { const dx = hero.position.x - cal.x; st.dir = dx >= 0 ? 1 : -1; st.calibrated = true; st.calDx = dx; bus.emit({ t: 'stick', side: 'L', x: 0, y: 0 }); }
      return;
    }
    if (ball && hero) {
      const want = Math.max(-1, Math.min(1, (ball.position.x - hero.position.x) * 1.2 * st.dir));
      bus.emit({ t: 'stick', side: 'L', x: Math.abs(want) < 0.08 ? 0 : want, y: 0 });
      const z = ball.position.z;
      const score = String(hud.score) + ':' + String(hud.foeScore);
      if (score !== st.lastScore) { if (st.lastScore) st.rallies.push(st.rally); st.lastScore = score; st.rally = 0; }
      if (st.lastZ && z && Math.sign(z) !== Math.sign(st.lastZ)) { st.crossings++; st.rally++; }
      if (z) st.lastZ = z;
    }
    const m = Number(hud.shotMeterT || 0);
    if (m < 0.3) armed = true;
    if (armed && m >= 0.9) { armed = false; bus.emit({ t: 'trigger', side: 'R', value: 1 }); hold = 3; st.swings++; }
    else if (hold > 0 && --hold === 0) bus.emit({ t: 'trigger', side: 'R', value: 0 });
  }, 16);
  return 'started';
})()`;
const rallyNow = `(() => { const p = window.__P9_PLAYER__ || {}; const s = window.__NEXUS_STUDIO_PLAY__; const dev = window.__FEL_DEV__;
  return { rally: p.rally ?? -1, crossings: p.crossings ?? -1, swings: p.swings ?? -1, rallies: (p.rallies || []).slice(-12), dir: p.dir, calDx: p.calDx,
    phase: s ? s.stats.phase : 'none', round: s ? s.stats.round : -1, swaps: s ? s.stats.swaps : -1, restarts: s ? s.stats.restarts : -1,
    score: s ? String(s.stats.hud.score) + '-' + String(s.stats.hud.foeScore) : '', sceneId: dev && dev.scene ? dev.scene.uid || dev.scene.getUniqueId() : null }; })()`;
const counts = `(async () => { const dev = window.__FEL_DEV__, s = window.__NEXUS_STUDIO_PLAY__, vp = window.__NEXUS_STUDIO__; if (!dev || !dev.scene) return null;
  const sc = dev.scene, e = sc.getEngine(); const st = (xs) => xs.filter((x) => /^studio_/.test(x.name)).length;
  const ed = vp && vp.sample ? vp.sample() : null;
  return { meshes: sc.meshes.length, materials: sc.materials.length, textures: sc.textures.length, engineTextures: (e.getLoadedTexturesCache ? e.getLoadedTexturesCache().length : -1),
    particleSystems: sc.particleSystems.length, lights: sc.lights.length, transformNodes: sc.transformNodes.length,
    studio: { meshes: st(sc.meshes), materials: st(sc.materials), transformNodes: st(sc.transformNodes) },
    playTextureMb: s ? await s.textureMbOf(e) : null, playTier: sc.metadata && sc.metadata.felTier, editorTextureMb: ed ? ed.textureMb : null, editorTier: ed ? ed.tier : null }; })()`;

async function setLampColour(page: Page, hex: string, sel = '#studio-inspector input[aria-label="Light colour"]'): Promise<boolean> {
  const l = page.locator(sel).first();
  if (!(await l.count())) return false;
  await l.evaluate((el, v) => {
    const i = el as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
  }, hex);
  return true;
}

async function partLive(browser: Browser) {
  const { ctx, page, requests, logs } = await newPhone(browser);
  const steps: string[] = [];
  const t0 = Date.now();
  const out: Record<string, unknown> = { steps };
  try {
    await open(page, '&live=1');
    // the editor's stage on the phone tier (the budget meter's Phone): the memory check is the editor + the round, both phone tier
    await tap(page, 'button[title="Re-mount on the phone tier and measure that scene"]', 'Phone', steps);
    await page.waitForFunction('window.__NEXUS_STUDIO__.currentStage && window.__NEXUS_STUDIO__.currentStage.tier === "mobile"', null, { timeout: 120000, polling: 250 }).catch(() => steps.push('✗ editor not on the phone tier'));
    // a lamp, selected, and the Inspect sheet open on it
    if (await vis(page, '[data-testid=sheet-assets]').count() && (await vis(page, '[data-testid=sheet-assets]').getAttribute('aria-selected')) !== 'true') await tap(page, '[data-testid=sheet-assets]', 'Add', steps);
    await tap(page, '[data-testid=asset-list] button:has-text("Lamp post")', 'Lamp post', steps);
    await page.waitForTimeout(600);
    await tap(page, '[data-testid=sheet-inspect]', 'Inspect', steps);
    await page.waitForTimeout(500);
    out.before = await shot(page, 'p9-live-0-editor');
    // Play here
    await tap(page, 'button[aria-label="Play here (edit while it plays)"]', 'Play here', steps);
    const played = await page.waitForFunction('window.__NEXUS_STUDIO_PLAY__ && window.__NEXUS_STUDIO_PLAY__.stats.phase === "playing"', null, { timeout: 240000, polling: 250 }).then(() => true, () => false);
    out.playing = played;
    out.loadSec = Math.round((Date.now() - t0) / 100) / 10;
    if (!played) { out.error = 'the round never reached playing'; out.phase = await page.evaluate('window.__NEXUS_STUDIO_PLAY__ && window.__NEXUS_STUDIO_PLAY__.stats.phase'); return out; }
    out.player = await page.evaluate(PLAYER);
    // wait for a rally: the ball back over the net at least once since the last point (the in-page player loses most points
    // on its second ball, so the edit goes in at once; the before-shot and counts come after it)
    const rallied = await page.waitForFunction('(window.__P9_PLAYER__ || {}).rally >= 1', null, { timeout: 90000, polling: 50 }).then(() => true, () => false);
    out.rallyBefore = await page.evaluate(rallyNow);
    out.rallied = rallied;
    // THE EDIT, mid-rally: the lamp's colour. In-page, the frame that first draws the new colour is caught
    await page.evaluate(`(() => { const dev = window.__FEL_DEV__; const sc = dev.scene; window.__P9_FRAMES__ = { at: 0, seen: -1, frames: 0 };
      const obs = sc.onAfterRenderObservable.add(() => { const f = window.__P9_FRAMES__; f.frames++; if (!f.at) return;
        const head = sc.meshes.find((m) => /^lhead_studio_/.test(m.name) && !m.isDisposed());
        const c = head && head.material && head.material.emissiveColor; if (c && Math.abs(c.r - 1) < 0.02 && c.g < 0.1 && c.b < 0.1 && f.seen < 0) { f.seen = f.frames - f.at; f.seenMs = performance.now() - f.t; f.framesAfterEdit = f.frames - f.editAt; const b = sc.getMeshByName('ball'); f.ballAtSeen = b ? [b.position.x, b.position.y, b.position.z].map((v) => Math.round(v * 100) / 100) : null; f.rallyAtSeen = (window.__P9_PLAYER__ || {}).rally; f.phaseAtSeen = window.__NEXUS_STUDIO_PLAY__.stats.phase; } if (f.at && f.frames === f.editAt) { const b = sc.getMeshByName('ball'); f.ballAtEdit = b ? [b.position.x, b.position.y, b.position.z].map((v) => Math.round(v * 100) / 100) : null; } }); })()`);
    // the edit's own moment: the frame the session hands it to the round (React's render of the panels comes before it)
    await page.evaluate(`(() => { const s = window.__NEXUS_STUDIO_PLAY__, f = window.__P9_FRAMES__, edit = s.edit.bind(s);
      s.edit = (next) => { if (f.editAt === undefined) { f.editAt = f.frames; f.editMs = performance.now() - f.t; f.rallyAtEdit = (window.__P9_PLAYER__ || {}).rally; } return edit(next); }; })()`);
    await page.evaluate(`(() => { const f = window.__P9_FRAMES__; f.at = f.frames; f.t = performance.now(); })()`);
    out.colourSet = await setLampColour(page, '#ff0000');
    await page.waitForFunction('window.__P9_FRAMES__.seen >= 0', null, { timeout: 15000, polling: 50 }).catch(() => undefined);
    out.lampFrame = await page.evaluate('window.__P9_FRAMES__');
    out.countsPlaying = await page.evaluate(counts);
    out.shotAfter = await shot(page, 'p9-live-2-lamp-red-rally-goes-on');
    await page.waitForTimeout(4000);
    out.rallyAfter = await page.evaluate(rallyNow);
    // 20 swaps, counted: the round paused (START), so the mode itself adds and removes nothing meanwhile
    const bus = `window.__NEXUS_STUDIO_PLAY__.input.emit({ t: 'button', btn: 'START', pressed: true })`;
    await page.evaluate(bus);
    await page.waitForFunction('window.__NEXUS_STUDIO_PLAY__.stats.phase === "paused"', null, { timeout: 15000, polling: 100 }).catch(() => steps.push('✗ the round did not pause'));
    await page.waitForTimeout(1500);
    const pre = await page.evaluate(counts);
    const swaps0 = await page.evaluate('window.__NEXUS_STUDIO_PLAY__.stats.swaps');
    for (let i = 0; i < 20; i++) { await setLampColour(page, i % 2 === 0 ? '#00ff40' : '#ff0000'); await page.waitForTimeout(700); }
    await page.waitForTimeout(1500);
    const post = await page.evaluate(counts);
    out.leak = { pre, post, swaps: Number(await page.evaluate('window.__NEXUS_STUDIO_PLAY__.stats.swaps')) - Number(swaps0) };
    await page.evaluate(bus);   // resume
    await page.waitForTimeout(1500);
    out.rallyResumed = await page.evaluate(rallyNow);
    // the mood: Deselect, Inspect shows the venue; the round restarts and says so
    await tap(page, '[data-testid=phone-deselect]', 'Deselect', steps);
    await page.waitForTimeout(400);
    const mood = page.locator('#studio-inspector select[aria-label="Mood"]').first();
    const roundBefore = await page.evaluate('window.__NEXUS_STUDIO_PLAY__.stats.round');
    if (await mood.count()) {
      const cur = await mood.inputValue();
      await mood.selectOption(cur === 'nightGame' ? 'goldenHour' : 'nightGame');
      steps.push(`mood ${cur} → ${cur === 'nightGame' ? 'goldenHour' : 'nightGame'}`);
      const banner = await page.waitForSelector('[data-testid=play-restart]', { timeout: 10000 }).then((h) => h.textContent(), () => null);
      out.moodBanner = banner;
      out.moodShot = await shot(page, 'p9-live-3-mood-restart-says-so');
      const again = await page.waitForFunction(`window.__NEXUS_STUDIO_PLAY__.stats.round > ${roundBefore} && window.__NEXUS_STUDIO_PLAY__.stats.phase === 'playing'`, null, { timeout: 240000, polling: 250 }).then(() => true, () => false);
      out.moodRestarted = { again, round: await page.evaluate('window.__NEXUS_STUDIO_PLAY__.stats.round'), roundBefore, restarts: await page.evaluate('window.__NEXUS_STUDIO_PLAY__.stats.restarts') };
      out.moodShotPlaying = await shot(page, 'p9-live-4-new-mood-playing');
    } else steps.push('✗ no Mood select in the inspector');
    out.countsNewRound = await page.evaluate(counts);
    // play on until the session has run LIVE_SEC, then back to editing
    while (Date.now() - t0 < LIVE_SEC * 1000) await page.waitForTimeout(2000);
    out.rallyEnd = await page.evaluate(rallyNow);
    out.sessionSec = Math.round((Date.now() - t0) / 1000);
    await tap(page, '[data-testid=play-stop]', 'Back to editing', steps);
    await page.waitForTimeout(1500);
    out.stopped = await page.evaluate('({ play: !!document.querySelector("[data-testid=play-here]"), live: !!window.__NEXUS_STUDIO_PLAY__, editorPaused: window.__NEXUS_STUDIO__.isPaused })');
  } catch (e) { out.error = String(e).slice(0, 400); }
  finally {
    out.network = { total: requests.length, api: requests.filter((r) => r.url.startsWith('/api/')), forbidden: requests.filter((r) => FORBIDDEN.some((re) => re.test(r.url))) };
    out.logs = logs.slice(0, 40);
    await ctx.close();
  }
  return out;
}

const SCROLL = `({ scrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth, innerWidth })`;
async function partOverflow(browser: Browser) {
  const { ctx, page } = await newPhone(browser);
  const rows: Array<Record<string, unknown>> = [];
  const steps: string[] = [];
  try {
    await open(page, '&live=1');
    const tracks = ['Venues', 'AI builder', 'Characters', 'Scripts'];
    for (const t of tracks) {
      await tap(page, `[role=tab]:has-text("${t}")`, t, steps);
      await page.waitForTimeout(700);
      rows.push({ where: `track: ${t}`, ...(await page.evaluate(SCROLL)) as object });
      if (t === 'Venues') {
        for (const s of ['assets', 'stamps', 'scene', 'inspect']) {
          await tap(page, `[data-testid=sheet-${s}]`, s, steps);
          await page.waitForTimeout(500);
          rows.push({ where: `venue sheet: ${s}`, ...(await page.evaluate(SCROLL)) as object });
        }
        await tap(page, 'button[title^="Check the publish gate"]', 'Publish panel', steps);
        await page.waitForTimeout(500);
        rows.push({ where: 'venue: publish panel', ...(await page.evaluate(SCROLL)) as object });
        await tap(page, 'button[title^="Check the publish gate"]', 'Publish panel (close)', steps);
      }
    }
    await tap(page, '[role=tab]:has-text("Venues")', 'Venues', steps);
    await tap(page, 'button[aria-label="Play here (edit while it plays)"]', 'Play here', steps);
    await page.waitForFunction('window.__NEXUS_STUDIO_PLAY__ && window.__NEXUS_STUDIO_PLAY__.stats.phase === "playing"', null, { timeout: 240000, polling: 250 }).catch(() => steps.push('✗ never playing'));
    await page.waitForTimeout(1500);
    rows.push({ where: 'venue: playing (touch deck up)', ...(await page.evaluate(SCROLL)) as object });
    await shot(page, 'p9-overflow-playing');
    await tap(page, '[data-testid=sheet-inspect]', 'Inspect while playing', steps);
    rows.push({ where: 'venue: playing + inspect', ...(await page.evaluate(SCROLL)) as object });
  } catch (e) { steps.push(`error ${String(e).slice(0, 200)}`); }
  finally { await ctx.close(); }
  return { rows, steps, overflow: rows.filter((r) => Number(r.scrollWidth) > 390) };
}

// a touch drag through CDP (Playwright's touchscreen only taps)
async function touchDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, steps = 12): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const pt = (p: { x: number; y: number }) => [{ x: p.x, y: p.y, id: 1, radiusX: 8, radiusY: 8, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from) });
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(40);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }) });
  }
  await page.waitForTimeout(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

// the gizmo's handles on screen: each enabled, pickable gizmo mesh's projected box (CSS px) and how much of it a pick hits
const GIZMO = `(() => {
  const vp = window.__NEXUS_STUDIO__; const gm = vp && vp.gizmos; if (!gm) return null;
  const ul = gm.utilityLayer || (gm.gizmos.positionGizmo && gm.gizmos.positionGizmo.gizmoLayer); if (!ul) return { error: 'no utility layer' };
  const us = ul.utilityLayerScene; const cam = us.activeCamera || vp.currentStage.scene.activeCamera;
  const eng = us.getEngine(); const w = eng.getRenderWidth(), h = eng.getRenderHeight(), hw = eng.getHardwareScalingLevel();
  const tm = cam.getViewMatrix().multiply(cam.getProjectionMatrix()); const canvas = eng.getRenderingCanvas(); const r = canvas.getBoundingClientRect();
  const out = [];
  // a handle = the pickable meshes under one parent (Babylon builds an arrow from a shaft, a head and an invisible collider)
  const groups = new Map();
  for (const m of us.meshes) { if (!m.isEnabled() || !m.isPickable || m.getTotalVertices() === 0) continue; const k = m.parent || m; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); }
  const vpt = cam.viewport.toGlobal(w, h);
  // a pick lands on the nearest handle: a pad counts only where it is the one a thumb there would grab
  const all = new Set([...groups.values()].flat());
  for (const [k, ms] of groups) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const m of ms) { m.computeWorldMatrix(true); for (const c of m.getBoundingInfo().boundingBox.vectorsWorld) { const p = c.constructor.Project(c, m.getWorldMatrix().constructor.Identity(), tm, vpt); x0 = Math.min(x0, p.x * hw); x1 = Math.max(x1, p.x * hw); y0 = Math.min(y0, p.y * hw); y1 = Math.max(y1, p.y * hw); } }
    // a 3 px grid of picks over the box; the largest square of hit cells is the biggest thumb-pad that lands on this handle
    const S = 3, gx0 = Math.max(0, x0), gy0 = Math.max(0, y0), cols = Math.max(0, Math.floor((Math.min(r.width, x1) - gx0) / S) + 1), rows = Math.max(0, Math.floor((Math.min(r.height, y1) - gy0) / S) + 1);
    let hits = 0, best = 0, bestAt = null; let prev = new Array(cols).fill(0);
    for (let j = 0; j < rows && cols > 0; j++) { const row = new Array(cols).fill(0);
      for (let i = 0; i < cols; i++) { const pk = us.pick(gx0 + i * S, gy0 + j * S, (mm) => all.has(mm), false, cam); if (pk && pk.hit && ms.includes(pk.pickedMesh)) { hits++; row[i] = 1 + Math.min(prev[i], i ? row[i - 1] : 0, i ? prev[i - 1] : 0); if (row[i] > best) { best = row[i]; bestAt = [Math.round(gx0 + (i - (best - 1) / 2) * S), Math.round(gy0 + (j - (best - 1) / 2) * S)]; } } }
      prev = row; }
    out.push({ name: k.name, parent: k.parent && k.parent.name, meshes: ms.map((m) => m.name), box: [Math.round(x0), Math.round(y0), Math.round(x1 - x0), Math.round(y1 - y0)], hitAreaPx: hits * S * S, thumbPadPx: best * S, grabAt: bestAt });
  }
  return { size: vp.gizmoSize, meshes: out };
})()`;

async function partGizmo(browser: Browser) {
  const res: Record<string, unknown> = {};
  for (const [label, q] of [['off (today)', ''], ['on (?live=1)', '&live=1']] as const) {
    const { ctx, page } = await newPhone(browser);
    const steps: string[] = [];
    try {
      await open(page, q);
      if (await vis(page, '[data-testid=sheet-assets]').count()) await tap(page, '[data-testid=sheet-assets]', 'Add', steps);
      await tap(page, '[data-testid=asset-list] button:has-text("Lamp post")', 'Lamp post', steps);
      await page.waitForTimeout(1200);
      const tools: Record<string, unknown> = { move: await page.evaluate(GIZMO) };
      const moveShot = await shot(page, `p9-gizmo-${q ? 'touch' : 'today'}-move`);
      for (const t of ['Rotate', 'Scale']) {
        await tap(page, `button[aria-label="${t}"]`, t, steps);
        await page.waitForTimeout(800);
        tools[t.toLowerCase()] = await page.evaluate(GIZMO);
        await shot(page, `p9-gizmo-${q ? 'touch' : 'today'}-${t.toLowerCase()}`);
      }
      await tap(page, 'button[aria-label="Move"]', 'Move', steps);
      res[label] = { tools, shot: moveShot, steps };
    } catch (e) { res[label] = { error: String(e).slice(0, 300), steps }; }
    finally { await ctx.close(); }
  }
  return res;
}

async function partTouch(browser: Browser) {
  const { ctx, page, requests } = await newPhone(browser);
  const steps: string[] = [];
  const out: Record<string, unknown> = { steps };
  try {
    await open(page, '&live=1');
    const s0 = await page.evaluate(docState) as { objects: Array<{ id: string; p: number[] }> };
    // 1. a stamp
    await tap(page, '[data-testid=sheet-stamps]', 'Stamps', steps);
    const firstStamp = vis(page, 'ul[aria-label="Built-in stamps"] button[aria-label^="Place "]');
    out.stamp = await firstStamp.getAttribute('aria-label').catch(() => null);
    await tap(page, 'ul[aria-label="Built-in stamps"] button[aria-label^="Place "]', `stamp (${out.stamp})`, steps);
    await page.waitForTimeout(2200);
    const s1 = await page.evaluate(docState) as { objects: Array<{ id: string; p: number[]; type: string; color: string | null }> };
    const added = s1.objects.filter((o) => !s0.objects.some((x) => x.id === o.id));
    out.stampAdded = added.length;
    out.selection = await page.evaluate('window.__NEXUS_STUDIO__.selectionIds.length');
    await shot(page, 'p9-touch-1-stamp-placed');
    // 2. move the group: a touch drag on the gizmo's ground handle (the touch knob's plane square)
    const g = await page.evaluate(GIZMO) as { meshes: Array<{ name: string; parent: string; meshes: string[]; box: number[]; hitAreaPx: number; thumbPadPx: number; grabAt: number[] | null }> } | null;
    const handles = (g?.meshes ?? []).filter((m) => m.grabAt);
    const plane = handles.find((m) => m.meshes.includes('studio_thumbGround')) ?? handles.find((m) => /plane/i.test(`${m.name} ${m.parent}`)) ?? handles.sort((a, b) => b.thumbPadPx - a.thumbPadPx)[0];
    out.dragHandle = plane ?? null;
    const canvasBox = await vis(page, '[data-testid=studio-canvas]').boundingBox();
    let moved = false;
    if (plane && canvasBox) {
      const from = { x: canvasBox.x + plane.grabAt![0], y: canvasBox.y + plane.grabAt![1] };
      // up the screen: away from the camera, past the far baseline (the stamp lands on the court; the publish gate refuses lights there)
      await touchDrag(page, from, { x: from.x + 10, y: Math.max(canvasBox.y + 12, from.y - 120) });
      await page.waitForTimeout(2200);
      const s2 = await page.evaluate(docState) as { objects: Array<{ id: string; p: number[] }> };
      const deltas = added.map((a) => { const b = s2.objects.find((o) => o.id === a.id); return b ? [b.p[0] - a.p[0], b.p[2] - a.p[2]].map((v) => Math.round(v * 100) / 100) : null; });
      out.groupDelta = deltas;
      moved = deltas.length > 1 && deltas.every((d) => d && (d[0] !== 0 || d[1] !== 0)) && deltas.every((d) => d && d[0] === deltas[0]![0] && d[1] === deltas[0]![1]);
      steps.push(moved ? `touch drag on ${plane.meshes.join('+')}: the group moved together ${JSON.stringify(deltas[0])}` : `✗ touch drag on ${plane.meshes.join('+')}: ${JSON.stringify(deltas)}`);
    } else steps.push('✗ no gizmo handle on screen');
    out.groupMoved = moved;
    await shot(page, 'p9-touch-2-group-moved');
    // 3. a colour: the stamp's group stays as moved; a lamp is added (selected) and its light colour edited in Inspect
    const beforeLamp = (await page.evaluate(docState) as { objects: unknown[] }).objects.length;
    await tap(page, '[data-testid=sheet-assets]', 'Add', steps);
    await tap(page, '[data-testid=asset-list] button:has-text("Lamp post")', 'Lamp post', steps);
    await page.waitForTimeout(800);
    await tap(page, '[data-testid=sheet-inspect]', 'Inspect', steps);
    await page.waitForTimeout(500);
    const colourOk = await setLampColour(page, '#ff00aa');
    steps.push(colourOk ? 'colour → #ff00aa' : '✗ no colour field');
    await page.waitForTimeout(2200);
    const s3 = await page.evaluate(docState) as { objects: Array<{ color: string | null }> };
    out.colourEdited = s3.objects.some((o) => (o.color ?? '').toLowerCase() === '#ff00aa');
    await shot(page, 'p9-touch-3-colour');
    // 4. undo twice (the header's Undo)
    await tap(page, 'button[aria-label^="Undo"]', 'Undo', steps); await page.waitForTimeout(2200);
    const s4 = await page.evaluate(docState) as { objects: Array<{ color: string | null; id: string; p: number[] }> };
    await tap(page, 'button[aria-label^="Undo"]', 'Undo', steps); await page.waitForTimeout(2200);
    const s5 = await page.evaluate(docState) as { objects: Array<{ color: string | null; id: string; p: number[] }> };
    out.undo1ColourGone = !s4.objects.some((o) => (o.color ?? '').toLowerCase() === '#ff00aa');
    out.undo2 = { objects: s5.objects.length, beforeLamp, lampGone: s5.objects.length === beforeLamp, groupKept: added.every((a) => s5.objects.some((o) => o.id === a.id)) };
    // 5. publish: the existing editor path (measure on Phone, check and download)
    await tap(page, 'button[title^="Check the publish gate"]', 'Publish', steps);
    await page.waitForTimeout(500);
    if (await vis(page, 'button:has-text("Measure on Phone")').count()) {
      await tap(page, 'button:has-text("Measure on Phone")', 'Measure on Phone', steps);
      await page.waitForFunction(`!!document.querySelector('[data-testid=publish-phone]') && !/not measured/.test(document.querySelector('[data-testid=publish-phone]').textContent)`, null, { timeout: 180000, polling: 250 }).catch(() => steps.push('✗ phone measurement'));
    }
    const dl = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
    await tap(page, 'button:has-text("Check and download")', 'Check and download', steps);
    const f = await dl;
    out.published = f ? f.suggestedFilename() : null;
    out.publishRefused = f ? [] : await page.locator('[data-testid=publish-refused] li').allTextContents().catch(() => []);
    await shot(page, 'p9-touch-4-publish');
    out.forbidden = requests.filter((r) => FORBIDDEN.some((re) => re.test(r.url)));
  } catch (e) { out.error = String(e).slice(0, 400); }
  finally { await ctx.close(); }
  return out;
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? chromiumExe(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
  if (PARTS.has('gizmo')) { report.gizmo = await partGizmo(browser); save(); }
  if (PARTS.has('live')) { report.live = await partLive(browser); save(); }
  if (PARTS.has('overflow')) { report.overflow = await partOverflow(browser); save(); }
  if (PARTS.has('touch')) { report.touch = await partTouch(browser); save(); }
} finally { await browser.close(); server.close(); }
save();
console.log(JSON.stringify(report, null, 1).slice(0, 6000));
