// MODELS-P (lane/models-p, 2026-12-22): art-pipeline's shots.mts plus PROFILES=desktop (960x600, DPR 1, no touch: the desktop tier, the
// tier the crowd's baked stands draw on). The art-pipeline header follows.
// ART-PIPELINE (lane/art-pipeline, 2026-12-04; art plan phase 2): pictures of the bodies with the LOD switch on and off, and the
// LOD3 switch's pop, on the phone profile the hoops rows are measured on (scripts/probes/_perf-sweep.mts: zone.html from
// trim-3v3/build-site.mjs, 390x844 / 844x390 at DPR 3, isMobile + hasTouch, the virtual clock, SEED's Math.random, the fake pad).
//
// At game second SHOT_AT the clock stops (window.__freeze: no pose, ball or camera moves again) and the render loop keeps drawing
// the still frame. A camera pose set at the END of the scene's before-render hooks (so it wins over the mode's own camera) gives:
//   mid    the mode's own camera, as played                                               <TAG>-<mode>-<profile>-mid.jpg
//   close  1.6 m from the nearest body's head, on the game camera's side                 <TAG>-<mode>-<profile>-close.jpg
//   pop    (JOB=pop) an opponent framed at a series of sizes on screen (SHARES, a share of the screen's height); at each, the same
//          frozen frame with the body forced onto its own geometry and onto LOD3's (scene.metadata.felAutoLod[k].force), and the
//          pixels that change between the two (count, largest channel step) in the body's box; a strip of the crops, enlarged 3x
//          (nearest), LOD2 above and LOD3 below                                          <TAG>-<mode>-<profile>-pop.jpg
// Pixels are read back from the frame (readPixels after the render), so a picture is the render, not the page's compositing.
//   PAGE=http://127.0.0.1:3757/zone.html MODES=threevthree PROFILES=portrait QUERY='perf=off&feel=...' TAG=on OUT=<dir> JOB=shots
//   npx tsx scripts/probes/art-pipeline/shots.mts
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import sharp from 'sharp';
import { chromiumExe } from '../_chromium.mts';

const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3757/zone.html';
const OUT = process.env.OUT ?? '/tmp/art-pipeline-shots';
const JOB = process.env.JOB ?? 'shots';
const TAG = process.env.TAG ?? 'on';
const MODES = (process.env.MODES ?? 'threevthree').split(',').filter(Boolean);
const PROFILES = (process.env.PROFILES ?? 'portrait').split(',').filter(Boolean);
const SEED = Number(process.env.SEED ?? 7);
const QUERY = (process.env.QUERY ?? 'perf=off').replace(/^\?/, '');
const SHOT_AT = Number(process.env.SHOT_AT ?? 3);
// the backing for the pictures: 1 = the phone's full DPR 3 backing (slow on SwiftShader: minutes a frame set), 2 = half each side
const SHOT_SCALE = Number(process.env.SHOT_SCALE ?? 2);
const SHARES = (process.env.SHARES ?? '0.08,0.06,0.045,0.04,0.035,0.025').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, { width: number; height: number }> = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 }, desktop: { width: 960, height: 600 } };
// DESKTOP_W/H: a smaller desktop window (the desktop tier forced with ?tier=desktop is slow on a software-GL box)
if (process.env.DESKTOP_W) VIEW.desktop = { width: Number(process.env.DESKTOP_W), height: Number(process.env.DESKTOP_H ?? 400) };

const INIT = `(() => {
  const realNow = performance.now.bind(performance);
  let vt = realNow(); const raf = window.requestAnimationFrame.bind(window);
  performance.now = () => vt;
  let lastTs = -1;
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; if (!window.__freeze) vt += 1000 / 60; } cb(vt); });
  const si = window.setInterval.bind(window);
  window.setInterval = (fn, ms, ...a) => { let last = performance.now(); const want = Math.max(1, Number(ms) || 0); return si(() => { const n = performance.now(); if (n - last >= want) { last = n; fn(...a); } }, Math.min(want, 16)); };
  let t = ${SEED} >>> 0;
  Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D;
  window.__name = window.__name || function (f) { return f; };
  const st = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
})()`;

