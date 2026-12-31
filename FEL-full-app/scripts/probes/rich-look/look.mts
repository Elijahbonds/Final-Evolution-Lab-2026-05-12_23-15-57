// lane/rich-look: the 1v1 court photographed from the player's camera, low by the hoop, wide, and in the game's own replay of a dunk
// (docs/RICH-LOOK.md). One page load a run: seeded, on a virtual clock, played to AT seconds by a fake pad at a cut backing, then frozen and drawn at full size.
//   ENTRY=../grade-rig/sweep-entry.mjs node scripts/probes/hoops-gap/build.mjs <SITE> rl --dev
//   SITE=<dir> OUT=<dir> PROFILES=desktop,portrait TAGS='{"now":{},"new":{"art.showcaseCourt":1}}' [VIEWS=play,low,wide] [DUNK=1] [DUMP=1] npx tsx scripts/probes/rich-look/look.mts
// MODE=city STILL=1 QUERY='&at=crossroads&hour=13&weather=clear' EYES='{"street":[[eye],[at],fov]}' photographs another mode, the player standing (docs/RICH-CITY.md).
// COST: a tag that ends in a digit (new0, new2) holds that computer level. COST=n: instead of pictures, both tags' pages stay open and take turns drawing the play camera's frame n times (phones: at the phone's own size)
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { chromiumExe } from '../_chromium.mts';
import * as tbNs from '../../../lib/babylon/core/textureBytes.ts';
const { TEXTURE_BYTES_JS } = ((tbNs as unknown as { default?: typeof tbNs }).default ?? tbNs);
const SITE = path.resolve(process.env.SITE ?? '.'), OUT = process.env.OUT ?? '/tmp/rich-look', PUB = path.resolve('public');
const AT = Number(process.env.AT ?? 5), CUT = Number(process.env.CUT ?? 5), COST = Number(process.env.COST ?? 0), Q = process.env.QUERY ?? '';
const LIMIT = Date.now() + Number(process.env.BUDGET_S ?? 860) * 1000;
const TAGS = JSON.parse(process.env.TAGS ?? '{"now":{}}') as Record<string, Record<string, number>>;
const WANT = (process.env.VIEWS ?? 'play,low,wide').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
const PROF: Record<string, { width: number; height: number; dpr: number; phone: boolean }> = {
  small: { width: 390, height: 844, dpr: 1, phone: true }, portrait: { width: 390, height: 844, dpr: 3, phone: true }, landscape: { width: 844, height: 390, dpr: 3, phone: true }, desk720: { width: 1280, height: 720, dpr: 1, phone: false }, desk480: { width: 854, height: 480, dpr: 1, phone: false }, desktop: { width: 1600, height: 900, dpr: 1, phone: false },
};
// where each view stands: camera, looks at, field of view (the 1v1 rim is at 0, 3.05, -0.6; play runs to z 14.5)
const EYES: Record<string, [number[], number[], number]> = {
  low: [[3.6, 0.75, 4.6], [-0.7, 1.75, -1.6], 0.95], wide: [[-9.5, 4.6, 15.5], [1.2, 0.9, 1.5], 0.95],
  dunk: [[3.5, 1.1, 3.0], [-0.15, 2.25, -0.6], 0.95], floor: [[2.2, 0.35, 5.2], [-0.4, 0.4, 0.4], 0.8], hoop: [[1.7, 2.3, 2.1], [0, 3.05, -1], 0.75], street: [[-3, 1.7, 9], [14, 1.6, 2], 0.95], sea: [[4, 1.8, 6], [-14, 1.4, -6], 0.95], end: [[0, 2.6, -4.5], [0, 1.2, 14], 0.95],
};
if (process.env.EYES) Object.assign(EYES, JSON.parse(process.env.EYES));
const INIT = `(() => {
  let vt = 1000, lastTs = -1, t = 7 >>> 0, pf = 0, ph; const raf = window.requestAnimationFrame.bind(window), rn = performance.now.bind(performance); let lr = rn();
  window.__freeze = false; window.__name = (f) => f; window.__rn = rn; window.__st = window.setTimeout.bind(window);
  performance.now = () => { const r = rn(); if (!window.__freeze && ph !== 'playing' && r - lr > 1000) { vt += r - lr; lr = r; } return vt; };
  Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D;
  const q = new Map(); let qi = 1e9; const late = () => ph === 'playing' && window.__t0 !== undefined, st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window), si = window.setInterval.bind(window), ci = window.clearInterval.bind(window);
  window.setTimeout = (fn, ms, ...a) => { if (late() && ms > 8 && typeof fn === 'function') { q.set(++qi, { at: vt + ms, fn: () => fn(...a) }); return qi; } return st(fn, ms === 20000 ? 300000 : ms, ...a); };
  window.setInterval = (fn, ms, ...a) => { if (late() && typeof fn === 'function') { q.set(++qi, { at: vt + ms, fn: () => fn(...a), ev: ms }); return qi; } return si(fn, ms, ...a); };
  window.clearTimeout = window.clearInterval = (i) => { if (q.delete(i)) return; ct(i); ci(i); };
  const due = () => { for (const [i, e] of [...q].sort((a, b) => a[1].at - b[1].at)) if (e.at <= vt && q.has(i)) { if (e.ev) e.at = vt + e.ev; else q.delete(i); e.fn(); } };
  window.requestAnimationFrame = (cb) => raf((ts) => { if (window.__freeze) { window.requestAnimationFrame(cb); return; } if (ts !== lastTs) { lastTs = ts; if (ph === 'playing') window.__go(); vt += 1000 / 60; lr = rn(); if (window.__t0 !== undefined) t = Math.imul(++pf, 2654435761) >>> 0; due(); } cb(vt); });
  window.__hold = (sc) => { const pose = [...sc.transformNodes, ...sc.meshes].map((n) => [n, n.position.clone(), n.scaling.clone(), n.rotationQuaternion ? n.rotationQuaternion.clone() : null, n.rotation.clone()]);
    return sc.onBeforeActiveMeshesEvaluationObservable.add(() => { for (const [n, p, k, r, e] of pose) { if (n.isDisposed()) continue; n.position.copyFrom(p); n.scaling.copyFrom(k); if (r && n.rotationQuaternion) n.rotationQuaternion.copyFrom(r); else if (!r) n.rotation.copyFrom(e); } }); };
  window.__go = () => { if (window.__t0 !== undefined || !window.__FEL_DEV__) return;
    const dev = window.__FEL_DEV__, e = dev.scene.getEngine(); window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * ${CUT}); window.__si = dev.instrument();
    // the frames of play before the picture are played but not drawn (a computer's frame costs a software renderer seconds); a reflection capture still is, and the black-screen guard, which would read those frames as a dead screen, is handed grey
    for (const k of ['drawElementsType', 'drawArraysType']) { const was = e[k].bind(e); e[k] = (...a) => { const rt = e._currentRenderTarget; if (window.__freeze || rt?.isCube) was(...a); }; }
    const draw = CanvasRenderingContext2D.prototype.drawImage, cv = e.getRenderingCanvas(); CanvasRenderingContext2D.prototype.drawImage = function (src, ...a) { if (src === cv && !window.__freeze) { this.fillStyle = '#808080'; this.fillRect(0, 0, this.canvas.width, this.canvas.height); return; } return draw.call(this, src, ...a); };
    const pad = window.__pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    navigator.getGamepads = () => [pad]; const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
    vt = Math.max(vt, 3e5); window.__t0 = performance.now(); window.__reps = []; let nth = 0; ${process.env.EVE ? 'dev.scene.metadata.felHoops.force?.(1, true);' : ''}   // EVE=1: the last points of a match, when its dusk has come
    e.onEndFrameObservable.add(() => { if (window.__freeze) return; const g = (performance.now() - window.__t0) / 1000, sc = dev.scene, press = (i, on) => { pad.buttons[i].pressed = on; pad.buttons[i].value = on ? 1 : 0; }; pad.timestamp = performance.now();
      if (!window.__dunk) { if (${process.env.STILL ? 1 : 0}) { if (g >= ${AT}) { window.__freeze = true; window.__held = window.__hold(sc); } return; } pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3; press(0, (g % 1.5) < 0.12); if (g >= ${AT}) { window.__freeze = true; window.__held = window.__hold(sc); } return; }
      // the dunk: the rival out of the way, sprint held, straight at the ring, the shot button inside the dunk's range; then the replay's own frames
      const M = sc.metadata.onevone, h = dev.hero().getAbsolutePosition(), d = Math.hypot(h.x, h.z + 0.6), D = window.__dunk; D.f++;
      
      const lb = sc.meshes.some((m) => /letterbox/i.test(m.name) && m.isEnabled()); const cam = sc.activeCamera.globalPosition, far = D.cam ? Math.hypot(cam.x - D.cam.x, cam.y - D.cam.y, cam.z - D.cam.z) : 0; D.cam = cam.clone();
      if (D.up === undefined) { if (M.possession() === 'mine') { const f = M.foeRoot; if (D.f % 2 && d > 1.2) f.position.set(4.5, f.position.y, 7); { const fx = h.x - cam.x, fz = h.z - cam.z, fl = Math.hypot(fx, fz) || 1, wx = -h.x, wz = -0.6 - h.z, wl = Math.hypot(wx, wz) || 1; pad.axes[0] = (wx * fz - wz * fx) / fl / wl; pad.axes[1] = -(wx * fx + wz * fz) / fl / wl; } press(7, true); press(2, d < 3.2 && D.f % 24 < 8); } if (h.y > 0.45) { D.up = D.f; sc.metadata.felHoops.note('dunk'); /* the next dead ball replays it */ } }
      else { press(2, false); press(7, false); pad.axes[1] = 0; pad.axes[0] = 0; }
      D.log.push([D.f, +h.x.toFixed(2), +h.y.toFixed(2), +h.z.toFixed(2), +cam.x.toFixed(1), +cam.y.toFixed(1), +cam.z.toFixed(1), +far.toFixed(2), M.possession()]);
      if (D.want && D.up !== undefined && D.want(D, h, cam)) { window.__freeze = true; window.__held2 = window.__hold(sc); } });
  };
  Object.defineProperty(window, '__phase', { get: () => ph, set: (v) => { const first = v === 'playing' && ph !== 'playing'; ph = v; if (first) { t = 7 >>> 0; window.__go(); } } });
})()`;
const TYPE: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
const fileFor = (url: string): string | null => { const rel = path.normalize(decodeURIComponent(new URL(url).pathname)).replace(/^\/+/, ''); for (const root of [SITE, PUB]) { const f = path.join(root, rel); if (f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return f; } return null; };
const T00 = Date.now(), sec = (): string => `${Math.round((Date.now() - T00) / 1000)}s`;
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(tag: string, prof: string): Promise<{ p: Page; close: () => Promise<void>; got: Map<string, number>; name: string }> {
  const v = PROF[prof], name = `${tag}-${prof}`, got = new Map<string, number>();
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.phone, hasTouch: v.phone });
  await ctx.route('**/*', async (r) => { const f = r.request().url().startsWith('http://rl.local') ? fileFor(r.request().url()) : null; if (!f) return r.request().url().startsWith('http://rl.local') ? r.fulfill({ status: 404, body: '' }) : r.abort(); if (!/rl\.(js|html)$/.test(f)) got.set(path.relative(PUB, f), fs.statSync(f).size); return r.fulfill({ path: f, contentType: TYPE[path.extname(f).toLowerCase()] ?? 'application/octet-stream' }); });
  await ctx.addInitScript({ content: INIT });
  const p = await ctx.newPage(); p.setDefaultTimeout(Math.max(20000, LIMIT - Date.now())); let loud = 0;
  p.on('console', (m) => { if (/FEL-RICH|HOOPS-REPLAY|1V1-MOVE\] .*dunk/.test(m.text()) || (/error/.test(m.type()) && !/404|GL Driver/.test(m.text()) && ++loud <= 12)) console.log(`  [${name}] ${m.text().slice(0, 700)}`); });
  p.on('pageerror', (e) => console.log(`  [${name}] pageerror ${e.message.slice(0, 300)}`));
  await p.goto(`http://rl.local/rl.html?mode=${process.env.MODE ?? 'onevone'}&perf=off&seed=7&feel=${encodeURIComponent(JSON.stringify(TAGS[tag]))}${v.phone ? '' : '&tier=' + (process.env.TIER ?? 'desktop')}${Q}`, { waitUntil: 'domcontentloaded' });
  await until(p, '!!(window.__freeze === true || window.__err)', 'never reached AT'); const err = await p.evaluate('window.__err'); if (err) throw new Error(String(err));
  return { p, close: () => Promise.race([ctx.close(), new Promise<void>((q) => setTimeout(q, 15000))]), got, name };
}
async function until(p: Page, js: string, what: string): Promise<void> { while (!(await p.evaluate(js))) { if (Date.now() > LIMIT) throw new Error(what); await new Promise((q) => setTimeout(q, 300)); } }
// the frozen frame drawn at the tier's own size; the scene's per-frame code rests, so every view is one moment
const REST = `window.__rest = () => { const sc = window.__FEL_DEV__.scene, e = sc.getEngine(), o = sc.onBeforeRenderObservable; if (!window.__kept) window.__kept = o._observers; o._observers = (window.__kept || []).filter((x) => x.felRich); sc.animationsEnabled = false; e.setHardwareScalingLevel(window.__hw); }; window.__wake = () => { const sc = window.__FEL_DEV__.scene; sc.onBeforeRenderObservable._observers = window.__kept; window.__kept = null; sc.animationsEnabled = true; sc.getEngine().setHardwareScalingLevel(window.__hw * ${CUT}); };
  window.__draw = (n) => { const sc = window.__FEL_DEV__.scene, e = sc.getEngine(); for (let i = 0; i < n; i++) { e.beginFrame(); sc.render(); e.endFrame(); } };
  window.__settle = async () => { const sc = window.__FEL_DEV__.scene; for (let i = 0; i < 60; i++) { window.__draw(1); await new Promise((r) => window.__st(r, 40)); if (sc.isReady() && i > 2) break; } window.__draw(2); };
  window.__snap = () => window.__draw(1) || window.__FEL_DEV__.scene.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.93);
  window.__counts = () => { const sc = window.__FEL_DEV__.scene, e = sc.getEngine(), RT = new Set([5, 6, 12, 14]); let tex = 0, tris = 0; for (const t of e._internalTexturesCache || []) if (!RT.has(t.source)) tex += (${TEXTURE_BYTES_JS})(t); const a = sc.getActiveMeshes(); for (let i = 0; i < a.length; i++) tris += (a.data[i].getTotalIndices() / 3) * (a.data[i].thinInstanceCount || 1); return { draws: window.__si.drawCallsCounter.current, meshes: a.length, texMb: +(tex / 1048576).toFixed(1), tris: Math.round(tris), size: e.getRenderWidth() + 'x' + e.getRenderHeight(), tier: sc.metadata.felTier }; };
  window.__look = (p, t, fov) => { const c = window.__FEL_DEV__.scene.activeCamera, V = c.position.constructor; window.__was ||= { p: c.position.clone(), t: c.getTarget().clone(), fov: c.fov, near: c.minZ }; const w = window.__was; if (!p) { c.position.copyFrom(w.p); c.setTarget(w.t); c.fov = w.fov; c.minZ = w.near; return; } c.minZ = 0.05; c.position.copyFrom(new V(...p)); c.setTarget(new V(...t)); c.fov = fov; };`;
