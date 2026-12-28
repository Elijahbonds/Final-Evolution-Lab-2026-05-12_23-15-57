// FIGHT-MOVES in the other fight modes (lane/fight-moves, 2026-12-28): each mode really running on the frame clock, one list of pad presses, and which clip was on
// the player's body; with pictures. Bundle first with film.mts JOB=bundle.
//   SITE= OUT= NAME=new MODES=karate,karate_vs,showdown,duel,mixedcombat [FEEL={}] [PORT=] npx tsx scripts/probes/fight-moves/versus.mts
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const HERE = path.dirname(fileURLToPath(import.meta.url)), E = process.env, OUT = E.OUT!, NAME = E.NAME ?? 'new', PORT = Number(E.PORT ?? 4005);
fs.mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), E.SITE!, String(PORT)], { stdio: 'ignore' }); process.on('exit', () => server.kill());
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)); await sleep(700);
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
for (const mode of (E.MODES ?? 'karate').split(',')) {
  const page = await (await browser.newContext({ viewport: { width: 480, height: 270 } })).newPage(); await page.addInitScript('window.__name = (f) => f');
  const errs: string[] = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  await page.goto(`http://127.0.0.1:${PORT}/play/adventure/index.html?mode=${mode}&perf=off&feel=${encodeURIComponent(E.FEEL ?? '{}')}`);
  await page.waitForFunction('window.__phase === "ready" || window.__phase === "playing" || window.__err', null, { timeout: 90000 }).catch(() => errs.push('never ready'));
  for (let k = 0; k < 24 && await page.evaluate('window.__phase') !== 'playing'; k++) { await page.evaluate(`for (const btn of ['START', 'A']) for (const pressed of [true, false]) window.__bus.emit({ t: 'button', btn, pressed })`); await sleep(400); }
  await page.evaluate('window.__VC_CFG = { startPaused: false, seed: 7 }'); await page.evaluate(fs.readFileSync(path.join(HERE, '../_vclock-page.js'), 'utf8'));
  const got = await page.evaluate(`new Promise((done) => {
    const dev = window.__FEL_DEV__, scene = dev.scene, cv = scene.getEngine().getRenderingCanvas(), rows = [], shots = []; let f = 0; const down = {};
    const hipsAll = scene.transformNodes.filter((n) => /(^|:)Hips(_|$)/.test(n.name));
    const rootOf = (n) => { while (n.parent) n = n.parent; return n; };
    const cam = () => scene.activeCamera.globalPosition;
    const emit = (e) => window.__bus.emit(e), tap = (b) => { emit({ t: 'button', btn: b, pressed: true }); down[b] = f + 3; };
    const obs = scene.onAfterRenderObservable.add(() => {
      for (const g of scene.animationGroups) if (g.isPlaying && g.targetedAnimations.length) { const w = g.animatables[0] ? g.animatables[0].weight : 1; if (w > 0.5 || w < 0) { const t = g.targetedAnimations[0].target; let k = t; while (k && !/(^|:)Hips(_|$)/.test(k.name)) k = k.parent; const i = hipsAll.indexOf(k || g.targetedAnimations.map((x) => x.target).find((x) => hipsAll.includes(x))); if (i >= 0) rows.push([f, i, g.name]); } }
      if (f >= 150 && f % 4 === 0 && shots.length < 40) shots.push(cv.toDataURL('image/jpeg', 0.8));
      for (const b in down) if (f >= down[b]) { emit({ t: 'button', btn: b, pressed: false }); delete down[b]; }
      emit({ t: 'stick', side: 'L', x: 0, y: f < 150 && f % 40 < 30 ? -1 : 0 });
      if (f >= 60) { const k = Math.floor((f - 60) / 18), seq = ['X', 'X', 'X', 'Y', 'Y', 'A', 'A', 'B', 'X', 'Y', 'A']; if ((f - 60) % 18 === 0) tap(seq[k % seq.length]); }
      if (++f >= ${Number(E.FRAMES ?? 420)}) { scene.onAfterRenderObservable.remove(obs); done({ rows, shots, phase: window.__phase }); }
    });
  })`) as { rows: [number, number, string][]; shots: string[]; phase: string };
  got.shots.forEach((s, i) => fs.writeFileSync(path.join(OUT, `${mode}-${NAME}-${String(i).padStart(3, '0')}.jpg`), Buffer.from(s.split(',')[1], 'base64')));
  const by = new Map<number, Record<string, number>>(); for (const [, i, n] of got.rows) { const c = by.get(i) ?? {}; c[n] = (c[n] ?? 0) + 1; by.set(i, c); }
  // the fighters are the bodies that strike; the crowd idles
  for (const [i, c] of by) if (Object.keys(c).some((k) => /jab|cross|hook|kick|hammer|heavy|rush|uppercut|house|spin|elbow|whirl|typhoon/.test(k))) console.log(NAME, mode, 'body', i, got.phase, JSON.stringify(c), errs.slice(0, 2).join(' '));
  await page.close();
}
await browser.close(); server.kill(); process.exit(0);