const INSTRUMENT = `(() => {
  const dev = window.__FEL_DEV__; const scene = dev.scene; const engine = scene.getEngine();
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad];
  const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  const R = window.__REC = { t0: performance.now() };
  engine.onEndFrameObservable.add(() => {
    const g = (performance.now() - R.t0) / 1000;
    pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3;
    const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = performance.now();
  });
  // the shot rig: a camera pose applied last before each render, and a read-back after it
  const S = window.__SHOT = { pose: null, want: false, frame: null, frames: 0 };
  const cam = scene.activeCamera; S.home = { pos: cam.position.clone(), target: cam.getTarget ? cam.getTarget().clone() : null };
  scene.onBeforeRenderObservable.add(() => {
    const c = scene.activeCamera; if (!S.pose || !c) return;
    c.position.copyFromFloats(S.pose[0], S.pose[1], S.pose[2]);
    if (c.setTarget) c.setTarget(c.position.constructor ? new c.position.constructor(S.pose[3], S.pose[4], S.pose[5]) : c.position);
  }, undefined, false);
  scene.onAfterRenderObservable.add(() => {
    S.frames++;
    if (!S.want) return; S.want = false;
    const e = scene.getEngine(); const gl = e._gl; const w = e.getRenderWidth(), h = e.getRenderHeight();
    const a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
    S.frame = { w, h, px: a };
  });
  return cam.getClassName();
})()`;

/** Heads of the bodies in view (the 22-bone rig's Head node of each spawn), nearest the camera first, and the camera. */
const HEADS = `(() => {
  const sc = window.__FEL_DEV__.scene; const c = sc.activeCamera; const cp = c.globalPosition || c.position;
  const heads = sc.transformNodes.filter((n) => /^Head_c\\d+$/.test(n.name) && n.isEnabled()).map((n) => { const p = n.getAbsolutePosition(); return { name: n.name, x: p.x, y: p.y, z: p.z, d: Math.hypot(p.x - cp.x, p.y - cp.y, p.z - cp.z) }; });
  heads.sort((a, b) => a.d - b.d);
  return { heads, cam: { x: cp.x, y: cp.y, z: cp.z, fov: c.fov, mode: c.fovMode }, lod: ((sc.metadata && sc.metadata.felAutoLod) || []).length };
})()`;

async function grab(p: Page, frames = 3): Promise<{ w: number; h: number; px: Buffer }> {
  // a few frames so the merge and the shadow cache settle on what changed, then the next frame read back
  const f0 = await p.evaluate(() => (window as any).__SHOT.frames);
  while ((await p.evaluate(() => (window as any).__SHOT.frames)) < f0 + frames) await p.waitForTimeout(100);
  await p.evaluate(() => { const S = (window as any).__SHOT; S.frame = null; S.want = true; });
  for (let i = 0; i < 600; i++) { if (await p.evaluate(() => !!(window as any).__SHOT.frame)) break; await p.waitForTimeout(100); }
  const r = await p.evaluate(() => { const f = (window as any).__SHOT.frame; let s = ''; const CH = 0x8000; for (let i = 0; i < f.px.length; i += CH) s += String.fromCharCode.apply(null, f.px.subarray(i, i + CH)); return { w: f.w, h: f.h, b64: btoa(s) }; });
  return { w: r.w, h: r.h, px: Buffer.from(r.b64, 'base64') };
}
async function jpg(f: { w: number; h: number; px: Buffer }, file: string, crop?: { left: number; top: number; width: number; height: number }, scale = 1): Promise<Buffer> {
  let s = sharp(f.px, { raw: { width: f.w, height: f.h, channels: 4 } }).flip();
  if (crop) s = sharp(await s.png().toBuffer()).extract(crop);
  if (scale !== 1 && crop) s = s.resize(crop.width * scale, crop.height * scale, { kernel: 'nearest' });
  const out = await s.removeAlpha().jpeg({ quality: 90 }).toBuffer();
  if (file) fs.writeFileSync(file, out);
  return out;
}
function diff(a: Buffer, b: Buffer, w: number, h: number, box: { left: number; top: number; width: number; height: number }): { px: number; max: number } {
  let n = 0, mx = 0;
  for (let y = box.top; y < box.top + box.height; y++) for (let x = box.left; x < box.left + box.width; x++) {
    const i = ((h - 1 - y) * w + x) * 4; const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    if (d > 8) { n++; if (d > mx) mx = d; }
  }
  return { px: n, max: mx };
}

