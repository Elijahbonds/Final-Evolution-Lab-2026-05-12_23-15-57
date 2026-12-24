// hair-fit: before and after ON THE SAME FROZEN FRAME of the real game. The mode is loaded once and played; at game second SHOT_AT the
// clock stops and the player's bones, root and the camera are held. Then, on that body, the hair is put on again with art.hairFollow 0 and
// with 1 (the game's own syncHair), for each style in HAIRS, and each is drawn from behind, from the side and at play distance.
// `spawned` is the frame before anything is touched: it must match the knob's shipped value (the control).
// LOADS=1 loads the page once per value instead (the desktop: hair swapped in mid-mode is not drawn there, and no mode does that).
//   PAGE=http://127.0.0.1:3985/zone.html MODE=threevthree PROFILE=phone|wide|desktop BODY=kit-female HAIRS='Fade,Buzz' OUT=<dir> npx tsx scripts/probes/hair-fit/shots.mts
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import sharp from 'sharp';
import { chromiumExe } from '../_chromium.mts';
const E = process.env, PAGE = E.PAGE ?? 'http://127.0.0.1:3985/zone.html', OUT = E.OUT!, MODE = E.MODE ?? 'threevthree', PROFILE = E.PROFILE ?? 'phone', BODY = E.BODY ?? '';
const HAIRS = (E.HAIRS ?? 'Fade').split(','), SHOT_AT = Number(E.SHOT_AT ?? 3), LOAD_ONLY = E.FEEL ?? '', POSE = E.POSE ?? '', VIEWS = (E.VIEWS ?? (E.LOADS ? 'back,front,side,play' : POSE ? 'front,side,play' : 'back,side,play')).split(',');
/** ./measure.ts's poses, added to the frozen frame's own (yaw, pitch, roll). */
const POSES: Record<string, Record<string, number[]>> = { '': {}, turned: { Neck: [0.3, 0, 0], Head: [0.75, 0, 0] }, up: { Neck: [0, -0.2, 0], Head: [0, -0.45, 0] }, bent: { Spine1: [0, 0.35, 0], Spine2: [0, 0.3, 0], Neck: [0, 0.25, 0], Head: [0, 0.35, 0] } };
if (!POSES[POSE]) throw new Error(`no pose ${POSE}`);
fs.mkdirSync(OUT, { recursive: true });
const P = { phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, wide: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 } }[PROFILE]!;
const INIT = `(() => {
  const rn = performance.now.bind(performance); let vt = rn(), lastTs = -1, lr = rn(); const raf = window.requestAnimationFrame.bind(window);
  window.__freeze = false; window.__name = (f) => f;
  performance.now = () => { const r = rn(); if (!window.__freeze && window.__phase !== 'playing' && r - lr > 3000) { vt += r - lr; lr = r; } return vt; };
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; if (!window.__freeze) vt += 1000 / 60; lr = rn(); } cb(vt); });
  let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D;
  const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
})()`;
const PLAY = `(() => {
  const e = window.__FEL_DEV__.scene.getEngine(); window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * 4);
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad]; const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  window.__t0 = performance.now();
  e.onEndFrameObservable.add(() => { const g = (performance.now() - window.__t0) / 1000; pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3; pad.timestamp++; if (g >= ${SHOT_AT}) window.__freeze = true; });
})()`;
/** Hold the frozen player and camera; report how the head sits against the neck. */
const HOLD = (from: string): string => `(() => {
  const FROM = ${from};
  const scene = window.__FEL_DEV__.scene, me = window.__me, cam = scene.activeCamera, V = cam.position.constructor;
  const nodes = me.skeleton.bones.map((b) => b.getTransformNode()).filter(Boolean); for (let n = me.root; n; n = n.parent) nodes.push(n);
  for (const [n, a] of Object.entries(${JSON.stringify(POSES[POSE])})) { const t = me.skeleton.bones.find((b) => b.name === n).getTransformNode(), q = t.rotationQuaternion; t.rotationQuaternion = q.multiply(q.constructor.RotationYawPitchRoll(a[0], a[1], a[2])); }
  const held = nodes.map((n) => [n, n.position.clone(), n.rotationQuaternion && n.rotationQuaternion.clone(), n.rotation.clone(), n.scaling.clone()]);
  const key = held.map(([n]) => n.name.replace(/[^A-Za-z0-9].*$/, ''));
  if (FROM) held.forEach((h, i) => { const q = FROM.nodes[i]; if (!q || q[0] !== key[i]) throw new Error('bones differ: ' + key[i]); h[1].fromArray(q[1]); if (h[2] && q[2]) h[2].copyFromFloats(...q[2]); h[3].fromArray(q[3]); h[4].fromArray(q[4]); });
  window.__held = { nodes: held.map(([, p, q, r, s], i) => [key[i], p.asArray(), q && q.asArray(), r.asArray(), s.asArray()]), cam: { p: cam.position.asArray(), t: cam.getTarget().asArray(), up: cam.upVector.asArray(), fov: cam.fov, minZ: cam.minZ } };
  const C = FROM ? { p: V.FromArray(FROM.cam.p), t: V.FromArray(FROM.cam.t), up: V.FromArray(FROM.cam.up), fov: FROM.cam.fov, minZ: FROM.cam.minZ } : { p: cam.position.clone(), t: cam.getTarget().clone(), up: cam.upVector.clone(), fov: cam.fov, minZ: cam.minZ };
  const R = window.__R = { scene, V, view: null, C };
  const put = () => { for (const [n, p, q, r, s] of held) { n.position.copyFrom(p); if (q) n.rotationQuaternion.copyFrom(q); else n.rotation.copyFrom(r); n.scaling.copyFrom(s); }
    const c = scene.activeCamera, w = R.view; c.position.copyFrom(w ? w.p : C.p); c.upVector.copyFrom(C.up); c.setTarget(w ? w.t : C.t); c.fov = w ? 0.5 : C.fov; c.minZ = w ? 0.05 : C.minZ; };
  put();
  scene.onBeforeRenderObservable.add(put); scene.onBeforeActiveMeshesEvaluationObservable.add(put, undefined, true);
  // every matrix from the top down: a bone read under a parent not yet recomputed gave the facing the wrong sign once
  const up2 = []; for (let n = me.root; n; n = n.parent) up2.unshift(n); for (const n of up2) n.computeWorldMatrix(true);
  const down = (n) => { for (const c of n.getChildren()) { if (c.computeWorldMatrix) c.computeWorldMatrix(true); down(c); } }; down(me.root);
  const bone = (n) => { const t = me.skeleton.bones.find((b) => b.name === n).getTransformNode(); t.computeWorldMatrix(true); return t; };
  const e = me.root.getChildMeshes(false).find((m) => /^eyes/i.test(m.name) && m.getTotalVertices() > 0);
  const h = bone('Head'), H = h.getAbsolutePosition().clone(), up = V.TransformNormal(V.Up(), h.getWorldMatrix()).normalize();
  // forward: across the shoulders and up the head, the sign from the toes
  const l = bone('LeftArm').getAbsolutePosition(), r = bone('RightArm').getAbsolutePosition(), toe = bone('LeftToeBase').getAbsolutePosition().subtract(bone('LeftFoot').getAbsolutePosition());
  let side = V.TransformNormal(V.Right(), h.getWorldMatrix()).normalize(); let f = V.Cross(side, up).normalize(); if (V.Dot(f, toe) < 0) f = f.scale(-1); side = V.Cross(up, f).normalize();
  R.set = (v) => { if (v === 'play') { R.view = null; return; } const t = H.add(up.scale(0.07)); const d = v === 'back' ? f.scale(-1) : v === 'side' ? side.scale(0.97).add(f.scale(-0.24)) : f; R.view = { t, p: t.add(d.normalize().scale(0.95 * Math.max(1.15, 0.95 / scene.getEngine().getAspectRatio(cam)))) }; };
  const q = bone('Head').rotationQuaternion.toEulerAngles(); void e; void l; void r;
  return { headAgainstNeckDeg: [q.x, q.y, q.z].map((x) => +(x * 57.3).toFixed(1)), facing: +V.Dot(f, toe).toFixed(3), tier: scene.metadata.felTier, cam: cam.getClassName() };
})()`;
/** What the player's hair really is on this frame: there, shown, and its shader built? */
const STATE = `(() => { const me = window.__me, s = window.__R.scene, act = new Set(s.getActiveMeshes().data.slice(0, s.getActiveMeshes().length));
  return s.meshes.filter((m) => /hair/i.test(m.name) && !m.isDisposed() && m.isDescendantOf(me.root)).filter((m) => m.isVisible || !/^Hair_/.test(m.name)).map((m) => { const sm = m.subMeshes && m.subMeshes[0], f = sm && sm.effect, t = m.material;
    return { n: m.name.slice(0, 40), on: m.isEnabled(), vis: m.isVisible, alpha: m.visibility, layer: m.layerMask, drawn: act.has(m), v: m.getTotalVertices(), mat: t && t.name, cls: t && t.getClassName(), matReady: !!(t && sm && t.isReadyForSubMesh(m, sm, false)), fx: f ? f.isReady() : null, err: f && f.getCompilationError() ? f.getCompilationError().slice(0, 300) : '' }; }); })()`;
