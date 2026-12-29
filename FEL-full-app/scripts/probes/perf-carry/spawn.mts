// lane/perf-carry (KIT-FIT-PLAN 9.5): the spawn's before and after, in headless Chromium on SwiftShader (no Next server: spawn-entry.ts
// bundled with esbuild, served with public/). Two jobs:
//   JOB=time   spawn time on the phone profile: the mobile tier, CDP 4x CPU throttle, each subject spawned REPS times with the knobs
//              off (kit.bakedHide 0, perf.mergeAfterFit 0) and on, alternating; per spawn the spawn call's ms, the first 30 frames' JS
//              ms, the worst frame, the frame the mask landed, the frame the body merged, and the merge's builds and dissolves.
//   JOB=shots  the before/after JPG set: every baked file drawn three ways in one pose: (a) the file as it was before the bake
//              (ORIG=<dir> overlays public/ with the pre-bake files), knobs off; (b) the baked file, knobs off; (c) the baked file,
//              knobs on. a↔b is the re-baked file's look, b↔c the new path's; a second (b) is the noise floor.
//   OUT=<dir> JOB=time|shots [SUBJECTS=…] npx tsx scripts/probes/perf-carry/spawn.mts      (inside gate-run.sh: a browser rig)
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const ROOT = resolve(import.meta.dirname, '../../..');
const OUT = process.env.OUT ?? '/tmp/perf-carry-spawn';
const SITE = join(OUT, 'site');
mkdirSync(SITE, { recursive: true });
const JOB = process.env.JOB ?? 'time';
const W = 360, H = 480;
const RIVALS = JSON.parse(readFileSync(join(ROOT, 'lib/babylon/config/bodyLods.json'), 'utf8')).bodies as Record<string, unknown>;
const KIT = (s: string) => `/models/candidates/fel-kit-${s}.glb`;

async function bundle(): Promise<void> {
  await build({
    entryPoints: [join(ROOT, 'scripts/probes/perf-carry/spawn-entry.ts')], bundle: true, outdir: SITE, entryNames: 'pc', format: 'esm', splitting: true, platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' }, tsconfig: join(ROOT, 'tsconfig.json'), logLevel: 'error',
    banner: { js: 'var process = globalThis.process || { env: { NODE_ENV: "production" } };' },
    loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.woff2': 'empty', '.glb': 'empty', '.wasm': 'empty' },
  });
  writeFileSync(join(SITE, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#000"><script type="module" src="/pc.js"></script></body></html>');
}
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.env': 'application/octet-stream' };
function serve(overlay?: string): Promise<{ url: string; close(): void }> {
  const server = createServer((req, res) => {
    const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (p.startsWith('/api/')) { res.writeHead(401, { 'content-type': 'application/json' }); res.end('null'); return; }
    const f = [join(SITE, p === '/' ? 'index.html' : p), ...(overlay ? [join(overlay, p)] : []), join(ROOT, 'public', p)].find((x) => existsSync(x) && statSync(x).isFile());
    if (!f) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(f));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => { const a = server.address() as { port: number }; ok({ url: `http://127.0.0.1:${a.port}`, close: () => server.close() }); }));
}
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];
type PC = Record<string, (...a: unknown[]) => unknown>;
// every call into the page has a deadline (a call that never returns must not hold the gate: 2026-12-17's crowd run hung 10 min)
const CALL_MS = Number(process.env.CALL_MS ?? 180_000);
const pc = (page: Page, fn: string, ...args: unknown[]) => Promise.race([pcRaw(page, fn, ...args), new Promise<never>((_, no) => setTimeout(() => no(new Error(`${fn}: no answer in ${CALL_MS / 1000} s`)), CALL_MS).unref())]);
const pcRaw = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => ((window as unknown as { __PC: PC }).__PC[f as string] as (...x: unknown[]) => unknown)(...(a as unknown[])), [fn, args] as const);
async function open(browser: Awaited<ReturnType<typeof chromium.launch>>, base: string, init: Record<string, unknown>, throttle = 1): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('  pageerror', String(e).slice(0, 200)));
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window as unknown as { __PC?: { ready: boolean } }).__PC?.ready, null, { timeout: 120_000 });
  if (throttle > 1) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }); }
  await pc(page, 'init', init);
  return page;
}
const OFF = { 'kit.bakedHide': 0, 'perf.mergeAfterFit': 0 }, ON = { 'kit.bakedHide': 1, 'perf.mergeAfterFit': 1 };

