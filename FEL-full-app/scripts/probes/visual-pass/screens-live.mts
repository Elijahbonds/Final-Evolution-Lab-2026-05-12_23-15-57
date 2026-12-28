// CAVEAT (visual pass 1): without a database next-auth signs a self-minted token out, so this only reaches signed-out and
// /dev routes. Signed-in screens: ./screens-static.mts.
// VISUAL-PASS (2026-12-25, audit only): the screens a static rig cannot show — the public first-run pages, the dev-only galleries
// (/dev/ui, /dev/end-screen, /dev/splash) and the game shells with their real HUD — on a LOCAL `next dev` with NO database
// (DATABASE_URL / DIRECT_URL unset). Signed-in pages are opened with a session cookie minted HERE for that local server's own
// throwaway NEXTAUTH_SECRET (lib/auth.ts keeps a token's claims when its database reads fail), so nothing real is signed in to
// and no row is read or written; a page that needs rows shows its database-down state, which is named in the report, not scored.
//   NEXT_DIST_DIR=.next-vp NEXTAUTH_SECRET=vp-not-a-secret NEXTAUTH_URL=http://127.0.0.1:3611 npx next dev -p 3611 -H 127.0.0.1   (first)
//   npx tsx scripts/probes/visual-pass/screens-live.mts <outDir> <size: phone|side|desk> <id=path[@waitSec[,waitSec…]]>…
// Per id and wait: <outDir>/live/<size>-<id>-<wait>s.jpg, and the in-page reading at the last wait in <outDir>/screens-live.json.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
import { AUDIT, SIZES, type SizeId } from './lib.mts';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const [outArg, sizeArg, ...items] = process.argv.slice(2);
const OUT = path.resolve(outArg); const size = sizeArg as SizeId;
const ORIGIN = process.env.ORIGIN ?? 'http://127.0.0.1:3611';
const SECRET = process.env.NEXTAUTH_SECRET ?? 'vp-not-a-secret';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(ORIGIN)) throw new Error('local server only');
const SHOTS = path.join(OUT, 'live'); fs.mkdirSync(SHOTS, { recursive: true });
const { encode } = createRequire(path.join(APP, 'package.json'))('next-auth/jwt') as { encode(p: { token: Record<string, unknown>; secret: string }): Promise<string> };
const token = await encode({ token: { sub: 'vp-local', name: 'Jordan Reyes', email: 'jordan@example.com', role: 'player', roleAt: Date.now(), profileId: 'vp-local-profile' }, secret: SECRET });
const SLOW = `(() => { const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a); })()`;

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const file = path.join(OUT, `screens-live-${size}.json`);
const results: Record<string, unknown>[] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
for (const item of items) {
  const [id, rest] = [item.slice(0, item.indexOf('=')), item.slice(item.indexOf('=') + 1)];
  const [route, waitsRaw] = rest.split('@');
  const waits = (waitsRaw ?? '4').split(',').map(Number);
  const anon = id.startsWith('anon-');
  const ctx = await browser.newContext({ ...SIZES[size] });
  if (!anon) await ctx.addCookies([{ name: 'next-auth.session-token', value: token, url: ORIGIN, httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  await page.addInitScript(SLOW);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  const t0 = Date.now();
  try {
    const res = await page.goto(ORIGIN + route, { waitUntil: 'load', timeout: 300000 });
    let prev = 0;
    for (const w of waits) {
      await page.waitForTimeout((w - prev) * 1000); prev = w;
      await page.screenshot({ path: path.join(SHOTS, `${size}-${id}-${w}s.jpg`), type: 'jpeg', quality: 84 });
    }
    const audit = await page.evaluate(AUDIT).catch(() => null);
    const row = { id, route, size, status: res?.status(), finalUrl: page.url().replace(ORIGIN, ''), loadSec: Math.round((Date.now() - t0) / 1000), errors: errors.slice(0, 4), audit };
    results.push(row);
    console.log(id, row.status, row.finalUrl, `${row.loadSec}s`, errors.length ? `errors=${errors.length} ${errors[0]}` : '');
  } catch (e) { results.push({ id, route, size, error: String(e).slice(0, 200) }); console.log(id, 'FAILED', String(e).slice(0, 160)); }
  await ctx.close();
  fs.writeFileSync(file, JSON.stringify(results, null, 1));
}
await browser.close();
