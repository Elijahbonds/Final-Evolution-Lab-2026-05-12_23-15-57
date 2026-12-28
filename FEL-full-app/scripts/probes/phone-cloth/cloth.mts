// phone-cloth (2026-12-27): the torn shirts, and what a court costs, on a phone. Read-only: nothing here ships.
// One page per (mode, place, profile). It plays AT game seconds with a fake pad on a small raster (same camera, tier and culling), counting the
// WebGL draws of every frame, then stops the loop and, on that ONE frozen frame at full size, draws:
//   now    the frame as the page has it        noink  no ink at all        hug  every hull at its own surface's depth (art.inkHugCloth 1)
//   VARS   the tops' and shorts' polygon offsets tried, with the ink hugging      big  3x the pixels, no ink, no offsets (the shape itself)
// and writes <OUT>/<TAG>-<mode>-<place>-<profile>-<variant>.png and a .json:
//   torn   per variant and near top: its visible pixels (they change when it is hidden) and the holes in them (closed by 3 px, less what is there)
//   moved  pixels that changed between two draws of the frozen frame (the control: 0 or nearly)
//   play   the draws over the frames played: worst, median, frames; nearest [metres, second, body]: AT=<second> then freezes the closest camera of the game          frame  the frozen frame's draws by render target and by mesh
// Two pages: the esbuild page (PAGE=…/cloth.html, the real mode through runMode) and, with REAL=1, the game's own signed-in /play page
// under `next dev` (./real.sh), reached by TAP TO START like a player.
//   PAGE=http://127.0.0.1:3996/cloth.html MODES=onevone LOCATIONS=venice PROFILES=landscape OUT=<dir> npx tsx scripts/probes/phone-cloth/cloth.mts
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
const E = process.env, OUT = E.OUT ?? '/tmp/phone-cloth', TAG = E.TAG ?? 'now', REAL = E.REAL === '1', AT = Number(E.AT ?? 3), CUT = Number(E.CUT ?? 6), PICS = Number(E.PICS ?? 2);   // 2 = every variant, 1 = the frame as it is, 0 = the draws only, 3 = the court's merged set (perf.courtPhoneSet) on and held off, same frame, 4 = every dressed body from CLOSE m on six sides: does skin come through the cloth (close.*)
const list = (s: string | undefined, d: string) => (s ?? d).split(',').filter(Boolean);
const VIEW: Record<string, { width: number; height: number; dpr: number; phone: boolean }> = {
  portrait: { width: 390, height: 844, dpr: 3, phone: true }, landscape: { width: 844, height: 390, dpr: 3, phone: true }, desktop: { width: 1280, height: 720, dpr: 1, phone: false },
};
fs.mkdirSync(OUT, { recursive: true });
// VARS: polygon offsets tried on the tops and the shorts: name, factor top, factor shorts, units top, units shorts
const VARS = JSON.parse(E.VARS ?? '[["z00",0,0,0,0]]') as unknown[];
const INIT = `(() => { window.__name = (f) => f; let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  window.__dc = 0; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = WebGL2RenderingContext.prototype[n]; WebGL2RenderingContext.prototype[n] = function (...a) { window.__dc++; if (window.__by) window.__by(); return o.apply(this, a); }; } })()`;
// the clock steps 1/60 s a drawn frame once the game is on, so a slow box plays the same seconds
const PLAY = `((AT, CUT) => { const dev = window.__FEL_DEV__, e = dev.scene.getEngine(); window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * CUT);
  let vt = performance.now(); performance.now = () => vt; window.__frames = []; window.__done = false; let last = 0, n = 0; window.__near = [99, 0, '']; const cloth = dev.scene.meshes.filter((m) => m.skeleton && /^Kit_tops/.test(m.name));
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad]; const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev); last = window.__dc;
  const ob = e.onEndFrameObservable.add(() => { vt += 1000 / 60; const g = ++n / 60; { const q = dev.scene.activeCamera; for (const m of cloth) if (m.isVisible && m.isEnabled() && q.isInFrustum(m)) { const d = m.getBoundingInfo().boundingSphere.centerWorld.subtract(q.globalPosition).length(); if (d < window.__near[0]) window.__near = [+d.toFixed(2), +g.toFixed(3), m.name]; } } if (n > 2) window.__frames.push(window.__dc - last); last = window.__dc;
    pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3; const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = vt;
    if (g >= AT) { e.onEndFrameObservable.remove(ob); e.stopRenderLoop(); window.__done = true; } }); })`;
