// NEXUS ⇄ HUB (docs/NEXUS-HUB.md): "Paste from Hub" driven in the real Studio, in headless Chromium — paste an agent's reply,
// read the review, Apply, see it in the venue, Undo. No server and no model: the Studio is bundled through the a11y rig
// (scripts/a11y/rig.mts, as scripts/probes/_studio-easy-probe.mts does) and every /api/ call is answered 404 or "AI off", so
// the run also shows the panel works with the AI builder switched off. Every request the page makes is recorded.
//
//   npx tsx scripts/probes/nexus-hub/paste-probe.mts <outDir>
// Writes <outDir>/{1-review-venue,2-applied-venue,3-undone,4-review-game,5-applied-game}.png (deviceScaleFactor 2) and result.json.
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { buildRig } from '../../a11y/rig.mts';

const ROOT = resolve(import.meta.dirname, '../../..');
const OUT = resolve(process.argv[2] ?? join(ROOT, '.nexus-hub-probe'));
const BUILD = join(OUT, '.build');
mkdirSync(OUT, { recursive: true });
await buildRig(BUILD, { entry: join(ROOT, 'scripts/probes/nexus-hub/entry.tsx'), fontBase: '/__fonts', external: ['@mediapipe/tasks-vision'] });
console.log(`built → ${BUILD}`);

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2', '.env': 'application/octet-stream', '.hdr': 'application/octet-stream', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (p.startsWith('/api/')) { res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"not_found"}'); return; }
  const file = p.startsWith('/__fonts/') ? join(ROOT, 'app/fonts', p.slice(9)) : existsSync(join(BUILD, p)) && p !== '/' ? join(BUILD, p) : join(ROOT, 'public', p);
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const VENUE = readFileSync(join(ROOT, 'drafts/examples/hub-venue-restyle.reply.md'), 'utf8');
const GAME = readFileSync(join(ROOT, 'drafts/examples/hub-made-game.reply.md'), 'utf8');
const DOC = `JSON.parse(localStorage.getItem('fel.nexusStudio.v1') || 'null')`;
const STATE = `(() => { const p = ${DOC}; if (!p) return null; const v = p.venues.find((x) => x.id === p.activeVenueId); return { venues: p.venues.length, active: v.name, target: v.base.target, mood: v.mood, objects: v.objects.length, scripts: p.scripts.length, modes: (p.modes || []).map((m) => m.name) }; })()`;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? chromiumExe(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const api: string[] = [], outside: string[] = [], errors: string[] = [];
page.on('request', (r) => { const u = new URL(r.url()); if (u.origin !== ORIGIN) outside.push(r.url()); else if (u.pathname.startsWith('/api/')) api.push(`${r.method()} ${u.pathname}`); });
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.route('**/api/ai/status', (r) => r.fulfill({ json: { coach: 'coming_soon', studio: 'coming_soon' } }));   // the AI builder OFF, as production ships it

const steps: Array<{ step: string; ok: boolean; detail?: unknown }> = [];
const note = (step: string, ok: boolean, detail?: unknown) => { steps.push({ step, ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${step}${detail !== undefined ? ` ${JSON.stringify(detail)}` : ''}`); };
const shot = (name: string) => page.screenshot({ path: join(OUT, name), timeout: 120000 });
const waitState = (fn: string, ms = 20000) => page.waitForFunction(fn, null, { timeout: ms, polling: 200 }).then(() => true, () => false);
/** a click that does not wait on animation frames (SwiftShader can starve them: _studio-easy-probe.mts found the same) */
const press = async (sel: string) => { const l = page.locator(sel).filter({ visible: true }).first(); try { await l.click({ timeout: 8000 }); } catch { await l.dispatchEvent('click'); } };

try {
  await page.goto(`${ORIGIN}/index.html?fresh=1`, { timeout: 120000 });
  await page.waitForFunction('document.body.dataset.a11yReady || document.body.dataset.a11yError', null, { timeout: 60000 });
  note('the Studio mounted', !(await page.evaluate('document.body.dataset.a11yError')) && (await page.locator('[data-testid=nexus-studio]').count()) === 1);
  const apiBefore = api.length;

  // ── a venue request ──
  await press('role=tab[name="AI builder"]');
  note('the AI builder track shows "Paste from Hub" (the AI switch is off)', await page.locator('[data-testid=hub-paste-panel]').isVisible());
  await page.locator('[data-testid=hub-paste-text]').fill(VENUE);
  await press('[data-testid=hub-paste-check]');
  await page.locator('[data-testid=hub-paste-review]').waitFor({ timeout: 10000 });
  const applied = await page.locator('[data-testid=hub-paste-applied] li').count();
  note('the review lists what will apply', applied === 15, { applied, issues: await page.locator('[data-testid=hub-paste-issues] li').count() });
  await page.locator('[data-testid=hub-paste-review]').scrollIntoViewIfNeeded().catch(() => {});
  await shot('1-review-venue.png');
  await press('[data-testid=hub-paste-apply]');
  const landed = await waitState(`(() => { const s = ${STATE}; return !!s && s.venues === 2 && s.target === 'volleyball' && s.mood === 'nightGame' && s.objects === 16 && s.scripts === 1; })()`);
  note('Apply: a new Volleyball venue, night mood, 16 objects, 1 script — saved on this device', landed, await page.evaluate(STATE));
  note('the Studio says it is one step', /from the Hub is in a new venue over Volleyball.*as one step — Undo takes it back/.test(await page.locator('[role=status]').first().innerText().catch(() => '')));
  const undoTitle = await page.locator('button[title^="Undo"]').first().getAttribute('title');
  note('the undo button names the request', undoTitle === 'Undo Hub: Night beach volleyball (Ctrl+Z)' || (undoTitle ?? '').startsWith('Undo Hub: Night beach volleyball'), undoTitle);
  await page.waitForTimeout(4000);   // let the 3D view draw the venue
  await shot('2-applied-venue.png');
  await press('button[title^="Undo"]');
  const undone = await waitState(`(() => { const s = ${STATE}; return !!s && s.venues === 1 && s.target === 'tiebreak' && s.objects === 0 && s.scripts === 0; })()`);
  note('Undo: ONE press takes the whole request back (one venue, nothing placed, no script)', undone, await page.evaluate(STATE));
  await page.waitForTimeout(2500);
  await shot('3-undone.png');

  // ── a made-game request ──
  await press('role=tab[name="AI builder"]');
  await page.locator('[data-testid=hub-paste-text]').fill(GAME);
  await press('[data-testid=hub-paste-check]');
  await page.locator('[data-testid=hub-paste-review]').waitFor({ timeout: 10000 });
  note('the game review shows the test bot’s rounds', /Test bot: seed 7: won with 135 points/.test(await page.locator('[data-testid=hub-paste-bot]').innerText()));
  await page.locator('[data-testid=hub-paste-review]').scrollIntoViewIfNeeded().catch(() => {});
  await shot('4-review-game.png');
  await press('[data-testid=hub-paste-apply]');
  const game = await waitState(`(() => { const s = ${STATE}; return !!s && s.modes.length === 1 && s.modes[0] === 'Corner Pockets'; })()`);
  note('Apply: the made game is in the project', game, await page.evaluate(STATE));
  await page.locator('[data-testid=ai-mode-card]').scrollIntoViewIfNeeded().catch(() => {});
  await shot('5-applied-game.png');
  await press('button[title^="Undo"]');
  note('Undo: the made game is gone again', await waitState(`(() => { const s = ${STATE}; return !!s && s.modes.length === 0; })()`), await page.evaluate(STATE));

  // ── a hostile paste is shown as text ──
  await page.locator('[data-testid=hub-paste-text]').fill(JSON.stringify({ nexusRequest: 1, kind: 'venue', title: '<img src=x onerror="window.__pwned=1">', target: 'tiebreak', publish: true, edits: [{ op: 'place', item: 'spec:banner', at: [0, -15], name: '<script>window.__pwned=1</script>' }, { op: 'publish' }] }));
  await press('[data-testid=hub-paste-check]');
  await page.locator('[data-testid=hub-paste-review]').waitFor({ timeout: 10000 });
  note('a hostile paste runs nothing and adds no element', (await page.evaluate('window.__pwned')) === undefined && (await page.locator('[data-testid=hub-paste-review] img, [data-testid=hub-paste-review] script').count()) === 0);
  await shot('6-review-hostile.png');

  // the AI panels beside it read the AI switch when the track opens (GET /api/ai/status: theirs, and there before this panel);
  // pasting, checking and applying add nothing: no POST, no model route, nothing off this origin
  const during = api.slice(apiBefore);
  note('paste, check and apply sent nothing: no POST, no /api/cell call, nothing off this origin', during.every((c) => c === 'GET /api/ai/status') && outside.length === 0, { apiDuringPaste: [...new Set(during)], outside });
} catch (e) {
  note('the run finished', false, String(e).slice(0, 300));
  await shot('error.png').catch(() => {});
}
writeFileSync(join(OUT, 'result.json'), JSON.stringify({ steps, api, outside, errors }, null, 2));
await browser.close();
server.close();
const failed = steps.filter((s) => !s.ok).length;
console.log(`\n${steps.length - failed} ok, ${failed} failed; api calls in all: ${JSON.stringify(api)}; page errors: ${errors.length}`);
process.exit(failed ? 1 : 0);
