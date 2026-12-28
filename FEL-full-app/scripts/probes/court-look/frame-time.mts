// court-look (owner 2026-12-26): what a frame of the Dunk Contest costs the phone's main thread in the gym and on the beach, in turns, in one
// browser (the shared machine's load falls on both). As ../_dunk-phone-perf.mts measures it: each frame's WORK (scene.onBeforeRender to
// onAfterRender on the page's own clock) under a 4x CPU throttle, a phone held sideways, the run-up held; and the frame's draws, meshes,
// textures and skinned bodies against lib/babylon/config/mobileBudget.json's rows.
//   PAGE=http://127.0.0.1:3996/look.html TURNS=3 FRAMES=60 npx tsx scripts/probes/court-look/frame-time.mts
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
const TURNS = Number(process.env.TURNS ?? 3), FRAMES = Number(process.env.FRAMES ?? 60), RATE = Number(process.env.THROTTLE ?? 4);
const SIDES: Record<string, string> = JSON.parse(process.env.SIDES ?? '{"beach":"location=venice","gym":"location=gym&feel={\\"dunk.gym\\":1}"}');
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const med: Record<string, number[]> = {};
for (let t = 0; t < TURNS; t++) for (const [side, q] of Object.entries(SIDES)) {
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  try {
    await ctx.addInitScript('window.__name = window.__name || function (f) { return f; };');
    const p = await ctx.newPage(); p.setDefaultTimeout(240000);
    await p.goto(`${process.env.PAGE}?mode=${process.env.MODE ?? 'dunk'}&perf=off&seed=7&${encodeURI(q)}`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('window.__phase === "playing" || window.__err', null, { timeout: 240000, polling: 300 });
    await p.evaluate(`(() => { const d = window.__FEL_DEV__; d.scene.getEngine().setHardwareScalingLevel(8); d.input.emit({ t: 'stick', side: 'L', x: 0, y: -0.4 }); })()`);
    await p.waitForTimeout(2500);
    const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    const r = await p.evaluate(`new Promise((done) => { const d = window.__FEL_DEV__, s = d.scene, e = s.getEngine(), out = []; let t = 0, dc = 0, worst = 0, n = 0; const gl = e._gl;
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const own = gl[k]; gl[k] = function (...a) { dc++; return own.apply(gl, a); }; }
      const a = s.onBeforeRenderObservable.add(() => { t = performance.now(); }), z = s.onAfterRenderObservable.add(() => { if (n++ < 5) { dc = 0; return; } out.push(performance.now() - t); worst = Math.max(worst, dc); dc = 0;
        if (out.length >= ${FRAMES}) { s.onBeforeRenderObservable.remove(a); s.onAfterRenderObservable.remove(z); const act = s.getActiveMeshes(), sk = new Set(); for (let i = 0; i < act.length; i++) if (act.data[i].skeleton) sk.add(act.data[i].skeleton);
          let px = 0; for (const x of e.getLoadedTexturesCache()) px += (x.width || 0) * (x.height || 0) * (x.generateMipMaps ? 4 / 3 : 1) * 4 * (x.isCube ? 6 : 1);
          done({ out, draws: worst, active: act.length, meshes: s.meshes.length, bodies: sk.size, textures: s.textures.length, texMB: Math.round(px / 1048576), lights: s.lights.filter((l) => l.isEnabled()).length, phase: window.__phase }); } }); })`) as Record<string, any>;
    const o = (r.out as number[]).sort((x, y) => x - y), q50 = o[o.length >> 1], q95 = o[Math.floor(o.length * 0.95)];
    (med[side] ??= []).push(q50); delete r.out;
    console.log(`turn ${t + 1} ${side}: work median ${q50.toFixed(1)} ms, p95 ${q95.toFixed(1)} ms, ${JSON.stringify(r)}`);
  } catch (e) { console.log(`turn ${t + 1} ${side} FAILED ${String(e).slice(0, 200)}`); }
  await ctx.close();
}
await b.close();
console.log('[frame-time] medians (ms): ' + Object.entries(med).map(([k, v]) => `${k} ${v.map((x) => x.toFixed(1)).join(' / ')}`).join(' · '));
