import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire('/home/user/wt/joiner/FEL-full-app/package.json');
const { chromium } = require('playwright-core'); const { encode } = require('next-auth/jwt');
const J = '/tmp/claude-0/s/588657014458/scratchpad/s2/w', { MODE, TAG } = process.env, FEEL = JSON.parse(process.env.FEEL ?? '{}');
const T0 = Date.now(), say = (...a) => console.log(`[${MODE} ${TAG} ${Math.round((Date.now() - T0) / 1000)}s]`, ...a);
const tok = await encode({ token: { sub: 'local-probe', name: 'Local Probe', email: 'probe@example.invalid', profileId: 'local-probe', role: 'player', roleAt: Date.now() }, secret: process.env.NEXTAUTH_SECRET });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--no-sandbox', '--no-proxy-server'] });
const [VW, VH] = (process.env.VIEW ?? '390x844').split('x').map(Number);
const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' });
await ctx.addCookies([{ name: '__session', value: tok, domain: 'localhost', path: '/' }]);
await ctx.route((u) => u.hostname !== 'localhost', (r) => r.abort());
// no database: the probe answers the shell's own data calls (the page, its host and the game are the app's)
const J200 = (r, o) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
await ctx.route('**/api/profile', (r) => J200(r, { grade: 'C', prq: 50, profile: { userId: 'local-probe' } }));
await ctx.route('**/api/v1/wallet', (r) => J200(r, { coins: 0 }));
await ctx.route('**/api/sessions**', (r) => J200(r, { runId: 'probe' }));
const page = await ctx.newPage();
await page.addInitScript(() => {
  window.__drawOn = false; const st = window.setTimeout.bind(window); window.setTimeout = (f, ms, ...a) => st(f, ms === 20000 ? 600000 : ms, ...a);   // the load's own limit: this machine draws in software
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = C.prototype[k]; if (o) C.prototype[k] = function (...a) { if (window.__drawOn) return o.apply(this, a); }; }
  const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64 && !window.__drawOn) d.data.fill(128); return d; };
  window.__pills = {}; const R = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
  window.__geo = () => ({ deck: Object.fromEntries([...document.querySelectorAll('[data-verb]')].map((e) => [e.getAttribute('data-verb') + ':' + e.textContent, R(e)])), cols: [...document.querySelectorAll('[data-deck-col]')].map(R), canvas: [...document.querySelectorAll('canvas')].map(R).filter((r) => r[2] - r[0] > 200) });
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && /border-radius: 999px/.test(n.style?.cssText ?? '') && /letter-spacing/.test(n.style.cssText)) { const p = R(n), hit = [...document.querySelectorAll('[data-verb]')].filter((e) => { const q = R(e); return p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3]; }).map((e) => e.textContent); const k = n.textContent; (window.__pills[k] ??= { rect: p, n: 0, covers: [] }).n++; for (const h of hit) if (!window.__pills[k].covers.includes(h)) window.__pills[k].covers.push(h); window.__lastPill = n; } }).observe(document, { childList: true, subtree: true });
});
page.on('pageerror', (e) => say('pageerror', String(e).slice(0, 160)));
const url = `http://localhost:3717/play/${MODE}`; const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 330000 }); say('status', r.status(), page.url());
const start = page.getByText('TAP TO START', { exact: true }).first();
try { await start.waitFor({ timeout: 400000 }); } catch { await page.screenshot({ path: `${J}/real/${MODE}-${TAG}-stuck.jpg`, type: 'jpeg' }); say('no start:', (await page.evaluate(() => document.body.innerText)).slice(0, 400)); process.exit(1); }
say('ready'); await start.click({ timeout: 60000 });
await page.waitForSelector('[data-verb]', { timeout: 90000 }); say('deck up'); await page.waitForTimeout(5000);
const shot = async (n) => { await page.evaluate(() => { window.__drawOn = true; }); await page.waitForTimeout(1500); await page.screenshot({ path: `${J}/real/${MODE}-${TAG}-${n}.jpg`, type: 'jpeg', quality: 88, timeout: 60000 }); await page.evaluate(() => { window.__drawOn = false; }); };
await shot('start'); say(JSON.stringify(await page.evaluate(() => window.__geo())));
const hints = new Set(); const until = Date.now() + Number(process.env.PLAY ?? 90) * 1000; let i = 0, pics = 0;
while (Date.now() < until) {
  const slots = ['X', 'Y', 'B', 'A'], h = page.locator(`[data-verb="${slots[i++ % 4]}"]`).first();
  const bb = await h.boundingBox().catch(() => null); if (bb) await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2).catch(() => {});
  await page.waitForTimeout(500);
  for (const t of await page.evaluate(() => [...document.querySelectorAll('[data-hoops-stack] *, [data-hud-line], [data-deck-hint]')].map((e) => e.textContent).filter(Boolean))) hints.add(t.slice(0, 120));
  if (pics < 3 && await page.evaluate(() => !!window.__lastPill?.isConnected)) { await page.evaluate(() => { const n = window.__lastPill.cloneNode(true); n.style.opacity = '1'; n.style.transition = 'none'; n.id = 'pilltest'; window.__lastPill.parentElement.append(n); }); await shot(`pill${pics++}`); await page.evaluate(() => document.getElementById('pilltest')?.remove()); }
}
const out = { pills: await page.evaluate(() => window.__pills), hints: [...hints] }; fs.writeFileSync(`${J}/real/${MODE}-${TAG}.json`, JSON.stringify(out, null, 1)); say(JSON.stringify(out)); await b.close(); process.exit(0);
