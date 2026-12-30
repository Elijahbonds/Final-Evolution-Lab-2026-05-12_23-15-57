// STORY-CH2 phone rig (lane/story-ch2, 2026-12-17): Chapter 2 against the story's phone row (`adventure-story` in
// lib/babylon/config/mobileBudget.json), BEFORE (Chapter 2's knobs at 0, as it ships) and AFTER (story.ch2 and story.ch2Grey at 1), in both
// orientations. A copy of lane/adv-phone's phone-rig (scripts/probes/adv-phone/phone-rig.mts: the same page, profile, draw counter, texture
// count and drive) with World 2's spots added: each spot names its world, and the party is warped through the runtime's own warp there.
//
//   JOB=perf   per run: 8 s of play from BEAT, then the party at SPOTS (default: Stonerise's seven, as phone-rig; W2=1 for World 2's seven).
//   JOB=play   Chapter 2 played start to end by the page's own ?demo=1 script on the phone profile (390×844 portrait), fast-forwarded
//              through the probe seam, a JPG at every beat and at the end card, the save checked (ch02 done, no XP paid).
// Env: OUT, PORT (3921, LANES.md), SITE, JOB, SIDES, RUNS (1), ORIENT, SPOTS, W2, THROTTLE (4), RASTER (4), TAG, BEAT, DUMP=1 (JOB=perf: every skinned part and what keeps it apart, <TAG>-parts.json),
//      HANDOFF=1 (JOB=play with BEAT=b16-home-again: Chapter 1's end card, its button, then Chapter 2 must start in the same session).
//   /home/user/wt/gate-run.sh 880 env OUT=<dir> JOB=perf W2=1 SIDES='on={"story.ch2":1,"story.ch2Grey":1}' BEAT=b04-first-shots npx tsx scripts/probes/story-ch2/ch2-rig.mts
import { chromium, type Page, type Browser } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
// lane/phone-ktx2 (owner card v32, p-ktx2count): the row's texture MB at the GPU's real size (a KTX2 map at its block rate, as
// _perf-sweep.mts and PerfMonitor count it); the old count (every map at 4 B/px) is left in the page as window.__rgbaMb
import * as tbNs from '../../../lib/babylon/core/textureBytes.ts';
const { TEXTURE_BYTES_JS } = ((tbNs as unknown as { default?: typeof tbNs }).default ?? tbNs);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = process.env.OUT ?? '/tmp/adv-phone';
const JOB = process.env.JOB ?? 'perf';
const TAG = process.env.TAG ?? 'adv';
const PORT = Number(process.env.PORT ?? 3921);
const RUNS = Number(process.env.RUNS ?? 1);
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const RASTER = Number(process.env.RASTER ?? 4);
const SIDES = (process.env.SIDES ?? 'on={}').split(';').filter(Boolean).map((s) => { const i = s.indexOf('='); return { name: s.slice(0, i), feel: JSON.parse(s.slice(i + 1)) as Record<string, number> }; });
/** w1-rig's spots (x, z, yaw; 0 = north, toward the hub), all seven. */
const ALL_SPOTS: Record<string, { w: string; s: string; x: number; z: number; yaw: number }> = {
  causeway: { w: 'w1', s: 'w1.start', x: 0, z: -566, yaw: 0 }, wall: { w: 'w1', s: 'w1.start', x: -2, z: -436, yaw: 0 }, chain: { w: 'w1', s: 'w1.start', x: 0, z: -384, yaw: 0 },
  field: { w: 'w1', s: 'w1.start', x: 0, z: -330, yaw: 0 }, arena: { w: 'w1', s: 'w1.start', x: 0, z: -176, yaw: 0 },
  court: { w: 'w1', s: 'w1.start', x: -12, z: -150, yaw: Math.PI / 2 }, edge: { w: 'w1', s: 'w1.start', x: 0, z: -118, yaw: 0 },
  // the hub facing north across the void, where World 2 is in view (lane/story-ch2)
  'hub.n': { w: 'hub', s: 'hub.home', x: 0, z: 24, yaw: 0 },
  // World 2 (lane/story-ch2): the arrival, the childhood court both ways, the wall run, the chain, the district, the event court, the friend's side
  'w2.start': { w: 'w2', s: 'w2.start', x: 0, z: 156, yaw: 0 }, 'w2.court': { w: 'w2', s: 'w2.start', x: -6, z: 180, yaw: 0.6 },
  'w2.courtS': { w: 'w2', s: 'w2.start', x: 4, z: 204, yaw: Math.PI }, 'w2.wall': { w: 'w2', s: 'w2.start', x: 2, z: 216, yaw: 0 },
  'w2.chain': { w: 'w2', s: 'w2.start', x: 0, z: 268, yaw: 0 }, 'w2.district': { w: 'w2', s: 'w2.start', x: 0, z: 316, yaw: 0 },
  'w2.event': { w: 'w2', s: 'w2.start', x: 6, z: 356, yaw: -0.3 }, 'w2.friend': { w: 'w2', s: 'w2.start', x: 0, z: 404, yaw: Math.PI },
};
const W2_SPOTS = 'w2.start,w2.court,w2.courtS,w2.wall,w2.chain,w2.district,w2.event,w2.friend';
const SPOTS = (process.env.SPOTS ?? (process.env.W2 === '1' ? W2_SPOTS : 'causeway,wall,chain,field,arena,court,edge')).split(',').filter((s) => ALL_SPOTS[s]);
fs.mkdirSync(OUT, { recursive: true });

