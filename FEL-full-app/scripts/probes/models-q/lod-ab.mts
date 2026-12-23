// models-q (perf.autoLodRows' picture proof, docs/FEEL-PANEL.md "models-p, phase 6"): the LOD files' GEOMETRY AND MAPS on the same frozen
// frame as today's. One load of the real mode as a phone, knob at 0; at game second SHOT_AT the clock stops; every body on screen is
// spawned AGAIN by the app's own path (CharacterLibrary.spawn with the call's own options: ./entry.ts), once from today's file and
// once from the LOD file (you LOD1, everyone else LOD2; the player a third time from the desktop file), put on the frozen body's pose bone
// by bone, and one set is drawn at a time. So the fits, the masks, the skin shading, the merge and the shadows are the app's own on each.
//   mid    the mode's own camera, as played        face   0.9 m from the player's face        rival  1.6 m from the nearest other body
// today2 (today's set drawn again) and orig (the bodies the mode itself drew) are the CONTROLS: what a redraw and what a second spawn change.
//   PAGE=http://127.0.0.1:3985/zone.html MODES=onevone PROFILES=portrait,landscape OUT=<dir> npx tsx scripts/probes/models-q/lod-ab.mts
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import sharp from 'sharp';
import { chromiumExe } from '../_chromium.mts';
const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3985/zone.html', OUT = process.env.OUT ?? '/tmp/models-q-ab';
const MODES = (process.env.MODES ?? 'onevone').split(','), PROFILES = (process.env.PROFILES ?? 'portrait').split(',');
const SHOT_AT = Number(process.env.SHOT_AT ?? 3), PLAY_RASTER = Number(process.env.PLAY_RASTER ?? 4), IDLE = Number(process.env.IDLE_REAL_MS ?? 3000);
const VIEWS = (process.env.VIEWS ?? 'mid,face,rival').split(',');
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, { width: number; height: number }> = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };
const INIT = `(() => {
  const rn = performance.now.bind(performance); let vt = rn(), lastTs = -1, lr = rn(); const raf = window.requestAnimationFrame.bind(window);
  window.__freeze = false; window.__name = (f) => f;
  performance.now = () => { const r = rn(); if (!window.__freeze && window.__phase !== 'playing' && r - lr > ${IDLE}) { vt += r - lr; lr = r; } return vt; };
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; if (!window.__freeze) vt += 1000 / 60; lr = rn(); } cb(vt); });
  let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D;
  const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
})()`;
const PLAY = `(() => {
  const dev = window.__FEL_DEV__, e = dev.scene.getEngine(); window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * ${PLAY_RASTER});
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad]; const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  window.__t0 = performance.now();
  e.onEndFrameObservable.add(() => { const g = (performance.now() - window.__t0) / 1000; pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3; const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = performance.now(); if (g >= ${SHOT_AT}) window.__freeze = true; });
})()`;
/** On the frozen frame: the bodies, their pose held, and the twins' sets. */
const RIG = `(async () => {
  const A = window.__LODAB, scene = window.__FEL_DEV__.scene, e = scene.getEngine(), cam = scene.activeCamera;
  const key = (n) => n.name.replace(/_c\\d+$/, '');
  const bodies = A.recs.filter((r) => !r.body.root.isDisposed() && r.body.root.isEnabled());
  const nodesOf = (root) => [root, ...root.getDescendants(false)].filter((n) => n.position && n.scaling && !n.name.startsWith('__felBody'));
  const local = (n) => ({ p: n.position.clone(), q: n.rotationQuaternion ? n.rotationQuaternion.clone() : null, r: n.rotation.clone(), s: n.scaling.clone() });
  const put = (n, l) => { n.position.copyFrom(l.p); if (l.q) { if (n.rotationQuaternion) n.rotationQuaternion.copyFrom(l.q); else n.rotationQuaternion = l.q.clone(); } else { n.rotationQuaternion = null; n.rotation.copyFrom(l.r); } n.scaling.copyFrom(l.s); };
  const R = window.__RIG = { sets: { orig: bodies.map((r) => r.body) }, show: 'orig', pose: null, holds: [], cam: { p: cam.position.clone(), t: cam.getTarget().clone(), up: cam.upVector.clone(), fov: cam.fov, minZ: cam.minZ }, errs: [] };
  const snaps = bodies.map((r) => { const m = new Map(), seen = new Map();
    for (const n of nodesOf(r.body.root)) { const k = n === r.body.root ? '#root' : key(n), i = seen.get(k) || 0; seen.set(k, i + 1); m.set(k + '#' + i, local(n)); }
    const w = new Map(); for (const mesh of r.body.root.getChildMeshes(false)) { const t = mesh.morphTargetManager; if (t && !mesh.name.startsWith('__felBody')) w.set(key(mesh), Array.from({ length: t.numTargets }, (_, i) => t.getTarget(i).influence)); }
    const vis = new Map(r.body.root.getChildMeshes(false).filter((x) => !x.name.startsWith('__felBody')).map((x) => [key(x), x]));
    return { m, w, vis }; });
  const bind = (body, k) => { const s = snaps[k], seen = new Map(), list = [];
    for (const n of nodesOf(body.root)) { const kk = n === body.root ? '#root' : key(n), i = seen.get(kk) || 0; seen.set(kk, i + 1); const l = s.m.get(kk + '#' + i); if (l) list.push([n, l]); }
    const morph = body.root.getChildMeshes(false).filter((x) => x.morphTargetManager && s.w.has(key(x)) && s.w.get(key(x)).length === x.morphTargetManager.numTargets).map((x) => [x.morphTargetManager, s.w.get(key(x))]);
    return { body, list, morph }; };
  R.holds = R.sets.orig.map((b, k) => ({ set: 'orig', ...bind(b, k) }));
  const apply = () => {
    for (const h of R.holds) { const on = h.set === R.show; if (h.body.root.isEnabled(false) !== on) h.body.root.setEnabled(on);
      for (const [n, l] of h.list) put(n, l); for (const [m, w] of h.morph) for (let i = 0; i < w.length; i++) m.getTarget(i).influence = w[i]; }
    const c = scene.activeCamera, P = R.pose; c.position.copyFrom(P ? P.p : R.cam.p); c.upVector.copyFrom(R.cam.up); c.setTarget(P ? P.t : R.cam.t); c.fov = R.cam.fov; c.minZ = P ? Math.min(R.cam.minZ, 0.05) : R.cam.minZ;
  };
  scene.onBeforeRenderObservable.add(apply);
  // after the bone snapshot, the body's own layers may still write in an observer that runs later: hold again just before the meshes are read
  scene.onBeforeActiveMeshesEvaluationObservable.add(apply, undefined, true);
  const addSet = async (name, file, which) => { const out = [];
    for (let k = 0; k < bodies.length; k++) { if (which && !which(bodies[k])) continue;
      const t = await A.twin(scene, bodies[k], file); const o = bodies[k].body.root; t.root.parent = o.parent;
      R.holds.push({ set: name, k, ...bind(t, k) });
      out.push(t); }
    R.sets[name] = out; return out.map((t) => t.__fel.url); };
  R.addSet = addSet; R.bodies = bodies; R.scene = scene; R.V = cam.position.constructor;
  const isPlayer = (r) => r.body.__fel.role === 'player'; R.isPlayer = isPlayer;
  R.desk = (url) => url;
  R.lod = (url, role) => A.hasLodSet(url) ? A.lodUrl(url, role === 'player' ? 1 : 2) : null;
  return { bodies: bodies.map((r) => r.body.__fel), cam: cam.getClassName() };
})()`;
const T = (s: string): string => `${s}`;
async function settle(p: Page, frames: number): Promise<void> {
  const f0 = await p.evaluate(() => (window as any).__RIG.scene.getFrameId()) as number;
  while ((await p.evaluate(() => (window as any).__RIG.scene.getFrameId()) as number) < f0 + frames) await p.waitForTimeout(150);
}
interface Pic { w: number; h: number; px: Buffer }
async function grab(p: Page, set: string): Promise<Pic> {
  await p.evaluate((s) => { (window as any).__RIG.show = s; }, set);
  await settle(p, 8);
  const url = await p.evaluate(`(() => { const R = window.__RIG, e = R.scene.getEngine(), c = e.getRenderingCanvas(), hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw);
    for (let i = 0; i < 3; i++) { e.beginFrame(); R.scene.render(); e.endFrame(); }
    const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); const u = k.toDataURL('image/png'); e.setHardwareScalingLevel(hw); return u; })()`) as string;
  const r = await sharp(Buffer.from(url.split(',')[1], 'base64')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: r.info.width, h: r.info.height, px: r.data };
}
type Box = [number, number, number, number];
function cmp(a: Pic, b: Pic, box?: Box): { psnr: number | 'same'; changed: number; over8: number; over24: number; max: number; share8: number } {
  const [x0, y0, w, h] = box ?? [0, 0, a.w, a.h]; let se = 0, n = 0, n8 = 0, n24 = 0, mx = 0;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const i = (y * a.w + x) * 3; let d = 0; for (let c = 0; c < 3; c++) { const v = Math.abs(a.px[i + c] - b.px[i + c]); se += v * v; if (v > d) d = v; } if (d) n++; if (d > 8) n8++; if (d > 24) n24++; if (d > mx) mx = d; }
  return { psnr: se ? +(10 * Math.log10(65025 / (se / (w * h * 3)))).toFixed(2) : 'same', changed: n, over8: n8, over24: n24, max: mx, share8: +(n8 / (w * h) * 100).toFixed(2) };
}
/** The two over each other, enlarged so a person can look: rows of [label, pic] cropped to a box. */
async function sheet(file: string, pics: [string, Pic][], box: Box, tileH: number, diffOf?: [Pic, Pic]): Promise<void> {
  const [left, top, width, height] = box; const s = tileH / height, tw = Math.round(width * s); const tiles: Buffer[] = [];
  for (const [label, q] of pics) tiles.push(await sharp(q.px, { raw: { width: q.w, height: q.h, channels: 3 } }).extract({ left, top, width, height }).resize(tw, tileH, { kernel: s > 1.5 ? 'nearest' : 'lanczos3' })
    .composite([{ input: Buffer.from(`<svg width="${tw}" height="28"><rect width="${tw}" height="28" fill="black" fill-opacity=".6"/><text x="6" y="20" font-family="sans-serif" font-size="17" fill="white">${label}</text></svg>`), left: 0, top: 0 }]).png().toBuffer());
  if (diffOf) { const [a, b] = diffOf, d = Buffer.alloc(a.px.length); for (let i = 0; i < d.length; i++) d[i] = Math.min(255, Math.abs(a.px[i] - b.px[i]) * 8);
    tiles.push(await sharp(d, { raw: { width: a.w, height: a.h, channels: 3 } }).extract({ left, top, width, height }).resize(tw, tileH, { kernel: 'nearest' }).png().toBuffer()); }
  await sharp({ create: { width: (tw + 6) * tiles.length, height: tileH, channels: 3, background: '#fff' } }).composite(tiles.map((t, i) => ({ input: t, left: i * (tw + 6), top: 0 }))).jpeg({ quality: 92 }).toFile(file);
}
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const mode of MODES) for (const prof of PROFILES) {
  const t0 = Date.now(); const say = (m: string) => console.log(`[${mode} ${prof} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
  const ctx = await b.newContext({ viewport: VIEW[prof], deviceScaleFactor: 3, isMobile: true, hasTouch: true }); await ctx.addInitScript({ content: INIT });
  const p = await ctx.newPage(); p.setDefaultTimeout(400000);
  p.on('pageerror', (e) => say(`pageerror ${e.message.slice(0, 200)}`));
  p.on('console', (m) => { if (/FEL-CHAR|FEL-LOD|load failed|compile/i.test(m.text())) say(m.text().slice(0, 220)); });
  try {
    await p.goto(`${PAGE}?mode=${mode}&perf=off`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => { const W = window as any; if (W.__phase === 'ready') W.__bus?.emit({ t: 'button', btn: 'START', pressed: true }), W.__bus?.emit({ t: 'button', btn: 'START', pressed: false }); return W.__phase === 'playing' || W.__phase === 'error'; }, null, { polling: 1500 });
    const phase = await p.evaluate(() => (window as any).__phase); if (phase !== 'playing') { say(`phase ${phase} ${await p.evaluate(() => (window as any).__err)}`); continue; }
    await p.evaluate(PLAY); say('playing');
    await p.waitForFunction(() => (window as any).__freeze === true, null, { polling: 300 });
    const info = await p.evaluate(RIG) as { bodies: Array<{ role: string; url: string }>; cam: string }; say(`frozen: ${info.bodies.length} bodies, ${info.cam}`);
    const files: Record<string, string[]> = { orig: info.bodies.map((x) => `${x.role} ${x.url}`) };
    files.today = await p.evaluate(T('window.__RIG.addSet("today", null)')) as string[];
    files.lod = await p.evaluate(T('window.__RIG.addSet("lod", window.__RIG.lod)')) as string[];
    files.desktop = await p.evaluate(T('window.__RIG.addSet("desktop", window.__RIG.desk, window.__RIG.isPlayer)')) as string[];
    say(`files ${JSON.stringify(files)}`);
    // each set stands long enough for its fit, its maps and its merge
    for (const s of ['today', 'lod', 'desktop']) { await p.evaluate((x) => { (window as any).__RIG.show = x; }, s);
      for (let i = 0; i < 40; i++) { await settle(p, 12); const wait = await p.evaluate((x) => { const R = (window as any).__RIG; let w = 0;
        for (const t of R.sets[x]) for (const m of t.root.getChildMeshes(false)) { if ((window as any).__LODAB.bodyFitPending(m)) w++; for (const q of m.material?.getActiveTextures?.() ?? []) if (!q.isReady()) w++; } return w; }, s); if (!wait && i >= 3) break; if (i === 39) say(`${s} still waiting on ${wait}`); } }
    const mg = await p.evaluate(() => { const m = (window as any).__RIG.scene.__felBodyMerge; return m ? m.stats() : null; }); say(`merge ${JSON.stringify(mg)}`);
    const tris = await p.evaluate(() => { const R = (window as any).__RIG; const o: any = {}; for (const [k, l] of Object.entries(R.sets) as any) o[k] = l.map((t: any) => t.root.getChildMeshes(false).filter((m: any) => m.isVisible && m.isEnabled(false) && !m.name.startsWith('__')).reduce((a: number, m: any) => a + (m.getTotalIndices?.() ?? 0) / 3, 0)); return o; });
    const row: Record<string, unknown> = { mode, prof, files, tris };
    for (const view of VIEWS) {
      // the camera: the mode's own; 0.9 m from the player's face, 34 degrees round from where the chest points; 1.6 m from the nearest other body
      const boxes = await p.evaluate(`(() => { const R = window.__RIG, V = R.V, s = R.scene, view = ${JSON.stringify(view)}; const e = s.getEngine();
        const bone = (b, n) => { const x = b.skeleton.bones.find((q) => q.name === n); const t = x && x.getTransformNode(); if (!t) return null; t.computeWorldMatrix(true); return t.getAbsolutePosition().clone(); };
        const O = R.bodies.map((r) => r.body), P = O[R.bodies.findIndex(R.isPlayer)], cp = R.cam.p;
        if (view === 'mid') R.pose = null; else { const rest = O.filter((x) => x !== P).map((x) => ({ x, h: bone(x, 'Head') })).filter((x) => x.h).sort((a, b) => V.Distance(a.h, cp) - V.Distance(b.h, cp));
          const who = view === 'face' ? P : rest.length ? rest[0].x : null; if (!who) return null; const h = bone(who, 'Head'), L = bone(who, 'LeftArm') , Q = bone(who, 'RightArm'); if (!h || !L || !Q) return null;
          let fx = Q.z - L.z, fz = L.x - Q.x; const toe = bone(who, 'LeftToeBase'), ank = bone(who, 'LeftFoot'); if (toe && ank && fx * (toe.x - ank.x) + fz * (toe.z - ank.z) < 0) { fx = -fx; fz = -fz; } const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
          const a = 0.6, rx = fx * Math.cos(a) - fz * Math.sin(a), rz = fx * Math.sin(a) + fz * Math.cos(a), dist = view === 'face' ? 0.9 : 1.6; const t = new V(h.x, h.y + (view === 'face' ? 0.06 : -0.15), h.z);
          R.pose = { p: new V(t.x + rx * dist, t.y + 0.05, t.z + rz * dist), t }; }
        s.render(); const w = e.getRenderWidth(), hh = e.getRenderHeight(), vp = s.activeCamera.viewport.toGlobal(w, hh), I = s.getTransformMatrix().constructor.Identity();
        return O.map((x) => { let x0 = 1, x1 = 0, y0 = 1, y1 = 0; for (const n of ['Head', 'LeftHand', 'RightHand', 'LeftToeBase', 'RightToeBase', 'Hips']) { const q = bone(x, n); if (!q) continue; for (const dy of n === 'Head' ? [0, 0.24] : [0]) { const v = V.Project(new V(q.x, q.y + dy, q.z), I, s.getTransformMatrix(), vp); if (v.z < 0 || v.z > 1) return null; x0 = Math.min(x0, v.x / w); x1 = Math.max(x1, v.x / w); y0 = Math.min(y0, v.y / hh); y1 = Math.max(y1, v.y / hh); } } const m = 0.03; return [x0 - m, y0 - m, x1 + m, y1 + m]; }); })()`) as Array<[number, number, number, number] | null> | null;
      if (!boxes) { say(`${view}: no body to frame`); continue; }
      const sets = view === 'face' ? ['orig', 'today', 'lod', 'desktop', 'today'] : ['orig', 'today', 'lod', 'today'];
      const pic: Record<string, Pic> = {}; for (let i = 0; i < sets.length; i++) { const n = i === sets.length - 1 ? 'today2' : sets[i]; pic[n] = await grab(p, sets[i]); }
      const W = pic.today.w, H = pic.today.h; const base = `${OUT}/${mode}-${prof}-${view}`;
      const px = (q: [number, number, number, number]): Box | null => { const x0 = Math.max(0, Math.round(q[0] * W)), y0 = Math.max(0, Math.round(q[1] * H)), x1 = Math.min(W, Math.round(q[2] * W)), y1 = Math.min(H, Math.round(q[3] * H)); return x1 - x0 > 8 && y1 - y0 > 8 ? [x0, y0, x1 - x0, y1 - y0] : null; };
      const r: Record<string, unknown> = { size: `${W}x${H}`, frame: { todayAgain: cmp(pic.today, pic.today2), origVsToday: cmp(pic.orig, pic.today), todayVsLod: cmp(pic.today, pic.lod) } };
      if (view === 'mid') { const list: unknown[] = []; for (let k = 0; k < boxes.length; k++) { const bx = boxes[k] && px(boxes[k]!); if (!bx) continue;
          list.push({ k, role: info.bodies[k].role, file: info.bodies[k].url.split('/').pop(), box: bx.join(','), todayAgain: cmp(pic.today, pic.today2, bx).psnr, origVsToday: cmp(pic.orig, pic.today, bx).psnr, todayVsLod: cmp(pic.today, pic.lod, bx) });
          await sheet(`${base}-body${k}.jpg`, [['today', pic.today], ['LOD', pic.lod]], bx, 700, [pic.today, pic.lod]); }
        r.bodies = list; }
      if (view === 'face') { const c = Math.min(W, H), box: Box = [Math.round(W / 2 - c * 0.36), Math.round(H / 2 - c * 0.42), Math.round(c * 0.72), Math.round(c * 0.84)];
        r.face = { todayVsDesktop: cmp(pic.today, pic.desktop, box), lodVsDesktop: cmp(pic.lod, pic.desktop, box), todayVsLod: cmp(pic.today, pic.lod, box), todayAgain: cmp(pic.today, pic.today2, box) };
        await sheet(`${base}-crop.jpg`, [['today', pic.today], ['LOD1', pic.lod], ['desktop file', pic.desktop]], box, 900); }
      await sheet(`${base}.jpg`, [['today', pic.today], ['LOD', pic.lod]], [0, 0, W, H], prof === 'portrait' ? 1500 : 760, undefined);
      row[view] = r; say(`${view} ${JSON.stringify(r)}`);
    }
    fs.writeFileSync(`${OUT}/${mode}-${prof}.json`, JSON.stringify(row, null, 1));
  } catch (e) { say(`FAILED ${(e as Error).message.slice(0, 400)}`); } finally { await ctx.close().catch(() => undefined); }
}
await b.close(); process.exit(0);
