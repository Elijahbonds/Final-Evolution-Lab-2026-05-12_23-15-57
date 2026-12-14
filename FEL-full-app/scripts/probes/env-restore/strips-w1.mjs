// lane/env-restore (2026-12-14): World 1 (Stonerise) at life 1, 0.5 and 0 in the SAME frozen frame, desktop and phone, with each level's
// draws, active meshes and live particles: strips.mjs's method on the story's static page (scripts/probes/improve-world/story-entry.tsx,
// as scripts/probes/env-world1/w1-rig.mts builds and drives it). Chapter 1 resumed at BEAT (AdventureMode's `?beat=` seam, never saved),
// the opening scene skipped, the dressing's props landed, the party warped to each spot, the frame frozen (the loop stopped, animations
// and the art's clock held), then 1 (control), 1 (noise floor), 0.5, 0, 1 again (the hand-back).
//
//   JOB=bundle node scripts/probes/env-restore/strips-w1.mjs <outDir>          (the page only; no browser)
//   PORT=3947 /home/user/wt/gate-run.sh 900 node scripts/probes/env-restore/strips-w1.mjs <outDir>   (SITE=<built page>, TIERS, SPOTS, BEAT)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const require = createRequire(path.join(APP, 'package.json'));
const OUT = process.argv[2];
if (!OUT) { console.error('usage: strips-w1.mjs <outDir>'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.PORT ?? 3947);
const SITE = process.env.SITE ?? path.join(OUT, 'site');
if (process.env.JOB === 'bundle' || !fs.existsSync(path.join(SITE, 'story.js'))) {
  fs.mkdirSync(path.join(SITE, 'play/adventure'), { recursive: true });
  await require('esbuild').build({
    absWorkingDir: APP, entryPoints: [path.join(APP, 'scripts/probes/improve-world/story-entry.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser',
    target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
    banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
    loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'story.js'),
  });
  execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(SITE, 'story.css')], { cwd: APP, stdio: 'ignore' });
  fs.writeFileSync(path.join(SITE, 'play/adventure/index.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/story.css"><style>html,body,#root{margin:0;height:100%;overflow:hidden;background:#000}</style></head><body><div id="root"></div><script src="/story.js"></script></body></html>`);
  if (process.env.JOB === 'bundle') { console.log(`bundled ${SITE}`); process.exit(0); }
}
const { chromium } = require('playwright-core');
const srv = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
const ORIGIN = `http://127.0.0.1:${PORT}`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(`${ORIGIN}/`)).status < 500) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const ALL_SPOTS = {   // w1-rig.mts's spots: where the party stands (x, z) and faces (yaw, 0 = north)
  causeway: { x: 0, z: -566, yaw: 0 }, field: { x: 0, z: -330, yaw: 0 }, arena: { x: 0, z: -176, yaw: 0 }, court: { x: -12, z: -150, yaw: Math.PI / 2 },
};
const SPOTS = (process.env.SPOTS ?? 'causeway,court').split(',').filter((s) => ALL_SPOTS[s]);
const TIERS = (process.env.TIERS ?? 'desktop,portrait').split(',');
const VP = { desktop: { w: 1280, h: 720, dpr: 1, touch: false }, portrait: { w: 390, h: 844, dpr: 1, touch: true } };
const SEAM = 'window.__FEL_DEV__.scene.metadata.adventure';
const INIT = `(() => { const w = window; w.__name = (f) => f; w.__dc = 0;
  try { for (const C of [w.WebGL2RenderingContext, w.WebGLRenderingContext]) { if (!C) continue; const P = C.prototype;
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[f]; if (!o) continue; P[f] = function (...a) { w.__dc++; return o.apply(this, a); }; } } } catch {} })();`;
const FREEZE = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); window.__loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); s.animationsEnabled = false;
  const a = s.metadata && s.metadata.felArtWorld1; if (a) a.freeze(true); return !!(s.metadata && s.metadata.felWorldLife); })()`;
const THAW = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); s.animationsEnabled = true; const a = s.metadata.felArtWorld1; if (a) a.freeze(false);
  const L = s.metadata.felWorldLife; if (L) L.force(null, true); window.__ctl = null; window.__ctlAct = null; window.__ctlEn = null; for (const f of window.__loops || []) e.runRenderLoop(f); })()`;
