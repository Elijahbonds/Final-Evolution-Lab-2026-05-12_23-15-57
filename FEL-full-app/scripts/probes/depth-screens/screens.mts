// DEPTH-SCREENS (2026-11-25): phases 9 and 10 of docs/DEPTH-PASS-AUDIT.md — the menus and the cards in layers, before and after.
// Owner, 2026-11-25: "Let's do a 10 phase pass improving how things look. Adding depth, detail." … "Meaning visually."
//
// Read-only, on the every-screen rig (scripts/every-screen/rig.mts: a production build, a throwaway Postgres, the rig's people).
// The knobs ui.menuDepthV1 / ui.cardDepthV1 are shipped values (the feel panel never reaches a menu), so each step is its own
// production build, served side by side for the whole hold: side N = a `next start` of the build in <ES_DIST>-<N> on port
// ES_PORT + N. Every run takes each side in turn (0, 1, 2, 0, 1, 2, …), so the machine's own drift lands on every side alike.
//
//   /home/user/wt/gate-run.sh 1790 npx tsx scripts/probes/depth-screens/screens.mts <outDir> --job=<job> [--sides=0,1,2] [--runs=3] [--tiers=portrait,landscape,desktop]
//
// Jobs:
//   pics   /play at rest and scrolled to the shelf, /train scrolled, at each size (a page picture per side, run and size)
//   perf   the phone tier (390 x 844, DPR 3, touch, CPU 4x): /play's first paint, layout shift (8 s) and a scripted touch scroll's
//          frame times (rAF deltas: p50, p95, frames over 50 ms); the home page as the control (no knob touches it)
//   cards  the loading cards at 3.5 s: 1v1 (the hoops card: picture, matchup and controls panels) and the Venice place card
//   ready  the phone tier: time to READY of 1v1 and tennis (the control the plan names), and the end card's first frame is not here
//   end    3-Point played to its end card (the results card every mode shares), upright
//   motion each card under reduced motion: the picture layers' computed animation must be none
//   header the hoops game header's venue line on each picked court (ui.courtHeaderName), its text and the layout shift
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { ROOT, dbUp, people as makePeople, rigEnv, storageState, type People, type Person } from '../../every-screen/rig.mts';

const BASE_PORT = Number(process.env.ES_PORT ?? 3977);
const DIST = process.env.ES_DIST ?? '.next-ds';
const originOf = (side: number) => `http://127.0.0.1:${BASE_PORT + side}`;

interface Tier { id: string; vw: number; vh: number; dpr: number; touch: boolean; cpu: number }
const TIERS: Record<string, Tier> = {
  portrait: { id: 'portrait', vw: 390, vh: 844, dpr: 2, touch: true, cpu: 1 },
  landscape: { id: 'landscape', vw: 844, vh: 390, dpr: 2, touch: true, cpu: 1 },
  desktop: { id: 'desktop', vw: 1280, vh: 720, dpr: 1, touch: false, cpu: 1 },
  phone: { id: 'phone', vw: 390, vh: 844, dpr: 3, touch: true, cpu: 4 },
};
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 DepthScreensRig';
const DESK = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 DepthScreensRig';
// the harness's 20 s load watchdog is a phone-on-a-network guard; software GL on a shared box takes longer to build a venue
const SLOW = `(() => { const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a); })()`;
const CLS = `(() => { window.__dsCls = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (!e.hadRecentInput) window.__dsCls += e.value; } }).observe({ type: 'layout-shift', buffered: true }); } catch {} })()`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function serveSide(side: number, log: string): Promise<ChildProcess> {
  const { openSync } = await import('node:fs');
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

async function context(browser: Browser, t: Tier, p: People, who: Person, reducedMotion: 'reduce' | 'no-preference' = 'no-preference'): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({
    viewport: { width: t.vw, height: t.vh }, deviceScaleFactor: t.dpr, isMobile: t.touch, hasTouch: t.touch, reducedMotion,
    storageState: storageState(p, who), userAgent: t.touch ? IPHONE : DESK,
  });
  const page = await ctx.newPage();
  await page.addInitScript(SLOW); await page.addInitScript(CLS);
  if (t.cpu > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: t.cpu }); }
  return { ctx, page };
}
const shot = (page: Page, file: string) => page.screenshot({ path: file, type: 'jpeg', quality: 80, timeout: 90000 }).catch(() => {});

/** Scroll so the shelf's first family sits under the top bar (the rows the phase changes), then let the drift settle. */
const TO_SHELF = `(() => { const s = document.querySelector('[data-shelf-list]'); const sec = s && s.closest('section'); if (!sec) return -1;
  const y = sec.getBoundingClientRect().top + window.scrollY - 120; window.scrollTo(0, y); return Math.round(y); })()`;