const results: unknown[] = [];
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const mode of MODES) for (const profile of PROFILES) {
  const ctx = await b.newContext(profile === 'desktop' ? { viewport: VIEW[profile], deviceScaleFactor: 1 } : { viewport: VIEW[profile], deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ content: INIT });
  const p = await ctx.newPage(); const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  p.on('console', (m) => { if (/FEL-LOD|KTX|ktx2|basis|FEL-CROWD|compile|shader/i.test(m.text())) errs.push(m.text().slice(0, 200)); });
  try {
    await p.goto(`${PAGE}?mode=${mode}${QUERY ? '&' + QUERY : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
    let state = '';
    for (let i = 0; i < 400; i++) {
      state = await p.evaluate(() => String((window as any).__phase ?? ''));
      if (state === 'playing' || state === 'error') break;
      if (state && state !== 'loading' && i % 4 === 3) await p.evaluate(() => { const bus = (window as any).__bus; if (bus) { bus.emit({ t: 'button', btn: 'START', pressed: true }); bus.emit({ t: 'button', btn: 'START', pressed: false }); } });
      await p.waitForTimeout(1000);
    }
    if (state !== 'playing') { console.log(`${mode} ${profile}: never played (${state}) ${errs.join(' | ')}`); continue; }
    const camClass = await p.evaluate(INSTRUMENT);
    // JOB=cloth: the live lag of every body's cloth spring (art.clothSway) sampled each game frame until SHOT_AT: the largest, and how
    // long it took to fall under 2 mm after its last peak
    if (JOB === 'cloth') await p.evaluate(() => { const sc = (window as any).__FEL_DEV__.scene; const C = (window as any).__CLOTH = { max: 0, samples: 0, bodies: 0, series: [] as number[] };
      sc.onAfterRenderObservable.add(() => { const L = (sc.metadata && sc.metadata.felClothSway) || []; C.bodies = L.length; let m = 0; for (const l of L) m = Math.max(m, Math.hypot(l.x, l.z)); C.max = Math.max(C.max, m); C.samples++; if (C.series.length < 4000) C.series.push(+(m * 1000).toFixed(2)); }); });
    while ((await p.evaluate(() => (performance.now() - (window as any).__REC.t0) / 1000)) < SHOT_AT) await p.waitForTimeout(300);
    await p.evaluate(() => { (window as any).__freeze = true; });
    await p.evaluate(`(() => { window.__FEL_DEV__.scene.getEngine().setHardwareScalingLevel(window.__FEL_DEV__.scene.getEngine().getHardwareScalingLevel() * ${SHOT_SCALE}); })()`);
    const base = `${OUT}/${TAG}-${mode}-${profile}`;
    const mid = await grab(p, 6); await jpg(mid, `${base}-mid.jpg`);
    const info = await p.evaluate(HEADS) as { heads: Array<{ name: string; x: number; y: number; z: number; d: number }>; cam: { x: number; y: number; z: number; fov: number }; lod: number };
    const row: Record<string, unknown> = { mode, profile, tag: TAG, camClass, heads: info.heads.length, lodHandles: info.lod, errors: errs };
    // close: the nearest head, from the game camera's side, 1.6 m, level with the chin
    const h0 = info.heads[0];
    if (h0) {
      const dx = info.cam.x - h0.x, dz = info.cam.z - h0.z, L = Math.hypot(dx, dz) || 1;
      await p.evaluate((pose) => { (window as any).__SHOT.pose = pose; }, [h0.x + (dx / L) * 1.6, h0.y - 0.05, h0.z + (dz / L) * 1.6, h0.x, h0.y - 0.3, h0.z]);
      await jpg(await grab(p, 6), `${base}-close.jpg`);
    }
    // crowd.forgeFront (phase 7): the stands' fan blocks (crowdStands `__crowd_<stand>_<body>`, a forge front-row body is `_f<n>`), and
    // JOB=stands: the fan nearest the game camera framed from the court's side, 4 m, chest high (the front row is nearest the court)
    const fans = await p.evaluate((cam) => {
      const sc = (window as any).__FEL_DEV__.scene;   // cam: the game camera as it was before the close-up moved it
      const blocks = sc.meshes.filter((m: any) => /^__crowd_.+_f?\d+(_\d+)?$/.test(m.name) && m.thinInstanceCount > 0);
      let best: number[] | null = null, bd = Infinity;
      for (const m of blocks) for (const w of m.thinInstanceGetWorldMatrices()) { const t = w.getTranslation(); const d = Math.hypot(t.x - cam.x, t.z - cam.z); if (d < bd) { bd = d; best = [t.x, t.y, t.z]; } }
      return { blocks: blocks.length, front: blocks.filter((m: any) => /_f\d+(_\d+)?$/.test(m.name)).map((m: any) => `${m.name}x${m.thinInstanceCount}`), nearest: best, cam: [cam.x, cam.y, cam.z] };
    }, info.cam) as { blocks: number; front: string[]; nearest: number[] | null; cam: number[] };
    row.crowd = { blocks: fans.blocks, front: fans.front };
    // the kit garments' materials (art.clothSway's plugin rides them): each one's plugins, enabled or not, and whether it is ready
    row.garments = await p.evaluate(() => {
      const sc = (window as any).__FEL_DEV__.scene; const out: string[] = []; const seen = new Set();
      for (const m of sc.meshes) { const mats = m.material?.subMaterials ?? (m.material ? [m.material] : []);
        for (const mat of mats) { if (!mat || seen.has(mat) || !/^(jersey|shorts)\./i.test(mat.name)) continue; seen.add(mat);
          const pl = (mat.pluginManager?._plugins ?? []).map((x: any) => `${x.name}:${x.isEnabled ? 1 : 0}`).join(',');
          out.push(`${m.name}|${mat.name}|${pl}|ready ${m.subMeshes?.[0] ? mat.isReadyForSubMesh?.(m, m.subMeshes[0]) : '?'}`); } }
      return out.slice(0, 12);
    });
    if (JOB === 'stands' && fans.nearest) {
      const [x, y, z] = fans.nearest; const dx = fans.cam[0] - x, dz = fans.cam[2] - z, L = Math.hypot(dx, dz) || 1;
      await p.evaluate((pose) => { (window as any).__SHOT.pose = pose; }, [x + (dx / L) * 4, y + 1.3, z + (dz / L) * 4, x, y + 1.0, z]);
      await jpg(await grab(p, 6), `${base}-stands.jpg`);
    }
    if (JOB === 'cloth') {
      const C = await p.evaluate(() => (window as any).__CLOTH) as { max: number; samples: number; bodies: number; series: number[] };
      row.cloth = { bodies: C.bodies, maxLagMm: +(C.max * 1000).toFixed(1), samples: C.samples, lagMmSeries: C.series.filter((_, i) => i % 6 === 0) };
      // the nearest body whole, from the game camera's side, 3.2 m, at the hips
      if (h0) { const dx = info.cam.x - h0.x, dz = info.cam.z - h0.z, L = Math.hypot(dx, dz) || 1;
        await p.evaluate((pose) => { (window as any).__SHOT.pose = pose; }, [h0.x + (dx / L) * 3.2, h0.y - 0.6, h0.z + (dz / L) * 3.2, h0.x, h0.y - 0.75, h0.z]);
        await jpg(await grab(p, 6), `${base}-body.jpg`); }
    }
    if (JOB === 'pop' && info.lod > 0) {
      // the opponent nearest the camera that has a LOD handle: the handles are in spawn order; force each on its own geometry, then
      // pick the second-nearest head (the nearest is the player, who has none) and frame it at each share
      const target = info.heads[1] ?? info.heads[0];
      const mid3 = { x: target.x, y: target.y - 0.8, z: target.z };
      const dx = info.cam.x - mid3.x, dz = info.cam.z - mid3.z, L = Math.hypot(dx, dz) || 1;
      const tiles: Buffer[] = []; const pops: unknown[] = [];
      for (const share of SHARES) {
        const dist = 1.8 / (2 * share * Math.tan(info.cam.fov / 2));
        await p.evaluate((pose) => { (window as any).__SHOT.pose = pose; }, [mid3.x + (dx / L) * dist, mid3.y + 0.2, mid3.z + (dz / L) * dist, mid3.x, mid3.y, mid3.z]);
        await p.evaluate(() => Promise.all(((window as any).__FEL_DEV__.scene.metadata.felAutoLod as Array<{ force(v: boolean | null): Promise<void> }>).map((hd) => hd.force(false))));
        const near = await grab(p, 20);
        await p.evaluate(() => Promise.all(((window as any).__FEL_DEV__.scene.metadata.felAutoLod as Array<{ force(v: boolean | null): Promise<void> }>).map((hd) => hd.force(true))));
        const far = await grab(p, 20);
        const bh = Math.max(24, Math.round(share * near.h * 1.5)), bw = Math.round(bh * 0.8);
        const box = { left: Math.max(0, Math.round(near.w / 2 - bw / 2)), top: Math.max(0, Math.round(near.h / 2 - bh / 2)), width: Math.min(bw, near.w), height: Math.min(bh, near.h) };
        const d = diff(near.px, far.px, near.w, near.h, box);
        pops.push({ share, distM: +dist.toFixed(1), boxPx: box.width * box.height, changedPx: d.px, maxStep: d.max });
        const scale = Math.max(1, Math.round(300 / bh));
        const a = await sharp(await jpg(near, '', box, scale)).resize(300, 300, { fit: 'contain', background: '#000' }).toBuffer();
        const z = await sharp(await jpg(far, '', box, scale)).resize(300, 300, { fit: 'contain', background: '#000' }).toBuffer();
        tiles.push(await sharp({ create: { width: 300, height: 604, channels: 3, background: '#222' } }).composite([{ input: a, top: 0, left: 0 }, { input: z, top: 304, left: 0 }]).jpeg().toBuffer());
      }
      await p.evaluate(() => Promise.all(((window as any).__FEL_DEV__.scene.metadata.felAutoLod as Array<{ force(v: boolean | null): Promise<void> }>).map((hd) => hd.force(null))));
      await sharp({ create: { width: 304 * tiles.length, height: 604, channels: 3, background: '#000' } }).composite(tiles.map((t, k) => ({ input: t, top: 0, left: k * 304 }))).jpeg({ quality: 90 }).toFile(`${base}-pop.jpg`);
      row.pop = pops;
    }
    results.push(row);
    console.log(JSON.stringify(row));
  } catch (e) { console.log(`${mode} ${profile}: ${(e as Error).message.slice(0, 200)} ${errs.join(' | ')}`); }
  finally { await ctx.close().catch(() => undefined); }
}
await b.close();
fs.writeFileSync(`${OUT}/shots-${TAG}.json`, JSON.stringify(results, null, 1));