async function timeJob(): Promise<void> {
  const subjects = (process.env.SUBJECTS ?? 'player:male,opponent:/models/rivals/ace.glb,opponent:/models/rivals/grit.glb').split(',');
  const reps = Number(process.env.REPS ?? 3);
  const srv = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: GL_ARGS });
  const out: Record<string, unknown>[] = [];
  try {
    const page = await open(browser, srv.url, { tier: 'mobile', modeId: 'onevone', w: W, h: H, knobs: OFF }, Number(process.env.THROTTLE ?? 4));
    for (const sub of subjects) {
      const [role, which] = sub.split(':') as ['player' | 'opponent', string];
      const url = role === 'player' ? KIT(which) : which;
      // warm: the file loads and parses once (the cache), then every measured spawn is the spawn alone
      await pc(page, 'measure', { url, role, frames: 4 }); await pc(page, 'clear');
      for (let r = 0; r < reps; r++) for (const [label, k] of (r % 2 ? [['on', ON], ['off', OFF]] : [['off', OFF], ['on', ON]]) as [string, Record<string, number>][]) {
        for (const [id, v] of Object.entries(k)) await pc(page, 'knob', id, v);
        const m = await pc(page, 'measure', { url, role, frames: Number(process.env.FRAMES ?? 60) }) as Record<string, unknown>;
        await pc(page, 'clear');
        const row = { subject: sub, knobs: label, rep: r, ...m, frameMs: (m.frameMs as number[]).slice(0, 12) };
        out.push(row);
        console.log(`  ${sub} ${label} r${r}: spawn ${m.spawnMs} ms, first30 ${m.first30Ms} ms, worst ${m.worstMs} ms, mask f${m.maskFrame}${m.bakedMask ? ' (baked)' : ''}, merged f${m.mergedFrame}, builds ${m.builds}, dissolves ${m.dissolves} · ${m.why} · ${JSON.stringify(m.vs)}`);
        writeFileSync(join(OUT, 'time.json'), JSON.stringify(out, null, 1));
      }
    }
  } finally { await browser.close(); srv.close(); }
}

