// lane/field-perf: football-perf's same-frame A/B (scripts/probes/football-perf/ab.mts) for the modes of FIELD_SETS (perf.fieldPhoneSet,
// lib/babylon/modes/fieldPhoneSet.ts). On the grade rig's static page (ENTRY=../grade-rig/sweep-entry.mjs hoops-gap/build.mjs <dir> gb) as a
// phone, seeded and on a virtual clock, it plays to each moment of AT (game s), stops the clock, and renders one frame four times at the
// phone's own backing: merged, merged again (the control: what changes by itself), pieces, merged. It counts the pixels that differ.
// AB=particles compares the same frame with and without its particles instead (golf's ball trail beside its tracer).
// AB=crowdink (scenery-seat) compares it with and without the onlookers' ink line (visual/CrowdLod).
//   PAGE=http://127.0.0.1:3989/gb.html OUT=<dir> MODES=penalty,tennis AT=1,3,6 PROFILES=portrait,landscape npx tsx scripts/probes/field-perf/ab.mts
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
const OUT = process.env.OUT ?? '/tmp/field-ab', AT = (process.env.AT ?? '1,3,6').split(',').map(Number), QUERY = process.env.AB_QUERY ?? '';
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, { width: number; height: number }> = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };
const INIT = `(() => {
  let vt = 1000, lastTs = -1; const raf = window.requestAnimationFrame.bind(window), rn = performance.now.bind(performance); let lr = rn();
  window.__freeze = false; window.__name = (f) => f;
  performance.now = () => { const r = rn(); if (!window.__freeze && window.__phase !== 'playing' && r - lr > 1000) { vt += r - lr; lr = r; } return vt; };
  window.requestAnimationFrame = (cb) => raf((ts) => { if (window.__freeze) { window.requestAnimationFrame(cb); return; } if (ts !== lastTs) { lastTs = ts; vt += 1000 / 60; lr = rn(); } cb(vt); });
  let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D;
  const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
})()`;
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
for (const mode of (process.env.MODES ?? 'penalty').split(',')) for (const prof of (process.env.PROFILES ?? 'portrait,landscape').split(',')) {
  const ctx = await b.newContext({ viewport: VIEW[prof], deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ content: INIT });
  const p = await ctx.newPage(); p.setDefaultTimeout(300000);
  p.on('console', (m) => { if (/FEL-SET|FEL-FIELD/.test(m.text())) console.log(`  [${mode} ${prof}] ${m.text().slice(0, 300)}`); });
  p.on('pageerror', (e) => console.log(`  [${mode} ${prof}] pageerror ${e.message.slice(0, 160)}`));
  const feel = encodeURIComponent(JSON.stringify({ 'perf.fieldPhoneSet': 1 }));
  await p.goto(`${process.env.PAGE}?mode=${mode}&perf=off&seed=7&feel=${feel}${QUERY}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => (window as any).__phase === 'playing', null, { timeout: 240000, polling: 500 });
  await p.evaluate(`(() => {
    const dev = window.__FEL_DEV__, e = dev.scene.getEngine(); window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * 4);
    const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    navigator.getGamepads = () => [pad]; const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
    window.__t0 = performance.now(); window.__at = Infinity;
    e.onEndFrameObservable.add(() => { const g = (performance.now() - window.__t0) / 1000; pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3; const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = performance.now(); if (g >= window.__at) window.__freeze = true; });
  })()`);
  for (const at of AT) {
    await p.evaluate(`window.__at = ${at}; window.__freeze = false`);
    await p.waitForFunction(() => (window as any).__freeze === true, null, { timeout: 300000, polling: 300 });
    const r = await p.evaluate(`(() => {
      const scene = window.__FEL_DEV__.scene, e = scene.getEngine(), set = scene.metadata.felFieldSet, c = e.getRenderingCanvas(), hw = e.getHardwareScalingLevel();
      const obs = scene.onBeforeRenderObservable, kept = obs._observers, parts = scene.particlesEnabled, anim = scene.animationsEnabled;   // the picture held still: no particle, no animation, no per-frame hook
      obs._observers = []; scene.particlesEnabled = false; scene.animationsEnabled = false;
      e.setHardwareScalingLevel(window.__hw);
      const FX = ${process.env.AB === 'particles'}, INK = ${process.env.AB === 'crowdink'}, crowd = (scene.metadata.felCrowdLod || { bodies: [] }).bodies, eye = scene.activeCamera.globalPosition;
      const lines = crowd.map((b) => b.meshes.filter((m) => !m.isDisposed() && (b.ink.get(m) ?? m.renderOutline))); if (FX) scene.particlesEnabled = true;
      const grab = (off) => { if (INK) lines.forEach((l) => l.forEach((m) => { m.renderOutline = !off ? false : true; })); else if (FX) scene.particlesEnabled = !off; else set && set.hold(off); for (let i = 0; i < 2; i++) { e.beginFrame(); scene.render(); e.endFrame(); }
        const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; const g = k.getContext('2d'); g.drawImage(c, 0, 0);
        return { px: g.getImageData(0, 0, k.width, k.height).data, url: k.toDataURL('image/jpeg', 0.9), meshes: scene.getActiveMeshes().length, w: k.width, h: k.height }; };
      const diff = (a, b) => { let n = 0, max = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let i = 0; i < a.px.length; i += 4) { const d = Math.max(Math.abs(a.px[i] - b.px[i]), Math.abs(a.px[i + 1] - b.px[i + 1]), Math.abs(a.px[i + 2] - b.px[i + 2])); if (d) { n++; const q = i / 4, x = q % a.w, y = (q / a.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (d > max) max = d; } return { n, max, box: n ? [x0, y0, x1, y1].join() : '' }; };
      grab(false);
      // the set alone: the bodies out of the camera's pass (a body's cloth and hair still move between two renders of one frame)
      const bodies = scene.meshes.filter((m) => (m.skeleton || m.name.startsWith('__felBody')) && m.layerMask === 0x0fffffff);
      for (const m of bodies) m.layerMask = 0x20000000;
      const s1 = grab(false), s2 = grab(false), s3 = grab(true); const setOnly = { control: diff(s1, s2), ab: diff(s2, s3), bodies: bodies.length };
      for (const m of bodies) if (!m.isDisposed()) m.layerMask = 0x0fffffff;
      grab(false); const m1 = grab(false), m2 = grab(false), p1 = grab(true), m3 = grab(false);
      const over = document.createElement('canvas'); over.width = m1.w; over.height = m1.h; const og = over.getContext('2d'), im = og.createImageData(m1.w, m1.h);
      for (let i = 0; i < im.data.length; i += 4) { const d = Math.max(Math.abs(m2.px[i] - p1.px[i]), Math.abs(m2.px[i + 1] - p1.px[i + 1]), Math.abs(m2.px[i + 2] - p1.px[i + 2])); im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.min(255, d * 20); im.data[i + 3] = 255; } og.putImageData(im, 0, 0);
      e.setHardwareScalingLevel(hw); obs._observers = kept; scene.particlesEnabled = parts; scene.animationsEnabled = anim;
      return { size: m1.w + 'x' + m1.h, setOnly, control: diff(m1, m2), ab: diff(m2, p1), ba: diff(p1, m3), meshes: [p1.meshes, m2.meshes], stats: INK ? crowd.map((b, i) => Math.hypot(b.root.position.x - eye.x, b.root.position.y - eye.y, b.root.position.z - eye.z).toFixed(1) + ' m ' + (b.far ? 'far' : 'near') + ' parts ' + lines[i].length) : set && set.stats(), live: scene.particleSystems.filter((q) => q.getActiveCount()).map((q) => q.name + ':' + q.getActiveCount()), merged: m2.url, pieces: p1.url, map: over.toDataURL('image/jpeg', 0.9) };
    })()`) as any;
    for (const k of ['merged', 'pieces', 'map']) fs.writeFileSync(`${OUT}/${process.env.TAG ?? 'ab'}-${mode}-${prof}-${at}s-${k}.jpg`, Buffer.from(r[k].split(',')[1], 'base64'));
    if (r.setOnly.ab.n > r.setOnly.control.n) bad++;
    console.log(`${mode} ${prof} ${at}s THE SET (${r.setOnly.bodies} body meshes out): control ${r.setOnly.control.n} px · merged vs pieces ${r.setOnly.ab.n} px (max ${r.setOnly.ab.max}, box ${r.setOnly.ab.box})`);
    console.log(`${mode} ${prof} ${at}s ${r.size}: control ${r.control.n} px (max ${r.control.max}, box ${r.control.box}) · merged vs pieces ${r.ab.n} px (max ${r.ab.max}, box ${r.ab.box}) / back ${r.ba.n} (max ${r.ba.max}) · meshes ${r.meshes[0]} -> ${r.meshes[1]} · particles ${r.live}`);
    if (at === AT[0] || process.env.AB === 'crowdink') console.log(JSON.stringify(r.stats));
  }
  await ctx.close();
}
await b.close();
console.log(bad ? `AB: ${bad} moments differ beyond the control` : 'AB: every moment the same as its control');
process.exit(0);
