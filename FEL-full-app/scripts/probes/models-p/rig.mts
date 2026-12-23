// MODELS-P rig (lane/models-p, 2026-12-22): the models-audit rig (scripts/probes/models-audit/gallery-rig.mts) on this lane's port (3963),
// its page built from ./entry.ts (the same gallery plus ?feel=, env FEEL=<json>), and JOB=f11 (spawn, dispose, spawn: the hair's box).
// The audit's header follows.
// MODELS-AUDIT rig (lane/models-audit, 2026-12-18). Bundles ./gallery-entry.ts with esbuild (production; no next dev or build), serves it with
// the hoops-gap static server (which also serves public/) on this lane's port (3927), and photographs and measures every body:
//   JOB=sheet  desktop 960x600 (DPR 1, the desktop tier): per subject front / three-quarter / back at rest, a move frame, a close-up and
//              the story's play distance; per row of many, the front and a move frame. One JPG per shot, then one contact sheet per
//              subject (montage).
//   JOB=phone  the phone profile (390x844, DPR 3 -> the game's 2x cap, touch, the mobile tier, the page's JS throttled 4x over CDP from
//              navigation): per subject a fresh page (so its files and textures are its own), the load time, then at play distance
//              and close up: a picture, real draws, active meshes, GPU texture MB, people, its height on screen (the face's for a
//              person), the elbows (T-pose check), and the mean frame time over 20 frames against THE CONTROL (the same stage, empty)
//              in the same browser. SwiftShader overstates a phone's GPU work: the comparison with the control is the point.
// Run under the shared browser gate, one job per hold:
//   /home/user/wt/gate-run.sh 880 npx tsx scripts/probes/models-audit/gallery-rig.mts      (env: JOB=sheet|phone OUT=<dir> ONLY=a,b PART=1|2)
// The bundle and its folder are deleted on exit (the rig keeps only the pictures and the JSON).
import { chromium, type Browser, type Page } from 'playwright-core';
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = process.env.OUT ?? '/tmp/models-audit';
const JOB = process.env.JOB ?? 'sheet';
const PORT = Number(process.env.PORT ?? 3963);
const FEEL = process.env.FEEL ?? '';
const ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean);
const PART = process.env.PART ?? '';
// DEADLINE (epoch ms): start no new subject past it (one gate hold runs several jobs; what is skipped is named, for the next hold)
const DEADLINE = Number(process.env.DEADLINE ?? 0) || Infinity;
const late = (id: string): boolean => { if (Date.now() < DEADLINE) return false; console.log(id, 'SKIPPED (deadline)'); results.push({ id, skipped: true }); return true; };
const SITE = path.join(OUT, `site-${process.pid}`);
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SITE, { recursive: true }); fs.mkdirSync(SHOTS, { recursive: true });

