// HORDE BOT (lane/fight-moves): the horde really running, a pad bot that walks in, strings A / B / Y, dodges a blow about to land (and every 70 frames in the crowd) and strikes out of it.
// `combat.modeStrikesV1` 0 beside 1 on the same seeds; per run: knock-outs, waves, blows taken, downs. Bundle first with film.mts JOB=bundle.
// FEEL='{"combat.modeStrikesV1":1,...}' TAG=name sets any knobs instead of ON: Karate Endless is to play the same bout whatever the shared fight switches say (owner, 2026-12-29).
// PICS=60,300,900 OUT=<dir> W=480 H=270 [PHONE=1] keeps the picture of those frames, <TAG>-<seed>-<frame>.png: the same bout is to look the same too (two builds, side by side).
//   SITE= SEED0=1 RUNS=2 FRAMES=2400 ON=0|1 PORT=4005 npx tsx scripts/probes/fight-moves/hordebot.mts
import { chromium, devices } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const HERE = path.dirname(fileURLToPath(import.meta.url)), E = process.env, PORT = Number(E.PORT ?? 4005), FRAMES = Number(E.FRAMES ?? 2400), ON = Number(E.ON ?? 0);
const server = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), E.SITE!, String(PORT)], { stdio: 'ignore' }); process.on('exit', () => server.kill());
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
for (let s = Number(E.SEED0 ?? 1), i = 0; i < Number(E.RUNS ?? 2); i++, s++) {
  const page = await (await browser.newContext({ ...(E.PHONE ? devices['iPhone 13'] : {}), viewport: { width: Number(E.W ?? 160), height: Number(E.H ?? 90) }, deviceScaleFactor: 1 })).newPage(); await page.addInitScript('window.__name = (f) => f');
  if (E.PICS) await page.addInitScript(`{ let a = ${s} * 104729 >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }`);
  await page.goto(`http://127.0.0.1:${PORT}/play/adventure/index.html?mode=karate&perf=off&feel=${encodeURIComponent(E.FEEL ?? JSON.stringify({ 'combat.modeStrikesV1': ON }))}`);
  await page.waitForFunction('window.__phase === "ready" || window.__phase === "playing"', null, { timeout: 90000 });
  for (let k = 0; k < 24 && await page.evaluate('window.__phase') !== 'playing'; k++) { await page.evaluate(`for (const btn of ['START', 'A']) for (const pressed of [true, false]) window.__bus.emit({ t: 'button', btn, pressed })`); await new Promise((r) => setTimeout(r, 400)); }
  await page.evaluate(`window.__VC_CFG = { startPaused: false, seed: ${s} }`); await page.evaluate(fs.readFileSync(path.join(HERE, '../_vclock-page.js'), 'utf8'));
  const got = await page.evaluate(`new Promise((done) => {
    let a = ${s} * 7919 >>> 0; const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const scene = window.__FEL_DEV__.scene, md = scene.metadata, emit = (e) => window.__bus.emit(e), down = {}; let f = 0, next = 0, dodgeAt = -99, side = 1;
    const tap = (b) => { emit({ t: 'button', btn: b, pressed: true }); down[b] = f + 3; };
    const pics = [${E.PICS ?? ''}], shots = window.__shots = {};
    const obs = scene.onAfterRenderObservable.add(() => {
      if (pics.includes(f)) shots[f] = scene.getEngine().getRenderingCanvas().toDataURL('image/png');
      for (const b in down) if (f >= down[b]) { emit({ t: 'button', btn: b, pressed: false }); delete down[b]; }
      const foe = md.fight && md.fight.foe && md.fight.foe(), lands = md.fight ? md.fight.landsIn() : -1, c = scene.activeCamera.getForwardRay(1).direction, l = Math.hypot(c.x, c.z) || 1, fx = c.x / l, fz = c.z / l;
      let sx = 0, sy = 0; if (foe) { const d = Math.hypot(foe.dx, foe.dz) || 1, ux = foe.dx / d, uz = foe.dz / d; let wx = ux, wz = uz; if (f - dodgeAt < 12) { wx = -uz * side; wz = ux * side; } else if (d < 1.3) wx = wz = 0; sx = wx * fz - wz * fx; sy = -(wx * fx + wz * fz);
        if ((lands >= 0 && lands < 0.16 && f - dodgeAt > 50) || (d < 2.6 && f - dodgeAt > 70)) { dodgeAt = f; side = rnd() < 0.5 ? -1 : 1; if (rnd() < 0.7) { tap('X'); next = f + 8 + Math.floor(rnd() * 8); } }
        else if (d < 2.4 && f >= next) { tap(['A', 'A', 'B', 'Y'][Math.floor(rnd() * 4)]); next = f + 11 + Math.floor(rnd() * 10); } }
      else if (f % 40 === 0) tap('A');
      emit({ t: 'stick', side: 'L', x: sx, y: sy });
      if (++f >= ${FRAMES} || window.__phase !== 'playing') { scene.onAfterRenderObservable.remove(obs); done(JSON.stringify({ f, phase: window.__phase, tally: md.perfTally && md.perfTally(), neo: md.karateNeo && { wave: md.karateNeo.wave, hp: md.karateNeo.hp, hits: md.karateNeo.hitsTaken, downs: md.karateNeo.downs, dodged: md.karateNeo.dodged, swings: md.karateNeo.dyn.swings, best: md.karateNeo.flow.best, missed: md.karateNeo.flow.whiffBreaks, hurt: md.karateNeo.flow.hurtBreaks, drops: md.karateNeo.flow.drops } })); }
    });
  })`);
  console.log(`${E.TAG ?? (ON ? 'on ' : 'off')} seed ${s} ${got}`);
  if (E.PICS) { fs.mkdirSync(E.OUT!, { recursive: true }); for (const [f, u] of Object.entries(await page.evaluate('window.__shots') as Record<string, string>)) fs.writeFileSync(path.join(E.OUT!, `${(E.TAG ?? 'x').replace(/\W+/g, '-')}-${s}-${f}.png`), Buffer.from(u.split(',')[1], 'base64')); }
  await page.close();
}
await browser.close(); server.kill(); process.exit(0);