// ── the page (w1-rig's bundle: the real /play/adventure stage, `?feel=` for the knobs) ──
const SITE = process.env.SITE ?? path.join(OUT, 'site');
if (!process.env.SITE || !fs.existsSync(path.join(SITE, 'story.js'))) {
  fs.mkdirSync(path.join(SITE, 'play/adventure'), { recursive: true });
  const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
  await esbuild.build({
    absWorkingDir: APP, entryPoints: [path.join(APP, process.env.ENTRY ?? 'scripts/probes/improve-world/story-entry.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser',
    target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
    banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
    loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'story.js'),
  });
  execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(SITE, 'story.css')], { cwd: APP, stdio: 'ignore' });
  fs.writeFileSync(path.join(SITE, 'play/adventure/index.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/story.css"><style>html,body,#root{margin:0;height:100%;overflow:hidden;background:#000}</style></head><body><div id="root"></div><script src="/story.js"></script></body></html>`);
}
if (JOB === 'bundle') { console.log(`bundled ${SITE}`); process.exit(0); }
let server: ReturnType<typeof spawn> | null = null;
const stopServer = () => { try { server?.kill(); } catch { /* gone */ } server = null; };
process.on('exit', stopServer);
const ORIGIN = `http://127.0.0.1:${PORT}`;
async function serve(site: string) {
  stopServer();
  await new Promise((r) => setTimeout(r, 300));
  server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), site, String(PORT)], { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`${ORIGIN}/`)).status < 500) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }
}