// id -> subject. The ids name the pictures (`<id>-<shot>.jpg`) and the findings cite them.
const SINGLES: [string, string][] = [
  ['scan', 'body:/models/elijah-meshy.glb:player'],
  ['kit-male', 'body:/models/candidates/fel-kit-male.glb:player'],
  ['kit-female', 'body:/models/candidates/fel-kit-female.glb:player'],
  ['coach', 'body:/models/coach/fel-elijah-coach.prep2.glb:player'],
  ['rival-ace', 'body:/models/rivals/ace.glb'],
  ['rival-yara', 'body:/models/rivals/yara.glb'],
  ['rival-tusk', 'body:/models/rivals/tusk.glb'],
  ['crowd-bramble', 'body:/models/crowd/bramble.glb'],
  ['meshy-m22', 'body:/models/athletes/m22-6d8c65ad.glb'],
  ['dragon-lod0', 'dragon:0'],
  ['dragon-lod2', 'dragon:2'],
  ['garden-quad-s0', 'garden:quad:0'],
  ['garden-quad-s2-war', 'garden:quad:2:war'],
  ['garden-strider-s2-swift', 'garden:strider:2:swift'],
  ['garden-round-s2-sage', 'garden:round:2:sage'],
  ['garden-quad-s1-scarf', 'garden:quad:1:none:scarf'],
  ['ph-fire-s0', 'ph:fire:0'],
  ['ph-fire-s2', 'ph:fire:2'],
  ['foe-glint', 'mon:flyer:0.5:0.8'],
  ['foe-stonebanner', 'mon:brute:1.1:3.1'],
  ['foe-stillwarden', 'mon:boss:1.6:4.2'],
];
const LINES: [string, string][] = [
  ['line-rivals', 'line:rivals'], ['line-meshy22', 'line:meshy22'], ['line-crowd', 'line:crowd'],
  ['line-garden', 'line:gardenstages'], ['line-placeholder', 'line:phstages'], ['line-foes', 'line:foes'],
];
// the phone set: one of each kind of body (a fresh page each)
const PHONE: [string, string][] = [
  ['control', ''], ['scan', SINGLES[0][1]], ['kit-male', SINGLES[1][1]], ['kit-female', SINGLES[2][1]], ['coach', SINGLES[3][1]],
  ['rival-ace', SINGLES[4][1]], ['crowd-bramble', SINGLES[7][1]], ['dragon-lod0', 'dragon:0'], ['dragon-lod2', 'dragon:2'],
  ['garden-quad-s2-war', 'garden:quad:2:war'], ['garden-strider-s2-swift', 'garden:strider:2:swift'], ['garden-round-s0', 'garden:round:0'],
  ['ph-fire-s2', 'ph:fire:2'], ['foe-stillwarden', 'mon:boss:1.6:4.2'], ['control2', ''],
];

