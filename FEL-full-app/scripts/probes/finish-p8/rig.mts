// finish-p8 (2026-12-15): publish without a deploy, proved end to end on the rig against the REAL handlers
// (lib/nexus-studio/livePublish.ts) and the in-memory store (lib/nexus-studio/publicationStore.ts memoryPublicationStore).
//
// One node process holds the store and serves, on one origin:
//   /index.html                    the REAL /studio page module (the studio-easy bundle, built --prod), signed in as the owner
//   /play/tennis?variant=tiebreak  the game page (./game-entry.tsx: the real PlayLayout, GameShell, TennisLoader, the splash)
//   /api/studio/publish[/unpublish|/restore]  the REAL write handlers, the caller's role from the rig's role table
//   /api/nexus/published           the REAL players' feed
// The live-publish switch is the page's process.env (the bundles read NEXT_PUBLIC_NEXUS_LIVE_PUBLISH at run time), so the
// same bundles run switch on and switch off.
//
// What it does, in one gate hold: the game's splash before anything is published; the Studio at 390 × 844 (scrollWidth on
// arrival, on each track, with the Publish panel open, and after each press); Publish live; the game's splash again (the time
// from the press to the splash showing the venue); Publish a second version and the one-tap Undo; Unpublish; Restore previous;
// the server gate refusing a venue on the court and a non-owner's publish; the switch off (no feed request, the shipped list).
// Optional: the same handler sequence against the raw-SQL adapter on a local throwaway Postgres (--pg=<url>).
//
//   npx tsx scripts/probes/_studio-easy-probe.mts <out> p8 --build-only --prod        # the Studio bundle → <out>/.build-p8
//   node scripts/probes/finish-p8/game-build.mjs <out>/game                            # the game bundle
//   /home/user/wt/gate-run.sh 900 npx tsx scripts/probes/finish-p8/rig.mts <out> --port=3969 [--pg=<url>]
// Writes <out>/evidence/{rig.json, *.jpg}.
import { createServer, type IncomingMessage } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { chromium, type Page } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import * as liveNs from '../../../lib/nexus-studio/livePublish.ts';
import * as storeNs from '../../../lib/nexus-studio/publicationStore.ts';
import * as exportNs from '../../../lib/nexus-studio/exportVenue.ts';
import * as helpersNs from '../../../tests/helpers/nexusStudio.ts';

const live = ((liveNs as { default?: unknown }).default ?? liveNs) as typeof liveNs;
const stores = ((storeNs as { default?: unknown }).default ?? storeNs) as typeof storeNs;
const exp = ((exportNs as { default?: unknown }).default ?? exportNs) as typeof exportNs;
const helpers = ((helpersNs as { default?: unknown }).default ?? helpersNs) as typeof helpersNs;

const ROOT = resolve(import.meta.dirname, '../../..');
const args = process.argv.slice(2);
const flag = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const OUT_ROOT = resolve(args.find((a) => !a.startsWith('--')) ?? join(ROOT, '.finish-p8'));
const STUDIO = join(OUT_ROOT, '.build-p8');
const GAME = join(OUT_ROOT, 'game');
const EVID = join(OUT_ROOT, 'evidence');
mkdirSync(EVID, { recursive: true });
const report: Record<string, unknown> = { at: new Date().toISOString() };
const log = (k: string, v: unknown) => { report[k] = v; console.log(k, typeof v === 'string' ? v : JSON.stringify(v)); };

// ── the server: real handlers, the in-memory store, a role table ─────────────────────────────────────────────────────
const store = stores.memoryPublicationStore();
const ROLES: Record<string, string> = { u_owner: 'founder', u_admin: 'admin', u_player: 'user' };
const who = (req: IncomingMessage) => /(?:^|;\s*)rig_user=(\w+)/.exec(req.headers.cookie ?? '')?.[1] ?? null;
const deps = (userId: string | null): liveNs.WriteDeps => ({
  enabled: true, store, userId, audienceOk: async (id) => ROLES[id] === 'founder' || ROLES[id] === 'admin',
});
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2', '.env': 'application/octet-stream', '.hdr': 'application/octet-stream', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const apiLog: Array<{ t: number; method: string; path: string; status: number; who: string | null }> = [];
const bodyOf = (req: IncomingMessage) => new Promise<string>((r) => { let s = ''; req.on('data', (c) => { s += c; }); req.on('end', () => r(s)); });