const t0 = Date.now(), tag = `${MODE}-${PROFILE}${BODY ? '-' + BODY : ''}${POSE ? '-' + POSE : ''}`, say = (m: string) => console.log(`[${tag} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
async function settle(p: Page, frames: number): Promise<void> { const f0 = await p.evaluate(() => (window as any).__R.scene.getFrameId()) as number; while ((await p.evaluate(() => (window as any).__R.scene.getFrameId()) as number) < f0 + frames) await p.waitForTimeout(120); }
const NAMES: Record<string, string> = { back: 'from behind', side: 'from the side', front: 'from the front' };
interface Pic { w: number; h: number; px: Buffer }
async function grab(p: Page): Promise<Pic & { draws: number; active: number }> {
  const r = await p.evaluate(`(() => { const R = window.__R, s = R.scene, e = s.getEngine(), c = e.getRenderingCanvas(), hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw);
    let d = 0; const gl = e._gl, F = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'], own = F.map((f) => gl[f]);
    F.forEach((f, i) => { gl[f] = function (...a) { d++; return own[i].apply(gl, a); }; });   // counted at the context: the page's own instrumentation resets the engine's counter
    for (let i = 0; i < 3; i++) { d = 0; e.beginFrame(); s.render(); e.endFrame(); } F.forEach((f) => { delete gl[f]; });
    const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); const u = k.toDataURL('image/png'); const n = s.getActiveMeshes().length; e.setHardwareScalingLevel(hw); return { u, d, n }; })()`) as { u: string; d: number; n: number };
  const x = await sharp(Buffer.from(r.u.split(',')[1], 'base64')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: x.info.width, h: x.info.height, px: x.data, draws: r.d, active: r.n };
}
const psnr = (a: Pic, b: Pic): number | 'same' => { let se = 0; for (let i = 0; i < a.px.length; i++) se += (a.px[i] - b.px[i]) ** 2; return se ? +(10 * Math.log10(65025 / (se / a.px.length))).toFixed(1) : 'same'; };
async function sheet(file: string, rows: [string, Pic][][], tile: number, crop: boolean): Promise<void> {
  const tiles: { input: Buffer; left: number; top: number }[] = []; let W = 0, y = 0;
  for (const row of rows) { let x = 0, hh = 0; for (const [label, q] of row) {
    const c = Math.min(q.w, q.h), box = crop ? { left: Math.round((q.w - c * 0.8) / 2), top: Math.round((q.h - c * 0.8) / 2), width: Math.round(c * 0.8), height: Math.round(c * 0.8) } : { left: 0, top: 0, width: q.w, height: q.h };
    const h = tile, w = Math.round(box.width * tile / box.height);
    const svg = Buffer.from(`<svg width="${w}" height="26"><rect width="${w}" height="26" fill="black" fill-opacity=".6"/><text x="6" y="18" font-family="sans-serif" font-size="15" fill="white">${label}</text></svg>`);
    tiles.push({ input: await sharp(q.px, { raw: { width: q.w, height: q.h, channels: 3 } }).extract(box).resize(w, h).composite([{ input: svg, left: 0, top: 0 }]).png().toBuffer(), left: x, top: y }); x += w + 6; hh = h; } W = Math.max(W, x); y += hh + 6; }
  await sharp({ create: { width: W, height: y, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 90 }).toFile(file);
}
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
/** Load the mode, start it and play it to the freeze. */
async function play(p: Page, feel: string, hair: string): Promise<void> {
  p.on('pageerror', (e) => say(`pageerror ${e.message.slice(0, 200)}`)); p.on('console', (m) => { if (/FEL-CHAR\]|load failed|SkinningGuard|FEL-IDENTITY/i.test(m.text())) say(m.text().slice(0, 200)); });
  await p.goto(`${PAGE}?mode=${MODE}&perf=off${BODY ? `&body=${BODY}` : ''}${feel ? `&feel=${encodeURIComponent(feel)}` : ''}${hair ? `&hair=${encodeURIComponent(hair)}` : ''}`, { waitUntil: 'domcontentloaded' });
  for (let n = 0, held = 0; n < 500 && held < 3; n++) {
    const ph = await p.evaluate(() => (window as any).__phase) as string; if (ph === 'error') throw new Error(String(await p.evaluate(() => (window as any).__err)));
    if (ph === 'playing') { held++; await p.waitForTimeout(500); continue; } held = 0;
    if (ph === 'ready' || ph === 'paused') { await p.evaluate(() => { const W = window as any; W.__bus?.emit({ t: 'button', btn: 'START', pressed: true }); W.__bus?.emit({ t: 'button', btn: 'START', pressed: false }); }); await p.waitForTimeout(4000); } else await p.waitForTimeout(700);
  }
  say('playing'); await p.evaluate(PLAY); await p.waitForFunction(() => (window as any).__freeze === true, null, { polling: 300 });
}
/** LOADS=1: the game puts the hair on itself, once per value of the knob: two loads, the second held on the first one's bones and camera. */
async function twoLoads(): Promise<void> {
  for (const hair of HAIRS) {
    let from = 'null'; const got: Record<string, Pic & { draws: number; active: number }>[] = [];
    for (const k of [0, 1]) {
      const ctx = await b.newContext(P); await ctx.addInitScript({ content: INIT }); const p = await ctx.newPage(); p.setDefaultTimeout(500000);
      await play(p, JSON.stringify({ 'art.hairFollow': k }), hair === 'guest' ? '' : hair);
      say(`${hair} ${k} frozen ${JSON.stringify(await p.evaluate(HOLD(from)))}`); if (!k) from = JSON.stringify(await p.evaluate(() => (window as any).__held)); await settle(p, 25);
      const o: Record<string, Pic & { draws: number; active: number }> = {}; for (const v of VIEWS) { await p.evaluate(`window.__R.set('${v}')`); await settle(p, 6); o[v] = await grab(p); }
      say(`${hair} ${k} draws ${VIEWS.map((v) => o[v].draws)} active ${VIEWS.map((v) => o[v].active)} hair ${JSON.stringify(await p.evaluate(STATE))}`); got.push(o); await ctx.close();
    }
    const name = `${tag}-loads-${hair.replace(/ /g, '')}`, lab = (k: number, v: string): [string, Pic] => [`${hair === 'guest' ? 'guest as spawned' : hair} ${k ? 'after' : 'before'}, ${NAMES[v] ?? 'as played'}`, got[k][v]];
    await sheet(`${OUT}/${name}-close.jpg`, [0, 1].map((k) => VIEWS.filter((v) => v !== 'play').map((v) => lab(k, v))), 620, true); await sheet(`${OUT}/${name}-play.jpg`, [[lab(0, 'play'), lab(1, 'play')]], 620, false);
  }
}
let rc = 0;
try {
  if (E.LOADS) { await twoLoads(); await b.close(); process.exit(0); }
  const ctx = await b.newContext(P); await ctx.addInitScript({ content: INIT }); const p = await ctx.newPage(); p.setDefaultTimeout(500000);
  await play(p, LOAD_ONLY, '');
  say(`frozen ${JSON.stringify(await p.evaluate(HOLD('null')))}`); await settle(p, 40);
  const shots: Record<string, Pic & { draws: number; active: number }> = {};
  for (const v of VIEWS) { await p.evaluate(`window.__R.set('${v}')`); await settle(p, 6); shots[`spawned|${v}`] = await grab(p); }
  await sheet(`${OUT}/${tag}-spawned.jpg`, [VIEWS.map((v): [string, Pic] => [`as spawned, ${NAMES[v] ?? 'as played'}`, shots[`spawned|${v}`]])], 620, false);
  say(`as spawned ${JSON.stringify(await p.evaluate(STATE))}`);
  const rows: unknown[] = [];
  for (const hair of HAIRS) {
    const pics: [string, Pic][][] = [[], []];
    for (const k of [0, 1]) {
      const info = await p.evaluate(`window.__hair(${JSON.stringify(hair)}, ${k})`); await settle(p, PROFILE === 'desktop' ? 15 : 60);   // the phone's body merge settles again
      for (const v of VIEWS) { await p.evaluate(`window.__R.set('${v}')`); await settle(p, 6); const g = shots[`${hair}|${k}|${v}`] = await grab(p); if (v !== 'play') pics[k].push([`${hair} ${k ? 'after' : 'before'}, ${NAMES[v]}`, g]); }
      rows.push({ hair, k, info, draws: VIEWS.map((v) => shots[`${hair}|${k}|${v}`].draws), active: VIEWS.map((v) => shots[`${hair}|${k}|${v}`].active) }); say(JSON.stringify(rows[rows.length - 1])); say(`  hair ${JSON.stringify(await p.evaluate(STATE))}`);
    }
    const name = `${tag}-${hair.replace(/ /g, '')}`; await sheet(`${OUT}/${name}-close.jpg`, pics, 620, true);
    await sheet(`${OUT}/${name}-play.jpg`, [[['before, as played', shots[`${hair}|0|play`]], ['after, as played', shots[`${hair}|1|play`]]]], PROFILE === 'phone' ? 1200 : 620, false);
  }
  const ctl = Object.fromEntries(VIEWS.map((v) => [v, [psnr(shots[`spawned|${v}`], shots[`${HAIRS[0]}|0|${v}`]), psnr(shots[`spawned|${v}`], shots[`${HAIRS[0]}|1|${v}`])]]));
  say(`control: the frame as spawned against ${HAIRS[0]} at 0 and at 1 (dB): ${JSON.stringify(ctl)}; draws as spawned ${VIEWS.map((v) => shots[`spawned|${v}`].draws)}, active ${VIEWS.map((v) => shots[`spawned|${v}`].active)}`);
  fs.writeFileSync(`${OUT}/${tag}.json`, JSON.stringify({ rows, ctl }, null, 1));
} catch (e) { say(`FAILED ${(e as Error).message.slice(0, 500)}`); rc = 1; }
await b.close(); process.exit(rc);
