// finish-p10 (NEX-07, roadmap §2.7): THE RIG CAPTURE for "Describe a mode" — the real Studio component (STUDIO_MODES_ENABLED on),
// bundled with esbuild through the a11y rig, served over http by a throwaway server, driven with playwright-core in headless
// Chromium. No model is called: POST /api/cell/mode is answered at the network with the server's own sanitised answer to an
// OFFLINE draft (tests/helpers/aiMode.ts), and the rig RECORDS every request the page makes.
//
// What it proves, on the page itself:
//   - the request bodies: each POST /api/cell/mode body has exactly { description, mode } — the first `mode: null`, the second the
//     project's mode — and nothing of the account (the rig's session id, name and email never appear in any request body);
//   - each applied draft is ONE undo step: two drafts applied, then Undo once → the first draft's card, Undo again → no mode;
//   - "Test it with the bot" plays the draft to its end in the browser and says it is practice only;
//   - the network fence: no request to /api/sessions, /api/arena/*, /api/wallet* or any score route during the whole session.
//
//   npx tsx scripts/probes/nexus-mode-drafts/rig.mts <outDir> --build-only
//   /home/user/wt/gate-run.sh 900 npx tsx scripts/probes/nexus-mode-drafts/rig.mts <outDir> [--port=3975] [--widths=phone,desktop]
// Writes <outDir>/ai-mode-requests.json, <outDir>/rig-result.json and jpgs.
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { chromium, type Page } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { buildRig } from '../../a11y/rig.mts';
import * as aiNs from '../../../lib/nexus-studio/aiModeEdits.ts';
import * as fxNs from '../../../tests/helpers/aiMode.ts';

const ai = ((aiNs as { default?: unknown }).default ?? aiNs) as typeof aiNs;
const fx = ((fxNs as { default?: unknown }).default ?? fxNs) as typeof fxNs;