const server = createServer(async (req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (p.startsWith('/api/')) {
    const u = who(req);
    let a: liveNs.Answer;
    if (p === '/api/nexus/published') a = await live.feedHandler({ enabled: true, store });
    else if (p === '/api/studio/publish' && req.method === 'POST') a = await live.publishHandler(deps(u), await bodyOf(req));
    else if (p === '/api/studio/publish' && req.method === 'GET') a = await live.listHandler(deps(u));
    else if (p === '/api/studio/publish/unpublish') a = await live.unpublishHandler(deps(u), await bodyOf(req));
    else if (p === '/api/studio/publish/restore') a = await live.restoreHandler(deps(u), await bodyOf(req));
    else if (p === '/api/ai/status') a = { status: 200, body: { coach: 'coming_soon', studio: 'coming_soon' } };
    else a = { status: 404, body: { error: 'not_found' } };
    if (p.startsWith('/api/studio/publish') || p === '/api/nexus/published') apiLog.push({ t: Date.now(), method: req.method ?? '', path: p, status: a.status, who: u });
    res.writeHead(a.status, { 'content-type': 'application/json', ...(a.headers ?? {}) }).end(JSON.stringify(a.body));
    return;
  }
  const game = p.startsWith('/play/') ? join(GAME, 'index.html') : p.startsWith('/__game/') ? join(GAME, p.slice(8)) : null;
  const file = game ?? (p.startsWith('/__fonts/') ? join(ROOT, 'app/fonts', p.slice(9)) : existsSync(join(STUDIO, p)) && p !== '/' ? join(STUDIO, p) : join(ROOT, 'public', p));
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise<void>((r) => server.listen(Number(flag('port') ?? 0), '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
log('origin', ORIGIN);

// ── the browser ──────────────────────────────────────────────────────────────────────────────────────────────────────
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? chromiumExe(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const env = (on: boolean) => `globalThis.process = { env: { NODE_ENV: 'production'${on ? ", NEXT_PUBLIC_NEXUS_LIVE_PUBLISH: '1'" : ''} } };`;
async function context(user: string, on: boolean, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: false });
  await ctx.addCookies([{ name: 'rig_user', value: user, url: ORIGIN }]);
  await ctx.addInitScript(env(on));
  return ctx;
}
const shot = (page: Page, name: string) => page.screenshot({ path: join(EVID, `${name}.jpg`), type: 'jpeg', quality: 72, timeout: 120000 }).then(() => `${name}.jpg`, (e) => `✗ ${name}: ${String(e).split('\n')[0]}`);
const width = (page: Page) => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth, bodyScroll: document.body.scrollWidth }));

/** The game's splash: the place list the page built, the picked chip, the Restore button, the runtime's pick. */
async function splash(page: Page, label: string) {
  const t0 = Date.now();
  await page.goto(`${ORIGIN}/play/tennis?variant=tiebreak`, { timeout: 120000 });
  const ok = await page.waitForFunction(() => {
    const chips = Array.from(document.querySelectorAll('button[aria-pressed]')).filter((b) => /—/.test(b.getAttribute('aria-label') ?? ''));
    return chips.length > 0;
  }, null, { timeout: 240000, polling: 200 }).then(() => true, () => false);
  const state = await page.evaluate(() => {
    const w = window as unknown as Record<string, () => unknown>;
    const chips = Array.from(document.querySelectorAll('button[aria-pressed]')).filter((b) => /—/.test(b.getAttribute('aria-label') ?? ''));
    return {
      places: typeof w.__places === 'function' ? w.__places() : null,
      chips: chips.map((b) => ({ text: (b.textContent ?? '').trim(), picked: b.getAttribute('aria-pressed') === 'true' })),
      restore: (document.querySelector('[data-testid=place-restore]')?.textContent ?? '').trim() || null,
      liveSource: typeof w.__liveSource === 'function' ? w.__liveSource() : null,
      pick: typeof w.__studioPick === 'function' ? w.__studioPick() : null,
      feedAsks: (window as unknown as { __feedAsks?: number }).__feedAsks ?? null,
      scrollWidth: document.documentElement.scrollWidth, innerWidth,
    };
  });
  const pic = await shot(page, `game-${label}`);
  return { label, splashShown: ok, ms: Date.now() - t0, ...state, pic };
}

const studioCtx = await context('u_owner', true);
const studio = await studioCtx.newPage();
const errors: string[] = [];
studio.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
const gameCtx = await context('u_player', true);
const game = await gameCtx.newPage();
game.on('pageerror', (e) => errors.push(`game: ${String(e).slice(0, 200)}`));