// every WebGL draw counted (reset each animation frame), split by the viewport it went into; the worst frame's make-up kept
const INIT = `(() => {
  const w = window; w.__name = (f) => f;
  w.__dc = { now: 0, by: {}, vp: '?' };
  try { for (const C of [w.WebGL2RenderingContext, w.WebGLRenderingContext]) { if (!C) continue; const P = C.prototype;
    const ov = P.viewport; P.viewport = function (x, y, a, b) { w.__dc.vp = a + 'x' + b; return ov.apply(this, arguments); };
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[f]; if (!o) continue;
      P[f] = function (...a) { w.__dc.now++; w.__dc.by[w.__dc.vp] = (w.__dc.by[w.__dc.vp] || 0) + 1; return o.apply(this, a); }; } } } catch {}
  w.__rec = null; w.__worst = { d: null, m: null, p: null };
  w.__dc.names = {};
  const tick = () => {
    const d = w.__FEL_DEV__; const s = d && d.scene;
    // once: every Mesh.render counted by viewport and name (what each draw is; particles and post passes are not meshes)
    // once: the shadow generator's per-submesh draw counted by caster name ('shadow <name>'), the bake's statics among them
    if (s && !w.__shadowHooked) { const L = s.lights.find((l) => l.getShadowGenerator && l.getShadowGenerator()); const g = L && L.getShadowGenerator();
      if (g && g._renderSubMeshForShadowMap) { const o = g._renderSubMeshForShadowMap; w.__shadowHooked = true;
        g._renderSubMeshForShadowMap = function (sub) { const k = 'shadow ' + sub.getMesh().name; w.__dc.names[k] = (w.__dc.names[k] || 0) + 1; return o.apply(this, arguments); }; } }
    if (s && !w.__meshHooked) { const m0 = s.meshes.find((m) => m.getClassName && m.getClassName() === 'Mesh'); if (m0) { const P = Object.getPrototypeOf(m0); const o = P.render; w.__meshHooked = true;
      P.render = function (sub, a, b) { const k = w.__dc.vp + ' ' + this.name; w.__dc.names[k] = (w.__dc.names[k] || 0) + 1; return o.apply(this, arguments); }; } }
    if (w.__rec && s) { let parts = 0; for (const ps of s.particleSystems) parts += ps.getActiveCount ? ps.getActiveCount() : 0;
      const am = s.getActiveMeshes(); const n = am.length; const dc = w.__dc.now;
      const sc = s.metadata && s.metadata.felShadowCache; const st = sc && sc.stats ? sc.stats() : null;
      let sk = 0; for (let i = 0; i < n; i++) if (am.data[i].skeleton) sk++;
      w.__rec.push([dc, n, parts, Object.assign({}, w.__dc.by), st ? st.bakes : -1, w.__spot, sk]);
      const cam = s.activeCamera; const at = cam ? [Math.round(cam.globalPosition.x), Math.round(cam.globalPosition.y), Math.round(cam.globalPosition.z)] : null;
      const names = () => { const o = []; for (let i = 0; i < n; i++) { const m = am.data[i]; o.push(m.name + (m.subMeshes && m.subMeshes.length > 1 ? '[' + m.subMeshes.length + ']' : '') + (m.thinInstanceCount ? '{ti' + m.thinInstanceCount + '}' : '')); } return o.sort(); };
      if (!w.__worst.d || dc > w.__worst.d.n) w.__worst.d = { n: dc, by: Object.assign({}, w.__dc.by), at, meshes: names(), spot: w.__spot, cache: st, names: Object.assign({}, w.__dc.names),
        casters: (() => { try { const L = s.lights.find((l) => l.getShadowGenerator && l.getShadowGenerator()); const g = L && L.getShadowGenerator(); const rl = g && g.getShadowMap().renderList; return rl ? rl.filter((m) => m.isEnabled() && m.isVisible).map((m) => m.name) : null; } catch (e) { return String(e); } })() };
      w.__bySpot = w.__bySpot || {}; const ws = w.__bySpot[w.__spot];
      if (!ws || dc > ws.n) w.__bySpot[w.__spot] = { n: dc, at, by: Object.assign({}, w.__dc.by), meshes: n, names: Object.assign({}, w.__dc.names), bakes: st ? st.bakes : -1 };
      if (!w.__worst.m || n > w.__worst.m.n) w.__worst.m = { n, at, meshes: names(), spot: w.__spot };
      if (!w.__worst.p || parts > w.__worst.p.n) w.__worst.p = { n: parts, at, spot: w.__spot, by: s.particleSystems.map((p) => [p.name, p.getActiveCount ? p.getActiveCount() : 0, p.getCapacity ? p.getCapacity() : 0]).filter((x) => x[1] > 0) }; }
    w.__dc.now = 0; w.__dc.by = {}; w.__dc.names = {}; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})();`;
const TEXMB = `(() => { const s = window.__FEL_DEV__.scene; const C = s.getEngine().getLoadedTexturesCache(), RT = new Set([5, 6, 12, 14]); let sweep = 0, gpu = 0;
  for (const t of C) { const w = t.width, h = t.height; if (!w || !h || RT.has(t.source)) continue; sweep += w * h * 4 * (t.generateMipMaps ? 1.33 : 1) * (t.isCube ? 6 : 1); gpu += (${TEXTURE_BYTES_JS})(t); }
  window.__rgbaMb = Math.round(sweep / 1048576);
  return Math.round(gpu / 1048576); })()`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SEAM = 'window.__FEL_DEV__.scene.metadata.adventure';

async function open(browser: Browser, vp: { w: number; h: number; dpr: number; touch: boolean }, feel: Record<string, number>, beat: string, throttle: number) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.dpr, isMobile: vp.touch, hasTouch: vp.touch });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  let propsAt = 0;
  page.on('console', (m) => { const t = m.text(); if (/story dress: \d+ props/.test(t)) propsAt = Date.now(); if (/\[FEL-(W1|SPP)\]/.test(t)) console.log('   page:', t.slice(0, 240)); });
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
  const end = Date.now() + 240000;
  while (!propsAt && Date.now() < end) await sleep(500);
  await page.waitForTimeout(1500);
  return { ctx, page, errors, readySec, ok: true, propsSec: propsAt ? +((propsAt - t0) / 1000).toFixed(1) : null };
}