async function pics(browser: Browser, p: People, sides: number[], runs: number, tiers: string[], out: string) {
  const rows: unknown[] = [];
  for (let r = 1; r <= runs; r++) for (const tid of tiers) for (const s of sides) {
    const t = TIERS[tid];
    const { ctx, page } = await context(browser, t, p, 'solo');
    const tag = `s${s}-r${r}-${tid}`;
    await page.goto(`${originOf(s)}/play`, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await shot(page, join(out, `pics-${tag}-play-top.jpg`));
    const y = await page.evaluate(TO_SHELF);
    await page.waitForTimeout(1500);
    await shot(page, join(out, `pics-${tag}-play-shelf.jpg`));
    const arts = await page.evaluate(`[...document.querySelectorAll('[data-row-art]')].length`);
    const backdrop = await page.evaluate(`!!document.querySelector('[data-menu-backdrop]')`);
    await page.goto(`${originOf(s)}/train`, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    await page.evaluate(`window.scrollTo(0, 420)`); await page.waitForTimeout(1200);
    await shot(page, join(out, `pics-${tag}-train-scroll.jpg`));
    rows.push({ side: s, run: r, tier: tid, shelfY: y, arts, backdrop });
    console.log(`pics ${tag} shelfY ${y} arts ${arts} backdrop ${backdrop}`);
    await ctx.close();
  }
  return rows;
}

/** A touch fling down the page and back, through the browser's own gesture (CDP), with every animation frame's delta kept. */
async function scrollFrames(page: Page): Promise<{ n: number; p50: number; p95: number; over50: number }> {
  await page.evaluate(`(() => { window.__dsF = []; let last = 0; const f = (t) => { if (last) window.__dsF.push(t - last); last = t; if (window.__dsF.length < 2000) requestAnimationFrame(f); }; requestAnimationFrame(f); })()`);
  const cdp = await page.context().newCDPSession(page);
  for (const dy of [-1400, 1400]) {
    await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 600, yDistance: dy, speed: 900, gestureSourceType: 'touch', repeatCount: 1 }).catch(() => {});
  }
  const d = (await page.evaluate(`window.__dsF.splice(0)`)) as number[];
  const s = [...d].sort((a, b) => a - b);
  const q = (x: number) => (s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(x * s.length))] * 10) / 10 : -1);
  return { n: s.length, p50: q(0.5), p95: q(0.95), over50: s.filter((x) => x > 50).length };
}

