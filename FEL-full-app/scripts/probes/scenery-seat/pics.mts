// lane/scenery-seat (from play-fixes-b/aero-pics.mts): Aero Aces from fixed places along the course, a knob (KNOB, art.scenerySeat) at each value of OWN, desktop and phone, on the grade rig's
// static page (ENTRY=../grade-rig/sweep-entry.mjs hoops-gap/build.mjs <dir> gb). The run is stopped at STOP (1) s; the mode's own camera is then stood
// behind the racing line at N places, looking ahead (a), left (l) and right (r). Also prints each pose's draws, meshes and the scene's geometry MB.
//   PAGE=http://127.0.0.1:3997/gb.html OUT=<dir> COURSES=redrock-canyon PROFILES=desktop,portrait,landscape OWN=0,1 N=8 npx tsx scripts/probes/scenery-seat/pics.mts
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
import * as ac from '../../../lib/babylon/racing/aeroCircuits';
const { circuitById, pointAlong } = ((ac as any).default ?? ac) as typeof ac;
const OUT = process.env.OUT!, N = Number(process.env.N ?? 8), LOOKS = (process.env.LOOKS ?? 'a').split(',');
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, any> = { desktop: { viewport: { width: 1280, height: 720 } }, portrait: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, landscape: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } };
// field-perf's clock (ab.mts): seeded, virtual, stopped STOP s into the run, so before and after are the same moment of the same race
const INIT = `(() => {
  let vt = 1000, lastTs = -1; const raf = window.requestAnimationFrame.bind(window), rn = performance.now.bind(performance); let lr = rn(), n = 0;
  window.__freeze = false; window.__name = (f) => f;
  performance.now = () => { const r = rn(); if (!window.__freeze && window.__phase !== 'playing' && r - lr > 1000) { vt += r - lr; lr = r; } return vt; };
  window.requestAnimationFrame = (cb) => raf((ts) => { if (window.__freeze) { window.requestAnimationFrame(cb); return; } if (ts !== lastTs) { lastTs = ts; vt += 1000 / 60; lr = rn(); if (window.__phase === 'playing' && ++n >= ${Number(process.env.STOP ?? 1) * 60}) window.__freeze = true; } cb(vt); });
  let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D;
  const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
})()`;
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const id of process.env.COURSES!.split(',')) for (const prof of (process.env.PROFILES ?? 'desktop').split(',')) for (const own of (process.env.OWN ?? '0,1').split(',')) {
  const c = circuitById(id)!;
  const len = c.line.length ?? (c.line as any).total;
  const poses: { tag: string; eye: number[]; at: number[] }[] = [];
  const only = process.env.AT?.split(',').map(Number);
  for (let i = 0; i < N; i++) {
    if (only && !only.includes(i)) continue;
    const { pos, tangent: t } = pointAlong(c.line, (len * (i + 0.5)) / N);
    const y = pos.y + 4;
    for (const L of LOOKS) {
      const a = L === 'l' ? -1.0 : L === 'r' ? 1.0 : 0, dx = t.x * Math.cos(a) + t.z * Math.sin(a), dz = -t.x * Math.sin(a) + t.z * Math.cos(a);
      poses.push({ tag: `${String(i).padStart(2, '0')}${L}`, eye: [pos.x - t.x * 9, y, pos.z - t.z * 9], at: [pos.x - t.x * 9 + dx * 40, y - 3, pos.z - t.z * 9 + dz * 40] });
    }
  }
  const ctx = await b.newContext(VIEW[prof]); await ctx.addInitScript({ content: INIT });
  const p = await ctx.newPage(); p.setDefaultTimeout(300000);
  p.on('console', (m) => { if (/FEL-SET|FEL-PROPS/.test(m.text())) console.log(`  [${id} ${prof} ${own}] ${m.text().slice(0, 200)}`); });
  p.on('pageerror', (e) => console.log(`  [${id} ${prof} ${own}] pageerror ${e.message.slice(0, 160)}`));
  const feel = encodeURIComponent(JSON.stringify({ [process.env.KNOB ?? 'art.scenerySeat']: Number(own), ...JSON.parse(process.env.FEEL ?? '{}') }));
  await p.goto(`${process.env.PAGE}?mode=aeroaces&map=${id}&perf=off&seed=7&feel=${feel}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => (window as any).__phase === 'playing' || (window as any).__err, null, { timeout: 280000, polling: 500 });
  await p.waitForFunction(() => (window as any).__freeze === true, null, { timeout: 280000, polling: 300 });
  const r = await p.evaluate(`((poses) => {
    const scene = window.__FEL_DEV__.scene, e = scene.getEngine(), k = e.getRenderingCanvas(), out = {};
    const obs = scene.onBeforeRenderObservable; obs._observers = []; scene.particlesEnabled = false; scene.animationsEnabled = false; e.stopRenderLoop(); if (${JSON.stringify(process.env.FOG ?? '')}) scene.fogDensity = Number(${JSON.stringify(process.env.FOG ?? '0')});
    const cam = scene.activeCamera; cam.parent = null; cam.lockedTarget = null; cam.inputs && cam.inputs.clear && cam.inputs.clear(); cam.inertia = 0; if (cam.cameraDirection) cam.cameraDirection.setAll(0);
    const V = cam.position.constructor; let dc = 0; const shots = {};
    for (const q of poses) {
      cam.position.copyFromFloats(...q.eye); cam.rotationQuaternion = null; cam.setTarget(new V(...q.at));
      for (let i = 0; i < 2; i++) { e.beginFrame(); dc = e._drawCalls.current; scene.render(); dc = e._drawCalls.current - dc; e.endFrame(); }
      shots[q.tag] = { draws: dc, meshes: scene.getActiveMeshes().length, url: k.toDataURL('image/jpeg', 0.88) };
    }
    let bytes = 0, geo = 0; const seen = new Set();
    for (const g of scene.geometries) { geo++; for (const kd of g.getVerticesDataKinds()) { const vb = g.getVertexBuffer(kd); const bf = vb && vb._buffer; if (!bf || seen.has(bf)) continue; seen.add(bf); const d = bf.getData && bf.getData(); bytes += d ? (d.byteLength || d.length * 4) : 0; } const ix = g.getIndices(); if (ix && !seen.has(ix)) { seen.add(ix); bytes += ix.byteLength || ix.length * 4; } }
    return { fog: [scene.fogMode, scene.fogDensity], shots, geo, mb: bytes / 1048576, total: scene.meshes.length, thin: scene.meshes.filter((m) => m.thinInstanceCount > 0).length, set: scene.metadata && scene.metadata.felFieldSet ? scene.metadata.felFieldSet.stats() : null };
  })(${JSON.stringify(poses)})`) as any;
  const t = Object.entries(r.shots) as [string, any][];
  for (const [tag, s] of t) fs.writeFileSync(`${OUT}/${id}-${prof}-${tag}-${own}.jpg`, Buffer.from(s.url.split(',')[1], 'base64'));
  console.log(`${id} ${prof} ${own}: fog ${r.fog} draws ${t.map(([, s]) => s.draws).join(' ')} · meshes ${t.map(([, s]) => s.meshes).join(' ')} · scene ${r.total} meshes, ${r.thin} thin, ${r.geo} geometries ${r.mb.toFixed(2)} MB · set ${JSON.stringify(r.set)?.slice(0, 200)}`);
  await ctx.close();
}
await b.close(); process.exit(0);