const steps: unknown[] = [];
const widths: Array<{ at: string; scrollWidth: number; innerWidth: number }> = [];
try {
  // 1. the game before anything is published
  steps.push(await splash(game, '0-before'));

  // 2. the Studio at 390 × 844
  await studio.goto(`${ORIGIN}/index.html?fresh=1`, { timeout: 120000 });
  await studio.waitForFunction('document.body.dataset.a11yReady || document.body.dataset.a11yError', null, { timeout: 60000 });
  const measure = async (at: string) => { const w = await width(studio); widths.push({ at, scrollWidth: w.scrollWidth, innerWidth: w.innerWidth }); };
  await measure('arrival');
  for (const tab of await studio.locator('[role=tablist][aria-label="Studio tracks"] [role=tab]').all()) {
    const name = ((await tab.textContent()) ?? '').trim();
    await tab.click({ timeout: 15000 }).catch(() => {});
    await studio.waitForTimeout(700);
    await measure(`track ${name}`);
  }
  await studio.locator('[role=tablist][aria-label="Studio tracks"] [role=tab]', { hasText: 'Venues' }).click({ timeout: 15000 });
  await studio.waitForFunction('!!window.__NEXUS_STUDIO__', null, { timeout: 150000, polling: 200 }).catch(() => {});
  const quick = studio.locator('[data-testid=guide-quick]').filter({ visible: true });
  if (await quick.count()) { await quick.first().click({ timeout: 15000 }); await studio.waitForTimeout(1200); }
  // the first-court guide sits over the editor on a phone; a builder closes it with "Keep building" before publishing
  const keep = studio.locator('[data-testid=guide-finish]').filter({ visible: true });
  if (await keep.count()) { await keep.first().click({ timeout: 15000 }); await studio.waitForTimeout(500); }
  await measure('venue made');
  await studio.locator('button[title^="Check the publish gate"]').filter({ visible: true }).first().click({ timeout: 30000 });
  await studio.waitForSelector('[data-testid=publish-panel]', { timeout: 30000 });
  await measure('publish panel open');
  const measureBtn = studio.locator('[data-testid=publish-panel] button:has-text("Measure on Phone")');
  if (await measureBtn.count()) {
    await measureBtn.first().click({ timeout: 15000 });
    await studio.waitForFunction(`!!document.querySelector('[data-testid=publish-phone]') && !/not measured/.test(document.querySelector('[data-testid=publish-phone]').textContent)`, null, { timeout: 180000, polling: 250 });
  }
  await studio.waitForSelector('[data-testid=live-publish-now]', { timeout: 30000 });
  await measure('live controls shown');
  const panelText = async () => ((await studio.locator('[data-testid=publish-panel]').textContent()) ?? '').replace(/\s+/g, ' ').trim();
  const press = async (sel: string, what: string) => {
    const answerSel = '[data-testid=live-ok], [data-testid=live-refused]';
    const before = ((await studio.locator(answerSel).first().textContent({ timeout: 500 }).catch(() => '')) ?? '').trim();
    const t = Date.now();
    await studio.locator(sel).filter({ visible: true }).first().click({ timeout: 30000 });
    // wait for this press's answer, not the one the last press left on screen
    await studio.waitForFunction(([q, old]) => { const el = document.querySelector(q as string); return !!el && (el.textContent ?? '').trim() !== old; }, [answerSel, before], { timeout: 30000, polling: 100 });
    await studio.waitForTimeout(400);
    const okText = ((await studio.locator('[data-testid=live-ok], [data-testid=live-refused]').first().textContent()) ?? '').trim();
    await measure(`after ${what}`);
    return { what, ms: Date.now() - t, answer: okText, status: ((await studio.locator('[data-testid=live-status]').textContent().catch(() => '')) ?? '').trim(), at: Date.now() };
  };
  steps.push({ studioBeforePublish: await panelText(), pic: await shot(studio, 'studio-1-panel') });

  // 3. Publish live, then the splash
  const p1 = await press('[data-testid=live-publish-now]', 'Publish live');
  steps.push({ ...p1, pic: await shot(studio, 'studio-2-published') });
  const s1 = await splash(game, '1-published');
  steps.push({ ...s1, pressToSplashMs: Date.now() - p1.at });

  // 4. a second version, then the one-tap Undo on the line Publish left
  steps.push(await press('[data-testid=live-publish-now]', 'Publish live again (version 2)'));
  steps.push({ undoButton: ((await studio.locator('[data-testid=live-undo]').textContent().catch(() => '')) ?? '').trim(), pic: await shot(studio, 'studio-3-undo-offered') });
  steps.push(await press('[data-testid=live-undo]', 'Undo (one tap)'));

  // 5. Unpublish, and the splash
  steps.push({ ...(await press('[data-testid=live-unpublish]', 'Unpublish')), pic: await shot(studio, 'studio-4-unpublished') });
  steps.push(await splash(game, '2-unpublished'));

  // 6. Restore previous, and the splash
  steps.push({ ...(await press('[data-testid=live-restore]', 'Restore previous')), pic: await shot(studio, 'studio-5-restored') });
  steps.push(await splash(game, '3-restored'));
} catch (e) {
  log('error', String(e).split('\n').slice(0, 3).join(' '));
  await shot(studio, 'studio-error');
}
log('studioWidths', widths);
log('steps', steps);
log('storeRows', store.rows.map((r) => ({ mode: r.mode, venueId: r.venueId, version: r.version, status: r.status, by: r.publishedBy, changedBy: r.changedBy })));