async function perf(browser: Browser, p: People, sides: number[], runs: number, out: string) {
  const rows: Record<string, unknown>[] = [];
  for (let r = 1; r <= runs; r++) for (const s of sides) for (const [id, path, who] of [['play', '/play', 'solo'], ['home', '/', 'anon']] as const) {
    const { ctx, page } = await context(browser, TIERS.phone, p, who);
    await page.goto(`${originOf(s)}${path}`, { waitUntil: 'load', timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(8000);
    const base = (await page.evaluate(`(() => { const f = performance.getEntriesByType('paint').find((e) => e.name === 'first-contentful-paint');
      return { fcpMs: f ? Math.round(f.startTime) : null, cls: Math.round(window.__dsCls * 10000) / 10000, docH: document.documentElement.scrollHeight,
        hScroll: document.documentElement.scrollWidth > innerWidth + 1 }; })()`)) as Record<string, unknown>;
    const scroll = await scrollFrames(page);
    const row = { side: s, run: r, page: id, ...base, scroll };
    rows.push(row);
    console.log(`perf s${s} r${r} ${id} fcp ${base.fcpMs} cls ${base.cls} scroll p50 ${scroll.p50} p95 ${scroll.p95} >50ms ${scroll.over50}/${scroll.n}`);
    await ctx.close();
  }
  return rows;
}

async function cards(browser: Browser, p: People, sides: number[], runs: number, tiers: string[], out: string) {
  const rows: unknown[] = [];
  for (let r = 1; r <= runs; r++) for (const tid of tiers) for (const s of sides) for (const [id, path] of [['onevone', '/play/onevone?perf=off'], ['venice', '/play/venice?perf=off']] as const) {
    const { ctx, page } = await context(browser, TIERS[tid], p, 'solo');
    await page.goto(`${originOf(s)}${path}`, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(3500);
    const tag = `s${s}-r${r}-${tid}-${id}`;
    await shot(page, join(out, `cards-${tag}-loading.jpg`));
    const depth = await page.evaluate(`[...document.querySelectorAll('[data-card-depth]')].map((e) => e.getAttribute('data-card-depth')).join(',')`);
    rows.push({ side: s, run: r, tier: tid, id, depth });
    console.log(`cards ${tag} depth ${depth}`);
    await ctx.close();
  }
  return rows;
}

async function ready(browser: Browser, p: People, sides: number[], runs: number) {
  const rows: unknown[] = [];
  for (let r = 1; r <= runs; r++) for (const s of sides) for (const [id, path] of [['onevone', '/play/onevone?perf=off'], ['tennis', '/play/tennis?perf=off']] as const) {
    const { ctx, page } = await context(browser, TIERS.phone, p, 'solo');
    const t0 = Date.now();
    await page.goto(`${originOf(s)}${path}`, { waitUntil: 'load', timeout: 120000 }).catch(() => {});
    const ok = await page.waitForSelector('[data-splash-phase="ready"]', { timeout: 300000 }).then(() => true).catch(() => false);
    const readyS = ok ? Math.round((Date.now() - t0) / 100) / 10 : null;
    const cls = await page.evaluate(`Math.round(window.__dsCls * 10000) / 10000`).catch(() => null);
    rows.push({ side: s, run: r, id, readyS, cls });
    console.log(`ready s${s} r${r} ${id} ${readyS}s cls ${cls}`);
    await ctx.close();
  }
  return rows;
}

async function end(browser: Browser, p: People, sides: number[], runs: number, tiers: string[], out: string) {
  const rows: unknown[] = [];
  for (let r = 1; r <= runs; r++) for (const tid of tiers) for (const s of sides) {
    const t = TIERS[tid];
    const { ctx, page } = await context(browser, t, p, 'solo');
    const t0 = Date.now();
    await page.goto(`${originOf(s)}/play/threepoint?perf=off`, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
    let ended = false;
    if (await page.waitForSelector('[data-splash-phase="ready"]', { timeout: 240000 }).then(() => true).catch(() => false)) {
      const b = await page.locator('[data-splash-phase="ready"] button').filter({ hasText: /tap to start|^start$/i }).first().boundingBox().catch(() => null);
      if (b) { if (t.touch) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }
      const until = Date.now() + 160000;
      let i = 0;
      while (!ended && Date.now() < until) {
        // shoot: the shot button (touch) or the shot key, held and released
        if (t.touch) await page.touchscreen.tap(Math.round(t.vw * 0.85), Math.round(t.vh * 0.8)).catch(() => {});
        else { await page.keyboard.down(i % 2 ? 'Space' : 'j').catch(() => {}); await sleep(450); await page.keyboard.up(i % 2 ? 'Space' : 'j').catch(() => {}); }
        i++; await sleep(700);
        if (i % 4 === 0) ended = (await page.evaluate(`!!document.querySelector('[data-end-screen]')`).catch(() => false)) as boolean;
      }
    }
    if (ended) { await page.waitForSelector('[data-end-screen][data-reveal="done"]', { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(1500); }
    const tag = `s${s}-r${r}-${tid}`;
    await shot(page, join(out, `end-${tag}.jpg`));
    const depth = await page.evaluate(`document.querySelector('[data-end-depth]')?.getAttribute('data-end-depth') ?? '0'`).catch(() => null);
    rows.push({ side: s, run: r, tier: tid, ended, depth, wallS: Math.round((Date.now() - t0) / 1000) });
    console.log(`end ${tag} ended ${ended} depth ${depth} ${Math.round((Date.now() - t0) / 1000)}s`);
    await ctx.close();
  }
  return rows;
}

/** ui.courtHeaderName: the game header's venue line on each court (the text the page prints) and the layout shift, at 3.5 s. */
const HEADER_ROUTES = [
  ['onevone-venice', '/play/onevone?perf=off&location=venice', 'Venice Beach Court'],
  ['onevone-canopy', '/play/onevone?perf=off&location=canopy', 'Canopy Court'],
  ['onevone-blossom', '/play/onevone?perf=off&location=blossom', 'Blossom Park'],
  ['onevone-orbit', '/play/onevone?perf=off&location=orbit', 'Orbit'],
  ['onevone-rooftop', '/play/onevone?perf=off&location=rooftop', 'Night Rooftop'],
  ['threepoint-blossom', '/play/threepoint?perf=off&location=blossom', 'Blossom Park'],
  ['tennis-canopy', '/play/tennis?perf=off&location=canopy', 'Venice Tennis Court'],   // control: not a court-pick mode
] as const;
async function header(browser: Browser, p: People, sides: number[], runs: number, tiers: string[], out: string) {
  const rows: unknown[] = [];
  for (let r = 1; r <= runs; r++) for (const tid of tiers) for (const s of sides) for (const [id, path, want] of HEADER_ROUTES) {
    const { ctx, page } = await context(browser, TIERS[tid], p, 'solo');
    await page.goto(`${originOf(s)}${path}`, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(3500);
    const got = await page.evaluate(`(() => { const h = document.querySelector('header h1'); const p = h && h.parentElement && h.parentElement.querySelector('p'); return p ? p.textContent : null; })()`).catch(() => null);
    const cls = await page.evaluate(`Math.round(window.__dsCls * 10000) / 10000`).catch(() => null);
    const tag = `s${s}-r${r}-${tid}-${id}`;
    if (r === 1 || tid === 'phone') await shot(page, join(out, `header-${tag}.jpg`));
    rows.push({ side: s, run: r, tier: tid, id, want, got, ok: got === want, cls });
    console.log(`header ${tag}: "${got}" ${got === want ? 'ok' : `WANT "${want}"`} cls ${cls}`);
    await ctx.close();
  }
  return rows;
}

/** Under reduced motion every drifting layer is still (the computed animation is none). */
async function motion(browser: Browser, p: People, sides: number[]) {
  const rows: unknown[] = [];
  for (const s of sides) for (const [id, path] of [['play', '/play'], ['onevone', '/play/onevone?perf=off'], ['venice', '/play/venice?perf=off']] as const) {
    for (const rm of ['no-preference', 'reduce'] as const) {
      const { ctx, page } = await context(browser, TIERS.portrait, p, 'solo', rm);
      await page.goto(`${originOf(s)}${path}`, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
      await page.waitForTimeout(3500);
      // the start card's picture drifts only once READY is up (nothing moves during a load): read it then
      if (id === 'onevone') {
        const still = await page.evaluate(`[...document.querySelectorAll('.fel-card-drift')].map((e) => getComputedStyle(e).animationName).join(',')`).catch(() => null);
        rows.push({ side: s, id: 'onevone-loading', reducedMotion: rm, anim: still });
        console.log(`motion s${s} onevone-loading ${rm}: ${still || '(no layer)'}`);
        await page.waitForSelector('[data-splash-phase="ready"]', { timeout: 240000 }).catch(() => {});
      }
      const anim = await page.evaluate(`[...document.querySelectorAll('.fel-menu-drift, .fel-card-drift')].map((e) => getComputedStyle(e).animationName).join(',')`).catch(() => null);
      rows.push({ side: s, id, reducedMotion: rm, anim });
      console.log(`motion s${s} ${id} ${rm}: ${anim || '(no layer)'}`);
      await ctx.close();
    }
  }
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2];
  const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
  const job = arg('job') ?? 'pics';
  const sides = (arg('sides') ?? '0,1,2').split(',').map(Number);
  const runs = Number(arg('runs') ?? 3);
  const tiers = (arg('tiers') ?? 'portrait,landscape,desktop').split(',');
  mkdirSync(out, { recursive: true });
  dbUp();
  const servers: ChildProcess[] = [];
  const stopAll = () => { for (const c of servers) { try { if (c.pid) process.kill(c.pid); } catch { /* gone */ } } };
  process.on('exit', stopAll);
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.once(sig, () => { stopAll(); process.exit(143); });
  try {
    // side 0 always runs: the rig signs its people in through ES_PORT (= side 0), which the hold script sets
    for (const s of [...new Set([0, ...sides])]) servers.push(await serveSide(s, join(out, `server-${s}.log`)));
    const p = await makePeople();
    const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--ignore-gpu-blocklist'] });
    const t0 = Date.now();
    const res = job === 'pics' ? await pics(browser, p, sides, runs, tiers, out)
      : job === 'perf' ? await perf(browser, p, sides, runs, out)
      : job === 'cards' ? await cards(browser, p, sides, runs, tiers, out)
      : job === 'ready' ? await ready(browser, p, sides, runs)
      : job === 'end' ? await end(browser, p, sides, runs, tiers, out)
      : job === 'header' ? await header(browser, p, sides, runs, tiers, out)
      : await motion(browser, p, sides);
    writeFileSync(join(out, `${job}-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.json`), JSON.stringify(res, null, 1));
    console.log(`${job} done in ${Math.round((Date.now() - t0) / 1000)} s`);
    await browser.close();
  } finally { stopAll(); }
}
