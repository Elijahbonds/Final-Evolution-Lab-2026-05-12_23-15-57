// lane/skin-true: what the picked skin costs a phone. The same game twice, the skin of before and the skin that ships, both open in one browser and taking turns (and the skin of before a second time, for the tool's own noise), twelve
// frames each, so that whatever this computer is doing falls on both (the way of ../world-integrate/ab.mjs). The whole frame, its picture drawn, and the game's own code.
//   node scripts/probes/skin-true/ab.mjs <site of ../swap-in/entry.mts> <mode> [same]     PORT=3990 ROUNDS=30 FIRST=on WHO=red     same: the page against itself, the tool's own noise
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, mode = 'onevone', same] = process.argv.slice(2), PORT = process.env.PORT ?? '3990', ROUNDS = Number(process.env.ROUNDS ?? 30), WHO = process.env.WHO ?? 'red';
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' }); process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const mk = async (on) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), page = await ctx.newPage();
  await page.addInitScript(() => { const real = performance.now.bind(performance); let vt = real(), last = -1; performance.now = () => vt; window.__allow = Infinity; window.__F = []; const raf = window.requestAnimationFrame.bind(window); window.__name = window.__name || ((f) => f); window.__real = real;
    const pump = (cb) => raf((ts) => { if (window.__allow <= 0 && ts !== last) { pump(cb); return; } if (ts !== last) { last = ts; vt += 1000 / 60; window.__allow--; window.__began = real(); } cb(vt); }); window.requestAnimationFrame = (cb) => { pump(cb); return 0; }; });
  await page.goto(`http://127.0.0.1:${PORT}/si.html?mode=${mode}&perf=off&seed=7&who=${WHO}&feel=${encodeURIComponent(JSON.stringify({ 'ui.skinTrue': on ? 1 : 0, 'ui.skinLight': on ? 1 : 0, 'ui.skinOthers': on ? 1 : 0 }))}`, { timeout: 120000 });
  await page.waitForFunction(() => window.__FEL_DEV__?.hero?.() && window.__FEL_DEV__.scene.isReady(), null, { timeout: 240000, polling: 200 });
  const said = await page.evaluate(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(), gl = e._gl, px = new Uint8Array(4); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * 2);
    e.onEndFrameObservable.add(() => { const c = window.__real(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = window.__real(); window.__F.push([t - window.__began, c - window.__began]); });   // (the read waits until the picture is done)
    const skins = s.materials.filter((m) => m.metadata?.felSkin); return `${s.metadata.felModeId} ${s.metadata.felTier}, own light on ${skins.filter((m) => m.pluginManager?.getPlugin('FELSkinThrough')).length} of ${skins.length} skins, light on a deep face on ${s.materials.filter((m) => m.pluginManager?.getPlugin('FELSkinForm')).length}, the others' own on ${s.materials.filter((m) => m.pluginManager?.getPlugin('FELSkinGlow')).length}`; });
  await page.waitForFunction((k) => window.__F.length > k, 240, { timeout: 240000, polling: 200 }); await page.evaluate(() => { window.__allow = 0; }); return { page, said, F: [], own: [] };
};
const first = process.env.FIRST === 'on', opened = {}; for (const k of same ? ['off', 'off2'] : first ? ['on', 'off', 'off2'] : ['off', 'on', 'off2']) opened[k] = await mk(k === 'on'); const { off, off2, on = off2 } = opened, all = same ? [off, off2] : [off, on, off2];
const turn = async (p) => { await p.page.evaluate(() => { window.__F.length = 0; window.__allow = 14; }); await p.page.waitForFunction(() => window.__allow <= 0, null, { timeout: 60000, polling: 8 }); const f = (await p.page.evaluate(() => window.__F.slice(2, 13))); p.F.push(f.map((x) => x[0])); p.own.push(f.map((x) => x[1])); };
for (let i = 0; i < ROUNDS; i++) for (let k = 0; k < all.length; k++) await turn(all[(i + k) % all.length]);
const what = (p) => p.page.evaluate(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(), b = e._drawCalls?.current ?? 0; e.beginFrame(); s.render(); e.endFrame(); return `${s.getActiveMeshes().length} meshes, ${(e._drawCalls?.current ?? 0) - 0} draws, ${s.materials.length} materials, bodies ${s.skeletons.length}, ${new Set(s.meshes.filter((m) => m.skeleton && m.isEnabled()).map((m) => m.skeleton)).size} shown`; });
const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; }, pair = (k, on_ = on) => { const r = on_[k].map((x, i) => 100 * (mid(x) / mid(off[k][i]) - 1)), s = []; for (let n = 0; n < 2000; n++) s.push(mid(r.map(() => r[(Math.random() * r.length) | 0]))); s.sort((x, y) => x - y); return `${mid(on_[k].flat()).toFixed(2)} against ${mid(off[k].flat()).toFixed(2)} ms, ${mid(r).toFixed(1)} % (${s[50].toFixed(1)} to ${s[1949].toFixed(1)})`; };
console.log(`on: ${await what(on)} | off: ${await what(off)}`); console.log(`${mode}${same ? ' (the page against itself)' : ''}, ${ROUNDS} rounds, ${first ? 'on' : 'off'} opened first. whole frame ${pair('F')}; own code ${pair('own')}   | the skin of before against itself: whole frame ${pair('F', off2)}; own code ${pair('own', off2)}   [on: ${on.said}] [off: ${off.said}]`);
await b.close(); process.exit(0);
