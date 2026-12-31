// WORLD CHANGE films (lane/world-change): the real /play/coast page, played by a script on a clock we step, so a slow machine still films a
// smooth run. Each act gets its own page and they run side by side.
//   npx tsx scripts/probes/world-change/film.mts <outDir> [--acts=slam,ice,ramp] [--size=desk|phone|side] [--feel=world.change:1] [--fps=20] [--every=1]
// Writes <outDir>/<size>-<act>/NNN.jpg, <size>-<act>.mp4 and <outDir>/<size>-<act>.json (the probe's reading at each picture).
// REBUILD=1 bundles again. PERF: the json has draws and active meshes a frame.
import { chromium, type Page } from 'playwright-core';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
import { buildRig } from '../../a11y/rig.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), OUT = path.resolve(process.argv[2] ?? '/tmp/world-change');
const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const ACTS = arg('acts', 'slam,ice,ramp').split(','), SIZE = arg('size', 'desk'), FEEL = arg('feel', 'world.change:1'), FPS = Number(arg('fps', '20')), EVERY = Number(arg('every', '1')), PORT = Number(arg('port', '4011'));
const SITE = path.join(OUT, 'site');
if (!fs.existsSync(path.join(SITE, 'pages.js')) || process.env.REBUILD === '1') {
  await buildRig(SITE, { entry: path.join(HERE, 'entry.tsx'), fontBase: '/__fonts', external: ['@mediapipe/tasks-vision'], nodeEnv: 'production' });
  fs.mkdirSync(path.join(SITE, '__fonts'), { recursive: true });
  for (const f of fs.readdirSync(path.join(APP, 'app/fonts'))) fs.copyFileSync(path.join(APP, 'app/fonts', f), path.join(SITE, '__fonts', f));
  const html = path.join(SITE, 'index.html'), t = fs.readFileSync(html, 'utf8');
  fs.writeFileSync(html, t.replace('</head>', () => `<style>${fs.readFileSync(path.join(APP, 'app/game-surface.css'), 'utf8')}</style></head>`));
}
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const VIEW: Record<string, { viewport: { width: number; height: number }; deviceScaleFactor: number; isMobile: boolean; hasTouch: boolean }> = {
  desk: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  side: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
};
// the clock: real until __vc.hold(); then it moves only by __vc.step(ms)
const CLOCK = `(() => { const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window), date = Date.now.bind(Date); let held = false, t = 0, d0 = 0, q = [], id = 1;
  performance.now = () => held ? t : now(); Date.now = () => held ? Math.round(d0 + t) : date();
  window.requestAnimationFrame = (f) => { if (!held) return raf((n) => { if (held) q.push([0, f]); else f(n); }); const k = -(id++); q.push([k, f]); return k; };
  // the black-screen watchdog samples the canvas on an interval; between the pictures we skip there is nothing on it to judge
  const every = window.setInterval.bind(window); window.setInterval = (f, ms, ...a) => every(() => { if (!held) f(...a); }, ms);
  const caf = window.cancelAnimationFrame.bind(window); window.cancelAnimationFrame = (k) => { if (k < 0) q = q.filter((e) => e[0] !== k); else caf(k); };
  window.__vc = { hold() { t = now(); d0 = date() - t; held = true; }, step(ms) { t += ms; const run = q; q = []; for (const e of run) e[1](t); } }; })()`;

