// models-q (perf.autoLodRows' picture proof, docs/FEEL-PANEL.md "models-p, phase 6"): the LOD files' GEOMETRY AND MAPS on the same frame
// as today's. The real mode is loaded as a phone once per side, the same seed and virtual clock:
//   today   the knobs as they ship          lod      perf.autoLodRows 1 (perf.autoLod 1 in a mode AUTO_LOD_ROWS does not list)
//   again   today, loaded a second time     desktop  today with the player's body from the desktop file
// At game second SHOT_AT the clock stops. The FIRST load's bones (every body's skeleton, its root and the morphs), ball and camera are put
// on each later load, so every side draws the same pose from the same camera, and every body is the one the mode itself built: its fits,
// masks, hair, jersey stamp, merge and shadows are its own file's (only bones are copied, never a fitted part's transform). `again` is
// the CONTROL: what a second load alone changes. (A first version spawned twins beside the bodies; its own control showed the twins were not
// the mode's bodies, up to 4,349 triangles short, so it was dropped.)
//   mid    the mode's own camera, as played        face   0.9 m from the player's face        rival  1.6 m from the nearest other body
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
/** On the frozen frame: this load's bodies; POSE = null: read their pose (the first load), else hold that pose. */
const RIG = (pose: string | null): string => `(() => {
  const A = window.__LODAB, scene = window.__FEL_DEV__.scene, cam = scene.activeCamera, V = cam.position.constructor;
  const bodies = A.recs.filter((r) => !r.body.root.isDisposed());
  const arr = (n) => { const q = n.rotationQuaternion; return [n.position.asArray(), q ? [q.x, q.y, q.z, q.w] : null, n.rotation.asArray(), n.scaling.asArray()]; };
  const put = (n, l) => { n.position.fromArray(l[0]); if (l[1]) { if (!n.rotationQuaternion) n.rotationQuaternion = window.__quat.clone(); n.rotationQuaternion.set(l[1][0], l[1][1], l[1][2], l[1][3]); } else { n.rotationQuaternion = null; n.rotation.fromArray(l[2]); } n.scaling.fromArray(l[3]); };
  const chain = (r) => { const o = []; for (let n = r; n; n = n.parent) o.push(n); return o; };
  const bones = (r) => { const m = new Map(); for (const x of r.body.skeleton.bones) { const t = x.getTransformNode(); if (t) m.set(x.name, t); } return m; };
  for (const r of bodies) for (const n of bones(r).values()) if (n.rotationQuaternion && !window.__quat) window.__quat = n.rotationQuaternion;
  const morphs = (r) => r.body.root.getChildMeshes(false).filter((m) => m.morphTargetManager && !m.name.startsWith('__felBody')).map((m) => [m.name.replace(/_c\\d+$/, ''), m.morphTargetManager]);
  const balls = () => scene.meshes.filter((m) => /ball/i.test(m.name) && !m.skeleton && !m.isDisposed());
  const who = (r) => r.body.__fel.role + '|' + (r.body.__fel.roster || r.url);
  let P = ${pose ?? 'null'};
  if (!P) P = { bodies: bodies.map((r) => ({ who: who(r), on: r.body.root.isEnabled(), chain: chain(r.body.root).map(arr), bones: [...bones(r)].map(([k, n]) => [k, arr(n)]), morphs: morphs(r).map(([k, t]) => [k, Array.from({ length: t.numTargets }, (_, i) => t.getTarget(i).influence)]) })),
    balls: balls().map((m) => [m.name, arr(m)]), cam: { p: cam.position.asArray(), t: cam.getTarget().asArray(), up: cam.upVector.asArray(), fov: cam.fov, minZ: cam.minZ } };
  // the same person on both loads: by roster file and role, in spawn order (a load that seated someone else is reported, not hidden)
  const left = bodies.slice(), holds = [], missing = []; const match = P.bodies.map((q) => { const i = left.findIndex((r) => who(r) === q.who); if (i < 0) { missing.push(q.who); return null; } return left.splice(i, 1)[0]; });
  P.bodies.forEach((q, k) => { const r = match[k]; if (!r) return; const c = chain(r.body.root), bs = bones(r), ms = morphs(r), list = [];
    q.chain.forEach((l, i) => { if (c[i]) list.push([c[i], l]); }); for (const [n, l] of q.bones) { if (bs.has(n)) list.push([bs.get(n), l]); else missing.push(q.who + ' bone ' + n); }
    const mo = []; for (const [n, w] of q.morphs) { const t = ms.find((x) => x[0] === n && x[1].numTargets === w.length); if (t) mo.push([t[1], w]); }
    holds.push({ root: r.body.root, on: q.on, list, mo }); });
  const bl = balls().map((m) => { const l = P.balls.find((x) => x[0] === m.name); return l ? [m, l[1]] : null; }).filter(Boolean);
  const R = window.__RIG = { P, scene, V, bodies: match, extra: left.map(who), pose: null };
  const apply = () => {
    for (const h of holds) { if (h.root.isEnabled(false) !== h.on) h.root.setEnabled(h.on); for (const [n, l] of h.list) put(n, l); for (const [m, w] of h.mo) for (let i = 0; i < w.length; i++) m.getTarget(i).influence = w[i]; }
    for (const [m, l] of bl) put(m, l);
    const c = scene.activeCamera, q = R.pose, C = P.cam; c.position.copyFrom(q ? q.p : V.FromArray(C.p)); c.upVector.fromArray(C.up); c.setTarget(q ? q.t : V.FromArray(C.t)); c.fov = C.fov; c.minZ = q ? Math.min(C.minZ, 0.05) : C.minZ;
  };
  scene.onBeforeRenderObservable.add(apply);
  // the body's own layers may still write in an observer that runs later: hold again just before the meshes are read
  scene.onBeforeActiveMeshesEvaluationObservable.add(apply, undefined, true);
  return { pose: ${pose ? 'null' : 'JSON.stringify(P)'}, bodies: match.map((r, k) => r ? r.body.__fel : null), missing, extra: R.extra, cam: cam.getClassName(),
    tris: match.map((r) => r ? r.body.root.getChildMeshes(false).filter((m) => m.isVisible && m.isEnabled(false) && !m.name.startsWith('__')).reduce((a, m) => a + (m.getTotalIndices() / 3 | 0), 0) : 0) };
})()`;
async function settle(p: Page, frames: number): Promise<void> {
  const f0 = await p.evaluate(() => (window as any).__RIG.scene.getFrameId()) as number;
  while ((await p.evaluate(() => (window as any).__RIG.scene.getFrameId()) as number) < f0 + frames) await p.waitForTimeout(150);
}
interface Pic { w: number; h: number; px: Buffer }
async function grab(p: Page): Promise<Pic> {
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
const SIDES = (process.env.SIDES ?? 'today,lod,again,desktop').split(',');
const LISTED = ['onevone', 'threevthree', 'dunkduel', 'threepoint', 'volleyball'];
interface Side { pics: Record<string, Pic>; boxes: Record<string, (null | [number, number, number, number])[]>; files: string[]; tris: number[]; missing: string[]; extra: string[]; merge: unknown }
for (const mode of MODES) for (const prof of PROFILES) {
  const t0 = Date.now(); const say = (m: string) => console.log(`[${mode} ${prof} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
  let pose: string | null = null; const cams: Record<string, string> = {}; const got: Record<string, Side> = {};
  for (const side of SIDES) {
    const ctx = await b.newContext({ viewport: VIEW[prof], deviceScaleFactor: 3, isMobile: true, hasTouch: true }); await ctx.addInitScript({ content: INIT });
    // the desktop file for the player's body only (the bundle's own hook: ./build-site.mjs)
    if (side === 'desktop') await ctx.addInitScript({ content: `window.__FEL_FILE = (url, role) => role === 'player' ? url : null;` });
    const p = await ctx.newPage(); p.setDefaultTimeout(400000);
    p.on('pageerror', (e) => say(`${side} pageerror ${e.message.slice(0, 200)}`));
    p.on('console', (m) => { if (/FEL-CHAR\]|FEL-LOD|load failed|compile/i.test(m.text())) say(`${side} ${m.text().slice(0, 220)}`); });
    try {
      const feel = side === 'lod' ? { [LISTED.includes(mode) ? 'perf.autoLodRows' : 'perf.autoLod']: 1 } : null;
      await p.goto(`${PAGE}?mode=${mode}&perf=off${feel ? `&feel=${encodeURIComponent(JSON.stringify(feel))}` : ''}`, { waitUntil: 'domcontentloaded' });
      // START once, then wait: a second press in the queue pauses the mode the moment it is playing. Playing must hold for 1.5 s.
      for (let n = 0, held = 0; n < 400 && held < 3; n++) {
        const ph = await p.evaluate(() => (window as any).__phase) as string; if (ph === 'error') break;
        if (ph === 'playing') { held++; await p.waitForTimeout(500); continue; } held = 0;
        if (ph === 'ready' || ph === 'paused') { await p.evaluate(() => { const W = window as any; W.__bus?.emit({ t: 'button', btn: 'START', pressed: true }); W.__bus?.emit({ t: 'button', btn: 'START', pressed: false }); }); await p.waitForTimeout(4000); } else await p.waitForTimeout(1000);
      }
      const phase = await p.evaluate(() => (window as any).__phase); if (phase !== 'playing') { say(`${side} phase ${phase} ${await p.evaluate(() => (window as any).__err)}`); continue; }
      await p.evaluate(PLAY);
      await p.waitForFunction(() => (window as any).__freeze === true, null, { polling: 300 });
      const info = await p.evaluate(RIG(pose)) as { pose: string | null; bodies: ({ role: string; url: string } | null)[]; missing: string[]; extra: string[]; tris: number[] };
      if (!pose) { if (side !== 'today') { say('no pose from today: stop'); break; } pose = info.pose; }
      // its fits, its maps and its merge
      for (let i = 0; i < 40; i++) { await settle(p, 12); const wait = await p.evaluate(() => { const R = (window as any).__RIG; let w = 0;
        for (const t of R.bodies) if (t) for (const m of t.body.root.getChildMeshes(false)) { if ((window as any).__LODAB.bodyFitPending(m)) w++; for (const q of m.material?.getActiveTextures?.() ?? []) if (!q.isReady()) w++; } return w; }); if (!wait && i >= 3) break; if (i === 39) say(`${side} still waiting on ${wait}`); }
      const S: Side = got[side] = { pics: {}, boxes: {}, files: info.bodies.map((x) => x ? `${x.role} ${x.url}` : 'MISSING'), tris: info.tris, missing: info.missing, extra: info.extra,
        merge: await p.evaluate(() => { const m = (window as any).__RIG.scene.__felBodyMerge; return m ? m.stats() : null; }) };
      for (const view of VIEWS) {
        // the camera: the mode's own; 0.9 m from the player's face, 34 degrees round from where the chest points; 1.6 m from the nearest other body
        const boxes: (null | [number, number, number, number])[] | null = await p.evaluate(`(() => { const R = window.__RIG, V = R.V, s = R.scene, view = ${JSON.stringify(view)}; const e = s.getEngine();
        const bone = (b, n) => { const x = b.skeleton.bones.find((q) => q.name === n); const t = x && x.getTransformNode(); if (!t) return null; t.computeWorldMatrix(true); return t.getAbsolutePosition().clone(); };
        const O = R.bodies.map((r) => r && r.body), P = O.find((x) => x && x.__fel.role === 'player'), cp = V.FromArray(R.P.cam.p);
        if (view === 'mid') R.pose = null; else { const rest = O.filter((x, k) => x && x !== P && R.P.bodies[k].on).map((x) => ({ x, h: bone(x, 'Head') })).filter((x) => x.h).sort((a, b) => V.Distance(a.h, cp) - V.Distance(b.h, cp));
          const who = view === 'face' ? P : rest.length ? rest[0].x : null; if (!who) return null; const h = bone(who, 'Head'), L = bone(who, 'LeftArm') , Q = bone(who, 'RightArm'); if (!h || !L || !Q) return null;
          let fx = Q.z - L.z, fz = L.x - Q.x; const toe = bone(who, 'LeftToeBase'), ank = bone(who, 'LeftFoot'); if (toe && ank && fx * (toe.x - ank.x) + fz * (toe.z - ank.z) < 0) { fx = -fx; fz = -fz; } const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
          const a = 0.6, rx = fx * Math.cos(a) - fz * Math.sin(a), rz = fx * Math.sin(a) + fz * Math.cos(a), dist = view === 'face' ? 0.9 : 1.6; const t = new V(h.x, h.y + (view === 'face' ? 0.06 : -0.15), h.z);
          R.pose = { p: new V(t.x + rx * dist, t.y + 0.05, t.z + rz * dist), t }; }
        s.render(); const w = e.getRenderWidth(), hh = e.getRenderHeight(), vp = s.activeCamera.viewport.toGlobal(w, hh), I = s.getTransformMatrix().constructor.Identity();
        return O.map((x, k) => { if (!x || !R.P.bodies[k].on) return null; let x0 = 1, x1 = 0, y0 = 1, y1 = 0; for (const n of ['Head', 'LeftHand', 'RightHand', 'LeftToeBase', 'RightToeBase', 'Hips']) { const q = bone(x, n); if (!q) continue; for (const dy of n === 'Head' ? [0, 0.24] : [0]) { const v = V.Project(new V(q.x, q.y + dy, q.z), I, s.getTransformMatrix(), vp); if (v.z < 0 || v.z > 1) return null; x0 = Math.min(x0, v.x / w); x1 = Math.max(x1, v.x / w); y0 = Math.min(y0, v.y / hh); y1 = Math.max(y1, v.y / hh); } } const m = 0.03; return [x0 - m, y0 - m, x1 + m, y1 + m]; }); })()`) as Array<[number, number, number, number] | null> | null;
        if (!boxes) { say(`${side} ${view}: no body to frame`); continue; }
        // the first load's camera for this view, to the last digit (worked out again it moved a little: a rival control of 16.5 dB)
        if (cams[view]) await p.evaluate(`(() => { const R = window.__RIG, c = ${cams[view]}; R.pose = c ? { p: R.V.FromArray(c.p), t: R.V.FromArray(c.t) } : null; })()`);
        else cams[view] = await p.evaluate(`(() => { const q = window.__RIG.pose; return JSON.stringify(q ? { p: q.p.asArray(), t: q.t.asArray() } : null); })()`) as string;
        S.boxes[view] = boxes; S.pics[view] = await grab(p);
      }
      say(`${side} files ${JSON.stringify(S.files)} tris ${S.tris} missing ${JSON.stringify(S.missing)} extra ${JSON.stringify(S.extra)} merge ${JSON.stringify(S.merge)}`);
    } catch (e) { say(`${side} FAILED ${(e as Error).message.slice(0, 400)}`); } finally { await ctx.close().catch(() => undefined); }
  }
  const { today, lod, again, desktop } = got; if (!today || !lod) { say('no pair'); continue; }
  const row: Record<string, unknown> = { mode, prof, sides: Object.fromEntries(Object.entries(got).map(([k, v]) => [k, { files: v.files, tris: v.tris, missing: v.missing, extra: v.extra, merge: v.merge }])) };
  for (const view of VIEWS) {
    const A = today.pics[view], L = lod.pics[view], C = again?.pics[view], D = desktop?.pics[view]; if (!A || !L) continue;
    const W = A.w, H = A.h, base = `${OUT}/${mode}-${prof}-${view}`;
    const px = (q: [number, number, number, number]): Box | null => { const x0 = Math.max(0, Math.round(q[0] * W)), y0 = Math.max(0, Math.round(q[1] * H)), x1 = Math.min(W, Math.round(q[2] * W)), y1 = Math.min(H, Math.round(q[3] * H)); return x1 - x0 > 8 && y1 - y0 > 8 ? [x0, y0, x1 - x0, y1 - y0] : null; };
    const r: Record<string, unknown> = { size: `${W}x${H}`, todayVsLod: cmp(A, L), control: C && cmp(A, C) };
    if (view === 'mid') { const list: unknown[] = []; today.boxes[view].forEach((q, k) => { const bx = q && px(q); if (!bx) return; list.push({ k, file: today.files[k], box: bx.join(','), todayVsLod: cmp(A, L, bx), control: C && cmp(A, C, bx) }); });
      for (const q of list as { k: number; box: string }[]) await sheet(`${base}-body${q.k}.jpg`, [['today', A], ['LOD', L], ...(C ? [['today, loaded again', C] as [string, Pic]] : [])], q.box.split(',').map(Number) as Box, 700, [A, L]);
      r.bodies = list; }
    if (view === 'face') { const c = Math.min(W, H), box: Box = [Math.round(W / 2 - c * 0.36), Math.round(H / 2 - c * 0.42), Math.round(c * 0.72), Math.round(c * 0.84)];
      r.face = { todayVsLod: cmp(A, L, box), control: C && cmp(A, C, box), todayVsDesktop: D && cmp(A, D, box), lodVsDesktop: D && cmp(L, D, box) };
      await sheet(`${base}-crop.jpg`, [['today', A], ['LOD1', L], ...(C ? [['today, loaded again', C] as [string, Pic]] : []), ...(D ? [['desktop file', D] as [string, Pic]] : [])], box, 900); }
    await sheet(`${base}.jpg`, [['today', A], ['LOD', L], ...(C ? [['today, loaded again', C] as [string, Pic]] : [])], [0, 0, W, H], prof === 'portrait' ? 1400 : 700);
    row[view] = r; say(`${view} ${JSON.stringify(r)}`);
  }
  fs.writeFileSync(`${OUT}/${mode}-${prof}.json`, JSON.stringify(row, null, 1));
}
await b.close(); process.exit(0);
