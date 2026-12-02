// DEPTH-SETS rig (lane V of docs/DEPTH-PASS-AUDIT.md, phases 5 and 6, 2026-11-25). The REAL hoops modes through runMode, no
// React / Next: the hoops-gap bundle (scripts/probes/hoops-gap/build.mjs + perf-entry.mjs, kept as they are) served on this lane's
// port, so a before/after is the same build with a feel knob off and on — the same place, size and moment, seeded randomness.
//
//   JOB=shots  the pictures. ?perf=off (the speed guard would drop the render scale on SwiftShader), raster 1, no throttle. Moments:
//              c-play (3 s after the first played frame) and d-play (9 s). TIERS=portrait,landscape,desktop (390x844 touch DPR 2,
//              844x390 touch DPR 2, 1280x720 mouse DPR 1). EVAL=<js> runs in the page right before each picture (a debug camera); EVAL_AT=d-play limits it to one moment.
//   JOB=perf   the phone check: scripts/probes/hoops-gap/perf.mjs (390x844, DPR 3, touch, CPU 4x, seeded, virtual clock in play) per
//              place and side, RUNS each, rows to <OUT>/perf.jsonl. Put `tennis` in PLACES for the control (CONTROL=tennis runs it on the first side only).
// Env: OUT (scratch), PORT (3983, docs/LANES.md), RUNS (3), PLACES ('onevone,threevthree,dunk,threepoint' — mode[@location]),
//      SIDES ('off={"venue.propFootprints":0};on={"venue.propFootprints":1}'), TIERS, TAG, RASTER (perf only, 2), BUILD (1: bundle).
//   /home/user/wt/gate-run.sh 1700 npx tsx scripts/probes/depth-sets/sets-rig.mts
// SwiftShader draws on the CPU: frame times are compared side to side and with the control; a phone is the judge.
import { chromium } from 'playwright-core';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = process.env.OUT ?? '/tmp/depth-sets';
const JOB = process.env.JOB ?? 'shots';
const PORT = Number(process.env.PORT ?? 3983);
const RUNS = Number(process.env.RUNS ?? 3);
const TAG = process.env.TAG ?? 'ds';
const PLACES = (process.env.PLACES ?? 'onevone,threevthree,dunk,threepoint').split(',').filter(Boolean);
const TIERS = (process.env.TIERS ?? 'portrait,desktop').split(',').filter(Boolean);
const SIDES = (process.env.SIDES ?? 'off={};on={}').split(';').filter(Boolean).map((s) => { const i = s.indexOf('='); return { name: s.slice(0, i), feel: JSON.parse(s.slice(i + 1)) as Record<string, number> }; });
const SITE = path.join(OUT, 'site');
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
if (process.env.BUILD !== '0' || !fs.existsSync(path.join(SITE, 'sets.js'))) {
  execFileSync(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/build.mjs'), SITE, 'sets'], { cwd: APP, stdio: 'inherit', env: { ...process.env, ENTRY: 'perf-entry.mjs' } });
}
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stopServer = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stopServer);
const ORIGIN = `http://127.0.0.1:${PORT}`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(`${ORIGIN}/sets.html`)).status < 500) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const TIER = {
  portrait: { w: 390, h: 844, dpr: 2, touch: true },
  landscape: { w: 844, h: 390, dpr: 2, touch: true },
  desktop: { w: 1280, h: 720, dpr: 1, touch: false },
} as const;
// seeded randomness (the same palms, crowd and rival on both sides) and the harness's 20 s load watchdog lifted (software GL)
const INIT = `(() => {
  window.__name = window.__name || ((f) => f);   // tsx's esbuild names helper, for page.evaluate bodies
  { let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
})()`;
const qs = (place: string, feel: Record<string, number>, extra = '') => {
  const [mode, loc] = place.split('@');
  return `mode=${mode}${loc ? `&location=${loc}` : ''}${Object.keys(feel).length ? `&feel=${encodeURIComponent(JSON.stringify(feel))}` : ''}${extra}`;
};

