// VENICE ARRIVAL on a deployed site (lane/venice-arrival, 2026-12-01), READ-ONLY: a guest, no sign-in, no forms. Every request that is
// not a GET or HEAD is aborted before it leaves the browser and navigator.sendBeacon is a no-op, so the page's own diagnostics
// (FrameGuard's game_diag) never reach the server. The probe seams are loopback-only, so this reads what any visitor's console
// shows: FrameGuard's [FEL-FRAME] lines (the player off screen: where they were and where the camera was), the [VENICE] lines,
// the page's readiness marker (#fel-ready[data-state]), and pictures at arrival + 0.5 s, 2 s and 5 s.
//
//   /home/user/wt/gate-run.sh 1500 npx tsx scripts/probes/venice-arrival/live.mts
//   ORIGIN=https://final-evolution-lab.web.app (or a local next start)  PATHS=cold,door,court.ones,pier.end,reload  VIEWS=upright,sideways,desktop
//   REPS=5  THROTTLE=4  NET=slow4g|none  HIDE_MS=0 (>0: the tab hidden that long from navigation)  OUT=<dir>  TAG=<name>
import { chromium, type BrowserContextOptions, type Page } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { chromiumExe } from '../_chromium.mts';

const ORIGIN = (process.env.ORIGIN ?? 'https://final-evolution-lab.web.app').replace(/\/$/, '');
const OUT = process.env.OUT ?? '/tmp/venice-arrival-live';
const TAG = process.env.TAG ?? 'live';
const REPS = Math.max(1, Number(process.env.REPS ?? 1));
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const NET = process.env.NET ?? 'slow4g';
const HIDE_MS = Number(process.env.HIDE_MS ?? 0);
const SAMPLE_SEC = Number(process.env.SAMPLE_SEC ?? 9);
fs.mkdirSync(OUT, { recursive: true });

const VIEWS: Record<string, BrowserContextOptions> = {
  upright: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  sideways: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
};
const PATHS = (process.env.PATHS ?? 'cold,door,court.ones,pier.end,reload').split(',').filter(Boolean);
const views = (process.env.VIEWS ?? 'upright').split(',').filter(Boolean);

// The page's console, in page time from navigation: FrameGuard's lines and the readiness marker's changes.
const WATCH = `(() => {
  const W = window; W.__arr = { lines: [], states: [], t0: performance.now() };
  try { navigator.sendBeacon = () => true; } catch {}
  const keep = (t) => { if (/FEL-FRAME|FEL-SPAWN|\\[VENICE\\]|FEL-MODE|render watchdog|FEL-PERF\\] shader/.test(t)) W.__arr.lines.push(Math.round(performance.now() - W.__arr.t0) + ' ' + t.slice(0, 420)); };
  for (const k of ['error', 'warn', 'info', 'log']) { const o = console[k].bind(console); console[k] = (...a) => { try { keep(a.map(String).join(' ')); } catch {} o(...a); }; }
  const look = () => { const el = document.getElementById('fel-ready'); const s = el ? el.dataset.state + ':' + (el.dataset.mode || '') : 'none'; const L = W.__arr.states; if (!L.length || L[L.length - 1][1] !== s) L.push([Math.round(performance.now() - W.__arr.t0), s]); };
  setInterval(look, 50);
})()`;

/** Does the first-visit hint or the walk-up card cover the player? The hub's camera frames the player's chest at the screen's centre
 *  (arrive.mts: the chest projects to the centre on every arrival), so: does either box contain the centre, or the head 12 % above it. */