const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'entry.ts')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'gallery.js'),
});
fs.writeFileSync(path.join(SITE, 'gallery.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}</style></head><body><canvas id="c"></canvas><script src="gallery.js"></script></body></html>');
console.log('bundle', (fs.statSync(path.join(SITE, 'gallery.js')).size / 1e6).toFixed(1), 'MB');

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const cleanup = () => { try { server.kill(); } catch { /* gone */ } try { fs.rmSync(SITE, { recursive: true, force: true }); } catch { /* gone */ } };
process.on('exit', cleanup);
process.on('SIGTERM', () => { cleanup(); process.exit(143); });
const base = `http://127.0.0.1:${PORT}/gallery.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser: Browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results: Record<string, unknown>[] = [];
const resFile = path.join(OUT, `${JOB}${PART ? `-${PART}` : ''}${process.env.TAG ? `-${process.env.TAG}` : ''}-results.json`);
const save = () => fs.writeFileSync(resFile, JSON.stringify(results, null, 1));

// The scan is the owner's body only, decided by /api/v1/hero-body (playerIdentity.resolveIdentity); this static page has no
// API, so a player spawn resolves as a guest (the male kit) whatever url it is given. For the scan subject the page is told
// what the server tells the owner ('scan'), so the rig shows the body the owner plays, through the same spawn.
const SCAN_ANSWER = { body: 'scan', frame: null, palette: null, scanOwned: true };
async function open(phone: boolean, scan = process.env.SCANBODY === '1'): Promise<{ page: Page; errors: string[]; close: () => Promise<void> }> {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  if (scan) await page.route('**/api/v1/hero-body**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SCAN_ANSWER) }));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /compile|shader|effect|fallback/i.test(m.text()))) errors.push(m.text().slice(0, 400)); });
  if (phone) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  await page.goto(`${base}?tier=${phone ? 'mobile' : 'desktop'}${FEEL ? `&feel=${encodeURIComponent(FEEL)}` : ''}`);
  await page.waitForFunction(() => !!(window as unknown as { __MA?: unknown }).__MA, null, { timeout: 120000 });
  return { page, errors, close: () => ctx.close() };
}
const ma = (page: Page, js: string) => page.evaluate(`(async () => { const M = window.__MA; return ${js}; })()`);
const settle = (page: Page, n = 4) => page.evaluate(`new Promise((r) => { let k = ${n}; const f = () => (--k <= 0 ? r(null) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);
const shot = async (page: Page, file: string) => { await settle(page); await page.screenshot({ path: path.join(SHOTS, file), type: 'jpeg', quality: 84 }); };

function sheet(id: string, tiles: string[], labels: string[]): void {
  const args: string[] = [];
  tiles.forEach((t, i) => { const f = path.join(SHOTS, t); if (fs.existsSync(f)) args.push('-label', labels[i], f); });
  if (!args.length) return;
  execFileSync('montage', [...args, '-tile', `${Math.min(6, tiles.length)}x`, '-geometry', '320x200+3+3', '-pointsize', '14', '-background', '#222', '-fill', '#eee', path.join(OUT, `sheet-${id}.jpg`)]);
}

if (JOB === 'f11') {
  // F11: the guest's kit body spawned, disposed (SpawnedCharacter.dispose, the modes' own way) and spawned again in one page, N times; each
  // spawn's every visible part as drawn (its skinned world box) and the head bone, and a close-up per spawn. PHONE=1 on the phone profile.
  const phone = process.env.PHONE === '1';
  const o = await open(phone);
  // SUBJECTS=a;b;c: a sequence of subjects (';' between them) instead of one subject N times
  const seq = process.env.SUBJECTS ? process.env.SUBJECTS.split(';') : Array.from({ length: Number(process.env.N ?? 3) }, () => process.env.SUBJECT ?? 'body:/models/candidates/fel-kit-male.glb:player');
  for (let i = 1; i <= seq.length; i++) {
    const subj = seq[i - 1];
    const info = await ma(o.page, `M.load(${JSON.stringify(subj)})`) as { parts?: { name: string; minY: number; maxY: number }[]; headY?: number };
    await ma(o.page, `M.pose('idle', 0.37)`);
    const hair = (info.parts ?? []).filter((p) => /hair/i.test(p.name));
    const diag = await o.page.evaluate('window.__MP ? window.__MP.diag() : null');
    const cpu = await o.page.evaluate('window.__MP ? window.__MP.cpuSkinned() : null');
    console.log(`  cpuSkinned${i}`, JSON.stringify(cpu));
    results.push({ id: `spawn${i}`, subject: subj, headY: info.headY, hair, diag, cpu, parts: info.parts }); save();
    console.log(`  diag${i}`, JSON.stringify(diag));
    console.log(`spawn${i}`, 'headY', info.headY, JSON.stringify(hair));
    for (const [s, dist] of [['close', 'close'], ['front', 'fit']] as const) { await ma(o.page, `M.view(${s === 'close' ? 30 : 0}, '${dist}')`); await o.page.waitForTimeout(600); await shot(o.page, `f11${process.env.TAG ? `-${process.env.TAG}` : ''}${phone ? '-phone' : ''}-spawn${i}-${s}.jpg`); }
  }
  if (o.errors.length) results.push({ id: 'page-errors', errors: o.errors.slice(0, 30) });
  console.log('  page errors', o.errors.length, JSON.stringify(o.errors.slice(0, 6)));
  save(); await o.close();
} else if (JOB === 'sheet') {
  const list = [...SINGLES, ...LINES].filter(([id]) => (ONLY.length ? ONLY.includes(id) : true));
  const half = Math.ceil(list.length / 2);
  const todo = PART === '1' ? list.slice(0, half) : PART === '2' ? list.slice(half) : list;
  const o = await open(false);
  for (const [id, subject] of todo) {
    if (late(id)) continue;
    const t0 = Date.now();
    try {
      const info = await ma(o.page, `M.load(${JSON.stringify(subject)})`);
      const row: Record<string, unknown> = { id, subject, info };
      if (id.startsWith('line-')) {
        await ma(o.page, `M.pose('idle', 0.37)`); await ma(o.page, `M.view(0, 'fit')`); await shot(o.page, `${id}-front.jpg`);
        await ma(o.page, `M.pose('move', 0.37)`); await ma(o.page, `M.view(35, 'fit')`); await o.page.waitForTimeout(500); await shot(o.page, `${id}-move.jpg`);
        sheet(id, [`${id}-front.jpg`, `${id}-move.jpg`], ['front, rest', 'three-quarter, move']);
      } else {
        const shots: [string, string, number, string][] = [['front', 'idle', 0, 'fit'], ['tq', 'idle', 45, 'fit'], ['back', 'idle', 180, 'fit'], ['move', 'move', 45, 'fit'], ['close', 'idle', 30, 'close'], ['play', 'idle', 30, 'play']];
        row.clip = { idle: await ma(o.page, `M.pose('idle', 0.37)`) };
        for (const [s, pose, yaw, dist] of shots) {
          const clip = await ma(o.page, `M.pose('${pose}', ${pose === 'move' ? 0.29 : 0.37})`);
          if (pose === 'move') row.clip = { ...(row.clip as object), move: clip };
          await ma(o.page, `M.view(${yaw}, '${dist}')`);
          await o.page.waitForTimeout(pose === 'move' ? 450 : 700);
          await shot(o.page, `${id}-${s}.jpg`);
          if (s === 'move' || s === 'front') row[`stats_${s}`] = await ma(o.page, 'M.stats()');
        }
        sheet(id, shots.map(([s]) => `${id}-${s}.jpg`), ['front', 'three-quarter', 'back', 'move', 'close-up', 'play distance (story camera)']);
      }
      row.sec = Math.round((Date.now() - t0) / 1000);
      results.push(row); save();
      console.log(id, row.sec, 's', JSON.stringify(info).slice(0, 160));
    } catch (e) { results.push({ id, subject, error: String((e as Error).message ?? e).slice(0, 300) }); save(); console.log(id, 'ERROR', String(e).slice(0, 200)); }
  }
  if (o.errors.length) results.push({ id: 'page-errors', errors: o.errors.slice(0, 30) });
  save();
  await o.close();
} else {
  const all = PHONE.filter(([id]) => (ONLY.length ? ONLY.includes(id) : true));
  const half = Math.ceil(all.length / 2);
  const list = PART === '1' ? all.slice(0, half) : PART === '2' ? all.slice(half) : all;
  for (const [id, subject] of list) {
    if (late(id)) continue;
    const t0 = Date.now();
    const o = await open(true, id === 'scan');
    try {
      const pageSec = (Date.now() - t0) / 1000;
      const t1 = Date.now();
      const info = subject ? await ma(o.page, `M.load(${JSON.stringify(subject)})`) : { control: true };
      const loadSec = (Date.now() - t1) / 1000;
      const row: Record<string, unknown> = { id, subject, info, pageSec: +pageSec.toFixed(1), loadSec: +loadSec.toFixed(1) };
      if (subject) await ma(o.page, `M.pose('idle', 0.37)`);
      for (const dist of ['play', 'close', 'court']) {
        if (dist === 'court' && !subject.startsWith('body:')) continue;
        await ma(o.page, `M.view(30, '${dist}')`);
        await o.page.waitForTimeout(300);
        await shot(o.page, `phone-${id}-${dist}.jpg`);
        row[`stats_${dist}`] = await ma(o.page, 'M.stats()');
      }
      await ma(o.page, `M.view(30, 'play')`);
      row.frameMs = await ma(o.page, 'M.frameMs(20)');
      row.errors = o.errors.slice(0, 10);
      results.push(row); save();
      console.log(id, JSON.stringify(row).slice(0, 300));
    } catch (e) { results.push({ id, subject, error: String((e as Error).message ?? e).slice(0, 300), errors: o.errors.slice(0, 10) }); save(); console.log(id, 'ERROR', String(e).slice(0, 200)); }
    await o.close();
  }
}
await browser.close();
cleanup();
console.log('done', resFile);
