// lane/city-shell (2026-12-08): the city shell's pictures on the esbuild static page (scripts/probes/hoops-gap/build.mjs with
// ENTRY=../physics-arena/entry.mjs: the real mode through runMode, no Next). Read-only: writes JPGs and a JSONL, nothing else.
//
//   node scripts/probes/hoops-gap/build.mjs <site> <tag>        (ENTRY=../physics-arena/entry.mjs; under cpu-short.sh)
//   PORT=3925 /home/user/wt/gate-run.sh 900 node scripts/probes/city-shell/shots.mjs <site> <outDir> <runTag> <views> [profiles]
//     views     comma list of VIEWS keys (below)
//     profiles  desktop,phone          (desktop 1024×576 DPR 1; phone 390×844 DPR 3 touch)
//   env: TAG (the bundle's tag, default cs), AT_MS (default 4000), FEEL=<json> feel-panel overrides
//
// A view is a mode, an arrival query and a camera: `player` keeps the game's own follow camera; `top` freezes the loop and draws
// the frame from a camera high over the given point looking straight down (the overview map shot); `eye` from a given point
// looking at another (a street-level still). A top view comes out mirrored east-west (a left-handed engine looking straight
// down with north up); compose it flipped (PIL ImageOps.mirror) so the sea is on the left. The seed is fixed (Math.random), so two builds shoot the same moment.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
const [site, out, run = 'r1', viewArg = '', profArg = 'desktop,phone'] = process.argv.slice(2);
if (!site || !out || !viewArg) { console.error('usage: shots.mjs <site> <outDir> <runTag> <views> [profiles]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3925', TAG = process.env.TAG ?? 'cs';
const AT_MS = Number(process.env.AT_MS ?? 4000);
const FEEL = process.env.FEEL ?? '';

// x runs west (−) to east (+), north is −z (the Adventure's frame, lib/adventure/venice/layout.ts).
const VIEWS = {
  // Venice today (the control): the shipped hub
  'venice-top': { mode: 'venice_hub', q: '', cam: { kind: 'top', at: [0, 0], h: 520, fov: 1.15 } },
  'venice-gate': { mode: 'venice_hub', q: '', cam: { kind: 'player' } },
  'venice-run': { mode: 'venice_hub', q: 'spot=court.run', cam: { kind: 'player' } },
  // the city
  // from the east edge of Venice's park, looking east up the seam street: today's empty sand, then the city round it
  'venice-east': { mode: 'venice_hub', q: '', cam: { kind: 'eye', from: [40, 7, -20], to: [420, 18, -40], fov: 1.0 } },
  'city-east': { mode: 'city', q: 'at=venice', cam: { kind: 'eye', from: [40, 7, -20], to: [420, 18, -40], fov: 1.0 } },
  'city-top': { mode: 'city', q: '', cam: { kind: 'top', at: [512, 96], h: 1350, fov: 1.15 } },
  'city-venice-top': { mode: 'city', q: 'at=venice', cam: { kind: 'top', at: [0, 0], h: 520, fov: 1.15 } },
  'city-gate': { mode: 'city', q: 'at=venice', cam: { kind: 'player' } },
  'city-run': { mode: 'city', q: 'at=venice&spot=court.run', cam: { kind: 'player' } },
  'city-crossroads': { mode: 'city', q: 'at=crossroads', cam: { kind: 'player' } },
  'city-stonerise': { mode: 'city', q: 'at=crossroads&spot=xr.gate.stonerise', cam: { kind: 'player' } },
  'city-soundcheck': { mode: 'city', q: 'at=soundcheck', cam: { kind: 'player' } },
  'city-stormside': { mode: 'city', q: 'at=stormside', cam: { kind: 'player' } },
  'city-floodlight': { mode: 'city', q: 'at=floodlight', cam: { kind: 'player' } },
  'city-market': { mode: 'city', q: 'at=market', cam: { kind: 'player' } },
  'city-harbor': { mode: 'city', q: 'at=harbor', cam: { kind: 'player' } },
  // lane/city-c2 (2026-12-15): the doors and the dark arches, street level
  'c2-courts': { mode: 'city', q: 'spot=com.courts', cam: { kind: 'eye', from: [320, 9, 0], to: [320, 0, 32], fov: 1.1 } },
  'c2-blossom': { mode: 'city', q: 'spot=com.blossom', cam: { kind: 'eye', from: [256, 8, 66], to: [256, 0, 96], fov: 1.1 } },
  'c2-hill': { mode: 'city', q: 'spot=fh.lanterngym', cam: { kind: 'eye', from: [640, 10, -172], to: [640, 4, -230], fov: 1.25 } },
  'c2-garden': { mode: 'city', q: 'spot=sts.gardengate', cam: { kind: 'eye', from: [330, 6, 300], to: [384, 1, 288], fov: 1.1 } },
  'c2-arches': { mode: 'city', q: 'at=crossroads', cam: { kind: 'eye', from: [576, 2.5, 56], to: [576, 2, 72], fov: 1.2 } },
  'c2-gates': { mode: 'city', q: 'at=crossroads', cam: { kind: 'eye', from: [608, 4, 20], to: [608, 4, -40], fov: 1.2 } },
};
const PROFILES = {
  desktop: { viewport: { width: 1024, height: 576 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));

const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium/chrome-linux64/chrome'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const SEED = `{ let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }`;

for (const view of viewArg.split(',')) for (const prof of profArg.split(',')) {
  const V = VIEWS[view];
  if (!V) { console.log(`no view ${view}`); continue; }
  const T0 = Date.now(); const say = (m) => console.log(`[${view} ${prof} ${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
  const phone = prof !== 'desktop';
  const ctx = await browser.newContext(PROFILES[prof]);
  await ctx.addInitScript({ content: SEED });
  const page = await ctx.newPage();
  const errs = [], lines = [];
  page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  page.on('console', (m) => { const t = m.text(); if (/\[VENICE|\[CITY|\[FEL-TIER/.test(t) && lines.length < 40) lines.push(t.slice(0, 200)); });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const rec = { run, view, prof, errs, lines };
  try {
    const q = [`mode=${V.mode}`, `tier=${phone ? 'mobile' : 'desktop'}`, 'perf=off', V.q, FEEL ? `feel=${encodeURIComponent(FEEL)}` : ''].filter(Boolean).join('&');
    await page.goto(`http://127.0.0.1:${PORT}/${TAG}.html?${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__phase === 'playing' || window.__err, null, { timeout: 300000, polling: 250 });
    const err = await ev(() => window.__err || null);
    if (err) throw new Error(err);
    rec.loadS = (Date.now() - T0) / 1000;
    for (let i = 0, last = -1, st = 0; i < 200 && st < 8; i++) { const n = await ev(() => window.__FEL_DEV__.scene.meshes.length); st = n === last ? st + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 500)); }
    await new Promise((r) => setTimeout(r, AT_MS));
    rec.city = await ev(() => window.__CITY__?.state?.() ?? null);
    rec.live = await ev(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(); return { draws: e._drawCalls?.current ?? null, active: s.getActiveMeshes().length, meshes: s.meshes.length, textures: s.textures.length }; });
    const shoot = async (name) => { const f = path.join(out, `${run}-${view}-${prof}-${name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 86, timeout: 240000 }); return path.basename(f); };
    if (V.cam.kind === 'player') {
      rec.jpg = await shoot('live');
    } else {
      // freeze, then draw from our own camera (the harness's director keeps its own; ours is only active for these renders)
      rec.cam = await ev((cam) => {
        const s = window.__FEL_DEV__.scene, e = s.getEngine();
        e.stopRenderLoop(); e._deltaTime = 0; s.animationsEnabled = false;
        const B = window.BABYLON ?? null;
        const old = s.activeCamera;
        const C = old.constructor;   // the director's camera class (a UniversalCamera / FreeCamera): same API, no import needed
        const c = new C('cs_probe_cam', old.position.clone(), s);
        const V3 = old.position.constructor;
        if (cam.kind === 'top') { c.position.set(cam.at[0], cam.h, cam.at[1] + 0.01); c.setTarget(new V3(cam.at[0], 0, cam.at[1])); }
        if (cam.kind === 'eye') { c.position.set(cam.from[0], cam.from[1], cam.from[2]); c.setTarget(new V3(cam.to[0], cam.to[1], cam.to[2])); }
        c.fov = cam.fov ?? 0.9; c.minZ = 1; c.maxZ = 6000;
        s.activeCamera = c;
        // the far plane clips beyond the harness's dome; widen every fog for the overview (a map, not a mood)
        if (cam.kind === 'top') {
          s.fogMode = 0;
          for (const m of s.meshes) if (/^bk_/.test(m.name)) m.setEnabled(false);   // the sky dome rides the camera: off for a map
        } else {
          for (const m of s.meshes) if (/^bk_/.test(m.name)) { m.position.x = cam.from[0]; m.position.z = cam.from[2]; }   // the sky rides our camera
        }
        let ready = false; for (let i = 0; i < 40 && !ready; i++) { s.render(); ready = s.isReady(true); }
        s.render();
        return { ready, draws: e._drawCalls?.current ?? null, active: s.getActiveMeshes().length, B: !!B };
      }, V.cam);
      rec.jpg = await shoot('top');
    }
    say(`load ${rec.loadS.toFixed(0)} s ${JSON.stringify(rec.live)} ${rec.city ? JSON.stringify(rec.city).slice(0, 300) : ''} ${errs.length ? 'ERR ' + errs.slice(0, 2).join(' | ') : ''}`);
  } catch (e) {
    rec.failed = String(e.message).slice(0, 200);
    say(`FAILED ${rec.failed} ${errs.slice(0, 2).join(' | ')}`);
  }
  fs.appendFileSync(path.join(out, `${run}.jsonl`), JSON.stringify(rec) + '\n');
  await ctx.close();
}
await browser.close();
stop();
