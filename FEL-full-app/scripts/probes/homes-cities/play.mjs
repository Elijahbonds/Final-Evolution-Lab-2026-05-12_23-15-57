// lane/homes-cities: the REAL page (/play/city, city-c2's rig), played on a phone: buttons pressed, the picture dragged, screenshots taken. A steady
// clock (1/60 s a frame) so a slow test machine plays the same game. node scripts/probes/homes-cities/play.mjs <outDir> <steps.mjs> [phone|side|desk]
//   first: node scripts/probes/city-c2/ui-build.mjs <site>; node scripts/probes/hoops-gap/serve.mjs <site> 3995   (the real pages, no Next)
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(path.join(HERE, '../../../package.json')), { chromium } = require('playwright');
const [out, stepsFile, size = 'phone'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const VIEW = { phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, side: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, desk: { viewport: { width: 1280, height: 720 } } }[size];
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ ...VIEW, deviceScaleFactor: Number(process.env.DSF ?? 1) });
await ctx.addInitScript(() => { let vt = performance.now(), last = -1; const raf = window.requestAnimationFrame.bind(window); performance.now = () => vt; window.__frames = 0; window.__hold = false; window.__left = 0;
  // __hold: the game waits between frames until it is given some (P.step), so a slow machine can film every one of them
  window.requestAnimationFrame = (cb) => raf(function go(ts) { if (ts !== last) { if (window.__hold && window.__left <= 0) { raf(go); return; } if (window.__hold) window.__left--; last = ts; vt += 1000 / 60; window.__frames++; } cb(vt); }); });
if (process.env.SAVE) await ctx.addInitScript((t) => { try { localStorage.setItem('fel.adventure.save.v1', t); } catch { /* no storage */ } }, fs.readFileSync(process.env.SAVE, 'utf8'));   // a sample story record
const page = await ctx.newPage(); page.setDefaultTimeout(9000); const errs = [];
page.on('pageerror', (e) => { errs.push(e.message.slice(0, 200)); }); page.on('console', (m) => { if (/HOMES|homes/.test(m.text())) console.log('page:', m.text().slice(0, 200)); });
const t0 = Date.now(), steps = (await import(pathToFileURL(path.resolve(stepsFile)).href)).default;
const P = {
  page, size, log: (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a),
  url: (q, feel = process.env.FEEL ?? '{"homes.on":1,"homes.build":1,"homes.city":1}') => `http://127.0.0.1:${process.env.PORT ?? 3995}/ui.html?view=city&perf=off&feel=${encodeURIComponent(feel)}&${q}`,
  open: async (q) => { await page.goto(P.url(q), { waitUntil: "domcontentloaded", timeout: 60000 }); await page.waitForFunction(() => window.__CITY__ && (!window.__HOME__ || window.__HOME__.ui().ready), null, { timeout: 60000, polling: 300 }); await P.cut(true); await P.frames(20); },
  hold: (on) => page.evaluate((h) => { window.__hold = h; window.__left = 0; }, on), step: async (n) => { const f = await page.evaluate((k) => { window.__left = k; return window.__frames; }, n); await page.waitForFunction((x) => window.__frames >= x, f + n, { timeout: 60000, polling: 15 }); },
  frames: async (n) => { const f = await page.evaluate(() => window.__frames); await page.waitForFunction((x) => window.__frames >= x, f + n, { timeout: 60000, polling: 100 }); },
  /** Between pictures the game draws at a quarter size, so a slow machine keeps up; a picture is at the full size. */
  cut: (on) => page.evaluate((c) => { const e = (window.__HOME__?.scene() ?? window.__FEL_DEV__?.scene)?.getEngine(); if (!e) return; window.__hw ??= e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * (c ? 4 : 1)); }, on),
  /** A photographer's camera (null: the game's own). */
  view: async (pos, to) => { await page.evaluate(([p, t]) => { const s = window.__HOME__ ? window.__HOME__.scene() : window.__FEL_DEV__.scene; if (window.__cam) { s.onBeforeCameraRenderObservable.remove(window.__cam); window.__cam = null; } if (p) window.__cam = s.onBeforeCameraRenderObservable.add(() => { const c = s.activeCamera; c.position.set(...p); c.setTarget(new c.position.constructor(...t)); c.getViewMatrix(true); }); }, [pos, to]); await P.frames(3); },
  warp: async (x, z, yaw) => { await page.evaluate(([a, b, c]) => window.__HOME__.warp(a, b, c), [x, z, yaw]); await P.frames(12); },
  shot: async (n) => { await P.cut(false); await P.frames(3); await page.screenshot({ path: path.join(out, `${n}-${size}.jpg`), type: 'jpeg', quality: 82 }); await P.cut(true); P.log('shot', n); },
  tap: async (id) => { await page.getByTestId(id).first().scrollIntoViewIfNeeded(); await page.getByTestId(id).first().click({ timeout: 8000 }); await P.frames(4); },
  drag: async (x0, y0, x1, y1, n = 6) => { await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= n; i++) { await page.mouse.move(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n); await P.frames(1); } await page.mouse.up(); await P.frames(6); },
  city: () => page.evaluate(() => window.__CITY__.state()), ui: () => page.evaluate(() => window.__HOME__.ui()), doc: () => page.evaluate(() => window.__HOME__.doc()),
  walk: async (x, z, max = 400) => { await page.evaluate(([a, c]) => window.__CITY__.walkToPoint(a, c), [x, z]); for (let i = 0; i < max / 20; i++) { await P.frames(20); const s = await P.city(); if (Math.hypot(s.x - x, s.z - z) < 1) break; } },
  spots: () => page.evaluate(() => window.__HOME__.spots()),
  cost: () => page.evaluate(() => { const s = window.__FEL_DEV__?.scene ?? null; return s ? { meshes: s.getActiveMeshes().length } : null; }),
};
try { await steps(P); } catch (e) { console.log('FAILED', e.message.split('\n')[0]); await P.shot('failed'); process.exitCode = 1; }
if (errs.length) console.log('page errors', [...new Set(errs)].slice(0, 5));
await b.close();
