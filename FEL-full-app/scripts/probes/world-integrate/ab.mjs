// ON AGAINST OFF, side by side (lane/world-integrate): the city with the owner's fifteen picks on for this page only, and the city with them off, both open in one
// browser and taking turns, twelve frames each, so that whatever this computer is doing falls on both. The frame's whole time and the game's own code.
//   node scripts/probes/world-integrate/ab.mjs <site> [phone|desk]     PORT=4130 ROUNDS=16 AT=349,287|<city stop> TEX=1 FIRST=on ONLY=homes.on,homes.city
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, size = 'phone'] = process.argv.slice(2), PORT = process.env.PORT ?? '4130', ROUNDS = Number(process.env.ROUNDS ?? 16), AT = process.env.AT ?? '349,287';
const ALL = ['world.seams', 'homes.on', 'homes.build', 'homes.city', 'homes.doors', 'homes.doorsFolk', 'homes.cornerDoor', 'homes.upstairs', 'homes.unlocks', 'homes.coast', 'homes.night', 'travel.whistle', 'travel.poses', 'travel.coastStrip', 'world.restore'], IDS = process.env.ONLY ? process.env.ONLY.split(',') : ALL;
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' }); process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const spot = AT.includes(',') ? AT.split(',').map(Number) : null, mk = async (on) => {
  const phone = size !== 'desk', ctx = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 960, height: 540 }, isMobile: phone, hasTouch: phone }), page = await ctx.newPage();
  await page.addInitScript((at) => { const real = performance.now.bind(performance); let vt = real(), last = -1; performance.now = () => vt; window.__allow = Infinity; window.__F = []; const raf = window.requestAnimationFrame.bind(window); window.__name = window.__name || ((f) => f); window.__real = real;
    const pump = (cb) => raf((ts) => { if (window.__allow <= 0 && ts !== last) { pump(cb); return; } if (ts !== last) { last = ts; vt += 1000 / 60; window.__allow--; window.__began = real(); } cb(vt); }); window.requestAnimationFrame = (cb) => { pump(cb); return 0; };
    if (at) localStorage.setItem('fel.city.pos', JSON.stringify({ x: at[0], z: at[1], yaw: Math.PI / -2, t: Date.now() })); }, spot);
  const t0 = Date.now(); await page.goto(`http://127.0.0.1:${PORT}/world.html?agent=1&perf=off&feel=${encodeURIComponent(JSON.stringify(Object.fromEntries(ALL.map((k) => [k, on && IDS.includes(k) ? 1 : 0]))))}`, { timeout: 120000 });
  await page.waitForFunction(() => window.__CITY__ && window.__eng?.(), null, { timeout: 120000, polling: 100 }); const open = Date.now() - t0;
  if (!spot) await page.evaluate((s) => window.__CITY__.travel(s), AT);
  await page.evaluate(() => { const e = window.__eng(); e.setHardwareScalingLevel(6); let was = 0; e.onEndFrameObservable.add(() => { const t = window.__real(); const c = e._drawCalls, n = c ? c.current : 0; c?.fetchNewFrame(); window.__F.push([t - was, t - window.__began, n]); was = t; }); });
  await page.evaluate(() => { window.__eng().setHardwareScalingLevel(8); }); await page.waitForFunction((k) => window.__F.length > k, 420, { timeout: 90000, polling: 200 }); await page.evaluate(() => { window.__allow = 0; }); return { page, open, F: [], own: [], d: [] };
};
const off0 = process.env.FIRST !== 'on', A = await mk(!off0), B = await mk(off0), on = off0 ? B : A, off = off0 ? A : B;
const turn = async (p) => { await p.page.evaluate(() => { window.__F.length = 0; window.__allow = 14; }); await p.page.waitForFunction(() => window.__allow <= 0, null, { timeout: 60000, polling: 8 }); for (const [a, c, n] of (await p.page.evaluate(() => window.__F.slice(2, 13)))) { p.F.push(a); p.own.push(c); p.d.push(n); } };
for (let i = 0; i < ROUNDS; i++) { await turn(i % 2 ? on : off); await turn(i % 2 ? off : on); }
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], pc = (x, y) => `${(100 * (x / y - 1)).toFixed(1)} %`;
const mb = (p) => p.page.evaluate(() => { let n = 0; for (const t of window.__eng().getLoadedTexturesCache()) { if ([5, 6, 12, 14].includes(t.source)) continue; n += t.width * t.height * (t._compression ? 1 : t.type === 1 ? 16 : t.type === 2 ? 8 : 4) * (t.isCube ? 6 : 1) * (t.generateMipMaps ? 4 / 3 : 1); } return +(n / 1048576).toFixed(1); });
if (process.env.TEX) { const list = (p) => p.page.evaluate(() => window.__eng().getLoadedTexturesCache().filter((t) => ![5, 6, 12, 14].includes(t.source)).map((t) => `${(t.url || t.label || '?').split('/').pop().slice(0, 40)} ${t.width}x${t.height}${t.isCube ? ' cube' : ''} f${t.format} t${t.type} s${t.source}${t.generateMipMaps ? ' mips' : ''}`)); const a = await list(on), c = await list(off); for (const q of c) { const i = a.indexOf(q); if (i >= 0) a.splice(i, 1); } console.log('only with the picks on:', a.join(' | ')); }
console.log(`${size} at ${AT}: frame on ${mid(on.F).toFixed(1)} off ${mid(off.F).toFixed(1)} ms (${pc(mid(on.F), mid(off.F))}); own code on ${mid(on.own).toFixed(2)} off ${mid(off.own).toFixed(2)} ms (${pc(mid(on.own), mid(off.own))}); draws on ${mid(on.d)} off ${mid(off.d)}; open on ${on.open} off ${off.open} ms (${off0 ? 'off' : 'on'} first); textures on ${await mb(on)} off ${await mb(off)} MB`);
await b.close(); process.exit(0);