const LEVEL = (x, keep) => `(async () => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); const L = s.metadata.felWorldLife;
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium/chrome-linux64/chrome'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const rows = [];
try {
  for (const tier of TIERS) {
    const vp = VP[tier];
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.dpr, isMobile: vp.touch, hasTouch: vp.touch });
    await ctx.addInitScript(INIT);
    const page = await ctx.newPage();
    const errs = [];
    let propsAt = 0;
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    page.on('console', (m) => { const t = m.text(); if (/story dress: \d+ props/.test(t)) propsAt = Date.now(); if (/\[FEL-LIFE\]/.test(t)) console.log('   page:', t.slice(0, 200)); });
    await page.goto(`${ORIGIN}/play/adventure/index.html?beat=${process.env.BEAT ?? 'b05-rail'}&perf=off${process.env.LIFE_QUERY ?? '&world.life=1'}`, { waitUntil: 'load' });
    const press = (l) => (vp.touch ? l.tap() : l.click()).catch(() => {});
    const pick = await page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 180000 }).then((h) => h.getAttribute('data-testid')).catch(() => null);
    if (pick === 'adventure-partner-picker') { await press(page.locator('[data-testid^="partner-species-"]').first()); await sleep(300); await press(page.getByTestId('adventure-partner-confirm')); }
    const ready = await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 300000 }).then(() => true).catch(() => false);
    const row = { tier, ready, spots: [], errs };
    if (ready) {
      await press(page.getByTestId('adventure-start'));
      for (let k = 0; k < 40; k++) {
        const paused = await page.evaluate(`(() => { const a = ${SEAM}; if (!a) return null; if (a.session.paused) a.session.runner.skipScene(); return a.session.paused; })()`).catch(() => null);
        if (paused === false) break;
        await sleep(300);
      }
      const end = Date.now() + 240000;
      while (!propsAt && Date.now() < end) await sleep(500);
      await sleep(1500);
      for (const name of SPOTS) {
        const s = ALL_SPOTS[name];
        await page.evaluate(`(() => { const a = ${SEAM}; a.session.runtime.warpParty('w1', 'w1.start'); const p = a.host.player;
          p.pos.x = ${s.x}; p.pos.z = ${s.z}; p.pos.y = 0; p.vel.x = 0; p.vel.y = 0; p.vel.z = 0; p.facingYaw = ${s.yaw};
          const q = a.host.partnerActor; if (q) { q.pos.x = ${s.x} + 1.6; q.pos.z = ${s.z} - 1.2; q.pos.y = 0; } })()`);
        await sleep(3000);
        const hooked = await page.evaluate(FREEZE);
        const spot = { spot: name, hooked, levels: [] };
        if (hooked) {
          for (const [x, keep, shot] of [[1, true, 'life1'], [1, false, null], [0.5, false, 'life05'], [0, false, 'life0'], [1, false, 'life1-again']]) {
            const r = await page.evaluate(LEVEL(x, keep));
            if (shot) { r.shot = shot; await page.screenshot({ path: path.join(OUT, `stonerise-${tier}-${name}-${shot}.jpg`), type: 'jpeg', quality: 88, timeout: 120000 }); }
            spot.levels.push(r);
            console.log('stonerise', tier, name, shot ?? 'life1 (noise floor)', 'draws', r.draws, 'active', r.activeMeshes, 'parts', r.particles, 'diff', JSON.stringify(r.diff));
          }
        } else console.log('stonerise', tier, name, 'NO LIFE HOOK', errs[0] ?? '');
        await page.evaluate(THAW);
        row.spots.push(spot);
      }
    }
    rows.push(row);
    fs.writeFileSync(path.join(OUT, 'stonerise-strips.json'), JSON.stringify(rows, null, 1));
    await ctx.close();
  }
} finally { await browser.close(); stop(); }
