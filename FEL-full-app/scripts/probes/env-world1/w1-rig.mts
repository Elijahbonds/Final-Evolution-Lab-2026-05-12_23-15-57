// ENV-WORLD1 rig (lane/env-world1, 2026-12-05): World 1 (Stonerise) pictures and its phone row, on the static esbuild page the story's
// earlier lanes used (scripts/probes/improve-world/story-entry.tsx: the real /play/adventure stage, `?feel=` for the knobs).
//
//   JOB=shots  one page load per tier (TIERS=desktop,portrait,landscape), Chapter 1 resumed at b05-rail (AdventureMode's `?beat=` seam,
//              never saved), the opening scene skipped as SKIP does, the dressing's props landed; then for each SPOT the party is warped
//              (the runtime's own warp, so the camera snaps) to the spot and faced north, the game camera settles, and the frame is
//              FROZEN (the harness loop stopped, animations held, the art's clock held). With the art mounted (art.world1 on) the same
//              frozen frame is rendered ON, OFF (every part of the art reverted through its probe hook), ON again: the off render
//              must equal a knob-0 load and on-again must equal on. Without the hook (a knob-0 or a before build) one picture.
//   JOB=perf   the phone row (`adventure-story` in lib/babylon/config/mobileBudget.json): 390x844 upright and 844x390 sideways, DPR 3,
//              touch, CPU 4x, `?perf=off`, the backing cut RASTER (4) times after load as _perf-sweep.mts does; per run: load at a beat,
//              skip the scene, wait for the props, then 8 s of play driven by keys plus a sweep of the spots (warps), every frame's
//              real WebGL draws, active meshes and live particles recorded; texture MB by the sweep's formula. Worst frame per metric.
// Env: OUT, PORT (3945, LANES.md), SITE (a built site to reuse: a "before" bundle), TIERS, SPOTS, SIDES ('off={"art.world1":0};on={}'),
//      RUNS (3), PLACES (b05-rail), ORIENT (portrait,landscape), THROTTLE (4), RASTER (4), TAG.
//   /home/user/wt/gate-run.sh 880 env OUT=<dir> JOB=shots npx tsx scripts/probes/env-world1/w1-rig.mts
import { chromium, type Page, type Browser } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = process.env.OUT ?? '/tmp/env-world1';
const JOB = process.env.JOB ?? 'shots';
const TAG = process.env.TAG ?? 'w1';
const PORT = Number(process.env.PORT ?? 3945);
const RUNS = Number(process.env.RUNS ?? 3);
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const RASTER = Number(process.env.RASTER ?? 4);
const SIDES = (process.env.SIDES ?? 'on={}').split(';').filter(Boolean).map((s) => { const i = s.indexOf('='); return { name: s.slice(0, i), feel: JSON.parse(s.slice(i + 1)) as Record<string, number> }; });
/** The spots: where the party stands (x, z) and faces (yaw, 0 = north, toward the hub). */
const ALL_SPOTS: Record<string, { x: number; z: number; yaw: number }> = {
  causeway: { x: 0, z: -566, yaw: 0 },     // P0, the run-up: the rail and the first void ahead
  wall: { x: -2, z: -436, yaw: 0 },        // P1: the run-wall and the second void
  chain: { x: 0, z: -384, yaw: 0 },        // P2: the chasm and the wisps' line
  field: { x: 0, z: -330, yaw: 0 },        // P3: the field, the cover
  arena: { x: 0, z: -176, yaw: 0 },        // P4: the arena
  court: { x: -12, z: -150, yaw: Math.PI / 2 },   // P4, facing east: the old court and its east rim
  edge: { x: 0, z: -118, yaw: 0 },         // the arena's lip: the hub across the void (the flight home)
};
const SPOTS = (process.env.SPOTS ?? 'causeway,wall,field,arena,court,edge').split(',').filter((s) => ALL_SPOTS[s]);
fs.mkdirSync(OUT, { recursive: true });

