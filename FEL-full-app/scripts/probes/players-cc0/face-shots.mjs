// face-shots — the players-cc0 lane's evidence (2026-12-07): art-plan's art-shots (the real mode on the hoops-gap rig, the game's own
// light and post, the two device profiles, a frozen frame with the game camera parked on a body) plus, with STRIP=1, two strips of the
// hero's face: a blink, and a shout (as on a make). For the strips the game's clock is held at 33 ms a frame while the face plays.
// Read-only: nothing written but JPGs and a JSON.
//
//   node scripts/probes/hoops-gap/build.mjs <site> art --dev
//   PORT=3955 QS='art.faceRig=0&art.faceLife=0' /home/user/wt/gate-run.sh 890 node scripts/probes/players-cc0/face-shots.mjs <site> <outDir> onevone desktop,phone
//   STRIP=1 PORT=3955 /home/user/wt/gate-run.sh 890 node scripts/probes/players-cc0/face-shots.mjs <site> <outDir> onevone desktop
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RIG = path.join(HERE, '../art-plan');

/** Pure: the camera spot `dist` metres in front of `at` along the flattened toe direction, turned `azDeg` round the up axis. */
export function frontSpot(at, ankle, toe, dist, azDeg = 0, lift = 0) {
  let fx = toe.x - ankle.x, fz = toe.z - ankle.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  const a = (azDeg * Math.PI) / 180; const rx = fx * Math.cos(a) - fz * Math.sin(a), rz = fx * Math.sin(a) + fz * Math.cos(a);
  return { x: at.x + rx * dist, y: at.y + lift, z: at.z + rz * dist };
}

if (false) {
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const s1 = frontSpot({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0.1, z: 0 }, { x: 0, y: 0.05, z: 0.15 }, 0.75);
  const s2 = frontSpot({ x: 1, y: 1.6, z: 1 }, { x: 1, y: 0.1, z: 1 }, { x: 1.2, y: 0.05, z: 1 }, 2, 90);
  const checks = [['+z feet → camera at +z', near(s1.x, 0) && near(s1.z, 0.75) && near(s1.y, 1.6)], ['+x feet turned 90° → +z', near(s2.x, 1) && near(s2.z, 3)]];
  const bad = checks.filter(([, ok]) => !ok);
  console.log(bad.length ? `SELFTEST FAIL: ${bad.map(([n]) => n).join(', ')}` : `SELFTEST PASS (${checks.length} checks)`);
  process.exit(bad.length ? 1 : 0);
}

