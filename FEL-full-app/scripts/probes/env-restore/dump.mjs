// lane/env-restore (2026-12-14): what a world's scene holds once its scenery and life have landed — every mesh (name, enabled,
// visible, thin instances, material), the transform nodes, the particle systems, the lights and the bed — so the life level's
// groups are matched against what the game really builds, not against a reading of the code. Read-only: writes one JSON per run.
//
//   PORT=3947 /home/user/wt/gate-run.sh 900 node scripts/probes/env-restore/dump.mjs <site> <outDir> <mode> [tiers: desktop,mobile] [query]
// <site> is scripts/probes/hoops-gap/build.mjs's output with ENTRY=../physics-arena/entry.mjs (the real mode through runMode).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
const [site, out, mode = 'venice_hub', tierArg = 'desktop,mobile', extra = ''] = process.argv.slice(2);
if (!site || !out) { console.error('usage: dump.mjs <site> <outDir> <mode> [tiers] [query]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3947', TAG = process.env.TAG ?? 'ev';
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));
const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium/chrome-linux64/chrome'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
for (const tier of tierArg.split(',')) {
  const phone = tier === 'mobile';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 800, height: 450 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  const q = [`mode=${mode}`, `tier=${tier}`, 'perf=off', extra].filter(Boolean).join('&');
  await page.goto(`http://127.0.0.1:${PORT}/${TAG}.html?${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__phase === 'playing' || window.__err, null, { timeout: 300000, polling: 250 });
  for (let i = 0, last = -1, st = 0; i < 160 && st < 10; i++) { const n = await page.evaluate(() => window.__FEL_DEV__?.scene?.meshes.length ?? 0); st = n === last ? st + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 500)); }
  await new Promise((r) => setTimeout(r, Number(process.env.WAIT ?? 3000)));   // WAIT: what lands late (the desktop crowd)
  const dump = await page.evaluate(() => {
    const s = window.__FEL_DEV__.scene;
    const root = (n) => { let p = n; while (p.parent) p = p.parent; return p.name; };
    return {
      meshes: s.meshes.map((m) => ({ n: m.name, en: m.isEnabled(), vis: m.isVisible, ti: m.thinInstanceCount ?? 0, inst: m.instances?.length ?? 0, mat: m.material?.name ?? null, root: root(m), par: m.parent?.name ?? null, cls: m.getClassName(), v: m.getTotalVertices?.() ?? 0 })),
      nodes: s.transformNodes.map((t) => ({ n: t.name, en: t.isEnabled(), root: root(t) })),
      ps: s.particleSystems.map((p) => ({ n: p.name, cap: p.getCapacity?.(), rate: p.emitRate })),
      lights: s.lights.map((l) => ({ n: l.name, d: l.diffuse?.asArray?.(), g: l.groundColor?.asArray?.(), i: l.intensity })),
      fog: { mode: s.fogMode, c: s.fogColor.asArray(), d: s.fogDensity },
      materials: s.materials.length, active: s.getActiveMeshes().length,
    };
  });
  dump.errs = errs;
  fs.writeFileSync(path.join(out, `${mode}-${tier}${extra ? '-' + extra.replace(/[^a-z0-9]+/gi, '_') : ''}.json`), JSON.stringify(dump, null, 1));
  console.log(mode, tier, 'meshes', dump.meshes.length, 'nodes', dump.nodes.length, 'ps', dump.ps.length, errs.length ? 'ERR ' + errs[0] : '');
  await ctx.close();
}
await browser.close();
stop();