// ── the page ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const SITE = process.env.SITE ?? path.join(OUT, 'site');
if (!process.env.SITE || !fs.existsSync(path.join(SITE, 'story.js'))) {
  fs.mkdirSync(path.join(SITE, 'play/adventure'), { recursive: true });
  const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
  await esbuild.build({
    absWorkingDir: APP, entryPoints: [path.join(APP, 'scripts/probes/improve-world/story-entry.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser',
    target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
    banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
    loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'story.js'),
  });
  execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(SITE, 'story.css')], { cwd: APP, stdio: 'ignore' });
  fs.writeFileSync(path.join(SITE, 'play/adventure/index.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/story.css"><style>html,body,#root{margin:0;height:100%;overflow:hidden;background:#000}</style></head><body><div id="root"></div><script src="/story.js"></script></body></html>`);
}
if (JOB === 'bundle') { console.log(`bundled ${SITE}`); process.exit(0); }   // JOB=bundle: the page only (outside the gate: no browser)
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stopServer = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stopServer);
const ORIGIN = `http://127.0.0.1:${PORT}`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(`${ORIGIN}/`)).status < 500) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

// every WebGL draw counted, reset each animation frame; active meshes and live particles per frame
const INIT = `(() => {
  const w = window; w.__name = (f) => f;
  w.__dc = { now: 0, frames: [] };
  try { for (const C of [w.WebGL2RenderingContext, w.WebGLRenderingContext]) { if (!C) continue; const P = C.prototype;
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[f]; if (!o) continue; P[f] = function (...a) { w.__dc.now++; return o.apply(this, a); }; } } } catch {}
  w.__rec = null;
  const tick = () => {
    const d = w.__FEL_DEV__; const s = d && d.scene;
    if (w.__rec && s) { let parts = 0; for (const ps of s.particleSystems) parts += ps.getActiveCount ? ps.getActiveCount() : 0;
      w.__rec.push([w.__dc.now, s.getActiveMeshes().length, parts]);
      // the particles' owners in a busy frame (which system the worst frame's live particles belong to)
      if (parts > 40 && (!w.__psWorst || parts > w.__psWorst.n)) w.__psWorst = { n: parts, by: s.particleSystems.map((p) => [p.name, p.getActiveCount ? p.getActiveCount() : 0]).filter((x) => x[1] > 0) }; }
    w.__dc.now = 0; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})();`;
const TEXMB = `(() => { const s = window.__FEL_DEV__.scene; const C = s.getEngine().getLoadedTexturesCache(), RT = new Set([5, 6, 12, 14]); let sweep = 0; const big = [];
  for (const t of C) { const w = t.width, h = t.height; if (!w || !h || RT.has(t.source)) continue; const b = w * h * 4 * (t.generateMipMaps ? 1.33 : 1) * (t.isCube ? 6 : 1); sweep += b; big.push([Math.round(b / 104857.6) / 10, w + 'x' + h, String(t.url || t.label || '').slice(-40)]); }
  big.sort((a, b) => b[0] - a[0]); return { textureMb: Math.round(sweep / 1048576), top: big.slice(0, 10) }; })()`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SEAM = 'window.__FEL_DEV__.scene.metadata.adventure';