const [site, out, MODE = 'onevone', profArg = 'desktop,phone'] = process.argv.slice(2);
if (!site || !out) { console.error('usage: art-shots.mjs <siteDir> <outDir> [mode] [desktop,phone]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3955';
const TAG = process.env.BUNDLE ?? 'art';
const { chromium } = await import('playwright-core');
const exe = process.env.CHROMIUM_EXE ?? (() => { const r = '/opt/pw-browsers'; const d = fs.readdirSync(r).filter((x) => /^chromium-\d+$/.test(x)).sort().pop(); return `${r}/${d}/chrome-linux64/chrome`; })();

const srv = spawn(process.execPath, [path.join(RIG, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));

const PROFILES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'] });
const report = { mode: MODE, at: new Date().toISOString(), profiles: {} };
for (const prof of profArg.split(',')) {
  const T0 = Date.now(); const say = (m) => console.log(`[${MODE} ${prof} ${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
  const ctx = await browser.newContext(PROFILES[prof]);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const tierLine = [], artLines = []; page.on('console', (m) => { const t = m.text(); if (/^\[FEL-TIER\]/.test(t)) tierLine.push(t.slice(0, 160)); if (/^\[FEL-(ACC|SKIN|ART)\]/.test(t) && artLines.length < 60) artLines.push(t.slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${PORT}/${TAG}.html?mode=${MODE}&tier=pro&perf=off${process.env.QS ? '&' + encodeURI(process.env.QS) : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  let ok = false;
  for (let i = 0; i < 600; i++) { const ph = await ev(() => [window.__phase, window.__err, !!window.__FEL_DEV__?.scene]).catch(() => null); if (ph?.[1]) { say('error ' + ph[1]); break; } if (ph && (ph[0] === 'ready' || ph[0] === 'playing') && ph[2]) { ok = true; break; } await new Promise((r) => setTimeout(r, 500)); }
  if (!ok) { say('never ready'); report.profiles[prof] = { error: 'never ready', errs }; await ctx.close(); continue; }
  // settle: the mesh count unchanged for 4 s
  for (let i = 0, last = -1, st = 0; i < 120 && st < 8; i++) { const n = await ev(() => window.__FEL_DEV__.scene.meshes.length); st = n === last ? st + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 500)); }
  say('ready; START');
  for (let i = 0; i < 10; i++) { const ph = await ev(() => window.__phase); if (ph === 'playing') break; await ev(() => { window.__bus?.emit({ t: 'button', btn: 'START', pressed: true }); window.__bus?.emit({ t: 'button', btn: 'START', pressed: false }); }); await new Promise((r) => setTimeout(r, 1500)); }
  await new Promise((r) => setTimeout(r, Number(process.env.PLAY_MS ?? 14000)));   // past the intro's letterbox
  const shots = {};
  const counts = await ev(() => {
    const s = window.__FEL_DEV__.scene; const e = s.getEngine();
    let texB = 0; for (const t of e.getLoadedTexturesCache?.() ?? []) { const w = t.width || 0, h = t.height || 0; texB += w * h * 4 * (t.isCube ? 6 : 1) * (t.generateMipMaps ? 1.33 : 1); }
    const h = window.__FEL_HITCH__?.report?.() ?? null;
    return { activeMeshes: s.getActiveMeshes().length, drawCalls: e._drawCalls?.current ?? null, textureMB: +(texB / 1048576).toFixed(1), hitch: h ? { compiles: h.compiles, afterIntro: h.afterIntro, introDone: h.introDone } : null, prePass: !!s.prePassRenderer?.enabled, faces: (s.metadata?.felFaceLife ?? []).length, faceParts: s.meshes.filter((m) => m.metadata?.felFacePart && m.isEnabled()).length, faceTris: s.meshes.filter((m) => m.metadata?.felFacePart).reduce((a, m) => a + m.getTotalIndices() / 3, 0), ink: s.meshes.filter((m) => m.renderOutline && m.skeleton && m.isEnabled()).slice(0, 40).map((m) => `${m.name}${m.layerMask === 0 ? '(hidden)' : ''}:${m.outlineWidth.toFixed(4)}`), eyes: (s.metadata?.felEyeLife ?? []).map((h) => ({ u: +h.gaze.u.toFixed(3), v: +h.gaze.v.toFixed(3), at: [h.at.x, h.at.y, h.at.z].map((x) => +x.toFixed(2)) })) };
  }).catch((e) => ({ error: String(e).slice(0, 160) }));
  say('counts ' + JSON.stringify(counts));
  // A running game on SwiftShader under a loaded machine never leaves the compositor a quiet moment, and the screenshot timed out
  // (30 s) on the first try. So the loop stops BEFORE any still: each still is rendered by hand, then taken with a long timeout.
  const shoot = async (name) => { if (process.env.SHOTS === '0' && name !== 'court') return; const f = path.join(out, `${MODE}-${prof}-${name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 85, timeout: 240000 }); shots[name] = path.basename(f); say('shot ' + name); };
  await ev(() => { const s = window.__FEL_DEV__.scene; s.getEngine().stopRenderLoop(); s.render(); s.render(); });
  // art-p1: the frozen court frame rendered 8 times by hand, timed (SwiftShader: a CPU rasteriser, so a RELATIVE cost between two runs
  // of the same frame — an A/B — never a GPU number), and the draws of one such frame
  counts.frozen = await ev(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); const t = []; for (let i = 0; i < 8; i++) { const a = performance.now(); s.render(); e.flushFramebuffer?.(); e._gl?.finish?.(); t.push(performance.now() - a); } t.sort((x, y) => x - y); return { renderMsMedian: +t[4].toFixed(1), renderMsMin: +t[0].toFixed(1), drawCalls: e._drawCalls?.current ?? null, activeMeshes: s.getActiveMeshes().length }; }).catch((e) => ({ error: String(e).slice(0, 120) }));
  say('frozen ' + JSON.stringify(counts.frozen));
  await shoot('court');
  // freeze the frame: the loop is stopped; each still is rendered by hand with the game camera parked by an observer added LAST
  // (it runs after the camera director's), so nothing of the game moves between the stills
  const info = await ev(() => {
    const D = window.__FEL_DEV__; const s = D.scene;
    // Bones are found through the skeletons (a glTF body's joint nodes need not sit under the node the mode calls its root; the
    // first try looked for them by name under the hero node and found none).
    const P = (v) => (v ? { x: v.x, y: v.y, z: v.z } : null);
    const boneAt = (sk, mesh, name) => { const b = sk.bones.find((x) => x.name === name || x.name === `mixamorig:${name}`); if (!b) return null; const tn = b.getTransformNode(); if (tn) { tn.computeWorldMatrix(true); return P(tn.getAbsolutePosition()); } return P(b.getAbsolutePosition(mesh)); };
    // which body: the skeleton whose hips stand nearest the node the mode names (its hero node; the 1v1 rival's root), so two bodies
    // under one mode root are still told apart. The distance is reported, so a wrong match shows in the JSON.
    const all = [];
    for (const sk of s.skeletons) {
      if (!sk.bones.some((b) => /(^|:)Head$/.test(b.name))) continue;
      const mesh = s.meshes.find((m) => m.skeleton === sk && m.isEnabled());
      if (!mesh) continue; mesh.computeWorldMatrix(true);
      all.push({ idx: all.length, head: boneAt(sk, mesh, 'Head'), hips: boneAt(sk, mesh, 'Hips'), ankle: boneAt(sk, mesh, 'LeftFoot'), toe: boneAt(sk, mesh, 'LeftToeBase'), skeleton: sk.name, mesh: mesh.name });
    }
    const nearest = (n) => { if (!n) return null; n.computeWorldMatrix(true); const p = n.getAbsolutePosition(); let best = null, bd = Infinity; for (const c of all) { if (!c.hips) continue; const d = Math.hypot(c.hips.x - p.x, c.hips.z - p.z); if (d < bd) { bd = d; best = c; } } return best ? { ...best, dist: +bd.toFixed(3) } : null; };
    const heroNode = D.hero?.() ?? null; const foeNode = s.metadata?.onevone?.foeRoot ?? null;
    const heroB = nearest(heroNode), foeB = nearest(foeNode);
    const cam = s.activeCamera;
    return { hero: heroB, foe: foeB && foeB.idx !== heroB?.idx ? foeB : null, skeletons: all.length, cam: { type: cam.getClassName(), fov: cam.fov, minZ: cam.minZ } };
  });
  say('bodies ' + JSON.stringify(info).slice(0, 300));
  const park = async (spot, target) => ev(([p, t]) => {
    const s = window.__FEL_DEV__.scene; const cam = s.activeCamera; const V = cam.position.constructor;
    if (window.__ART_OBS) s.onBeforeRenderObservable.remove(window.__ART_OBS);
    const set = () => { const tp = new V(t.x, t.y, t.z), pp = new V(p.x, p.y, p.z); if (cam.setPosition && cam.getClassName() === 'ArcRotateCamera') { cam.setTarget(tp); cam.setPosition(pp); } else { cam.position.copyFrom(pp); cam.setTarget?.(tp); } cam.minZ = Math.min(cam.minZ, 0.05); };
    window.__ART_OBS = s.onBeforeRenderObservable.add(set);
    for (let i = 0; i < 4; i++) s.render();
    return true;
  }, [spot, target]);
  const H = info.hero;
  if (H?.head && H.ankle && H.toe) {
    const face = { x: H.head.x, y: H.head.y + 0.06, z: H.head.z };
    await park(frontSpot(face, H.ankle, H.toe, 0.75), face); await shoot('face');
    await park(frontSpot(face, H.ankle, H.toe, 0.75, 35), face); await shoot('face34');
    const mid = { x: H.hips.x, y: (H.head.y + 0.05) / 2 + 0.02, z: H.hips.z };
    await park(frontSpot(mid, H.ankle, H.toe, prof === 'phone' ? 3.4 : 3.0, 15, 0.1), mid); await shoot('body');
  } else say('no hero bones ' + JSON.stringify(H));
  const F = info.foe;
  if (F?.head && F.ankle && F.toe) { const face = { x: F.head.x, y: F.head.y + 0.06, z: F.head.z }; await park(frontSpot(face, F.ankle, F.toe, 0.75, 10), face); await shoot('rival-face'); }

  // ── the strips (desktop): the hero's face, the game clock held, a blink then a shout ──
  if (process.env.STRIP && prof === (process.env.STRIP_ON ?? 'desktop') && H?.head && H.ankle && H.toe) {
    const face = { x: H.head.x, y: H.head.y + 0.05, z: H.head.z };
    await park(frontSpot(face, H.ankle, H.toe, 0.62, 12), face);
    const strip = async (name, kick, frames, every) => {
      const urls = await ev(([skName, kick, frames, every]) => {
        const s = window.__FEL_DEV__.scene; const e = s.getEngine(); const c = e.getRenderingCanvas();
        const sk = s.skeletons.find((x) => x.name === skName);
        const faces = s.metadata?.felFaceLife ?? []; const h = faces.find((f) => sk && f.skeletonId === sk.uniqueId) ?? faces[0];
        if (!h) return { error: 'no face' };
        const keep = e.getDeltaTime;
        e.getDeltaTime = () => 33.3; s.render();
        if (kick === 'blink') h.blinkNow(); else h.play(kick);
        const out = [];
        // one render per picture, the clock stepped `every` × 33 ms between them (the face's own step is capped at 0.25 s)
        e.getDeltaTime = () => 33.3 * every;
        for (let i = 0; i < frames; i++) { s.render(); out.push(c.toDataURL('image/jpeg', 0.88)); }
        e.getDeltaTime = keep;
        return { out, blinks: h.blinks, playing: h.playing };
      }, [info.hero.skeleton, kick, frames, every]);
      if (urls.error) { say('strip ' + name + ' ' + urls.error); return; }
      urls.out.forEach((u, k) => fs.writeFileSync(path.join(out, `${MODE}-${prof}-strip-${name}-${String(k).padStart(2, '0')}.jpg`), Buffer.from(u.split(',')[1], 'base64')));
      say(`strip ${name}: ${urls.out.length} frames`);
    };
    await strip('blink', 'blink', 8, 1);        // 33 ms apart: the whole blink (~0.24 s)
    await strip('shout', 'shout', 12, 7);       // every 0.23 s over 2.8 s: the shout, then the smile
  }
  report.profiles[prof] = { tier: tierLine, art: artLines, qs: process.env.QS ?? '', counts, info, shots, errs: errs.slice(0, 5), wallS: Math.round((Date.now() - T0) / 1000) };
  await ctx.close();
}
await browser.close(); stop();
fs.writeFileSync(path.join(out, `${MODE}-shots.json`), JSON.stringify(report, null, 1));
console.log('wrote', path.join(out, `${MODE}-shots.json`));