/** w1-rig's warp: the runtime's own, so the camera snaps; then the party placed at the spot facing `yaw`, the camera settling `ms`. */
async function goTo(page: Page, name: string, ms = 2500) {
  const spot = ALL_SPOTS[name];
  await page.evaluate(`(() => { window.__spot = ${JSON.stringify(name)}; const a = ${SEAM}; a.session.runtime.warpParty(${JSON.stringify(spot.w)}, ${JSON.stringify(spot.s)}); const p = a.host.player;
    p.pos.x = ${spot.x}; p.pos.z = ${spot.z}; p.pos.y = 0; p.vel.x = 0; p.vel.y = 0; p.vel.z = 0; p.facingYaw = ${spot.yaw};
    const q = a.host.partnerActor; if (q) { q.pos.x = ${spot.x} + 1.6; q.pos.z = ${spot.z} - 1.2; q.pos.y = 0; } })()`);
  await page.waitForTimeout(ms);
}

const LAUNCH = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'];

async function perf(SIDES: { name: string; feel: Record<string, number> }[], TAG: string) {
  const ORIENT = (process.env.ORIENT ?? 'portrait,landscape').split(',');
  const VP: Record<string, { w: number; h: number; dpr: number; touch: boolean }> = { portrait: { w: 390, h: 844, dpr: 3, touch: true }, landscape: { w: 844, h: 390, dpr: 3, touch: true } };
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: LAUNCH });
  const out: Record<string, unknown>[] = [];
  try {
    for (let r = 1; r <= RUNS; r++) for (const orient of ORIENT) for (const side of SIDES) {
      const t = Date.now();
      const o = await open(browser, VP[orient], side.feel, process.env.BEAT ?? 'b05-rail', THROTTLE);
      const row: Record<string, unknown> = { run: r, orient, side: side.name, readySec: o.readySec, propsSec: o.propsSec };
      if (o.ok) {
        if (RASTER !== 1) await o.page.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`).catch(() => {});
        await o.page.evaluate('window.__spot = "play"; window.__rec = []; window.__bySpot = {}; window.__worst = { d: null, m: null, p: null }');
        const end = Date.now() + 8000; let i = 0;
        while (Date.now() < end) { const k = ['w', 'd', 's', 'a'][i % 4]; await o.page.keyboard.down(k).catch(() => {}); await sleep(700); await o.page.keyboard.up(k).catch(() => {}); await o.page.keyboard.press(i % 2 ? 'Space' : 'j').catch(() => {}); i++; await sleep(700); }
        for (const s of SPOTS) await goTo(o.page, s, 2500);
        const rec = await o.page.evaluate('window.__rec') as number[][];
        const max = (k: number) => rec.reduce((m, f) => Math.max(m, f[k]), 0);
        const med = (xs: number[]) => { const v = [...xs].sort((p, q) => p - q); return v.length ? v[Math.floor(v.length / 2)] : null; };
        // per frame: the scene's draws (the largest viewport) and the shadow map's (a square one); the frames a bake happened on
        const split = rec.map((f) => { const by = f[3] as unknown as Record<string, number>; let sq = 0, sc = 0, big = 0; for (const [k, v] of Object.entries(by)) { const [a, b2] = k.split('x').map(Number); if (a === b2 && a >= 512) sq += v; else if (a * b2 > big) { big = a * b2; sc = v; } } return { sq, sc }; });
        const bakeFrames = rec.map((f, i) => (i > 0 && (f[4] as number) > (rec[i - 1][4] as number) ? i : -1)).filter((i) => i >= 0);
        Object.assign(row, { median: { draws: med(rec.map((f) => f[0])), scene: med(split.map((x) => x.sc)), shadow: med(split.map((x) => x.sq)), meshes: med(rec.map((f) => f[1])) },
          bakes: bakeFrames.map((i) => ({ spot: rec[i][5], draws: rec[i][0], shadow: split[i].sq })),
          worstNoBake: Math.max(0, ...rec.map((f, i) => (bakeFrames.includes(i) ? 0 : f[0]))),
          worstSceneDraws: Math.max(0, ...split.map((x) => x.sc)), worstShadowDraws: Math.max(0, ...split.map((x) => x.sq)),
          frames: rec.length, drawCalls: max(0), activeMeshes: max(1), particles: max(2), skinned: max(6), textureMb: await o.page.evaluate(TEXMB).catch(() => null),
          worst: await o.page.evaluate('window.__worst').catch(() => null), bySpot: await o.page.evaluate('window.__bySpot').catch(() => null),
          series: rec.map((f, i) => [f[0], split[i].sc, split[i].sq, f[1], f[2], f[5], bakeFrames.includes(i) ? 1 : 0]), knobs: await o.page.evaluate('(() => { const h = window.__FEL_DEV__.scene.metadata.felStoryPhonePerf; return h ? h.report() : null; })()').catch(() => null) });
      }
      if (process.env.DUMP && o.ok) {   // what keeps a body's parts apart (core/bodyMerge.ts)
        const d = await o.page.evaluate(`(() => { const sc = window.__FEL_DEV__.scene; const h = sc.__felBodyMerge;
          const gens = sc.lights.map((l) => l.getShadowGenerator && l.getShadowGenerator()).filter(Boolean);
          const top = (m) => { let n = m; while (n.parent) n = n.parent; return n.name; };
          const parts = sc.meshes.filter((m) => m.skeleton && m.isEnabled()).map((m) => ({ name: m.name, root: top(m), act: m.layerMask !== 0 && m.isVisible, mat: m.material && m.material.name,
            kinds: m.getVerticesDataKinds().join(','), morph: m.morphTargetManager ? m.morphTargetManager.numTargets : 0, cast: gens.map((g) => { const l = g.getShadowMap() && g.getShadowMap().renderList; return l && l.indexOf(m) >= 0 ? 1 : 0; }).join(''),
            recv: m.receiveShadows, group: m.renderingGroupId, side: m.sideOrientation, over: m.overrideMaterialSideOrientation, va: m.hasVertexAlpha, vc: m.useVertexColors, infl: m.numBoneInfluencers, cull: m.cullingStrategy, alw: m.alwaysSelectAsActiveMesh, vis: m.visibility,
            idx32: !!(m.geometry && m.geometry.getIndexBuffer() && m.geometry.getIndexBuffer().is32Bits), lights: m.lightSources.length, sk: m.skeleton.uniqueId }));
          return { detail: h ? h.detail() : null, stats: h ? h.stats() : null, parts }; })()`);
        fs.writeFileSync(path.join(OUT, `${TAG}-parts.json`), JSON.stringify(d, null, 1));
      }
      row.errors = o.errors;
      out.push(row);
      const W = row.worst as { d?: { by: unknown; spot: string }; m?: { spot: string }; p?: { by: unknown; spot: string } } | undefined;
      console.log(`   median ${JSON.stringify(row.median)} bakes ${JSON.stringify(row.bakes)} worst(no bake) ${row.worstNoBake} worst scene ${row.worstSceneDraws} worst shadow ${row.worstShadowDraws}`);
      console.log(`perf r${r} ${orient} ${side.name} ${Math.round((Date.now() - t) / 1000)}s ready ${o.readySec} frames ${row.frames} draws ${row.drawCalls} (${W?.d?.spot} ${JSON.stringify(W?.d?.by)}) meshes ${row.activeMeshes} (${W?.m?.spot}) skinned ${row.skinned} parts ${row.particles} (${W?.p?.spot} ${JSON.stringify(W?.p?.by)}) tex ${row.textureMb} MB err ${o.errors.length}`);
      fs.writeFileSync(path.join(OUT, `${TAG}-perf.json`), JSON.stringify(out, null, 1));
      await o.ctx.close();
    }
  } finally { await browser.close(); }
}

const FREEZE = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); window.__loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); s.animationsEnabled = false;
  const a = s.metadata && s.metadata.felArtWorld1; if (a) a.freeze(true); s.render(); return !!(s.metadata && s.metadata.felStoryPhonePerf); })()`;
const RENDER = (on: boolean | null) => `(() => { const s = window.__FEL_DEV__.scene; const h = s.metadata && s.metadata.felStoryPhonePerf; if (h && ${on !== null}) h.setOn(${!!on}); s.render(); s.render(); return h ? h.isOn() : null; })()`;
const THAW = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); s.animationsEnabled = true; const a = s.metadata.felArtWorld1; if (a) a.freeze(false); for (const f of window.__loops || []) e.runRenderLoop(f); })()`;

/** Mean |a − b| over RGB (of 255) and the share of pixels differing by more than 16 on any channel, from two JPEG screenshots. */
async function diff(page: Page, a: string, b: string): Promise<{ mean: number; over16: number } | null> {
  const enc = (f: string) => `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
  return page.evaluate(async ([x, y]) => {
    const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const [A, B] = await Promise.all([load(x), load(y)]);
    const c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const g = c.getContext('2d')!;
    g.drawImage(A, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data; g.drawImage(B, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
    let s = 0, n = 0; for (let i = 0; i < da.length; i += 4) { const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2])); s += (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3; if (d > 16) n++; }
    const px = da.length / 4; return { mean: +(s / px).toFixed(3), over16: +((100 * n) / px).toFixed(3) };
  }, [enc(a), enc(b)]).catch(() => null);
}