async function open(browser: Browser, vp: { w: number; h: number; dpr: number; touch: boolean }, feel: Record<string, number>, beat: string, throttle: number) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.dpr, isMobile: vp.touch, hasTouch: vp.touch });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  let propsAt = 0;
  page.on('console', (m) => { const t = m.text(); if (/story dress: \d+ props/.test(t)) propsAt = Date.now(); if (/\[FEL-W1\]/.test(t)) console.log('   page:', t.slice(0, 200)); });
  if (throttle !== 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }); }
  const q = [`beat=${beat}`, Object.keys(feel).length ? `feel=${encodeURIComponent(JSON.stringify(feel))}` : '', 'perf=off'].filter(Boolean).join('&');
  const t0 = Date.now();
  await page.goto(`${ORIGIN}/play/adventure/index.html?${q}`, { waitUntil: 'load' });
  const press = (l: ReturnType<Page['locator']>) => (vp.touch ? l.tap() : l.click()).catch(() => {});
  const pick = await page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 180000 }).then((h) => h.getAttribute('data-testid')).catch(() => null);
  if (pick === 'adventure-partner-picker') {
    await press(page.locator('[data-testid^="partner-species-"]').first());
    await page.waitForTimeout(300);
    await press(page.getByTestId('adventure-partner-confirm'));
  }
  const ready = await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 300000 }).then(() => true).catch(() => false);
  const readySec = ready ? +((Date.now() - t0) / 1000).toFixed(1) : null;
  if (!ready) return { ctx, page, errors, readySec, ok: false };
  await press(page.getByTestId('adventure-start'));
  for (let k = 0; k < 40; k++) {
    const paused = await page.evaluate(`(() => { const a = ${SEAM}; if (!a) return null; if (a.session.paused) a.session.runner.skipScene(); return a.session.paused; })()`).catch(() => null);
    if (paused === false) break;
    await sleep(300);
  }
  const end = Date.now() + 240000;   // the nature kit lands after ~60 frames and its loads; a busy shared box needs the time
  while (!propsAt && Date.now() < end) await sleep(500);
  await page.waitForTimeout(1500);
  return { ctx, page, errors, readySec, ok: true, propsSec: propsAt ? +((propsAt - t0) / 1000).toFixed(1) : null };
}

/** Warp the party to a spot (the runtime's own warp, so the camera snaps), facing `yaw`; the camera settles for `ms`. */
async function goTo(page: Page, spot: { x: number; z: number; yaw: number }, ms = 2500) {
  await page.evaluate(`(() => { const a = ${SEAM}; a.session.runtime.warpParty('w1', 'w1.start'); const p = a.host.player;
    p.pos.x = ${spot.x}; p.pos.z = ${spot.z}; p.pos.y = 0; p.vel.x = 0; p.vel.y = 0; p.vel.z = 0; p.facingYaw = ${spot.yaw};
    const q = a.host.partnerActor; if (q) { q.pos.x = ${spot.x} + 1.6; q.pos.z = ${spot.z} - 1.2; q.pos.y = 0; } })()`);
  await page.waitForTimeout(ms);
}