async function shotsJob(): Promise<void> {
  const orig = process.env.ORIG;
  if (!orig) throw new Error('ORIG=<dir with the pre-bake files at their public paths>');
  const rivals = Object.keys(RIVALS).filter((u) => u.startsWith('/models/rivals/'));
  const want = (process.env.SUBJECTS ?? '').split(',').filter(Boolean);
  // [page config, subjects]: the phone files (and the rivals), the desktop files, the phone KTX2 files
  const configs: { name: string; tier: 'mobile' | 'desktop'; knobs: Record<string, number>; subs: [string, 'player' | 'opponent'][] }[] = [
    { name: 'phone', tier: 'mobile', knobs: {}, subs: [[KIT('male'), 'player'], [KIT('female'), 'player'], ...rivals.map((u) => [u, 'opponent'] as [string, 'opponent'])] },
    { name: 'desktop', tier: 'desktop', knobs: {}, subs: [[KIT('male'), 'player'], [KIT('female'), 'player']] },
    { name: 'ktx2', tier: 'mobile', knobs: { 'art.phoneKtx2': 1 }, subs: [[KIT('male'), 'player'], [KIT('female'), 'player']] },
  ];
  const sa = await serve(orig), sb = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: GL_ARGS });
  const rows: Record<string, unknown>[] = [];
  const save = (n: string, d: string) => writeFileSync(join(OUT, `${n}.jpg`), Buffer.from(d.split(',')[1], 'base64'));
  try {
    for (const cfg of configs) {
      if (process.env.CONFIGS && !process.env.CONFIGS.split(',').includes(cfg.name)) continue;
      // one page per file version, the shots diffed in the second page against bytes handed over from the first
      const pa = await open(browser, sa.url, { tier: cfg.tier, modeId: 'onevone', w: W, h: H, knobs: { ...cfg.knobs, ...OFF } });
      const pb = await open(browser, sb.url, { tier: cfg.tier, modeId: 'onevone', w: W, h: H, knobs: { ...cfg.knobs, ...OFF } });
      for (const [url, role] of cfg.subs) {
        if (want.length && !want.some((w) => url.includes(w))) continue;
        const tag = `${cfg.name}_${url.split('/').pop()!.replace('.glb', '')}`;
        const t0 = Date.now();
        const ma = await pc(pa, 'measure', { url, role, frames: 40 }) as Record<string, unknown>;
        const a = await pc(pa, 'shot', 'a') as { jpg: string };
        await pc(pa, 'clear');
        for (const [id, v] of Object.entries(OFF)) await pc(pb, 'knob', id, v);
        const mb = await pc(pb, 'measure', { url, role, frames: 40 }) as Record<string, unknown>;
        const b = await pc(pb, 'shot', 'b') as { jpg: string }; await pc(pb, 'clear');
        const mb2 = await pc(pb, 'measure', { url, role, frames: 40 }) as Record<string, unknown>;
        await pc(pb, 'shot', 'b2'); await pc(pb, 'clear');
        for (const [id, v] of Object.entries(ON)) await pc(pb, 'knob', id, v);
        const mc = await pc(pb, 'measure', { url, role, frames: 40 }) as Record<string, unknown>;
        const c = await pc(pb, 'shot', 'c') as { jpg: string }; await pc(pb, 'clear');
        for (const [id, v] of Object.entries(OFF)) await pc(pb, 'knob', id, v);
        // a↔b: two pages (the container cache keys by URL, so one page cannot hold both versions); a's bytes are diffed in b's page
        const ab = await diffAcross(pa, pb, 'a', 'b');
        const bc = await pc(pb, 'diff', 'b', 'c'), bb = await pc(pb, 'diff', 'b', 'b2');
        save(`${tag}_a-before-bake`, a.jpg); save(`${tag}_b-baked-knob-off`, b.jpg); save(`${tag}_c-baked-knob-on`, c.jpg);
        const row = { cfg: cfg.name, url, beforeVsBaked: ab, knobOffVsOn: bc, noise: bb, bakedOn: { atSpawn: mc.bakedAtSpawn, mask: mc.bakedMask, maskFrame: mc.maskFrame }, baked: { maskFrame: mb.maskFrame, bakedAtSpawn: mb.bakedAtSpawn }, before: { maskFrame: ma.maskFrame }, b2: mb2.maskFrame, s: (Date.now() - t0) / 1000 };
        rows.push(row);
        console.log(`  ${tag}: before↔baked ${JSON.stringify(ab)} · off↔on ${JSON.stringify(bc)} · noise ${JSON.stringify(bb)} · baked path ${mc.bakedAtSpawn}/${mc.bakedMask} · ${row.s.toFixed(0)} s`);
        writeFileSync(join(OUT, 'shots.json'), JSON.stringify(rows, null, 1));
      }
      await pa.close(); await pb.close();
    }
  } finally { await browser.close(); sa.close(); sb.close(); }
}
/** Diff shot `na` of page A against shot `nb` of page B: A's bytes are carried into B (base64), then diffed there. */
async function diffAcross(pa: Page, pb: Page, na: string, nb: string): Promise<unknown> {
  const b64 = await pa.evaluate((n) => (window as unknown as { __PC: { bytes(n: string): string | null } }).__PC.bytes(n), na);
  if (!b64) return null;
  await pb.evaluate(([n, s]) => (window as unknown as { __PC: { put(n: string, s: string): void } }).__PC.put(n as string, s as string), [`x_${na}`, b64]);
  return pc(pb, 'diff', `x_${na}`, nb);
}

/** crowd.shareVat: Venice's phone watchers drawn with the stray copy (0) and with the shared manager (1), at the same two moments. */
async function crowdJob(): Promise<void> {
  const srv = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: GL_ARGS });
  const out: Record<string, unknown> = {};
  const save = (n: string, d: string) => writeFileSync(join(OUT, `${n}.jpg`), Buffer.from(d.split(',')[1], 'base64'));
  try {
    const page = await open(browser, srv.url, { tier: 'mobile', modeId: 'venice_hub', w: 480, h: 360 });
    for (const share of [false, true]) for (const fr of [60, 30]) {
      const r = await pc(page, 'crowd', share, fr) as Record<string, unknown>;
      const s = await pc(page, 'shot', `${share}_${fr}`) as { jpg: string };
      save(`crowd_shareVat${share ? 1 : 0}_t${fr}`, s.jpg);
      out[`${share ? 1 : 0}_${fr}`] = r;
      console.log(`  shareVat ${share ? 1 : 0} after ${fr} frames: ${JSON.stringify(r)}`);
    }
    out.sameFrame60 = await pc(page, 'diff', 'false_60', 'true_60');
    out.sameFrame30 = await pc(page, 'diff', 'false_30', 'true_30');
    out.moved = await pc(page, 'diff', 'true_60', 'true_30');
    console.log(`  shareVat 0 vs 1, same moment: ${JSON.stringify(out.sameFrame60)} / ${JSON.stringify(out.sameFrame30)}; the crowd moves between moments: ${JSON.stringify(out.moved)}`);
    writeFileSync(join(OUT, 'crowd.json'), JSON.stringify(out, null, 1));
  } finally { await browser.close(); srv.close(); }
}

await bundle();
if (JOB === 'time') await timeJob(); else if (JOB === 'crowd') await crowdJob(); else await shotsJob();
process.exit(0);