async function shots() {
  const TIERS = (process.env.TIERS ?? 'portrait,landscape').split(',');
  const VP: Record<string, { w: number; h: number; dpr: number; touch: boolean }> = {
    desktop: { w: 1280, h: 720, dpr: 1, touch: false }, portrait: { w: 390, h: 844, dpr: 2, touch: true }, landscape: { w: 844, h: 390, dpr: 2, touch: true },
  };
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: LAUNCH });
  const out: Record<string, unknown>[] = [];
  try {
    for (const tier of TIERS) for (const side of SIDES) {
      const t = Date.now();
      const o = await open(browser, VP[tier], side.feel, process.env.BEAT ?? 'b05-rail', 1);
      const row: Record<string, unknown> = { tier, side: side.name, readySec: o.readySec, propsSec: o.propsSec, spots: {} as Record<string, unknown> };
      if (!o.ok) { out.push(row); await o.ctx.close(); continue; }
      for (const s of SPOTS) {
        await goTo(o.page, s);
        const hook = await o.page.evaluate(FREEZE);
        const base = path.join(OUT, `${TAG}-${tier}-${s}-${side.name}`);
        const snap = (w: string) => o.page.screenshot({ path: `${base}${w}.jpg`, type: 'jpeg', quality: 90, timeout: 120000 }).catch(() => {});
        const rec: Record<string, unknown> = { hook };
        if (hook) {
          await o.page.evaluate(RENDER(true)); await snap('-on');
          await o.page.evaluate(RENDER(false)); await snap('-off');
          await o.page.evaluate(RENDER(true)); await snap('-on2');
          rec.onVsOff = await diff(o.page, `${base}-on.jpg`, `${base}-off.jpg`);
          rec.onVsOn2 = await diff(o.page, `${base}-on.jpg`, `${base}-on2.jpg`);
        } else { await o.page.evaluate(RENDER(null)); await snap(''); }
        // the scene's make-up at this frame: every mesh (name, enabled, visible, layer, material, vertices), every particle system's
        // capacity, every shadow caster: a desktop load with the knobs on and one with them off must list the same
        rec.inventory = await o.page.evaluate(`(() => { const s = window.__FEL_DEV__.scene;
          const L = s.lights.find((l) => l.getShadowGenerator && l.getShadowGenerator()); const g = L && L.getShadowGenerator(); const rl = g ? g.getShadowMap().renderList || [] : [];
          const meshes = s.meshes.map((m) => [m.name, m.isEnabled(), m.isVisible, m.layerMask, m.material ? m.material.name : '', m.getTotalVertices ? m.getTotalVertices() : 0].join('|')).sort();
          const ps = s.particleSystems.map((p) => p.name + ':' + (p.getCapacity ? p.getCapacity() : '?')).sort();
          const casters = rl.map((m) => m.name).sort();
          const txt = JSON.stringify([meshes, ps, casters]); let h = 0; for (let i = 0; i < txt.length; i++) h = (h * 31 + txt.charCodeAt(i)) | 0;
          return { hash: h, meshes: meshes.length, particleSystems: ps, casters: casters.length }; })()`).catch(() => null);
        rec.report = await o.page.evaluate('(() => { const h = window.__FEL_DEV__.scene.metadata.felStoryPhonePerf; return h ? h.report() : null; })()').catch(() => null);
        await o.page.evaluate(THAW);
        (row.spots as Record<string, unknown>)[s] = rec;
      }
      row.errors = o.errors;
      out.push(row);
      console.log(`shots ${tier} ${side.name} ${Math.round((Date.now() - t) / 1000)}s ready ${o.readySec} ${JSON.stringify(row.spots)} err ${o.errors.length}`);
      fs.writeFileSync(path.join(OUT, `${TAG}-shots.json`), JSON.stringify(out, null, 1));
      await o.ctx.close();
    }
  } finally { await browser.close(); }
}