const LOOK = `((pics) => { const dev = window.__FEL_DEV__, sc = dev.scene, e = sc.getEngine(), c = e.getRenderingCanvas(); sc.onBeforeRenderObservable._observers = []; sc.animationsEnabled = false; { const pose = [...sc.transformNodes, ...sc.meshes].map((n) => [n, n.position.clone(), n.scaling.clone(), n.rotationQuaternion ? n.rotationQuaternion.clone() : null, n.rotation.clone()]); sc.onBeforeActiveMeshesEvaluationObservable.add(() => { for (const [n, p, k, q, r] of pose) { if (n.isDisposed()) continue; n.position.copyFrom(p); n.scaling.copyFrom(k); if (q && n.rotationQuaternion) n.rotationQuaternion.copyFrom(q); else if (!q) n.rotation.copyFrom(r); } }); } e.setHardwareScalingLevel(window.__hw);
  const W = c.width, H = c.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true });
  const shot = () => { for (let i = 0; i < 2; i++) { e.beginFrame(); sc.render(); e.endFrame(); } g.drawImage(c, 0, 0); return g.getImageData(0, 0, W, H).data; };
  shot(); const out = { W, H, tier: sc.metadata && sc.metadata.felTier, urls: {}, torn: {}, boxes: [] };
  { const sm = sc.meshes.find((m) => m.subMeshes && m.subMeshes.length), P = Object.getPrototypeOf(sm.subMeshes[0]), own = P.render, by = {}, rt = {}; let cur = '(pass)';
    P.render = function (...a) { const m = this.getMesh(); cur = m.name.replace(/[-_.]?\\d+/g, '#'); const r = own.apply(this, a); cur = '(pass)'; return r; };
    let nm = 'screen'; const obs = []; for (const t of new Set([...(sc.customRenderTargets || []), ...sc.lights.map((l) => l.getShadowGenerator && l.getShadowGenerator()).filter(Boolean).map((s) => s.getShadowMap()), ...sc.textures.filter((x) => x.renderList !== undefined)])) if (t && t.onBeforeRenderObservable) { const b = t.onBeforeRenderObservable.add(() => { nm = t.name || 'rt'; }), a = t.onAfterRenderObservable.add(() => { nm = 'screen'; }); obs.push(() => { t.onBeforeRenderObservable.remove(b); t.onAfterRenderObservable.remove(a); }); }
    window.__by = () => { by[nm + ' ' + cur] = (by[nm + ' ' + cur] || 0) + 1; rt[nm] = (rt[nm] || 0) + 1; }; const was = window.__dc; e.beginFrame(); sc.render(); e.endFrame(); window.__by = null; P.render = own; obs.forEach((f) => f());
    out.draws = window.__dc - was; out.active = sc.getActiveMeshes().length; out.targets = rt; out.by = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 60); out.instancing = !!e.getCaps().instancedArrays; }
  if (!pics) return out;
  if (pics === 3) { const set = sc.__felCourtSet, one = () => { const w = window.__dc; e.beginFrame(); sc.render(); e.endFrame(); return [window.__dc - w, sc.getActiveMeshes().length]; }; if (!set) { out.set = 'none'; return out; }
    set.hold(false); let a = shot(); out.on = one(); out.urls.setOn = cv.toDataURL('image/png'); out.setStats = set.stats(); set.hold(true); const b = shot(); out.off = one(); out.urls.setOff = cv.toDataURL('image/png'); set.hold(false); const a2 = shot();
    const cmp = (x, y) => { let n = 0, mx = 0; for (let i = 0; i < x.length; i++) { if (i % 4 === 3) continue; const d = Math.abs(x[i] - y[i]); if (d > 0) { if (d > mx) mx = d; if (d > 8) n++; } } return { over8: n, max: mx }; }; out.diff = cmp(a, b); out.again = cmp(a, a2); // what is the set's own: a pixel three draws on agree about, three draws off agree about, and the two differ
    const ons = [a, a2], offs = [b]; for (let i = 0; i < 2; i++) { set.hold(true); offs.push(shot()); set.hold(false); if (i < 1) ons.push(shot()); }
    const near = (p, q, i) => Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); let own = 0, moving = 0; const at = [];
    for (let i = 0; i < a.length; i += 4) { const st = near(ons[0], ons[1], i) < 4 && near(ons[0], ons[2], i) < 4 && near(offs[0], offs[1], i) < 4 && near(offs[0], offs[2], i) < 4; if (!st) moving++; else if (near(a, b, i) > 12) { own++; if (at.length < 12) at.push([(i / 4) % W, (i / 4 / W) | 0, [...a.slice(i, i + 3)], [...b.slice(i, i + 3)]]); } } out.steady = { own, moving, at }; return out; }
  if (pics === 4) { const V = sc.activeCamera.globalPosition.constructor, C = sc.activeCamera.constructor, dressed = sc.meshes.filter((m) => m.skeleton && m.isEnabled() && m.isVisible && /^Kit_tops/.test(m.name)), rows = [], N = ${JSON.stringify(VARS)}, dist = ${Number(E.CLOSE ?? 1.1)};
    const cloth = sc.meshes.filter((m) => m.skeleton && /^Kit_(tops|shorts)/.test(m.name)), mats = [...new Set(cloth.map((m) => m.material))], z0 = mats.map((m) => [m.zOffset, m.zOffsetUnits]), top = mats.map((m) => cloth.some((t) => t.material === m && /tops/.test(t.name)));
    const z = (v) => mats.forEach((m, i) => { [m.zOffset, m.zOffsetUnits] = v ? [top[i] ? v[1] : v[2], top[i] ? v[3] : v[4]] : z0[i]; }); const inked = sc.meshes.filter((m) => m.skeleton && m.renderOutline), w0 = inked.map((m) => { const w = m.outlineWidth, a = Math.abs(w), hb = w < 0 ? Math.floor(a) : 0, d = m.getBoundingInfo().boundingSphere.centerWorld.subtract(sc.activeCamera.globalPosition).length(); return (w < 0 ? -1 : 1) * (hb + (a - hb) * Math.min(1, dist / d)); }), ink = (h) => inked.forEach((m, i) => { m.renderOutline = h !== 'noink'; m.outlineWidth = h === 'hug' ? w0[i] + Math.sign(w0[i]) * 512 : w0[i]; }); out.inked = [...new Set(inked.map((m, i) => m.name + ' ' + w0[i]))];
    const skin = [...new Set(sc.meshes.filter((m) => m.skeleton && /(^|_)Body_c/.test(m.name) && m.material).map((m) => m.material))], all = sc.meshes.filter((m) => m.isVisible && m.isEnabled()), old = sc.activeCamera; out.skin = skin.map((m) => m.name); out.z0 = mats.map((m, i) => m.name + ' ' + z0[i]);
    // (the page's own per-frame ink width follows the camera; the loop is stopped here, so inked() gives each hull the width it has from this near)
    // a marker colour on the skin: lit by nothing, so a pixel is skin or it is not
    const Col = sc.fogColor.constructor, keep = skin.map((m) => [m.unlit, m.albedoTexture, m.albedoColor]), mark = (on) => skin.forEach((m, i) => { if (on) { m.unlit = true; m.albedoTexture = null; m.albedoColor = new Col(1, 0, 1); } else [m.unlit, m.albedoTexture, m.albedoColor] = keep[i]; });
    const isSkin = (d) => { const o = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) { const r = d[i * 4], g1 = d[i * 4 + 1], b1 = d[i * 4 + 2]; o[i] = r > 110 && b1 > 110 && g1 < 0.55 * Math.min(r, b1) ? 1 : 0; } return o; };
    const grow = (a, R) => { let s2 = a; for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { for (let j = -R; j <= R; j++) { const X = x + dx * j, Y = y + dy * j; if (X >= 0 && Y >= 0 && X < W && Y < H && s2[Y * W + X]) { o[y * W + x] = 1; break; } } } s2 = o; } return s2; };
    const cam = new C('close', old.globalPosition.clone(), sc); cam.minZ = 0.05; cam.maxZ = old.maxZ; cam.fov = 0.8; sc.activeCamera = cam; let k = 0; const only = ${JSON.stringify(E.WHO ?? '')};
    for (const t of dressed) { if (only && !t.name.includes(only)) { k++; continue; } const root = t.skeleton, box = t.getBoundingInfo().boundingBox, at = box.centerWorld.clone(), tall = box.maximumWorld.y - box.minimumWorld.y; for (const m of all) if (m.skeleton && m.skeleton !== root) m.isVisible = false; const row = { who: t.name + ' ' + t.material.name, tall: +tall.toFixed(2), dist }; for (const [n] of N) row[n] = [];
      for (let a = 0; a < 6; a++) { const q = a * Math.PI / 3 + 0.3; cam.position = at.add(new V(Math.sin(q) * dist, a % 2 ? 0.35 : -0.15, Math.cos(q) * dist)); cam.setTarget(at.add(new V(0, -0.12, 0)));
        z(null); ink(); mark(true); const was = isSkin(shot()), wide = grow(was, 4); let worst = 0;
        for (const v of N) { z(v); ink(v[5]); const now = isSkin(shot()); let c1 = 0; const bad = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) if (now[i] && !wide[i]) { bad[i] = 1; c1++; } let lost = 0; const nw = grow(now, 4); for (let i = 0; i < W * H; i++) if (was[i] && !nw[i]) lost++; row[v[0]].push([c1, lost]); worst = Math.max(worst, c1); } ink();
        mark(false); if (worst > 60 || (k < 2 && a < 2)) { const id = 'c' + k + 'a' + a; z(null); shot(); out.urls[id + '-now'] = cv.toDataURL('image/png'); for (const v of N) { z(v); ink(v[5]); shot(); out.urls[id + '-' + v[0]] = cv.toDataURL('image/png'); } ink(); } }
      for (const m of all) m.isVisible = true; rows.push(row); k++; }
    z(null); sc.activeCamera = old; out.close = rows; return out; }
  if (pics === 1) { shot(); out.urls.now = cv.toDataURL('image/png'); return out; }
  const inked = sc.meshes.filter((m) => m.skeleton && m.renderOutline && !/^__/.test(m.name)), keep = inked.map((m) => m.outlineWidth);
  const plain = (w) => (Math.abs(w) >= 512 ? w - Math.sign(w) * 512 : w), hugOf = (w) => plain(w) + Math.sign(plain(w)) * 512;
  const wear = (f) => inked.forEach((m, i) => { const w = f(m, keep[i]); m.renderOutline = w !== null; if (w !== null) m.outlineWidth = w; });
  const mine = (m, re) => m.skeleton && m.isVisible && m.isEnabled() && re.test(m.name), tops = sc.meshes.filter((m) => mine(m, /^Kit_tops/)), shorts = sc.meshes.filter((m) => mine(m, /^Kit_shorts/));
  const mats = [...new Set([...tops, ...shorts].map((m) => m.material))], z0 = mats.map((m) => [m.zOffset, m.zOffsetUnits]), isTop = mats.map((m) => tops.some((t) => t.material === m));
  const z = (t, s, tu, su) => mats.forEach((m, i) => { if (t === null) { [m.zOffset, m.zOffsetUnits] = z0[i]; } else { m.zOffset = isTop[i] ? t : s; m.zOffsetUnits = isTop[i] ? tu : su; } });
  const far = (a, b, i) => Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]);
  // the top's own pixels (they change when it is hidden), and the holes in them: closed by 3 px, less what was there
  const holes = (d, h, T) => { let x0 = W, y0 = H, x1 = -1, y1 = -1; const on = new Uint8Array(W * H); let n = 0; const B = T.box; for (let y = B ? B[1] : 0; y < (B ? B[3] : H); y++) for (let x = B ? B[0] : 0; x < (B ? B[2] : W); x++) { const i = y * W + x; if (far(d, h, i * 4) > 24) { on[i] = 1; n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
    if (n < 100) return null; const R = 3; x0 -= R; y0 -= R; x1 += R; y1 += R; const w = x1 - x0 + 1, hh = y1 - y0 + 1, get = (a, x, y) => (x < 0 || y < 0 || x >= w || y >= hh ? 0 : a[y * w + x]); const a = new Uint8Array(w * hh); for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const X = x + x0, Y = y + y0; a[y * w + x] = X >= 0 && Y >= 0 && X < W && Y < H ? on[Y * W + X] : 0; }
    const run = (src, max) => { const o = new Uint8Array(w * hh); for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { let v = max ? 0 : 1; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const g1 = get(src, x + i, y + j); if (max ? g1 : !g1) { v = max ? 1 : 0; j = i = 99; } } o[y * w + x] = v; } return o; };
    const cl = run(run(a, true), false); let k = 0; for (let i = 0; i < cl.length; i++) if (cl[i] && !a[i]) k++; return { px: n, holes: k, pct: +(100 * k / n).toFixed(1), box: [x0, y0, x1, y1] }; };
  const near = tops.map((m) => [m, m.getBoundingInfo().boundingSphere.centerWorld.subtract(sc.activeCamera.globalPosition).length()]).sort((x, y) => x[1] - y[1]).slice(0, 3);
  out.tops = near.map(([m, d]) => m.name + ' ' + d.toFixed(1) + ' m'); out.z0 = mats.map((m, i) => m.name + ' ' + z0[i]);
  const read = (n) => { const d = shot(); out.urls[n] = cv.toDataURL('image/png'); out.torn[n] = near.map(([m]) => { m.isVisible = false; const h = shot(); m.isVisible = true; const r = holes(d, h, {}); return r; }); return d; };
  const A = read('now'), A2 = shot(); let mv = 0; for (let i = 0; i < A.length; i += 4) if (far(A, A2, i) > 6) mv++; out.moved = mv;
  wear(() => null); read('noink'); wear((m, w) => hugOf(w)); read('hug');
  for (const [n, ...v] of ${JSON.stringify(VARS)}) { z(...v); wear((m, w) => hugOf(w)); read(n); if (n === 'z00') { wear(() => null); read(n + '-noink'); wear((m, w) => plain(w)); read(n + '-ink'); } } z(null);
  wear((m, w) => w); { e.setHardwareScalingLevel(window.__hw / 3); wear(() => null); z(0, 0, 0, 0); for (let i = 0; i < 2; i++) { e.beginFrame(); sc.render(); e.endFrame(); } out.urls.big = c.toDataURL('image/png'); }
  return out; })`;
