// OWNER-CALLS-2 (owner 2026-12-01, round 2 of the open-calls card): the start card's photo, speed-checked before it ships, and the
// before / after pictures of /play. Read-only, on the every-screen rig (a production build, a throwaway Postgres, the rig's people).
// Owner, on the card: "Start card uses the court's real photo — Turn it on (after a speed check)" (ui.cardDepthV1 = 2), and "Play list:
// picture behind the list — Turn it on" (ui.menuDepthV1 = 2).
//
// Two builds of this branch served side by side (hold.sh build): side N = `next start` of <ES_DIST>-<N> on ES_PORT + N. Side 0 =
// menu 1 / card 0 (as before), side 1 = menu 2 / card 2. Every run takes each side in turn (0, 1, 0, 1, …).
//
//   /home/user/wt/gate-run.sh 1790 scripts/probes/owner-calls-2/hold.sh walk <out> "--job=card --runs=3" "--job=pics"
//
// Jobs:
//   card  the phone tier (390 x 844, DPR 3, touch, CPU 4x): 1v1 (a Venice photo at step 2), tennis (the control the owner named; it
//         has a photo too, so it moves with the knob) and football (the gridiron ships no photo: the knob draws the same picture,
//         a control the knob cannot touch). Per load: first contentful paint, the start card's first frame (the first animation
//         frame with [data-splash-phase] in the page), the card's picture ready (the first frame its picture layer's url is a drawn
//         data url, or a fetched photo the browser has decoded), and time to READY ([data-splash-phase="ready"]); layout shift.
//   pics  /play upright (390 x 844, DPR 2) at rest and scrolled to the shelf; the 1v1 start card at READY; one run a side.
import { mkdirSync, writeFileSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { ROOT, dbUp, people as makePeople, rigEnv, storageState, type People, type Person } from '../../every-screen/rig.mts';

const BASE_PORT = Number(process.env.ES_PORT ?? 3985);
const DIST = process.env.ES_DIST ?? '.next-oc2';
const originOf = (side: number) => `http://127.0.0.1:${BASE_PORT + side}`;

interface Tier { vw: number; vh: number; dpr: number; touch: boolean; cpu: number }
const PHONE: Tier = { vw: 390, vh: 844, dpr: 3, touch: true, cpu: 4 };
const PORTRAIT: Tier = { vw: 390, vh: 844, dpr: 2, touch: true, cpu: 1 };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 OwnerCalls2Rig';
// the harness's 20 s load watchdog is a phone-on-a-network guard; software GL on a shared box takes longer to build a venue
const SLOW = `(() => { const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a); })()`;
const CLS = `(() => { window.__ocCls = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (!e.hadRecentInput) window.__ocCls += e.value; } }).observe({ type: 'layout-shift', buffered: true }); } catch {} })()`;
/** Every animation frame until READY: the card's first frame, its picture ready, READY (performance.now(), from navigation start). */
const CARD = `(() => {
  const W = window; W.__oc = { card: null, pic: null, picUrl: null, ready: null }; const imgs = new Map();
  const tick = () => {
    const now = performance.now(), card = document.querySelector('[data-splash-phase]');
    if (card) {
      if (W.__oc.card === null) W.__oc.card = now;
      if (W.__oc.pic === null) {
        for (const el of card.querySelectorAll('div')) {
          const m = (el.style && el.style.backgroundImage || '').match(/url\\(["']?([^"')]+)["']?\\)/);
          if (!m) continue;
          const u = m[1];
          if (u.startsWith('data:') || u.startsWith('blob:')) { W.__oc.pic = now; W.__oc.picUrl = u.slice(0, 22); break; }
          let im = imgs.get(u); if (!im) { im = new Image(); im.src = u; imgs.set(u, im); }
          if (im.complete && im.naturalWidth > 0) { W.__oc.pic = now; W.__oc.picUrl = u; break; }
        }
      }
      if (card.getAttribute('data-splash-phase') === 'ready' && W.__oc.ready === null) W.__oc.ready = now;
    }
    if (W.__oc.ready === null) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function serveSide(side: number, log: string): Promise<ChildProcess> {
  const out = openSync(log, 'a');
  const env = { ...rigEnv(), NEXT_DIST_DIR: `${DIST}-${side}`, NEXTAUTH_URL: originOf(side) };
  const child = spawn(process.execPath, [join(ROOT, 'node_modules/next/dist/bin/next'), 'start', '-p', String(BASE_PORT + side), '-H', '127.0.0.1'], { cwd: ROOT, env, stdio: ['ignore', out, out] });
  for (let i = 0; i < 120; i++) {
    const ok = await fetch(`${originOf(side)}/api/health`, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok).catch(() => false);
    if (ok) return child;
    await sleep(500);
  }
  child.kill();
  throw new Error(`side ${side}: next start did not answer`);
}

async function context(browser: Browser, t: Tier, p: People, who: Person): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({
    viewport: { width: t.vw, height: t.vh }, deviceScaleFactor: t.dpr, isMobile: t.touch, hasTouch: t.touch,
    storageState: storageState(p, who), userAgent: IPHONE,
  });
  const page = await ctx.newPage();
  await page.addInitScript(SLOW); await page.addInitScript(CLS); await page.addInitScript(CARD);
  if (t.cpu > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: t.cpu }); }
  return { ctx, page };
}
const shot = (page: Page, file: string) => page.screenshot({ path: file, type: 'jpeg', quality: 80, timeout: 90000 }).catch(() => {});

const CARD_ROUTES = [['onevone', '/play/onevone?perf=off'], ['tennis', '/play/tennis?perf=off'], ['football', '/play/football?perf=off']] as const;

async function card(browser: Browser, p: People, sides: number[], runs: number) {
  const rows: Record<string, unknown>[] = [];
  for (let r = 1; r <= runs; r++) for (const [id, path] of CARD_ROUTES) for (const s of (r % 2 ? sides : [...sides].reverse())) {
    const { ctx, page } = await context(browser, PHONE, p, 'solo');
    await page.goto(`${originOf(s)}${path}`, { waitUntil: 'load', timeout: 120000 }).catch(() => {});
    const ok = await page.waitForFunction('window.__oc && window.__oc.ready !== null', undefined, { timeout: 300000, polling: 500 }).then(() => true).catch(() => false);
    const m = (await page.evaluate(`(() => { const f = performance.getEntriesByType('paint').find((e) => e.name === 'first-contentful-paint');
      const r = (x) => (x === null || x === undefined ? null : Math.round(x));
      return { fcpMs: f ? r(f.startTime) : null, cardMs: r(window.__oc.card), picMs: r(window.__oc.pic), pic: window.__oc.picUrl, readyMs: r(window.__oc.ready),
        depth: document.querySelector('[data-card-depth]')?.getAttribute('data-card-depth') ?? '0', cls: Math.round(window.__ocCls * 10000) / 10000 }; })()`).catch(() => ({}))) as Record<string, unknown>;
    const row = { side: s, run: r, id, ok, ...m };
    rows.push(row);
    console.log(`card s${s} r${r} ${id.padEnd(8)} fcp ${m.fcpMs} card ${m.cardMs} picture ${m.picMs} (${m.pic}) ready ${m.readyMs} depth ${m.depth} cls ${m.cls}`);
    await ctx.close();
  }
  return rows;
}

const TO_SHELF = `(() => { const s = document.querySelector('[data-shelf-list]'); const sec = s && s.closest('section'); if (!sec) return -1;
  const y = sec.getBoundingClientRect().top + window.scrollY - 120; window.scrollTo(0, y); return Math.round(y); })()`;

async function pics(browser: Browser, p: People, sides: number[], out: string) {
  const rows: unknown[] = [];
  for (const s of sides) {
    const { ctx, page } = await context(browser, PORTRAIT, p, 'solo');
    await page.goto(`${originOf(s)}/play`, { waitUntil: 'load', timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(4000);
    await shot(page, join(out, `play-s${s}-rest.jpg`));
    const y = await page.evaluate(TO_SHELF).catch(() => -1);
    await page.waitForTimeout(1500);
    await shot(page, join(out, `play-s${s}-shelf.jpg`));
    const backdrop = await page.evaluate(`!!document.querySelector('.fel-menu-backdrop')`).catch(() => null);
    await page.goto(`${originOf(s)}/play/onevone?perf=off`, { waitUntil: 'load', timeout: 120000 }).catch(() => {});
    await page.waitForFunction('window.__oc && window.__oc.ready !== null', undefined, { timeout: 300000, polling: 500 }).catch(() => {});
    await page.waitForTimeout(800);
    await shot(page, join(out, `card-onevone-s${s}-ready.jpg`));
    rows.push({ side: s, shelfY: y, backdrop });
    console.log(`pics s${s} shelf at ${y} backdrop ${backdrop}`);
    await ctx.close();
  }
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2];
  const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
  const job = arg('job') ?? 'card';
  const sides = (arg('sides') ?? '0,1').split(',').map(Number);
  const runs = Number(arg('runs') ?? 3);
  mkdirSync(out, { recursive: true });
  dbUp();
  const servers: ChildProcess[] = [];
  const stopAll = () => { for (const c of servers) { try { if (c.pid) process.kill(c.pid); } catch { /* gone */ } } };
  process.on('exit', stopAll);
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.once(sig, () => { stopAll(); process.exit(143); });
  try {
    // side 0 always runs: the rig signs its people in through ES_PORT (= side 0)
    for (const s of [...new Set([0, ...sides])]) servers.push(await serveSide(s, join(out, `server-${s}.log`)));
    const p = await makePeople();
    const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--ignore-gpu-blocklist'] });
    const t0 = Date.now();
    const res = job === 'pics' ? await pics(browser, p, sides, out) : await card(browser, p, sides, runs);
    writeFileSync(join(out, `${job}-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.json`), JSON.stringify(res, null, 1));
    console.log(`${job} done in ${Math.round((Date.now() - t0) / 1000)} s`);
    await browser.close();
  } finally { stopAll(); }
}