/** JOB=play: Chapter 2 start to end on the phone profile, by the page's own ?demo=1 script (the same driver as the headless test). */
async function play() {
  const f0 = SIDES[0]?.feel ?? {};   // SIDES defaults to 'on={}': an empty side means the chapter's own two knobs on
  const feelQ = encodeURIComponent(JSON.stringify(Object.keys(f0).length ? f0 : { 'story.ch2': 1, 'story.ch2Grey': 1 }));
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: LAUNCH });
  const verdict: Record<string, unknown> = { ok: true, failures: [] as string[], beats: [] as unknown[] };
  const fail = (why: string) => { verdict.ok = false; (verdict.failures as string[]).push(why); console.log('FAIL', why); };
  const errors: string[] = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript('window.__name = (f) => f');
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
    await page.goto(`${ORIGIN}/play/adventure/index.html?demo=1&beat=${process.env.BEAT ?? 'b01-gate-wakes'}&feel=${feelQ}`, { waitUntil: 'load' });
    const pick = await page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 180000 }).then((h) => h.getAttribute('data-testid')).catch(() => null);
    if (pick === 'adventure-partner-picker') { await page.getByTestId('adventure-partner-confirm').tap().catch(() => {}); }
    if (!(await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 300000 }).then(() => true).catch(() => false))) fail('the start button never enabled');
    await page.screenshot({ path: path.join(OUT, '00-start.jpg'), type: 'jpeg', quality: 70 });
    await page.getByTestId('adventure-start').tap().catch(() => {});
    for (let k = 0; k < 120; k++) { const b = await page.evaluate(`(() => { const a = ${SEAM}; return a ? a.state().beat : null; })()`).catch(() => null); if (b) break; await sleep(500); }
    const has = await page.evaluate(`(() => { const a = ${SEAM}; return a ? { w2: a.session.map.worlds.has('w2'), chapter: a.session.runner.chapterId, ch2: !!a.session.ch2 } : null; })()`);
    verdict.loaded = has;
    if (!(has as { w2?: boolean } | null)?.w2) fail(`World 2 not in the map (story.ch2 not on?): ${JSON.stringify(has)}`);
    let last = '';
    const t0 = Date.now();
    for (let k = 0; k < 4000; k++) {
      const st = await page.evaluate(`(() => { const a = ${SEAM}; if (!a) return null; for (let i = 0; i < 240; i++) { if (a.session.runner.done) break; if (a.session.paused && a.drive) a.drive(); a.session.tick(); }
        const d = a.session.ch2; const s = a.state(); return { beat: s.beat, done: s.done, doing: s.doing, light: d ? +d.light01.toFixed(2) : null, makes: d ? d.makes : null, shadow: d ? d.shadowPhase : null, pos: [Math.round(a.host.player.pos.x), Math.round(a.host.player.pos.y), Math.round(a.host.player.pos.z)] }; })()`) as { beat: string | null; done: boolean } | null;
      if (!st) { fail('the probe seam went away mid-chapter'); break; }
      if (st.beat && st.beat !== last) {
        last = st.beat;
        await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(OUT, `10-${st.beat}.jpg`), type: 'jpeg', quality: 70 });
        (verdict.beats as unknown[]).push({ ...st, at: Math.round((Date.now() - t0) / 1000) });
        console.log('beat', JSON.stringify(st));
      }
      if (st.done) break;
      if (Date.now() - t0 > 780000) { fail('the chapter did not finish inside 13 minutes of fast-forward'); break; }
    }
    const end = await page.evaluate(`(() => { const a = ${SEAM}; const s = a.session.save; return { done: a.session.runner.done, flags: s.story.flags, xp: s.player.xp, level: s.player.level, spells: s.player.spells.known, bosses: s.story.clearedBosses }; })()`).catch(() => null) as { done: boolean } | null;
    verdict.end = end;
    if (!end?.done) fail('Chapter 2 did not finish');
    if (process.env.HANDOFF === '1') {   // Chapter 1's end card -> its button -> Chapter 2 starts in the same session, no reload
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(OUT, '19-ch1-end.jpg'), type: 'jpeg', quality: 70 });
      const card = page.getByTestId('story-end-card');
      const words = await card.innerText().catch(() => '');
      const btn = card.getByRole('button', { name: /next chapter/i });
      if (!(await btn.isVisible().catch(() => false))) fail(`no "Next chapter" button: ${words.slice(0, 200)}`);
      await btn.tap().catch((e) => fail(`tap: ${String(e).slice(0, 120)}`));
      await page.waitForTimeout(3000);
      const next = await page.evaluate(`(() => { const a = ${SEAM}; return { chapter: a.session.runner.chapterId, running: a.session.runner.running, beat: a.state().beat }; })()`) as { chapter: string | null; running: boolean };
      verdict.handoff = { words: words.replace(/\s+/g, ' ').slice(0, 300), next };
      console.log('handoff', JSON.stringify(verdict.handoff));
      if (next.chapter !== 'ch02' || !next.running) fail('Chapter 2 did not start after the end card');
    }
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(OUT, '20-end.jpg'), type: 'jpeg', quality: 70 });
    verdict.endCard = await page.getByTestId('story-end-card').isVisible().catch(() => false);
    verdict.endText = await page.evaluate(() => (document.body.innerText ?? '').replace(/\s+/g, ' ').slice(0, 600));
    await ctx.close();
  } catch (e) { fail(`rig: ${String(e).slice(0, 600)}`); } finally { await browser.close(); }
  verdict.pageErrors = errors;
  if (errors.length) fail(`page errors: ${errors.length}`);
  fs.writeFileSync(path.join(OUT, `${TAG}-play.json`), JSON.stringify(verdict, null, 1));
  console.log(JSON.stringify({ ok: verdict.ok, failures: verdict.failures, end: verdict.end, endCard: verdict.endCard }));
}