// 7. the server gate and the audience, on the same running handlers (HTTP, as a browser would send them)
const v = helpers.everyKindVenue();
v.objects.push(helpers.placed('decal:tyre', [0, 0, 0]));
const onCourt = exp.exportVenue(v, null, []);
const PHONE = { drawCalls: 65, activeMeshes: 58, textureMb: 53, skinnedBodies: 4 };
const post = async (user: string | null, path: string, b: unknown) => {
  const r = await fetch(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(user ? { cookie: `rig_user=${user}` } : {}) }, body: JSON.stringify(b) });
  return { status: r.status, body: await r.json() };
};
log('gate', {
  onTheCourt: await post('u_owner', '/api/studio/publish', { mode: 'tiebreak', venue: onCourt, phone: PHONE }),
  overBudget: await post('u_owner', '/api/studio/publish', { mode: 'tiebreak', venue: onCourt, phone: { ...PHONE, drawCalls: 9999 } }),
  player: await post('u_player', '/api/studio/publish', { mode: 'tiebreak', venue: onCourt, phone: PHONE }),
  signedOut: await post(null, '/api/studio/publish', { mode: 'tiebreak', venue: onCourt, phone: PHONE }),
});

// 8. the switch off: the same bundles, no feed request, the shipped list
const offCtx = await context('u_player', false);
const off = await offCtx.newPage();
const asksBefore = apiLog.filter((a) => a.path === '/api/nexus/published').length;
const offSplash = await splash(off, '4-switch-off');
log('switchOff', { ...offSplash, feedRequestsDuring: apiLog.filter((a) => a.path === '/api/nexus/published').length - asksBefore });
await offCtx.close();

log('apiLog', apiLog.map((a) => `${a.method} ${a.path} ${a.status} ${a.who ?? '-'}`));
log('pageErrors', errors.slice(0, 20));
await browser.close();
server.close();

// 9. optional: the same handlers on the raw-SQL adapter over a local throwaway Postgres with the proposed table
const pg = flag('pg');
if (pg) {
  const { PrismaClient } = await import('../../../lib/generated/prisma/index.js');
  const db = new PrismaClient({ datasources: { db: { url: pg } } }) as unknown as storeNs.RawTxDb & { $disconnect(): Promise<void> };
  const raw = stores.rawPublicationStore(db);
  const d = (u: string | null): liveNs.WriteDeps => ({ ...deps(u), store: raw });
  const venue = (() => { const x = helpers.everyKindVenue(); x.objects = x.objects.filter((o) => o.type !== 'decal'); x.objects.push(helpers.placed('decal:scuff', [-12, 0, 12])); return exp.exportVenue(x, null, []); })();
  const b = (o: unknown) => JSON.stringify(o);
  live.resetLiveFeedMemo();
  const seq = {
    ready: await raw.ready(),
    publish1: await live.publishHandler(d('u_owner'), b({ mode: 'tiebreak', venue, phone: PHONE })),
    publish2: await live.publishHandler(d('u_admin'), b({ mode: 'tiebreak', venue: { ...venue, name: 'Second' }, phone: PHONE })),
    feedAfterPublish: await live.feedHandler({ enabled: true, store: raw }),
    restore: await live.restoreHandler(d('u_owner'), b({ mode: 'tiebreak', venueId: venue.venueId })),
    unpublish: await live.unpublishHandler(d('u_owner'), b({ mode: 'tiebreak', venueId: venue.venueId })),
    feedAfterUnpublish: await live.feedHandler({ enabled: true, store: raw }),
    player: await live.publishHandler(d('u_player'), b({ mode: 'tiebreak', venue, phone: PHONE })),
    list: await live.listHandler(d('u_owner')),
  };
  const slim = (a: liveNs.Answer) => ({ status: a.status, body: JSON.stringify(a.body).slice(0, 260) });
  log('postgres', Object.fromEntries(Object.entries(seq).map(([k, a]) => [k, typeof a === 'boolean' ? a : slim(a)])));
  await db.$disconnect();
}

writeFileSync(join(EVID, 'rig.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`evidence → ${EVID}`);