let state: unknown;
if (REAL) { const rig = await import('../../every-screen/rig.mts'); state = (rig as { storageState: (a: unknown, b: string) => unknown }).storageState(await (rig as { people: () => Promise<unknown> }).people(), 'solo'); }
const b = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const mode of list(E.MODES, 'onevone')) for (const place of list(E.LOCATIONS, 'venice')) for (const prof of list(E.PROFILES, 'landscape')) {
  const name = `${TAG}-${mode}-${place}-${prof}`; if (E.SKIP_DONE === '1' && fs.existsSync(`${OUT}/${name}.json`)) continue;
  const v = VIEW[prof], t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.phone, hasTouch: v.phone, ...(state ? { storageState: state as never } : {}) });
  try {
    await ctx.addInitScript({ content: INIT }); const p = await ctx.newPage(); p.setDefaultTimeout(400_000);
    const errs: string[] = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    const q = `perf=off&location=${place}${E.QUERY ? '&' + E.QUERY : ''}`;
    await p.goto(REAL ? `${E.PAGE}/play/${mode}?${q}` : `${E.PAGE}?mode=${mode}&seed=7&${q}`, { waitUntil: 'domcontentloaded' });
    if (REAL) { const go = p.getByText(/^TAP TO START$/).first(); await go.waitFor({ state: 'visible' }); await p.waitForTimeout(1500); const bx = await go.boundingBox(); if (!bx) throw new Error('no start button'); if (v.phone) await p.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); else await go.click(); await go.waitFor({ state: 'hidden' }); console.log(name, 'started', sec()); }
    else await p.waitForFunction('window.__phase === "playing" || window.__err', undefined, { polling: 500 });
    const err = await p.evaluate('window.__err'); if (err) throw new Error(String(err));
    await p.waitForFunction('!!(window.__FEL_DEV__ && window.__FEL_DEV__.scene)', undefined, { polling: 500 });
    await p.evaluate(`${PLAY}(${AT}, ${CUT})`); await p.waitForFunction('window.__done', undefined, { polling: 300 });
    const fr = await p.evaluate('window.__frames') as number[]; const s = [...fr].sort((x, y) => x - y);
    const m = await p.evaluate(`${LOOK}(${PICS})`) as { urls: Record<string, string>; draws: number; active: number; tier: string; W: number; H: number; targets: unknown; torn: unknown };
    for (const [n, u] of Object.entries(m.urls)) fs.writeFileSync(`${OUT}/${name}-${n}.png`, Buffer.from(u.split(',')[1], 'base64'));
    if (E.SCREEN === '1') await p.screenshot({ path: `${OUT}/${name}-screen.png` });
    const { urls: _u, ...rest } = m; const nearest = await p.evaluate('window.__near'); const play = { nearest, worst: s[s.length - 1], median: s[s.length >> 1], frames: s.length };
    fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ name, real: REAL, query: q, play, errs, ...rest }, null, 1));
    console.log(name, sec(), `${m.W}x${m.H} ${m.tier}`, 'play', JSON.stringify(play), 'frozen', m.draws, 'active', m.active, JSON.stringify(m.targets), JSON.stringify(m.torn ?? {}), JSON.stringify((({ on, off, diff, again, set, setStats, steady, close }) => ({ on, off, diff, again, set, setStats, steady, close }))(m as never)), errs.length ? JSON.stringify(errs.slice(0, 3)) : '');
  } catch (e) { console.log(name, 'FAILED', sec(), String((e as Error).message).slice(0, 300)); }
  await ctx.close();
}
await b.close(); process.exit(0);