type Act = { drive?: [number, number] | null; press?: number | 'slam'; jump?: boolean; look?: number };
/** What the player does at each moment (seconds), from where the act starts. The Coast's frame: x east, z south. */
const SCRIPT: Record<string, { start: [number, number][]; sec: number; at: [number, Act][]; auto?: 'ice' | 'ramp' }> = {
  // off the dock onto the beach, slam, run through the bowl and back, then fire from the air
  slam: { start: [[92, 30], [90, 44]], sec: 8, at: [[0.3, { press: 'slam' }], [1.5, { drive: [90, 56] }], [2.4, { drive: [90, 36] }], [3.8, { drive: null }], [4.0, { jump: true }], [4.15, { press: 2 }], [5.6, { press: 3 }], [7, { drive: [90, 50] }]] },
  // the crates and the rocks by the shore, then the palms of the dune line
  breaks: { start: [[92, 30], [92.4, 41]], sec: 11, at: [[0.4, { press: 'slam' }], [2.6, { drive: [100, 50] }], [3.6, { drive: [113, 50] }], [4.6, { drive: null }], [4.8, { press: 2 }], [7.4, { drive: [106, 56] }], [8.4, { drive: null }]] },
  // the bushes on Palm Key: fire in one, and it passes on
  burn: { start: [[90, 24], [94, 10], [82, -34], [70, -36], [-16, -36], [-27, -34.6]], sec: 9, at: [[0.1, { drive: [-36.2, -30.7] }], [0.4, { drive: null }], [1, { press: 2 }]] },
  // for the numbers, not the picture: the town's street and the beach behind it, looking all ways, with every kind of change about
  worst: { start: [[90, 24], [96, 30]], sec: 9, at: [[0.1, { press: 'slam' }], [1.2, { press: 1 }], [2.2, { press: 2 }], [3, { drive: [80, 22] }], [3.8, { press: 0 }], [4.4, { drive: [104, 24] }], [5.4, { press: 3 }], [6, { drive: [88, 14] }], [7.4, { drive: [92, 40] }]] },
  // the grey dunes to the south: one touch of light
  grey: { start: [[90, 24], [92, 60], [92, 92], [94, 99]], sec: 10, at: [[0.2, { drive: [97, 108] }], [0.9, { drive: null }], [1.6, { press: 3 }], [5.6, { drive: [102, 118] }], [7, { drive: null }]] },
  reef: { start: [[90, 24], [94, 10], [82, -34], [70, -36], [-16, -36], [-52, -12], [-108, 54], [-116, 64]], sec: 8, at: [[0.1, { drive: [-122, 72] }], [0.8, { drive: null }], [1.4, { press: 3 }], [5.6, { drive: [-128, 80] }], [6.4, { drive: null }]] },
  gull: { start: [[90, 24], [94, 10], [82, -34], [70, -36], [-16, -36], [-52, -12], [-108, 54], [-120, 70], [-144, 80], [-240, 136], [-250, 141]], sec: 8, at: [[0.1, { drive: [-256, 145] }], [0.6, { drive: null }], [1.2, { press: 3 }], [5.4, { drive: [-262, 152] }], [6.2, { drive: null }]] },
  // the old ring of stones on Palm Key: slam it open, walk in
  ring: { start: [[90, 24], [94, 10], [82, -34], [70, -36], [-16, -36], [-40, -31], [-47.2, -29.3]], sec: 9, at: [[0.4, { press: 'slam' }], [2.4, { drive: [-54, -28] }], [4.6, { drive: null }], [6.4, { drive: [-60, -18] }]] },
  ice: { start: [[43.5, 24]], sec: 13, at: [[0.2, { drive: [36, 18.2] }], [0.4, { drive: null }], [0.6, { press: 0 }], [1.4, { drive: [-30, -34] }]], auto: 'ice' },
  ramp: { start: [[92, 30], [90, 40]], sec: 9, at: [[0.2, { drive: [90, 75] }], [1.0, { press: 1 }], [4.2, { drive: null }], [5.2, { press: 1 }], [6.6, { jump: true }], [6.8, { press: 1 }]], auto: 'ramp' },
};
interface Stat { x: number; y: number; z: number; draws: number; active: number; change: { stamps: { k: string; x: number; z: number; len: number; yaw: number; r: number }[]; draws: number; tris: number; last: string } | null }
const STATE = `(() => { const c = window.__COAST__.state(), d = window.__FEL_DEV__, s = d && d.scene; return { x: c.x, y: c.y, z: c.z, change: c.change, back: c.turnedBack, draws: window.__dc || 0, active: window.__am || 0 }; })()`;

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function film(name: string): Promise<void> {
  const S = SCRIPT[name], dir = path.join(OUT, `${SIZE}-${name}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext(VIEW[SIZE]); await ctx.addInitScript(CLOCK);
  const page: Page = await ctx.newPage(); const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await page.goto(`${base}#coast?${FEEL}`);
  await page.waitForFunction(() => { const c = (window as unknown as { __COAST__?: { state(): unknown } }).__COAST__; return !!c && !!c.state(); }, null, { timeout: 180000 }).catch(() => { console.log(name, 'never started', errs.slice(0, 5)); });
  await page.waitForTimeout(6000);
  await page.evaluate('window.__vc.hold()');
  // only the pictures we keep are drawn; the game itself steps every time
  await page.evaluate(`(() => { const s = window.__FEL_DEV__.scene, r = s.render.bind(s); window.__draw = true; s.render = (...a) => { if (!window.__draw) return; const c = s.getEngine()._drawCalls, n = c.current; r(...a); window.__dc = c.current - n; window.__am = s.getActiveMeshes().length; }; })()`);
  const step = async (n: number, ms: number, draw = false) => page.evaluate(`(() => { window.__draw = ${draw}; for (let k = 0; k < ${n}; k++) window.__vc.step(${ms}); })()`);
  const drive = (p: [number, number] | null) => page.evaluate(`window.__COAST__.drive(${p ? `{x:${p[0]},z:${p[1]}}` : 'null'})`);
  const read = () => page.evaluate(STATE) as Promise<Stat>;
  for (const p of S.start) { await drive(p); for (let k = 0; k < 160; k++) { await step(3, 50, k % 20 === 0); const s = await read(); if (Math.hypot(s.x - p[0], s.z - p[1]) < 1.2) break; } }
  await drive(null); await step(16, 50); console.log(name, 'filming');
  const log: (Stat & { t: number })[] = [], todo = [...S.at]; let jumped = -9, iced = 0, up = 0;
  for (let k = 0; k < S.sec * FPS; k++) {
    const t = k / FPS;
    while (todo.length && todo[0][0] <= t) {
      const a = todo.shift()![1];
      if ('drive' in a) await drive(a.drive ?? null);
      if (a.press !== undefined) await page.evaluate(`window.__press(${JSON.stringify(a.press)})`);
      if (a.jump) { await page.keyboard.down('Space'); up = k + 6; }
    }
    if (up && k >= up) { await page.keyboard.up('Space'); up = 0; }
    await step(1, 1000 / FPS, k % EVERY === 0);
    const s = await read(); log.push({ t, ...s });
    // the ice act freezes on when its path runs out; the ramp act jumps at the lip
    if (S.auto === 'ice' && t > 1.5 && t - iced > 1.2) { const f = s.change?.stamps.filter((q) => q.k === 'floe').at(-1); if (f && Math.hypot(f.x + Math.sin(f.yaw) * f.len / 2 - s.x, f.z + Math.cos(f.yaw) * f.len / 2 - s.z) < 8.5) { iced = t; await page.evaluate('window.__press(0)'); } }
    if (S.auto === 'ramp' && jumped < 0) { const r = s.change?.stamps.find((q) => q.k === 'ramp'); if (r && s.z > r.z + r.len / 2 - 1) { jumped = t; await page.keyboard.down('Space'); up = k + 6; } }
    if (k % EVERY === 0) await page.screenshot({ path: path.join(dir, `${String(k / EVERY).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 82, timeout: 60000 });
  }
  if (process.env.DUMP) console.log('DUMP', await page.evaluate(`window.__FEL_DEV__.scene.meshes.filter((m) => m.name.startsWith('coast_t_') && m.isEnabled() && m.isVisible).map((m) => { const b = m.getBoundingInfo(), s = window.__FEL_DEV__.scene; return [m.name, m.isInFrustum(s.frustumPlanes), s.getActiveMeshes().data.slice(0, s.getActiveMeshes().length).includes(m), b.boundingSphere.centerWorld.x.toFixed(0), b.boundingSphere.centerWorld.z.toFixed(0), b.boundingSphere.radiusWorld.toFixed(0), m.position.x, m.position.z, m.getWorldMatrix().m[12], m.isWorldMatrixFrozen, m.getTotalIndices()].join(' '); }).join('\\n')`));
  fs.writeFileSync(path.join(OUT, `${SIZE}-${name}.json`), JSON.stringify({ errs, log }, null, 0));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS / EVERY), '-i', path.join(dir, '%03d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', path.join(OUT, `${SIZE}-${name}.mp4`)]);
  const last = log[log.length - 1], most = log.reduce((m, q) => Math.max(m, q.change?.draws ?? 0), 0);
  console.log(name, 'end', last.x.toFixed(1), last.y.toFixed(2), last.z.toFixed(1), '| change draws at most', most, 'tris', Math.max(...log.map((q) => q.change?.tris ?? 0)), '| scene draws', Math.max(...log.map((q) => q.draws)), '| active meshes', Math.max(...log.map((q) => q.active)), '| last', last.change?.last, '| errors', errs.slice(0, 3));
  await ctx.close();
}
try { await Promise.all(ACTS.map((a) => film(a).catch((e) => console.log(a, 'FAILED', String(e).slice(0, 400))))); } finally { await browser.close(); server.kill(); }