const ROOT = resolve(import.meta.dirname, '../../..');
const args = process.argv.slice(2);
const flag = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const OUT = resolve(args.filter((a) => !a.startsWith('--'))[0] ?? join(ROOT, '.mode-rig'));
const BUILD = join(OUT, '.build');
mkdirSync(OUT, { recursive: true });
if (args.includes('--build-only') || !existsSync(join(BUILD, 'index.html'))) {
  await buildRig(BUILD, { entry: join(ROOT, 'scripts/probes/nexus-mode-drafts/rig-entry.tsx'), fontBase: '/__fonts', external: ['@mediapipe/tasks-vision'], nodeEnv: 'development' });
  console.log(`built → ${BUILD}`);
  if (args.includes('--build-only')) process.exit(0);
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2', '.env': 'application/octet-stream', '.hdr': 'application/octet-stream', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (p.startsWith('/api/')) { res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"not_found"}'); return; }
  const file = p === '/' ? join(BUILD, 'index.html') : p.startsWith('/__fonts/') ? join(ROOT, 'app/fonts', p.slice(9)) : existsSync(join(BUILD, p)) ? join(BUILD, p) : join(ROOT, 'public', p);
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise<void>((r) => server.listen(Number(flag('port') ?? 0), '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const WIDTHS = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } } as const;
type Width = keyof typeof WIDTHS;
const widths = (flag('widths')?.split(',') ?? ['phone', 'desktop']) as Width[];

/** The drafts the stub answers with, in order: description 1, then description 7 (the second patches the first). */
const DRAFTS = [0, 6].map((i) => ({ description: fx.MODE_DESCRIPTIONS[i], answer: ai.sanitizeAiModeEdits(fx.OFFLINE_DRAFTS[i]) }));
const NEVER = [/\/api\/sessions\b/, /\/api\/arena\//, /\/api\/(?:v1\/)?wallet/, /score/i];
const ACCOUNT = ['u1', 'Rig Creator', 'rig-creator@example.com'];

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results: Record<string, unknown> = {};
const allRequests: Array<{ width: Width; method: string; url: string; body: unknown }> = [];

async function shot(page: Page, name: string) { await page.screenshot({ path: join(OUT, `${name}.jpg`), type: 'jpeg', quality: 70 }); }
const text = (page: Page, sel: string) => page.locator(sel).first().textContent({ timeout: 2000 }).then((t) => (t ?? '').trim()).catch(() => '');

for (const width of widths) {
  const r: Record<string, unknown> = { width };
  const ctx = await browser.newContext({ viewport: WIDTHS[width], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  page.on('request', (q) => {
    const u = new URL(q.url());
    if (u.origin !== ORIGIN || u.pathname.startsWith('/api/')) {
      let body: unknown = q.postData() ?? null;
      try { body = body ? JSON.parse(body as string) : null; } catch { /* text */ }
      allRequests.push({ width, method: q.method(), url: u.origin === ORIGIN ? u.pathname : q.url(), body });
    }
  });
  let asked = 0;
  await page.route('**/api/ai/status', (x) => x.fulfill({ json: { coach: 'available', studio: 'available' } }));
  await page.route('**/api/cell/mode', async (x) => {
    const d = DRAFTS[Math.min(asked++, DRAFTS.length - 1)];
    await new Promise((res) => setTimeout(res, 600));
    return x.fulfill({ json: d.answer });
  });
  await page.goto(`${ORIGIN}/?fresh=1`);
  await page.waitForFunction('document.body.dataset.a11yReady === "1"', null, { timeout: 120000 });
  // the AI track (a phone opens on it; a desktop taps its tab)
  if (!(await page.locator('[data-testid=ai-mode-panel]').count())) await page.locator('button:text-matches("^\\\\s*AI builder\\\\s*$", "i"), [role=tab]:text-matches("^\\\\s*AI builder\\\\s*$", "i")').first().click();
  await page.locator('[data-testid=ai-mode-panel]').waitFor({ timeout: 30000 });
  await page.locator('[data-testid=ai-mode-text]').scrollIntoViewIfNeeded();
  r.scrollWidth = await page.evaluate('document.documentElement.scrollWidth');
  const undoTitle = () => page.locator('button[title^="Undo"]').first().getAttribute('title');

  for (const [k, d] of DRAFTS.entries()) {
    await page.locator('[data-testid=ai-mode-text]').fill(d.description);
    await page.locator('[data-testid=ai-mode-draft]').click();
    await page.locator('[data-testid=ai-mode-review]').waitFor({ timeout: 15000 });
    await page.locator('[data-testid=ai-mode-review]').scrollIntoViewIfNeeded();
    await shot(page, `${width}-${k + 1}-review`);
    r[`review${k + 1}`] = (await page.locator('[data-testid=ai-mode-review] li').allTextContents()).slice(0, 12);
    await page.locator('[data-testid=ai-mode-apply]').click();
    await page.locator('[data-testid=ai-mode-card]').waitFor({ timeout: 5000 });
    r[`summary${k + 1}`] = await text(page, '[data-testid=ai-mode-summary]');
    r[`undo${k + 1}`] = await undoTitle();
  }
  await page.locator('[data-testid=ai-mode-test]').click();
  await page.locator('[data-testid=ai-mode-result]').waitFor({ timeout: 10000 });
  r.testResult = await text(page, '[data-testid=ai-mode-result]');
  await page.locator('[data-testid=ai-mode-card]').scrollIntoViewIfNeeded();
  await shot(page, `${width}-3-tested`);
  // one step per draft: Undo once → the first draft; Undo again → no mode at all
  // the header's Undo (the same button a hand edit uses; pressed by event, as a phone's header may tuck it off screen)
  await page.locator('button[title^="Undo"]').first().evaluate((el) => (el as HTMLButtonElement).click());
  await page.waitForTimeout(300);
  r.afterUndo1 = await text(page, '[data-testid=ai-mode-summary]');
  await page.locator('button[title^="Undo"]').first().evaluate((el) => (el as HTMLButtonElement).click());
  await page.waitForTimeout(300);
  r.afterUndo2Card = await page.locator('[data-testid=ai-mode-card]').count();
  await shot(page, `${width}-4-undone`);
  r.asked = asked;
  r.errors = errors;
  results[width] = r;
  await ctx.close();
}
await browser.close();
server.close();

// the checks, over everything recorded
const modeBodies = allRequests.filter((q) => q.url === '/api/cell/mode');
const checks: Record<string, boolean> = {};
checks.modeBodiesHaveExactlyDescriptionAndMode = modeBodies.length === 2 * widths.length && modeBodies.every((q) => !!q.body && typeof q.body === 'object' && Object.keys(q.body as object).sort().join(',') === 'description,mode');
checks.firstBodyIsANewMode = widths.every((w) => (modeBodies.filter((q) => q.width === w)[0]?.body as { mode?: unknown })?.mode === null);
checks.secondBodyCarriesTheFirstDraft = widths.every((w) => { const b = modeBodies.filter((q) => q.width === w)[1]?.body as { mode?: { name?: string } }; return b?.mode?.name === 'Five in a Row'; });
checks.noAccountInAnyBody = allRequests.every((q) => !ACCOUNT.some((a) => JSON.stringify(q.body ?? '').includes(a)));
checks.noSessionArenaWalletOrScoreRequest = allRequests.every((q) => !NEVER.some((re) => re.test(q.url)));
// the mode draft, the AI switch, and the Studio's own reads it makes with or without modes (its project shelf: GET only)
checks.onlyTheseApis = allRequests.every((q) => q.url === '/api/cell/mode' || q.url === '/api/ai/status' || (q.method === 'GET' && /^\/api\/(?:profile|v1\/closet|studio\/projects|cell\/projects)\b/.test(q.url)) || !q.url.startsWith('/api/'));
for (const w of widths) {
  const r = results[w] as Record<string, unknown>;
  checks[`${w}: each draft is one undo step`] = typeof r.undo1 === 'string' && (r.undo1 as string).startsWith('Undo AI mode:') && typeof r.undo2 === 'string' && (r.undo2 as string).startsWith('Undo AI mode:') && r.afterUndo1 === r.summary1 && r.afterUndo2Card === 0;
  checks[`${w}: the bot test plays to the end and says practice only`] = /^(Won|Lost) with \d+ points/.test(String(r.testResult)) && /Practice only: no XP, no rewards, nothing posted\./.test(String(r.testResult));
  // the wire keeps what CELL drew: the row across the board (not five on one spot), and the second draft's rule
  checks[`${w}: the review keeps the row`] = JSON.stringify(r.review1).includes('(-3, 1.2)') && JSON.stringify(r.review1).includes('(3, 1.2)');
  checks[`${w}: the second draft's rule survives the wire`] = / 1 rule$/.test(String(r.summary2));
  checks[`${w}: no page error`] = (r.errors as string[]).length === 0;
  checks[`${w}: no sideways scroll`] = (r.scrollWidth as number) <= WIDTHS[w].width;
}
writeFileSync(join(OUT, 'ai-mode-requests.json'), JSON.stringify(allRequests, null, 2));
writeFileSync(join(OUT, 'rig-result.json'), JSON.stringify({ at: new Date().toISOString(), origin: ORIGIN, results, checks }, null, 2));
console.log(JSON.stringify({ results, checks }, null, 2));
const bad = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
console.log(bad.length ? `FAILED: ${bad.join('; ')}` : `all ${Object.keys(checks).length} checks passed`);
process.exit(bad.length ? 1 : 0);
