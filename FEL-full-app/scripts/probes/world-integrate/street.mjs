// WHAT THE STREET COSTS (lane/world-integrate, homes.city): at a place, every mesh of the street in the picture with its triangles, and what the frame costs with each
// one put away and back in turn, in the one running page.
//   node scripts/probes/world-integrate/street.mjs <site> [x,z] [phone|desk]     PORT=4140 ROUNDS=10 PIC=<file.jpg> LOOK=x,z
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, at = '352,256', size = 'phone'] = process.argv.slice(2), PORT = process.env.PORT ?? '4140', ROUNDS = Number(process.env.ROUNDS ?? 10), [X, Z] = at.split(',').map(Number);
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' }); process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] }), phone = size !== 'desk';
const page = await (await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 960, height: 540 }, isMobile: phone, hasTouch: phone })).newPage();
await page.addInitScript((p) => { const real = performance.now.bind(performance); let vt = real(), last = -1; window.__real = real; performance.now = () => vt; window.__name = window.__name || ((f) => f); const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== last) { last = ts; vt += 1000 / 60; window.__n = (window.__n ?? 0) + 1; window.__began = real(); } cb(vt); });
  localStorage.setItem('fel.city.pos', JSON.stringify({ x: p[0], z: p[1], yaw: 0, t: Date.now() })); }, [X, Z]);
await page.goto(`http://127.0.0.1:${PORT}/world.html?agent=1&perf=off&feel=${encodeURIComponent(process.env.FEEL ?? '{"homes.city":1,"homes.night":1}')}`, { timeout: 120000 });
await page.waitForFunction(() => window.__CITY__ && window.__eng?.(), null, { timeout: 120000, polling: 100 });
if (process.env.STOP) await page.evaluate((s) => window.__CITY__.travel(s), process.env.STOP);
await page.evaluate(() => { window.__hw = window.__eng().getHardwareScalingLevel(); window.__eng().setHardwareScalingLevel(8); }); await page.waitForFunction((k) => window.__n > k, Number(process.env.WAIT ?? 700), { timeout: 90000, polling: 200 }); await page.evaluate(() => window.__eng().setHardwareScalingLevel(window.__hw)); await page.waitForTimeout(600);
const look = process.env.LOOK?.split(',').map(Number) ?? null;
if (look) { await page.evaluate(([x, z]) => { const s = window.__eng().scenes[0], V = s.activeCamera.position.constructor; window.__cam = s.onBeforeCameraRenderObservable.add(() => { const c = s.activeCamera, p = window.__CITY__.state(), d = Math.hypot(x - p.x, z - p.z); c.position.set(p.x - ((x - p.x) / d) * 5, p.y + 2.6, p.z - ((z - p.z) / d) * 5); c.setTarget(new V(x, p.y + 2.2, z)); c.getViewMatrix(true); s.updateTransformMatrix(true); }); }, look); await page.waitForTimeout(1500); }
if (process.env.PIC) { await page.screenshot({ path: process.env.PIC, type: 'jpeg', quality: 85 }); }
await page.evaluate(() => { window.__eng().setHardwareScalingLevel(6); });
const r = await page.evaluate(async (rounds) => { const e = window.__eng(), s = e.scenes[0], own = (m) => { for (let n = m; n; n = n.parent) if (/street|home_block|home/.test(n.name)) return true; return false; };
  const act = s.getActiveMeshes(), list = []; let tris = 0; for (let i = 0; i < act.length; i++) { const m = act.data[i]; tris += m.getTotalIndices() / 3 * Math.max(1, m.thinInstanceCount || 1); if (own(m)) list.push(m); }
  const some = async (n) => { const T = []; let i = 0, was = 0; await new Promise((done) => { const o = e.onEndFrameObservable.add(() => { const t = window.__real(); if (i > 2) T.push([t - was, t - window.__began]); was = t; if (++i > n + 2) { e.onEndFrameObservable.remove(o); done(); } }); }); return T; };
  const mid = (a, j) => { const v = a.map((q) => q[j]).sort((p, q) => p - q); return v[v.length >> 1]; };
  const out = []; for (const set of [list, ...list.map((m) => [m])]) { const on = [], off = []; for (let k = 0; k < rounds; k++) { on.push(...(await some(8))); for (const m of set) m.isVisible = false; off.push(...(await some(8))); for (const m of set) m.isVisible = true; } out.push([set === list ? 'ALL' : `${set[0].parent?.name}/${set[0].name}`, set.reduce((n, m) => n + m.getTotalIndices() / 3, 0), +mid(on, 0).toFixed(1), +mid(off, 0).toFixed(1), +(mid(on, 1) - mid(off, 1)).toFixed(2)]); }
  return { tris: Math.round(tris), n: act.length, out }; }, ROUNDS);
console.log(`${size} at ${at}: ${r.n} meshes, ${r.tris} triangles in the picture`); for (const q of r.out) console.log(`  ${q[0].padEnd(46)} ${String(Math.round(q[1])).padStart(7)} tri   frame ${q[2]} -> ${q[3]} ms   own code ${q[4]} ms`);
await b.close(); process.exit(0);
