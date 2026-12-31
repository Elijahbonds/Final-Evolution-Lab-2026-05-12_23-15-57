// cloth-bar: the clothes in motion: one mode played by a fake pad on the 1/60 s clock, a picture every few seconds of game time (and at every replay), nobody frozen.
//   PAGE=… MODE=dunk PROFILE=portrait|desktop QUERY='&body=male' SHOTS=12 EVERY=2 OUT=<dir> npx tsx scripts/probes/cloth-bar/walk.mts   → <dir>/<mode>-<profile>-NN.jpg and a sheet
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import sharp from 'sharp';
import { chromiumExe } from '../_chromium.mts';
const { PAGE = 'http://127.0.0.1:4007/zone.html', MODE = 'onevone', PROFILE = 'portrait', QUERY = '', OUT = '/tmp/cloth-walk', FEEL = '' } = process.env, N = Number(process.env.SHOTS ?? 12), EVERY = Number(process.env.EVERY ?? 2), phone = PROFILE !== 'desktop';
const INIT = `(() => { window.__name = (f) => f; const rn = performance.now.bind(performance); let vt = rn(), last = -1, on = false; const raf = window.requestAnimationFrame.bind(window);
  performance.now = () => (on ? vt : rn()); window.__clock = () => { vt = rn(); on = true; }; window.requestAnimationFrame = (cb) => raf((ts) => { if (on && ts !== last) { last = ts; vt += 1000 / 60; } cb(on ? vt : ts); });
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }; window.__PAD = pad; navigator.getGamepads = () => [pad]; })()`;
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage(); await p.addInitScript({ content: INIT }); p.setDefaultTimeout(240000); fs.mkdirSync(OUT, { recursive: true });
// RIVAL=nyx: every rival is that one, with their own clothes and gi
if (process.env.RIVAL) for (const dir of ['models/rivals', 'models/kits/sets/rivals']) await p.route(new RegExp(`/${dir}/[a-z]+\\.[a-z0-9.]*glb`), (r) => { const f = `public/${dir}/${new URL(r.request().url()).pathname.split('/').pop()!.replace(/^[a-z]+/, process.env.RIVAL!)}`; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'model/gltf-binary' }) : r.continue(); });
const errors: string[] = []; p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
await p.goto(`${PAGE}?mode=${MODE}&perf=off${phone ? '&tier=mobile' : ''}${QUERY}${FEEL ? `&feel=${encodeURIComponent(FEEL)}` : ''}`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => (window as unknown as { __phase?: string }).__phase === 'playing', null, { polling: 300 }); await p.waitForTimeout(2500);
await p.evaluate(`(() => { window.__clock(); const e = window.__FEL_DEV__.scene.getEngine(), t0 = performance.now(), P = window.__PAD, ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: P }); window.dispatchEvent(ev); window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * 5);
  e.onEndFrameObservable.add(() => { const g = window.__g = (performance.now() - t0) / 1000; P.axes[0] = Math.sin(g * .7) * .8; P.axes[1] = -.6 + Math.cos(g * .5) * .3; const a = (g % 1.5) < .5; for (const [i, on] of [[0, a], [2, (g % 5) > 4.6], [7, g % 4 > 1]]) { P.buttons[i].pressed = on; P.buttons[i].value = on ? 1 : 0; } P.timestamp = performance.now(); }); })()`);
// DUMP=<file>: no pictures, but the player's bones as they stand in play (clips and everything the game adds on top), eight times a game second, the format of poses.js
if (process.env.DUMP) {
  await p.evaluate(`(() => { const s = window.__FEL_DEV__.scene, r = window.__LODAB.recs.find((q) => q.body.__fel.role === 'player'), B = r.body.skeleton.bones.map((b) => [b.name, b.getTransformNode()]), o = window.__dump = {}; let last = -1; s.onAfterRenderObservable.add(() => { const g = window.__g || 0; if (g < last + .125) return; last = g; o['live_${MODE}@' + g.toFixed(2)] = Object.fromEntries(B.map(([k, n]) => [k, (n.rotationQuaternion ?? n.rotation.toQuaternion()).asArray().map((x) => Math.round(x * 1e4) / 1e4)])); }); })()`);
  await p.waitForFunction((n) => ((window as any).__g ?? 0) > n, N, { polling: 1000, timeout: 1200000 }); fs.writeFileSync(process.env.DUMP, JSON.stringify(await p.evaluate('JSON.stringify(window.__dump)')) + '\n'); console.log('errors', errors); await b.close(); process.exit(0);
}
const REPLAY = Number(process.env.REPLAY ?? 0); let asked = false;   // REPLAY=<game s>: ask the mode's own replay director for the last three seconds then, and picture that
const pics: Buffer[] = []; let next = 1, said = 0;
for (let i = 0; pics.length < N && i < 4000; i++) {
  const [g, replay] = await p.evaluate(() => [(window as any).__g ?? 0, !!(window as any).__FEL_DEV__?.scene?.metadata?.felReplay?.director?.playing] as [number, boolean]);
  if (REPLAY && !asked && g >= REPLAY) { asked = true; next = g + 1e6; await p.evaluate('void window.__FEL_DEV__.scene.metadata.felReplay.director.play({ lastSeconds: 3 })'); continue; }
  if (REPLAY && asked && !replay && said) break;
  if (g >= next || (replay && g > said + (REPLAY ? 0.35 : 0.7))) {
    if (replay) said = g; next = Math.max(next, g) + (g >= next ? EVERY : 0);
    const snap = (): Promise<string> => p.evaluate(`(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(), c = e.getRenderingCanvas(), h = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw); e.beginFrame(); s.render(); e.endFrame(); const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); const u = k.toDataURL('image/jpeg', .9); e.setHardwareScalingLevel(h); return u; })()`) as Promise<string>;
    const url = await snap();
    // ALTS='{"name":"js on M, the materials of every gi"}' (ALTJS=<file>): the same moment again, once for each, for a fault that must be pinned to one cause
    if (process.env.ALTJS && !replay) for (const [name, js] of Object.entries(JSON.parse(fs.readFileSync(process.env.ALTJS, 'utf8')) as Record<string, string>)) { await p.evaluate(`(() => { const s = window.__FEL_DEV__.scene, M = [...new Set(s.meshes.filter((m) => m.metadata && m.metadata.felTailored && m.material).map((m) => m.material))]; ${js} })()`); await p.waitForTimeout(900); fs.writeFileSync(`${OUT}/${String(pics.length).padStart(2, '0')}-${name}.jpg`, Buffer.from((await snap()).split(',')[1], 'base64')); }
    const img = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(`${OUT}/${MODE}-${PROFILE}-${String(pics.length).padStart(2, '0')}${replay ? '-replay' : ''}.jpg`, img); pics.push(img); console.log(MODE, PROFILE, pics.length, 'game s', g.toFixed(1), replay ? 'REPLAY' : '');
  } else await p.waitForTimeout(120);
}
const w = phone ? 300 : 560, cells = await Promise.all(pics.map((q) => sharp(q).resize({ width: w }).toBuffer())), h = Math.max(...await Promise.all(cells.map(async (c) => (await sharp(c).metadata()).height!))), cols = phone ? 6 : 3;
await sharp({ create: { width: cols * w, height: Math.ceil(cells.length / cols) * h, channels: 3, background: '#111' } }).composite(cells.map((input, k) => ({ input, left: (k % cols) * w, top: Math.floor(k / cols) * h }))).jpeg({ quality: 82 }).toFile(`${OUT}/${MODE}-${PROFILE}-sheet.jpg`);
console.log('errors', errors); await b.close(); process.exit(0);
