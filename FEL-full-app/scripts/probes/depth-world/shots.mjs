// lane/depth-world (the depth pass, phases 7-8): before / after pictures on the esbuild static page (scripts/probes/hoops-gap/build.mjs
// with ENTRY=../physics-arena/entry.mjs: the real mode through runMode, no Next). The same mode, size, seed and game-clock moment on
// every side, ?perf=off (the guard's render scale must not soften one side), one browser, every shot in sequence.
//   PORT=3989 MODES=physics_arena,... SIZES=390x844,844x390,1280x720 SIDES='{"before":{},"after":{"arena.horizonV1":1}}' \
//     node shots.mjs <outDir> <runTag>
// Writes <outDir>/<runTag>-<mode>-<size>-<side>.jpg (+ <runTag>.jsonl: load s, meshes, errors) and prints a line a shot.
// AT_MS: how long after 'playing' (the game's own clock) the shot is taken (default 3000). WALK=1: the hub / coast walk a few
// metres forward first (a left stick held up for WALK_MS), so the camera looks into the middle distance as a player does.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(new URL('../../../package.json', import.meta.url).pathname);
const { chromium } = require('playwright-core');
const [out, run = 'r1'] = process.argv.slice(2);
const PORT = process.env.PORT ?? '3989', TAG = process.env.TAG ?? 'dw';
const MODES = (process.env.MODES ?? 'physics_arena').split(',');
const SIZES = (process.env.SIZES ?? '390x844').split(',');
const SIDES = JSON.parse(process.env.SIDES ?? '{"before":{}}');
const AT_MS = Number(process.env.AT_MS ?? 3000);
fs.mkdirSync(out, { recursive: true });
const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium/chrome-linux64/chrome'].find((p) => fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const SEED = `{ let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }`;
for (const mode of MODES) for (const size of SIZES) for (const [side, feel] of Object.entries(SIDES)) {
  const [w, h] = size.split('x').map(Number), phone = w < 600 || h < 600;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  await ctx.addInitScript({ content: SEED });
  const p = await ctx.newPage();
  const errs = [], lines = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  p.on('console', (m) => { const t = m.text(); if (/^\[FEL-(TIER|AIR|ARENA|ZONE|HUB)\]|\[VENICE\]/.test(t)) lines.push(t.slice(0, 160)); });
  const q = encodeURIComponent(JSON.stringify(feel));
  const t0 = Date.now();
  try {
    await p.goto(`http://127.0.0.1:${PORT}/${TAG}.html?mode=${mode}&tier=${phone ? 'mobile' : 'desktop'}&perf=off&feel=${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await p.waitForFunction(() => window.__phase === 'playing' || window.__err, null, { timeout: 300000, polling: 250 });
    const loadS = (Date.now() - t0) / 1000;
    const err = await p.evaluate(() => window.__err || null);
    if (err) throw new Error(err);
    if (process.env.WALK) {
      const ms = Number(process.env.WALK_MS ?? 1500);
      await p.evaluate(() => window.__bus?.emit({ t: 'stick', side: 'L', x: 0, y: -1 }));
      await p.waitForFunction((ms) => { const m = (window.__marks || []).find((x) => x[0] === 'playing'); return m && performance.now() - m[1] > ms; }, ms, { timeout: 120000, polling: 100 });
      await p.evaluate(() => window.__bus?.emit({ t: 'stick', side: 'L', x: 0, y: 0 }));
    }
    await p.waitForFunction((at) => { const m = (window.__marks || []).find((x) => x[0] === 'playing'); return m && performance.now() - m[1] > at; }, AT_MS, { timeout: 180000, polling: 200 });
    const file = `${out}/${run}-${mode}-${size}-${side}.jpg`;
    await p.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 120000 });   // a 3v3 desktop frame on a busy box took over 30 s
    const meshes = await p.evaluate(() => { const s = window.__FEL_DEV__?.scene; return s ? { meshes: s.meshes.length, active: s.getActiveMeshes().length, textures: s.textures.length } : null; });
    const rec = { run, mode, size, side, loadS, meshes, errs: errs.slice(0, 3), lines, file };
    fs.appendFileSync(`${out}/${run}.jsonl`, JSON.stringify(rec) + '\n');
    console.log(`${mode} ${size} ${side}: load ${loadS.toFixed(1)} s ${JSON.stringify(meshes)} ${lines.filter((l) => /AIR|ARENA|ZONE|HUB/.test(l)).join(' ; ')} ${errs.length ? 'ERRORS: ' + errs.slice(0, 2).join(' | ') : ''}`);
  } catch (e) {
    console.log(`${mode} ${size} ${side}: FAILED ${String(e.message).slice(0, 160)} ${errs.slice(0, 2).join(' | ')}`);
  }
  await ctx.close();
}
await b.close();