async function shots(): Promise<void> {
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  try {
    for (let run = 1; run <= RUNS; run++) for (const tierId of TIERS) for (const place of PLACES) for (const side of SIDES) {
      const t = TIER[tierId as keyof typeof TIER];
      const name = `${TAG}-${side.name}-${run}-${tierId}-${place.replace('@', '-')}`;
      const ctx = await browser.newContext({ viewport: { width: t.w, height: t.h }, deviceScaleFactor: t.dpr, isMobile: t.touch, hasTouch: t.touch });
      await ctx.addInitScript({ content: INIT });
      const page = await ctx.newPage();
      const logs: string[] = [];
      page.on('console', (m) => { const s = m.text(); if (/FEL-(TIER|VENICE|DEPTH|PROPS)|NEXUS\] surround|error/i.test(s)) logs.push(s.slice(0, 300)); });
      page.on('pageerror', (e) => logs.push(`pageerror ${e.message.slice(0, 200)}`));
      const t0 = Date.now();
      const res: Record<string, unknown> = { place, side: side.name, run, tier: tierId };
      try {
        await page.goto(`${ORIGIN}/sets.html?${qs(place, side.feel, '&perf=off&raster=1')}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
        let ph = '';
        for (;;) {
          ph = await page.evaluate(() => (window as unknown as { __phase?: string; __err?: string }).__err ? 'error' : ((window as unknown as { __phase?: string }).__phase ?? '')).catch(() => '');
          if (ph === 'playing' || ph === 'error' || Date.now() - t0 > 240000) break;
          await page.waitForTimeout(400);
        }
        res.readyS = (Date.now() - t0) / 1000; res.phase = ph;
        if (ph === 'playing') {
          for (const [moment, wait] of [['c-play', 3000], ['d-play', 6000]] as const) {
            await page.waitForTimeout(wait);
            if (process.env.EVAL && (!process.env.EVAL_AT || process.env.EVAL_AT === moment)) await page.evaluate(process.env.EVAL).catch((e) => logs.push(`eval ${String(e).slice(0, 200)}`));
            await page.screenshot({ path: path.join(SHOTS, `${name}-${moment}.jpg`), type: 'jpeg', quality: 82, timeout: 90000 }).catch(() => {});
          }
          // DUMP=1: where things stand — every thin-instanced mesh's instance positions (the kit props, the footprints) and every
          // prop_* node, to check a footprint lands under its prop (world x, z rounded to cm)
          if (process.env.DUMP === '1') res.dump = await page.evaluate(() => {
            const s = (window as unknown as { __FEL_DEV__: { scene: any } }).__FEL_DEV__.scene;
            const r2 = (v: number) => Math.round(v * 100) / 100;
            const thin = s.meshes.filter((m: any) => m.thinInstanceCount > 0 && m.isEnabled()).map((m: any) => ({ name: m.name, at: m.thinInstanceGetWorldMatrices().map((w: any) => { const t = w.getTranslation(); return [r2(t.x), r2(t.z)]; }) }));
            const nodes = s.transformNodes.filter((n: any) => /^(prop_|vb_palm_|vb_boardwalk_row)/.test(n.name)).map((n: any) => { const t = n.getAbsolutePosition(); return [n.name, r2(t.x), r2(t.z), n.isEnabled()]; });
            return { thin, nodes };
          }).catch((e) => String(e));
          res.draws = await page.evaluate(() => { const s = (window as unknown as { __FEL_DEV__?: { scene: { getEngine(): { _drawCalls?: { current: number } }; getActiveMeshes(): { length: number }; meshes: unknown[] } } }).__FEL_DEV__?.scene; return s ? { active: s.getActiveMeshes().length, meshes: s.meshes.length } : null; }).catch(() => null);
        }
      } catch (e) { res.crash = String(e).slice(0, 300); }
      res.logs = logs.slice(0, 40); res.wallS = (Date.now() - t0) / 1000;
      fs.writeFileSync(path.join(SHOTS, `${name}.json`), JSON.stringify(res, null, 1));
      console.log(`${name}: ${res.phase} ready ${Number(res.readyS).toFixed(0)}s wall ${Number(res.wallS).toFixed(0)}s${res.crash ? ` CRASH ${res.crash}` : ''}`);
      await ctx.close().catch(() => {});
    }
  } finally { await browser.close().catch(() => {}); }
}

function perf(): void {
  const jsonl = path.join(OUT, `${TAG}-perf.jsonl`);
  for (let run = 1; run <= RUNS; run++) for (const place of PLACES) for (const side of SIDES) {
    if (place === process.env.CONTROL && side !== SIDES[0]) continue;   // CONTROL=tennis: the control runs on the first side only
    const [mode] = place.split('@');
    const before = fs.existsSync(jsonl) ? fs.readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).length : 0;
    try {
      execFileSync(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/perf.mjs'), 'sets', mode, jsonl], {
        cwd: APP, stdio: 'inherit', timeout: 900000,
        env: { ...process.env, PORT: String(PORT), RASTER: process.env.RASTER ?? '2', CHROMIUM_EXE: chromiumExe(), QS: `&${qs(place, side.feel).replace(/^mode=[^&]*&?/, '')}`.replace(/&$/, '') },
      });
    } catch (e) { console.log(`${place} ${side.name} run ${run}: ${String(e).slice(0, 200)}`); }
    const rows = fs.readFileSync(jsonl, 'utf8').split('\n').filter(Boolean);
    if (rows.length > before) { const r = JSON.parse(rows[rows.length - 1]); r.place = place; r.side = side.name; r.run = run; rows[rows.length - 1] = JSON.stringify(r); fs.writeFileSync(jsonl, rows.join('\n') + '\n'); }
  }
}

try { if (JOB === 'perf') perf(); else await shots(); } finally { stopServer(); }
