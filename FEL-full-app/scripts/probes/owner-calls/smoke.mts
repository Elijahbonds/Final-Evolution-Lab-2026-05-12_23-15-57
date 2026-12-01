// OWNER-CALLS smoke (lane/owner-calls, 2026-12-01): after the owner's switches went ON, do the main pages still come up on a
// production build? The every-screen rig's real app (`next build` + `next start`, a throwaway Postgres; scripts/every-screen/rig.mts),
// an upright phone (390 x 844, DPR 2, touch), no CPU throttle. Per page: the document's HTTP status, page errors, console errors,
// and for a game whether it reached its READY / play state. Read-only apart from the rig's own sign-ins.
//   ES_PORT=3983 ES_DIST=.next-owner-calls ES_PG_PORT=55593 ES_PG_DIR=... ES_OUT=<dir>/es-state \
//   /home/user/wt/gate-run.sh 1500 npx tsx scripts/probes/owner-calls/smoke.mts <outDir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { ORIGIN, dbUp, people as makePeople, serve, storageState, type Person } from '../../every-screen/rig.mts';

type Kind = 'page' | 'game' | 'arena' | 'hub' | 'adventure';
const PAGES: { id: string; path: string; who: Person; kind: Kind }[] = [
  { id: 'home', path: '/', who: 'anon', kind: 'page' },
  { id: 'try', path: '/try', who: 'anon', kind: 'page' },
  { id: 'play', path: '/play', who: 'solo', kind: 'page' },
  { id: 'arena', path: '/play/arena', who: 'solo', kind: 'arena' },
  { id: 'arena-threes', path: '/play/arena?sport=threes', who: 'solo', kind: 'arena' },
  { id: 'venice', path: '/play/venice', who: 'solo', kind: 'hub' },
  { id: 'story', path: '/play/adventure', who: 'solo', kind: 'adventure' },
  { id: 'onevone', path: '/play/onevone', who: 'solo', kind: 'game' },
  { id: 'threevthree', path: '/play/threevthree', who: 'solo', kind: 'game' },
];

const out = process.argv[2] ?? '/tmp/owner-calls-smoke';
mkdirSync(out, { recursive: true });
const only = process.argv.find((a) => a.startsWith('--only='))?.split('=')[1]?.split(',');
dbUp();
const stop = await serve(join(out, 'server.log'));
const results: Record<string, unknown>[] = [];
try {
  const p = await makePeople();
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  for (const r of PAGES.filter((x) => !only || only.includes(x.id))) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: storageState(p, r.who) });
    const page = await ctx.newPage();
    const errors: string[] = [], consoleErr: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error' && consoleErr.length < 10) consoleErr.push(m.text().slice(0, 200)); });
    // the harness's 20 s load watchdog is a phone-on-a-network guard; software GL on a shared box can take longer
    await page.addInitScript(`(() => { const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a); })()`);
    const t0 = Date.now();
    const resp = await page.goto(ORIGIN + r.path, { waitUntil: 'load', timeout: 90000 }).catch((e) => { errors.push('goto: ' + String(e).slice(0, 160)); return null; });
    const res: Record<string, unknown> = { id: r.id, path: r.path, status: resp?.status() ?? null, finalUrl: page.url().replace(ORIGIN, '') };
    let ok: boolean;
    if (r.kind === 'page') {
      await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
      ok = (resp?.status() ?? 500) < 400;
    } else if (r.kind === 'game') {
      ok = await page.waitForSelector('[data-splash-phase="ready"]', { timeout: 180000 }).then(() => true).catch(() => false);
    } else if (r.kind === 'arena') {
      ok = await page.waitForSelector('[data-testid="arena-score"]', { timeout: 180000 }).then(() => true).catch(() => false);
    } else if (r.kind === 'hub') {
      ok = await page.waitForFunction(`!/Heading to the courts|Sailing to the coast/.test(document.body.innerText) && !!document.querySelector('canvas')`, undefined, { timeout: 180000 }).then(() => true).catch(() => false);
    } else {
      ok = await page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 180000 }).then(() => true).catch(() => false);
    }
    res.reached = ok; res.sec = Math.round((Date.now() - t0) / 100) / 10;
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(out, `smoke-${r.id}.jpg`), type: 'jpeg', quality: 70, timeout: 60000 }).catch(() => {});
    res.errors = errors; res.consoleErrors = consoleErr;
    results.push(res);
    console.log(`${r.id} status ${res.status} reached ${ok} ${res.sec}s pageErrors ${errors.length} consoleErrors ${consoleErr.length}${errors.length ? ' | ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }
  await browser.close();
} finally { stop(); }
writeFileSync(join(out, 'smoke.json'), JSON.stringify(results, null, 1));
