// lane/travel, world seams: the longest time the page is held in one go while you fly from the city to the Coast, phone profile (processor slowed 4x),
// against the same flight with nothing being built. The bar: nothing over 50 ms beyond what the city has today.
//   node scripts/probes/seams/build.mjs <site> --prod;  PORT=3984 node scripts/probes/seams/stutter.mjs <site> <out.json> <0|1 seams> [throttle]
// This computer draws in software: waiting for ITS shader compiler and its texture copies is not a phone's time, so each hold is given whole and without
// those calls ("own"). The picture is drawn very small to keep the drawing out of it. Own time is script time, slowed four times. Read-only.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, out, seams = '1', rate = '4'] = process.argv.slice(2), PORT = process.env.PORT ?? '3984';
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 600));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await b.newContext({ viewport: { width: 195, height: 422 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
await page.addInitScript(() => { localStorage.setItem('fel.city.pos', JSON.stringify({ x: 60, z: -20, yaw: -Math.PI / 2, t: Date.now() })); window.__name = (f) => f; });
await page.goto(`http://127.0.0.1:${PORT}/world.html?agent=1&perf=off&feel=${encodeURIComponent(JSON.stringify({ 'world.seams': process.env.CITY ? 0 : 1 }))}`, { timeout: 120000 });
await page.waitForFunction(() => window.__stage?.()?.now?.phase === 'playing' && window.__seam('city'), null, { timeout: 180000, polling: 300 });
await page.waitForTimeout(4000);   // the city's own late arrivals
const ISLE = !!process.env.ISLE;   // the leg from the Coast to the Sanctuary's island, instead of the city to the Coast
if (ISLE) {
  await page.evaluate(() => window.__stage().ferry('coast'));
  await page.waitForFunction(() => window.__stage().now?.id === 'coast', null, { timeout: 90000, polling: 200 });
  await page.waitForTimeout(30000);   // the Coast's townsfolk come and are dressed first: their holds are the Coast's own
  if (seams !== '1') await page.evaluate(() => { window.__seam('city').within.want = () => {}; });
}
await page.evaluate((on) => {
  const bus = window.__stage().bus, eng = window.__seam('city').scene.getEngine(), btn = (k, p) => bus.emit({ t: 'button', btn: k, pressed: p });
  eng.setHardwareScalingLevel(10);
  if (!on && !window.__isle) window.__seam('city').within.want = () => {};   // the same flight, nothing built
  let f = 0; const seen = new WeakSet([eng]); window.__log = [];
  const tick = () => { const st = window.__stage(), s = window.__seam(st.now?.id) ?? window.__seam('city'); requestAnimationFrame(tick); if (!s) return; const e = s.scene.getEngine(); if (!seen.has(e)) { seen.add(e); e.setHardwareScalingLevel(10); }
    window.__log.push({ t: performance.now(), id: st.now.id, next: st.next?.phase ?? null, x: Math.round(s.host.player.pos.x) });
    if (f === 2) { bus.emit({ t: 'stick', side: 'L', x: 0, y: -1 }); btn('A', true); } if (f === 5) btn('A', false); if (f === 7) btn('A', true); if (f === 30) { btn('A', false); btn('B', true); } f++; };
  requestAnimationFrame(tick);
}, seams === '1');
if (ISLE) await page.evaluate(() => { window.__isleLeg = true; });
const c = await page.context().newCDPSession(page);
await c.send('Emulation.setCPUThrottlingRate', { rate: Number(rate) });
await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 1000 }); await c.send('Profiler.start');
const t0 = Date.now();
await page.waitForFunction((on) => { const l = window.__log.at(-1); return window.__isleLeg ? (on ? l?.id === 'sanctuary' && l.x < 120 : l?.x < -230) : on ? l?.id === 'coast' && l.x < 40 : l?.x < -110; }, seams === '1', { timeout: 150000, polling: 200 }).catch(() => console.log('did not get there'));
if (seams === '1' && !ISLE) {   // and home again through the boat's haze: both clouds are in the count
  await page.waitForTimeout(2000);
  await page.evaluate(() => window.__stage().ferry('city'));
  await page.waitForFunction(() => window.__log.at(-1)?.id === 'city', null, { timeout: 60000, polling: 100 }).catch(() => console.log('the boat did not get home'));
}
await page.waitForTimeout(seams === '1' ? 3000 : 6000);
const { profile } = await c.send('Profiler.stop');
const log = await page.evaluate(() => window.__log);
const by = new Map(profile.nodes.map((n) => [n.id, n])), par = new Map(); for (const n of profile.nodes) for (const k of n.children ?? []) par.set(k, n.id);
const nm = (id) => by.get(id).callFrame.functionName || '(anon)';
const DRIVER = new Set(['getProgramParameter', 'getShaderParameter', 'linkProgram', 'compileShader', 'texImage2D', 'texSubImage2D', 'generateMipmap', 'readPixels', 'clientWaitSync', 'getProgramInfoLog', 'getError', 'finish', 'compressedTexImage2D', 'texStorage2D', 'getExtension', 'getContext', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'getUniformLocation', 'getActiveUniform', 'getAttribLocation', 'getUniformBlockIndex', 'bufferData', 'drawImage']);
let s = null; const holds = [];
const end = () => { if (s && s.ms > 20) holds.push(s); s = null; };
profile.samples.forEach((id, i) => {
  const dt = (profile.timeDeltas[i + 1] ?? 0) / 1000, n = nm(id);
  if (n === '(idle)' || n === '(program)') { end(); return; }
  s ??= { ms: 0, own: 0, f: new Map() }; s.ms += dt; if (!DRIVER.has(n)) s.own += dt;
  const u = new Set(); for (let q = id; q !== undefined; q = par.get(q)) u.add(nm(q)); for (const k of u) s.f.set(k, (s.f.get(k) ?? 0) + (DRIVER.has(n) ? 0 : dt));
});
end();
holds.sort((a, z) => z.own - a.own);
const rows = holds.slice(0, 16).map((h) => ({ own: Math.round(h.own), whole: Math.round(h.ms), what: [...h.f].filter(([k]) => !['(root)', '(anon)'].includes(k)).sort((a, z) => z[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ') }));
const over = (k) => holds.filter((h) => h.own > k).length;
fs.writeFileSync(out, JSON.stringify({ seams, rate, over50: over(50), over100: over(100), rows }, null, 1));
console.log(`seams ${seams}, processor ${rate}x slower, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${log.length} frames: longest own ${rows[0]?.own} ms (whole ${rows[0]?.whole}); over 50 ms: ${over(50)}, over 100: ${over(100)}`);
for (const r of rows) console.log(`${r.own}/${r.whole} ${r.what}`);
await b.close(); process.exit(0);
