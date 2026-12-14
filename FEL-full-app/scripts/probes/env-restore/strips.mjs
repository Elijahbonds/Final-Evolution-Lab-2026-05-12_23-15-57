// lane/env-restore (2026-12-14): a world at life 1, 0.5 and 0 in the SAME frozen frame, desktop and phone, plus each level's WebGL draws,
// active meshes and live particles in that frame (the phone's before/after), on the esbuild static page (scripts/probes/hoops-gap/build.mjs
// with ENTRY=../physics-arena/entry.mjs: the real mode through runMode).
//
// Per tier: load with `?world.life=1` (the life system mounted, the world as today), let the world land, FREEZE (the render loop stopped,
// animations held), then render: 1 (control), 1 again (the noise floor of two renders), 0.5, 0, 1 again (the hand-back: must equal the
// control to the noise floor). Each level is forced through the probe seam (`window.__FEL_WORLD_LIFE__.force(x, true)` + `update(0)`),
// read back from the canvas and compared in the page (max channel difference, share of pixels that differ).
//
//   PORT=3947 /home/user/wt/gate-run.sh 900 node scripts/probes/env-restore/strips.mjs <site> <outDir> <mode> [tiers: desktop,mobile] [query]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
const [site, out, mode = 'venice_hub', tierArg = 'desktop,mobile', extra = ''] = process.argv.slice(2);
if (!site || !out) { console.error('usage: strips.mjs <site> <outDir> <mode> [tiers] [query]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3947', TAG = process.env.TAG ?? 'ev';
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));

// every WebGL draw counted (the counter is zeroed before each forced render)
const INIT = `(() => { const w = window; w.__name = (f) => f; w.__dc = 0;
  try { for (const C of [w.WebGL2RenderingContext, w.WebGLRenderingContext]) { if (!C) continue; const P = C.prototype;
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[f]; if (!o) continue; P[f] = function (...a) { w.__dc++; return o.apply(this, a); }; } } } catch {} })();`;
const FREEZE = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); e.stopRenderLoop(); s.animationsEnabled = false;
  for (const p of s.particleSystems) { p.updateSpeed = 0; } return !!(window.__FEL_WORLD_LIFE__ || (s.metadata && s.metadata.felWorldLife)); })()`;
// one forced level: the life written, two renders (the second is the one read), its draws, meshes and particles; the canvas compared with
// the stored control ('keep' stores this render as the control)
const LEVEL = (x, keep) => `(async () => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); const L = window.__FEL_WORLD_LIFE__ || s.metadata.felWorldLife;
  L.force(${x}, true); L.update(0); s.render(); if (${keep}) for (let i = 0; i < 12; i++) s.render();   /* the control: shaders still compiling land first */ window.__dc = 0; s.render(); const draws = window.__dc;
  let parts = 0; for (const p of s.particleSystems) parts += p.getActiveCount ? p.getActiveCount() : 0;
  const px = await e.readPixels(0, 0, e.getRenderWidth(), e.getRenderHeight()); let diff = null;
  if (window.__ctl && window.__ctl.length === px.length) { let mx = 0, n = 0; for (let i = 0; i < px.length; i += 4) { const d = Math.max(Math.abs(px[i] - window.__ctl[i]), Math.abs(px[i + 1] - window.__ctl[i + 1]), Math.abs(px[i + 2] - window.__ctl[i + 2])); if (d > mx) mx = d; if (d > 2) n++; } diff = { max: mx, share: +(n / (px.length / 4)).toFixed(5) }; }
  // which meshes are enabled and drawn against the control (a hand-back that leaves anything on or off shows here)
  const am = s.getActiveMeshes(); const act = new Set(); for (let i = 0; i < am.length; i++) act.add(am.data[i].name + '#' + am.data[i].uniqueId);
  const en = new Set(s.meshes.filter((m) => m.isEnabled()).map((m) => m.name + '#' + m.uniqueId));
  let sets = null; if (window.__ctlAct) { const dif = (a, b) => [...a].filter((k) => !b.has(k)); sets = { activeAdded: dif(act, window.__ctlAct).slice(0, 12), activeGone: dif(window.__ctlAct, act).length, enabledAdded: dif(en, window.__ctlEn).slice(0, 12), enabledGone: dif(window.__ctlEn, en).length }; }
  if (${keep}) { window.__ctl = px.slice(); window.__ctlAct = act; window.__ctlEn = en; }
  return { life: ${x}, drawn: +L.drawn.toFixed(3), draws, activeMeshes: am.length, particles: parts, diff, sets, state: L.state() }; })()`;

const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium/chrome-linux64/chrome'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const rows = [];
try {
  for (const tier of tierArg.split(',')) {
    const phone = tier === 'mobile';
    const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript(INIT);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
    page.on('console', (m) => { const t = m.text(); if (/\[FEL-LIFE\]/.test(t)) console.log('   page:', t.slice(0, 200)); });
    const q = [`mode=${mode}`, `tier=${tier}`, 'perf=off', 'world.life=1', extra].filter(Boolean).join('&');
    await page.goto(`http://127.0.0.1:${PORT}/${TAG}.html?${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__phase === 'playing' || window.__err, null, { timeout: 300000, polling: 250 });
    for (let i = 0, last = -1, st = 0; i < 160 && st < 10; i++) { const n = await page.evaluate(() => window.__FEL_DEV__?.scene?.meshes.length ?? 0); st = n === last ? st + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 500)); }
    // the court life, the locals and the desktop crowd land late (the crowd ~10-30 s on this rig); the system re-matches each second
    await new Promise((r) => setTimeout(r, Number(process.env.WAIT ?? 30000)));
    const hooked = await page.evaluate(FREEZE);
    const row = { mode, tier, hooked, levels: [], errs };
    if (hooked) {
      const shot = (name) => page.screenshot({ path: path.join(out, `${mode}-${tier}-${name}.jpg`), type: 'jpeg', quality: 88, timeout: 120000 });
      for (const [x, keep, name] of [[1, true, 'life1'], [1, false, null], [0.5, false, 'life05'], [0, false, 'life0'], [1, false, 'life1-again']]) {
        const r = await page.evaluate(LEVEL(x, keep));
        if (name) { r.shot = name; await shot(name); }
        row.levels.push(r);
        console.log(mode, tier, name ?? 'life1 (noise floor)', 'draws', r.draws, 'active', r.activeMeshes, 'parts', r.particles, 'diff', JSON.stringify(r.diff));
      }
    } else console.log(mode, tier, 'NO LIFE HOOK', errs[0] ?? '');
    rows.push(row);
    fs.writeFileSync(path.join(out, `${mode}-strips.json`), JSON.stringify(rows, null, 1));
    await ctx.close();
  }
} finally { await browser.close(); stop(); }