// (a string: tsx wraps a named function inside a callback with a __name helper the page does not have)
const coverAt = (p: Page) => p.evaluate(`(() => {
  const cx = innerWidth / 2, cy = innerHeight / 2, hy = cy - innerHeight * 0.12;
  const hit = (id) => { const el = document.querySelector('[data-testid="' + id + '"]'); if (!el) return false; const r = el.getBoundingClientRect(); return cx > r.left && cx < r.right && ((cy > r.top && cy < r.bottom) || (hy > r.top && hy < r.bottom)); };
  return { hint: hit('venice-hint'), card: hit('venice-walkup') };
})()`) as Promise<{ hint: boolean; card: boolean }>;
const playingAt = (p: Page) => p.evaluate(() => { const L = (window as unknown as { __arr: { states: Array<[number, string]> } }).__arr.states; const r = L.find((x) => x[1].startsWith('playing:venice_hub')); return r ? r[0] : null; });

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const result: Record<string, unknown> = {};
try {
  for (let rep = 1; rep <= REPS; rep++) for (const view of views) for (const how of PATHS) {
    const name = `${view}:${how}#${rep}`;
    const ctx = await browser.newContext(VIEWS[view]);
    const watchdog = setTimeout(() => { console.log(`${name}: watchdog`); void ctx.close().catch(() => {}); }, Number(process.env.RUN_MS ?? 420000));
    const aborted: string[] = [];
    try {
      // READ-ONLY: nothing but GET / HEAD leaves the browser
      await ctx.route('**/*', (r) => { const m = r.request().method(); if (m === 'GET' || m === 'HEAD') return r.continue(); aborted.push(`${m} ${new URL(r.request().url()).pathname}`); return r.abort(); });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
      await page.addInitScript(WATCH);
      if (HIDE_MS > 0) await page.addInitScript(`(() => { let hidden = true; Object.defineProperty(document, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible', configurable: true }); Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true });
        window.__show = () => { hidden = false; document.dispatchEvent(new Event('visibilitychange')); }; })()`);
      if (process.env.ACT === 'hide') await page.addInitScript(`(() => { let hidden = false; Object.defineProperty(document, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible', configurable: true }); Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true });
        window.__setHidden = (b) => { hidden = b; document.dispatchEvent(new Event('visibilitychange')); }; })()`);
      const cdp = await ctx.newCDPSession(page);
      if (THROTTLE > 1 && view !== 'desktop') await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
      if (NET === 'slow4g') { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 }); }
      const t0 = Date.now();
      if (how === 'door') {
        await page.goto(`${ORIGIN}/play`, { waitUntil: 'domcontentloaded', timeout: 180000 });
        const door = page.getByTestId('play-venice-entry');
        await door.waitFor({ timeout: 120000 });
        await door.click({ timeout: 60000 });
        await page.waitForURL((u) => u.pathname === '/play/venice', { timeout: 120000 });
      } else if (how === 'reload') {
        await page.goto(`${ORIGIN}/play/venice`, { waitUntil: 'domcontentloaded', timeout: 180000 });
        await page.waitForFunction(() => document.getElementById('fel-ready')?.dataset.state === 'playing', null, { timeout: 240000 });
        await page.waitForTimeout(3000);
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 180000 });
      } else {
        await page.goto(`${ORIGIN}/play/venice${how === 'cold' ? '' : `?spot=${how}`}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      }
      if (HIDE_MS > 0) { await page.waitForTimeout(HIDE_MS); await page.evaluate('window.__show && window.__show()'); }
      await page.waitForFunction(() => { const s = document.getElementById('fel-ready')?.dataset.state; return s === 'playing' || s === 'failed'; }, null, { timeout: 300000 });
      const loadSec = (Date.now() - t0) / 1000;
      const at0 = await playingAt(page);
      const shots: string[] = [];
      if (process.env.ACT === 'jump') {
        // a standing jump: the touch deck's JUMP tapped, nothing else touched; pictures 0.3 s and 1 s after each of 3 taps
        await page.waitForTimeout(1000);
        const jumpBtn = view === 'desktop' ? null : page.getByText('JUMP', { exact: true });
        for (let j = 0; j < 3; j++) {
          if (jumpBtn) await jumpBtn.tap({ timeout: 30000 }).catch((e) => console.log('tap failed', String(e).slice(0, 120)));
          else await page.keyboard.press('Space');
          for (const at of [0.3, 1]) {
            await page.waitForTimeout(at === 0.3 ? 300 : 700);
            if (rep === 1 || process.env.ALL_SHOTS === '1') { const f = path.join(OUT, `${TAG}-${view}-${how}-r${rep}-jump${j + 1}-${at}s.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 70, timeout: 120000 }).catch(() => {}); shots.push(f); }
          }
          await page.waitForTimeout(800);
        }
      }
      const covers: Array<Record<string, unknown>> = [];
      let hide: Record<string, unknown> | null = null;
      if (process.env.ACT === 'hide') {
        // a phone switched to another app for 3 s once the hub is playing, then back: what is on screen, and does a tap bring the controls back
        await page.waitForTimeout(1000);
        await page.evaluate('window.__setHidden(true)');
        await page.waitForTimeout(3000);
        await page.evaluate('window.__setHidden(false)');
        await page.waitForTimeout(2000);
        const pausedText = page.getByText('PAUSED — TAP TO RESUME');
        const deck = () => page.getByText('JUMP', { exact: true }).isVisible().catch(() => false);
        hide = { pauseScreen: await pausedText.isVisible().catch(() => false), deckWhilePaused: await deck() };
        if (rep === 1) { const f = path.join(OUT, `${TAG}-${view}-${how}-r${rep}-back.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 70, timeout: 120000 }).catch(() => {}); shots.push(f); }
        if (hide.pauseScreen) await pausedText.tap({ timeout: 30000 }).catch(() => {}); else await page.touchscreen.tap(195, 500).catch(() => {});
        await page.waitForTimeout(2500);
        hide.deckAfterTap = await deck();
        hide.pauseScreenAfterTap = await pausedText.isVisible().catch(() => false);
        if (rep === 1) { const f = path.join(OUT, `${TAG}-${view}-${how}-r${rep}-after-tap.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 70, timeout: 120000 }).catch(() => {}); shots.push(f); }
        console.log(name, 'hide', JSON.stringify(hide));
      }
      for (const at of process.env.ACT === 'jump' || process.env.ACT === 'hide' ? [] : [0.5, 2, 5]) {
        await page.waitForFunction(([a, s]) => performance.now() - (window as unknown as { __arr: { t0: number } }).__arr.t0 >= (a as number) + (s as number) * 1000, [at0 ?? 0, at], { timeout: 60000 }).catch(() => {});
        if (rep === 1 || process.env.ALL_SHOTS === '1') { const f = path.join(OUT, `${TAG}-${view}-${how}-r${rep}-${at}s.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 70, timeout: 120000 }).catch(() => {}); shots.push(f); }
        covers.push({ at, ...(await coverAt(page)) });
      }
      await page.waitForFunction(([a, s]) => performance.now() - (window as unknown as { __arr: { t0: number } }).__arr.t0 >= (a as number) + (s as number) * 1000, [at0 ?? 0, SAMPLE_SEC], { timeout: 60000 }).catch(() => {});
      const a = await page.evaluate(() => (window as unknown as { __arr: { lines: string[]; states: Array<[number, string]> } }).__arr);
      const frame = a.lines.filter((l) => /FEL-FRAME/.test(l));
      const coveredAny = covers.some((c) => c.hint || c.card);
      console.log(name, 'covers', JSON.stringify(covers));
      result[name] = { covers, coveredAny, hide, url: page.url(), loadSec, playingAtMs: at0, states: a.states, frameGuard: frame, lines: a.lines.slice(0, 30), errors: errors.slice(0, 4), aborted: aborted.slice(0, 10), shots };
      console.log(name, JSON.stringify({ loadSec, playingAtMs: at0, frameGuard: frame.length, first: frame[0]?.slice(0, 300) ?? null }));
    } catch (e) { result[name] = { error: String((e as Error).message ?? e).slice(0, 300) }; console.log(`${name} FAILED ${(result[name] as { error: string }).error}`); }
    clearTimeout(watchdog);
    await ctx.close().catch(() => {});
    fs.writeFileSync(path.join(OUT, `${TAG}.json`), JSON.stringify(result, null, 1));
  }
} finally {
  await browser.close();
}