const FREEZE = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); window.__loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); s.animationsEnabled = false;
  const a = s.metadata && s.metadata.felArtWorld1; if (a) a.freeze(true); s.render(); return !!a; })()`;
const RENDER = (on: boolean | null) => `(() => { const s = window.__FEL_DEV__.scene; const a = s.metadata && s.metadata.felArtWorld1; if (a && ${on !== null}) a.setOn(${!!on}); s.render(); s.render(); return a ? a.isOn() : null; })()`;

async function shots() {
  const TIERS = (process.env.TIERS ?? 'desktop,portrait,landscape').split(',');
  const VP: Record<string, { w: number; h: number; dpr: number; touch: boolean }> = {
    desktop: { w: 1280, h: 720, dpr: 1, touch: false }, portrait: { w: 390, h: 844, dpr: 2, touch: true }, landscape: { w: 844, h: 390, dpr: 2, touch: true },
  };
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const out: Record<string, unknown>[] = [];
  try {
    for (const tier of TIERS) for (const side of SIDES) {
      const t = Date.now();
      const o = await open(browser, VP[tier], side.feel, process.env.BEAT ?? 'b05-rail', 1);
      const row: Record<string, unknown> = { tier, side: side.name, readySec: o.readySec, propsSec: o.propsSec, errors: o.errors };
      if (!o.ok) { out.push(row); await o.ctx.close(); continue; }
      for (const s of SPOTS) {
        await goTo(o.page, ALL_SPOTS[s]);
        const hook = await o.page.evaluate(FREEZE);
        const base = path.join(OUT, `${TAG}-${tier}-${s}-${side.name}`);
        const snap = (w: string) => o.page.screenshot({ path: `${base}${w}.jpg`, type: 'jpeg', quality: 85, timeout: 120000 }).catch(() => {});
        if (hook) {
          await o.page.evaluate(RENDER(true)); await snap('-on');
          await o.page.evaluate(RENDER(false)); await snap('-off');
          await o.page.evaluate(RENDER(true)); await snap('-on2');
        } else { await o.page.evaluate(RENDER(null)); await snap(''); }
        // thaw: the harness's own loop functions back (saved at the freeze), the animations and the art's clock running again
        await o.page.evaluate(`(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); s.animationsEnabled = true; const a = s.metadata.felArtWorld1; if (a) a.freeze(false); for (const f of window.__loops || []) e.runRenderLoop(f); })()`);
        (row.spots ??= [] as string[]) && (row.spots as string[]).push(`${s}${hook ? ' (on/off/on)' : ''}`);
      }
      row.draw = await o.page.evaluate(TEXMB).catch(() => null);
      row.errors = o.errors;
      out.push(row);
      console.log(`shots ${tier} ${side.name} ${Math.round((Date.now() - t) / 1000)}s ready ${o.readySec} props ${o.propsSec} ${JSON.stringify(row.spots)} err ${o.errors.length}`);
      fs.writeFileSync(path.join(OUT, `${TAG}-shots.json`), JSON.stringify(out, null, 1));
      await o.ctx.close();
    }
  } finally { await browser.close(); }
}

async function perf() {
  const ORIENT = (process.env.ORIENT ?? 'portrait,landscape').split(',');
  const PLACES = (process.env.PLACES ?? 'b05-rail').split(',');
  const VP: Record<string, { w: number; h: number; dpr: number; touch: boolean }> = { portrait: { w: 390, h: 844, dpr: 3, touch: true }, landscape: { w: 844, h: 390, dpr: 3, touch: true } };
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const out: Record<string, unknown>[] = [];
  try {
    for (let r = 1; r <= RUNS; r++) for (const place of PLACES) for (const orient of ORIENT) for (const side of SIDES) {
      const t = Date.now();
      const o = await open(browser, VP[orient], side.feel, place, THROTTLE);
      const row: Record<string, unknown> = { run: r, place, orient, side: side.name, readySec: o.readySec, propsSec: o.propsSec };
      if (o.ok) {
        if (RASTER !== 1) await o.page.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`).catch(() => {});
        await o.page.evaluate('window.__rec = []');
        // 8 s of play, the keys driving (the look rig's drive), then the spots in turn (the worst views of the world)
        const end = Date.now() + 8000; let i = 0;
        while (Date.now() < end) { const k = ['w', 'd', 's', 'a'][i % 4]; await o.page.keyboard.down(k).catch(() => {}); await sleep(700); await o.page.keyboard.up(k).catch(() => {}); await o.page.keyboard.press(i % 2 ? 'Space' : 'j').catch(() => {}); i++; await sleep(700); }
        for (const s of SPOTS) await goTo(o.page, ALL_SPOTS[s], 2500);
        const rec = await o.page.evaluate('window.__rec') as number[][];
        const max = (k: number) => rec.reduce((m, f) => Math.max(m, f[k]), 0);
        const tex = await o.page.evaluate(TEXMB).catch(() => null) as { textureMb: number; top: unknown[] } | null;
        Object.assign(row, { frames: rec.length, drawCalls: max(0), activeMeshes: max(1), particles: max(2), textureMb: tex?.textureMb ?? null, top: tex?.top ?? null,
          psWorst: await o.page.evaluate('window.__psWorst || null').catch(() => null) });
      }
      row.errors = o.errors;
      out.push(row);
      console.log(`perf r${r} ${place} ${orient} ${side.name} ${Math.round((Date.now() - t) / 1000)}s ready ${o.readySec} frames ${row.frames} draws ${row.drawCalls} meshes ${row.activeMeshes} parts ${row.particles} ${JSON.stringify((row.psWorst as { by?: unknown } | null)?.by ?? null)} tex ${row.textureMb} MB err ${o.errors.length}`);
      fs.writeFileSync(path.join(OUT, `${TAG}-perf.json`), JSON.stringify(out, null, 1));
      await o.ctx.close();
    }
  } finally { await browser.close(); }
}

try { if (JOB === 'perf') await perf(); else await shots(); } finally { stopServer(); }
process.exit(0);