const save = (name: string, url: unknown): void => fs.writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(String(url).split(',')[1], 'base64'));
const profs = (process.env.PROFILES ?? 'desktop').split(',');
if (COST) {
  for (const prof of profs) {
    const pages = []; for (const tag of Object.keys(TAGS)) { const o = await open(tag, prof); if (!process.env.MODE && /\d$/.test(tag)) await o.p.evaluate(`window.__FEL_DEV__.scene.metadata.felShowcase.hold(${tag.slice(-1)})`); await o.p.evaluate(REST); await o.p.evaluate('window.__rest()'); await o.p.evaluate('window.__settle()'); pages.push({ tag, ...o, ms: [] as number[] }); console.log(`${o.name} ready ${sec()} ${JSON.stringify(await o.p.evaluate('window.__counts()'))}`); }
    for (let r = 0; r < COST && Date.now() < LIMIT - 30000; r++) for (const o of r % 2 ? [...pages].reverse() : pages) o.ms.push(await o.p.evaluate(`(() => { const sc = window.__FEL_DEV__.scene, gl = sc.getEngine()._gl, px = new Uint8Array(4), T = []; for (let i = 0; i < 5; i++) { const a = window.__rn(); window.__draw(1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); T.push(window.__rn() - a); } return T.sort((x, y) => x - y)[2]; })()`) as number);
    const med = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1];
    for (const o of pages) { const pair = o.ms.map((m, i) => m / pages[0].ms[i]); console.log(`COST ${prof} ${o.tag}: median ${med(o.ms).toFixed(1)} ms, ${((med(pair) - 1) * 100).toFixed(1)} % over ${pages[0].tag} (${o.ms.map((m) => m.toFixed(0)).join(' ')})`); await o.close(); }
  }
} else for (const prof of profs) for (const tag of Object.keys(TAGS)) {
  if (Date.now() > LIMIT - 60000) { console.log(`SKIP ${tag}-${prof}`); continue; }
  try {
    const { p, close, got, name } = await open(tag, prof); await p.evaluate(REST); await p.evaluate('window.__rest()'); console.log(`${name} frozen ${sec()}`);
    for (const view of WANT) {
      await p.evaluate(view === 'play' ? 'window.__look()' : `window.__look(...${JSON.stringify(EYES[view])})`); await p.evaluate('window.__settle()'); save(`${name}-${view}`, await p.evaluate('window.__snap()'));
      console.log(`${name}-${view} ${sec()} ${JSON.stringify(await p.evaluate('window.__counts()'))}`);
    }
    // STEPS='{"a":"js"}': the wide view again after each line of js (`sc` the scene), for tuning by eye in one page load (STEP_VIEW=own: the js calls window.__look itself)
    for (const [k, js] of Object.entries(JSON.parse(process.env.STEPS ?? '{}') as Record<string, string>)) { await p.evaluate(`(() => { const sc = window.__FEL_DEV__.scene; ${js} })()`); if (process.env.STEP_VIEW !== 'own') await p.evaluate(`window.__look(...${JSON.stringify(EYES[process.env.STEP_VIEW ?? 'wide'])})`); await p.evaluate('window.__draw(2)'); save(`${name}-${k}`, await p.evaluate('window.__snap()')); console.log(`${name}-${k} ${sec()}`); }
    if (process.env.SAY) console.log(`${name} said ${await p.evaluate(`(() => { const scene = window.__FEL_DEV__.scene; let said; { ${process.env.SAY} } return typeof said === 'string' ? said : JSON.stringify(said); })()`)}`);
    if (process.env.DUMP) fs.writeFileSync(`${OUT}/${name}-dump.json`, String(await p.evaluate(`JSON.stringify(window.__FEL_DEV__.scene.meshes.filter((m) => m.isEnabled() && m.isVisible && m.getTotalVertices() > 0).map((m) => { m.computeWorldMatrix(true); const b = m.getBoundingInfo().boundingBox, r = (v) => v.asArray().map((n) => +n.toFixed(2)), M = m.material; return [m.name, M && M.name, M && M.getClassName(), r(b.minimumWorld), r(b.maximumWorld), m.getTotalIndices() / 3, m.thinInstanceCount || 0, m.renderOutline ? 1 : 0, m.receiveShadows ? 1 : 0, M && M.albedoTexture ? M.albedoTexture.name.slice(-50) : '', M && M.roughness]; }), null, 0).replace(/\\],\\[/g, '],\\n[')`)));
    if (process.env.DUNK) {
      await p.evaluate(`window.__look(); window.__wake(); (() => { const sc = window.__FEL_DEV__.scene; sc.onBeforeActiveMeshesEvaluationObservable.remove(window.__held); window.__dunk = { f: 0, log: [], rep: () => sc.metadata.felHoops.replays, want: (D, h, cam) => ${process.env.DUNK_WHEN ?? 'D.rep() > 0 && h.y > 1.02'} }; window.__freeze = false; })()`);
      await until(p, 'window.__freeze === true || window.__dunk.f > 1500', 'no dunk'); console.log(`${name} dunk ${sec()} ${JSON.stringify(await p.evaluate(process.env.DUNK_LOG ? 'window.__dunk.log.filter((r, i) => i % 6 === 0)' : 'window.__dunk.log.slice(-2)'))}`);
      await p.evaluate('window.__rest()'); await p.evaluate(`window.__look(...${JSON.stringify(EYES.dunk)})`);   // the replay picks one of several cameras: one fixed low one, so the two pictures compare
      await p.evaluate('window.__settle()'); save(`${name}-dunk`, await p.evaluate('window.__snap()'));
    }
    fs.writeFileSync(`${OUT}/${name}-files.json`, JSON.stringify([...got].sort((x, y) => y[1] - x[1]), null, 0)); console.log(`${name} files ${got.size}, ${([...got.values()].reduce((x, y) => x + y, 0) / 1e6).toFixed(2)} MB (as on disk) ${sec()}`);
    await close();
  } catch (e) { console.log(`${tag}-${prof} FAILED ${sec()}: ${String((e as Error).message).slice(0, 300)}`); }
}
await b.close();
process.exit(0);