// one hold, several passes: the pass the env names, then any listed in NEXT (a JSON file, default <OUT>/next.json: [{ site, sides, tag }]), read when the
// first pass ends (so a pass can be added while the rig waits for the gate)
/** JOB=probe: one upright load, the party at `field`, then what the far hub's meshes and the handle say (a quick look, THROTTLE 1). */
async function probe() {
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: LAUNCH });
  try {
    const o = await open(browser, { w: 390, h: 844, dpr: 3, touch: true }, SIDES[0]?.feel ?? {}, process.env.BEAT ?? 'b05-rail', 1);
    for (const sp of ['field', 'arena', 'field']) {
      await goTo(o.page, sp, 2500);
      console.log(sp, JSON.stringify(await o.page.evaluate(`(() => { const s = window.__FEL_DEV__.scene; const h = s.metadata.felStoryPhonePerf; const cam = s.activeCamera;
        const am = new Set(); const a = s.getActiveMeshes(); for (let i = 0; i < a.length; i++) am.add(a.data[i].name);
        return { report: h && h.report(), cam: [cam.name, cam.layerMask, Math.round(cam.globalPosition.z)], cams: (s.activeCameras || []).map((c) => c.name + ':' + c.layerMask),
          hub: s.meshes.filter((m) => /^(spp_hub_props_|dress_hub_|story_hub_decor|story_gate_)/.test(m.name)).map((m) => [m.name, m.layerMask, m.isVisible, m.isEnabled(), am.has(m.name)]) }; })()`)));
    }
    await o.ctx.close();
  } finally { await browser.close(); }
}

try {
  await serve(SITE);
  if (JOB === 'probe') { await probe(); process.exit(0); }
  if (JOB === 'play') { await play(); process.exit(0); }
  if (JOB === 'perf') await perf(SIDES, TAG); else await shots();
  const NEXT = process.env.NEXT ?? path.join(OUT, 'next.json');
  const next = fs.existsSync(NEXT) ? JSON.parse(fs.readFileSync(NEXT, 'utf8')) as Array<{ site: string; sides: string; tag: string }> : [];
  for (const p of next) {
    if (!fs.existsSync(path.join(p.site, 'story.js'))) { console.log(`skip ${p.tag}: no site`); continue; }
    await serve(p.site);
    const sides = p.sides.split(';').filter(Boolean).map((x) => { const i = x.indexOf('='); return { name: x.slice(0, i), feel: JSON.parse(x.slice(i + 1)) as Record<string, number> }; });
    await perf(sides, p.tag);
  }
} finally { stopServer(); }
process.exit(0);
