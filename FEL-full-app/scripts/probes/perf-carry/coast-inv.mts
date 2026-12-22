// lane/perf-carry (coast_zone phone row): what the Coast holds on a phone — every GPU texture and the worst frames' active meshes.
// The sweep's profile (390x844 / 844x390, DPR 3, mobile, SwiftShader, RASTER cut, SEED, virtual clock not needed: an inventory).
//   SITE=<coast-build site> OUT=<dir> RUNS='tag:<query>;tag2:<query>' npx tsx scripts/probes/perf-carry/coast-inv.mts   (in a gate-run hold)
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const ROOT = resolve(import.meta.dirname, '../../..');
const SITE = process.env.SITE!; const OUT = process.env.OUT ?? '/tmp/perf-carry-coast-inv'; mkdirSync(OUT, { recursive: true });
const SECS = Number(process.env.SECS ?? 14);
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.env': 'application/octet-stream', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const srv = createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const f = [join(SITE, p), join(ROOT, 'public', p)].find((x) => existsSync(x) && statSync(x).isFile());
  if (!f) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(readFileSync(f));
});
await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', () => ok()));
const port = (srv.address() as { port: number }).port;
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const SEED_JS = `(() => { let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; Date.now = () => 1.7e12; const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a); })()`;
try {
  for (const spec of (process.env.RUNS ?? 'spawn:').split(';').filter(Boolean)) {
    const [tag, query] = [spec.slice(0, spec.indexOf(':')), spec.slice(spec.indexOf(':') + 1)];
    for (const [profile, vp] of [['portrait', { width: 390, height: 844 }], ['landscape', { width: 844, height: 390 }]] as const) {
      if (process.env.PROFILES && !process.env.PROFILES.split(',').includes(profile)) continue;
      const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
      await ctx.addInitScript({ content: SEED_JS });
      const p = await ctx.newPage();
      const ev = <T,>(fn: string): Promise<T> => Promise.race([p.evaluate(fn) as Promise<T>, new Promise<never>((_, no) => setTimeout(() => no(new Error('evaluate timed out')), 120000))]);
      const t0 = Date.now();
      await p.goto(`http://127.0.0.1:${port}/coast.html?mode=coast_zone&perf=off${query ? '&' + query : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
      let phase = '';
      for (let i = 0; i < 240 && phase !== 'playing' && phase !== 'error'; i++) { await p.waitForTimeout(1000); phase = await ev<string>('String(window.__phase || "")'); }
      if (phase !== 'playing') { console.log(`  ${tag} ${profile}: never played (${phase}) ${await ev<string>('String(window.__err || "")')}`); await ctx.close(); continue; }
      await ev(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * 4); })()`);
      await ev('window.__track()');
      await p.waitForTimeout(SECS * 1000);
      // the steady window: the worst frames again, over SECS2 more seconds, after every body has landed and merged
      const SECS2 = Number(process.env.SECS2 ?? 0);
      let steady = '';
      if (SECS2 > 0) {
        const w1 = await ev<{ worst: { draws: number; meshes: number } }>('window.__inv()');
        await ev('window.__track()'); await p.waitForTimeout(SECS2 * 1000);
        const w2 = await ev<{ worst: { draws: number; meshes: number } }>('window.__inv()');
        steady = ` · first ${SECS} s: worst draws ${w1.worst.draws}, meshes ${w1.worst.meshes}; the next ${SECS2} s: draws ${w2.worst.draws}, meshes ${w2.worst.meshes}`;
      }
      const inv = await ev<{ gpuMb: number; n: number; tex: { url: string; users: string[]; w: number; h: number; mb: number }[]; worst: { draws: number; meshes: number; drawsCam: string; meshesCam: string; atDraws: [string, number][]; atMeshes: [string, number][] } }>('window.__inv()');
      writeFileSync(join(OUT, `inv-${tag}-${profile}.json`), JSON.stringify(inv, null, 1));
      await p.screenshot({ path: join(OUT, `inv-${tag}-${profile}.jpg`), type: 'jpeg', quality: 70 });
      console.log(`  ${tag} ${profile}: ${inv.gpuMb} MB in ${inv.n} textures · worst draws ${inv.worst.draws} (cam ${inv.worst.drawsCam}) · worst meshes ${inv.worst.meshes} · ${((Date.now() - t0) / 1000).toFixed(0)} s${steady}`);
      console.log(`    top textures: ${inv.tex.slice(0, 14).map((t) => `${t.mb}MB ${t.w}x${t.h} ${t.url.split('/').pop()}${t.users.length ? ' [' + t.users.join(',') + ']' : ''}`).join(' | ')}`);
      console.log(`    meshes at worst draws: ${inv.worst.atDraws.slice(0, 25).map(([n, c]) => `${n}×${c}`).join(' ')}`);
      console.log(`    merge: ${JSON.stringify((inv as unknown as { merge: unknown }).merge)} merged meshes ${(inv as unknown as { merged: string[] }).merged.length}; log ${(inv as unknown as { mergeLog: string[] }).mergeLog.slice(-12).join(' | ')}`);
      await ctx.close();
    }
  }
} finally { await b.close(); srv.close(); }
process.exit(0);
