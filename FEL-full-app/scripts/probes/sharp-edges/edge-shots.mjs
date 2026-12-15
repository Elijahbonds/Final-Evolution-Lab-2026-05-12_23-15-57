// edge-shots — the edges at the PLAY camera, zoomed, for lane/sharp-edges (owner 2026-12-07: "Sharper edges: smooth the jagged
// edges on hair, jerseys and outlines (better anti-aliasing), and sharper textures on phones").
//
// It drives the hoops-gap rig (scripts/probes/hoops-gap/build.mjs's dev bundle of the REAL mode through runMode, served by
// hoops-gap/serve.mjs), as art-plan/art-shots.mjs does, and adds what an edge A/B needs:
//   - the SAME frozen frame drawn once per variant, in one page: the loop is stopped, and each variant is applied at runtime
//     through the dev seam `window.__FEL_EDGES__.apply({...})` (lib/babylon/scene/renderEdges.ts; dev bundles only), then drawn;
//     so before and after differ only by the edge settings, never by the game's moment;
//   - four crops at the play camera, found by projecting the scene (never fixed pixels): the hero's hair (the Head bone), the
//     hero's jersey (the chest), the rim, and the court's lines (the floor 4.2 m out from the rim toward the camera);
//   - each crop's edge numbers (look-venues/edges.mjs's metric: hard steps of 64+ per 10k pixel pairs, the detail energy, and the
//     hard steps' share of it), and the frozen frame's draw time (8 draws, median and worst; SwiftShader is a CPU rasteriser, so
//     a RELATIVE cost between variants of the same frame, never a GPU number).
//
//   node scripts/probes/hoops-gap/build.mjs <site> edges --dev
//   PORT=3937 /home/user/wt/gate-run.sh 890 node scripts/probes/sharp-edges/edge-shots.mjs <site> <outDir> onevone desktop,phone
// env: QS=<extra query>  VARIANTS='{"off":{...},"on":{...}}' (default: one variant "as-loaded", nothing applied)
//      PLAY_MS (default 14000)  BUNDLE (default edges)  TAG (a file prefix, e.g. run1)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const sharp = require('sharp');

const [site, out, MODE = 'onevone', profArg = 'desktop,phone'] = process.argv.slice(2);
if (!site || !out) { console.error('usage: edge-shots.mjs <siteDir> <outDir> [mode] [desktop,phone]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3937';
const BUNDLE = process.env.BUNDLE ?? 'edges';
const TAG = process.env.TAG ? `${process.env.TAG}-` : '';
const VARIANTS = process.env.VARIANTS ? JSON.parse(process.env.VARIANTS) : { 'as-loaded': null };
const { chromium } = await import('playwright-core');
const exe = process.env.CHROMIUM_EXE ?? (() => { const r = '/opt/pw-browsers'; const d = fs.readdirSync(r).filter((x) => /^chromium-\d+$/.test(x)).sort().pop(); return `${r}/${d}/chrome-linux64/chrome`; })();

const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));

/** look-venues/edges.mjs's metric on a raw RGB(A) buffer. */
export function edgeNumbers(buf, w, h, ch) {
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = 0.299 * buf[i * ch] + 0.587 * buf[i * ch + 1] + 0.114 * buf[i * ch + 2];
  let hard = 0, energy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = L[y * w + x];
    if (x + 1 < w) { const d = Math.abs(L[y * w + x + 1] - v); if (d >= 64) hard++; if (d >= 8) energy += d; }
    if (y + 1 < h) { const d = Math.abs(L[(y + 1) * w + x] - v); if (d >= 64) hard++; if (d >= 8) energy += d; }
  }
  const px = w * h;
  return { hardPer10k: +(hard / px * 1e4).toFixed(1), energyPerPx: +(energy / px).toFixed(2), hardSharePct: +(hard * 64 / Math.max(1, energy) * 100).toFixed(2) };
}

const PROFILES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  sideways: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'] });
const report = { mode: MODE, at: new Date().toISOString(), qs: process.env.QS ?? '', profiles: {} };
for (const prof of profArg.split(',')) {
  const T0 = Date.now(); const say = (m) => console.log(`[${MODE} ${prof} ${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
  const ctx = await browser.newContext(PROFILES[prof]);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const logs = []; page.on('console', (m) => { const t = m.text(); if (/^\[FEL-(TIER|EDGES|SKIN|CANVAS)\]/.test(t) && logs.length < 40) logs.push(t.slice(0, 220)); });
  await page.goto(`http://127.0.0.1:${PORT}/${BUNDLE}.html?mode=${MODE}&tier=pro&perf=off${process.env.QS ? '&' + encodeURI(process.env.QS) : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  let ok = false;
  for (let i = 0; i < 600; i++) { const ph = await ev(() => [window.__phase, window.__err, !!window.__FEL_DEV__?.scene]).catch(() => null); if (ph?.[1]) { say('error ' + ph[1]); break; } if (ph && (ph[0] === 'ready' || ph[0] === 'playing') && ph[2]) { ok = true; break; } await new Promise((r) => setTimeout(r, 500)); }
  if (!ok) { say('never ready'); report.profiles[prof] = { error: 'never ready', errs, logs }; await ctx.close(); continue; }
  for (let i = 0, last = -1, st = 0; i < 120 && st < 8; i++) { const n = await ev(() => window.__FEL_DEV__.scene.meshes.length); st = n === last ? st + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 500)); }
  say('ready; START');
  for (let i = 0; i < 10; i++) { const ph = await ev(() => window.__phase); if (ph === 'playing') break; await ev(() => { window.__bus?.emit({ t: 'button', btn: 'START', pressed: true }); window.__bus?.emit({ t: 'button', btn: 'START', pressed: false }); }); await new Promise((r) => setTimeout(r, 1500)); }
  await new Promise((r) => setTimeout(r, Number(process.env.PLAY_MS ?? 14000)));
  await ev(() => { const s = window.__FEL_DEV__.scene; s.getEngine().stopRenderLoop(); s.render(); s.render(); });
  // what the frame's anti-aliasing really is: the pipeline's samples, the pre-pass target's (art.skinScatter), FXAA, sharpen
  const state = () => ev(() => {
    const s = window.__FEL_DEV__.scene; const e = s.getEngine(); const cam = s.activeCamera;
    const pps = (cam?._postProcesses ?? []).filter(Boolean).map((p) => `${p.name}:${p.samples ?? 1}`);
    const pp = s.prePassRenderer; const rt = pp?.defaultRT?.renderTarget;
    const pipe = s.postProcessRenderPipelineManager.supportedPipelines.map((p) => ({ name: p._name ?? p.name, samples: p.samples, fxaa: p.fxaaEnabled, sharpen: p.sharpenEnabled, edge: p.sharpen?.edgeAmount }));
    return { hw: e.getHardwareScalingLevel(), size: [e.getRenderWidth(), e.getRenderHeight()], maxMSAA: e.getCaps().maxMSAASamples, pps, pipe,
      prePass: pp ? { enabled: pp.enabled, samples: pp.samples, msaaFb: !!rt?._MSAAFramebuffer, rtSamples: rt?.samples } : null,
      edges: window.__FEL_EDGES__?.state?.() ?? null };
  });
  // PARK=<metres>: a close-up instead of the play camera — the game camera parked that far in front of the hero's head (the front read
  // off the feet, as art-plan/art-shots.mjs does), held by an observer added last, so the hair is big enough to judge
  if (process.env.PARK) {
    const parked = await ev((dist) => {
      const D = window.__FEL_DEV__; const s = D.scene; const cam = s.activeCamera; const V = cam.position.constructor;
      const heroNode = D.hero?.(); if (!heroNode) return 'no hero'; heroNode.computeWorldMatrix(true); const hp = heroNode.getAbsolutePosition();
      let best = null, bd = Infinity;
      for (const sk of s.skeletons) {
        const get = (n) => { const b = sk.bones.find((x) => x.name === n || x.name === `mixamorig:${n}`); const tn = b?.getTransformNode(); if (!tn) return null; tn.computeWorldMatrix(true); return tn.getAbsolutePosition().clone(); };
        const head = get('Head'), ankle = get('LeftFoot'), toe = get('LeftToeBase'); if (!head || !ankle || !toe) continue;
        const d = Math.hypot(head.x - hp.x, head.z - hp.z); if (d < bd) { bd = d; best = { head, ankle, toe }; }
      }
      if (!best) return 'no bones';
      let fx = best.toe.x - best.ankle.x, fz = best.toe.z - best.ankle.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
      const a = 0.6; const rx = fx * Math.cos(a) - fz * Math.sin(a), rz = fx * Math.sin(a) + fz * Math.cos(a);   // 34° round, the hair's side
      const t = new V(best.head.x, best.head.y + 0.08, best.head.z), p = new V(t.x + rx * dist, t.y + 0.15, t.z + rz * dist);
      if (window.__EDGE_OBS) s.onBeforeRenderObservable.remove(window.__EDGE_OBS);
      window.__EDGE_OBS = s.onBeforeRenderObservable.add(() => { cam.position.copyFrom(p); cam.setTarget?.(t); cam.minZ = Math.min(cam.minZ, 0.05); });
      for (let i = 0; i < 4; i++) s.render();
      return 'parked';
    }, Number(process.env.PARK));
    say('park ' + parked);
  }
  // the crop targets, projected through the game camera (CSS px)
  const targets = await ev((rimArg) => {
    const s = window.__FEL_DEV__.scene; const e = s.getEngine(); const cam = s.activeCamera; const V = cam.position.constructor;
    const vp = cam.viewport.toGlobal(e.getRenderWidth(), e.getRenderHeight()); const k = e.getHardwareScalingLevel();
    const proj = (p) => { const q = V.Project(p, s.getTransformMatrix().constructor.Identity(), s.getTransformMatrix(), vp); return { x: +(q.x * k).toFixed(1), y: +(q.y * k).toFixed(1), z: +q.z.toFixed(4) }; };
    const boneWorld = (name) => {
      const heroNode = window.__FEL_DEV__.hero?.(); if (!heroNode) return null; heroNode.computeWorldMatrix(true); const hp = heroNode.getAbsolutePosition();
      let best = null, bd = Infinity;
      for (const sk of s.skeletons) {
        const b = sk.bones.find((x) => x.name === name || x.name === `mixamorig:${name}`); if (!b) continue;
        const mesh = s.meshes.find((m) => m.skeleton === sk && m.isEnabled()); if (!mesh) continue;
        const tn = b.getTransformNode(); let p; if (tn) { tn.computeWorldMatrix(true); p = tn.getAbsolutePosition().clone(); } else p = b.getAbsolutePosition(mesh).clone();
        const d = Math.hypot(p.x - hp.x, p.z - hp.z); if (d < bd) { bd = d; best = p; }
      }
      return best;
    };
    const head = boneWorld('Head'), chest = boneWorld('Spine2') ?? boneWorld('Spine1');
    // the rim: the mode's own rim (1v1: OneVOneMode RIM, (0, 3.05, -0.6), the court's axis +z), or RIM='x,y,z' for another mode;
    // the court's lines: the floor where the free-throw circle meets the lane, away from the players (3 m off the axis, 5.5 m out)
    const rv = (rimArg ?? '0,3.05,-0.6').split(',').map(Number);
    const rim = new V(rv[0], rv[1], rv[2]), rimName = rimArg ? 'RIM env' : 'OneVOneMode.RIM';
    const floor = new V(rim.x - 3.0, 0.02, rim.z + 5.5);
    return { hair: head ? proj(head.add(new V(0, 0.08, 0))) : null, jersey: chest ? proj(chest) : null, rim: rim ? proj(rim) : null, court: floor ? proj(floor) : null, rimName, cssW: e.getRenderWidth() * k, cssH: e.getRenderHeight() * k };
  }, process.env.RIM ?? null);
  say('targets ' + JSON.stringify(targets));
  const dpr = PROFILES[prof].deviceScaleFactor;
  const half = process.env.PARK ? (prof === 'desktop' ? { hair: 110, jersey: 110 } : { hair: 70, jersey: 70 }) : prof === 'desktop' ? { hair: 40, jersey: 56, rim: 56, court: 72 } : { hair: 24, jersey: 32, rim: 36, court: 48 };   // CSS px
  const variants = {};
  for (const [vname, vals] of Object.entries(VARIANTS)) {
    if (vals) { const r = await ev((v) => window.__FEL_EDGES__?.apply?.(v) ?? 'no seam', vals); say(`apply ${vname}: ${JSON.stringify(r)}`); }
    await ev(() => { const s = window.__FEL_DEV__.scene; for (let i = 0; i < 4; i++) s.render(); });
    // three rounds of 8 timed draws of the frozen frame; each round's median, and the worst of the three (the row's "worst of 3")
    const timing = await ev(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); const meds = []; let worst = 0; for (let r = 0; r < 3; r++) { const t = []; for (let i = 0; i < 8; i++) { const a = performance.now(); s.render(); e._gl?.finish?.(); t.push(performance.now() - a); } t.sort((x, y) => x - y); meds.push(+t[4].toFixed(1)); worst = Math.max(worst, t[7]); } return { renderMsMedian: Math.max(...meds), rounds: meds, renderMsWorst: +worst.toFixed(1), drawCalls: e._drawCalls?.current ?? null, activeMeshes: s.getActiveMeshes().length }; });
    const st = await state();
    const full = path.join(out, `${TAG}${MODE}-${prof}-${vname}-full.png`);
    await page.screenshot({ path: full, type: 'png', timeout: 240000 });
    const meta = await sharp(full).metadata();
    const crops = {};
    for (const [k, t] of Object.entries(targets)) {
      if (!t || typeof t !== 'object' || !('x' in t) || t.z < 0 || t.z > 1 || !half[k]) continue;
      const hw = half[k] * dpr; const left = Math.max(0, Math.min(meta.width - 2 * hw, Math.round(t.x * dpr - hw))); const top = Math.max(0, Math.min(meta.height - 2 * hw, Math.round(t.y * dpr - hw)));
      const raw = await sharp(full).extract({ left, top, width: 2 * hw, height: 2 * hw }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const nums = edgeNumbers(raw.data, raw.info.width, raw.info.height, raw.info.channels);
      const zoom = Math.max(1, Math.round(480 / (2 * hw)));
      const f = path.join(out, `${TAG}${MODE}-${prof}-${vname}-${k}.png`);
      await sharp(full).extract({ left, top, width: 2 * hw, height: 2 * hw }).resize({ width: 2 * hw * zoom, kernel: 'nearest' }).png().toFile(f);
      crops[k] = { file: path.basename(f), box: [left, top, 2 * hw, 2 * hw], zoom, ...nums };
    }
    const fj = full.replace(/\.png$/, '.jpg'); await sharp(full).jpeg({ quality: 85 }).toFile(fj); fs.unlinkSync(full);
    variants[vname] = { timing, state: st, crops, full: path.basename(fj) };
    say(`${vname}: ${JSON.stringify(timing)} ${Object.entries(crops).map(([k, c]) => `${k} hard ${c.hardPer10k} share ${c.hardSharePct}%`).join(' · ')}`);
  }
  report.profiles[prof] = { logs, targets, variants, errs: errs.slice(0, 5), wallS: Math.round((Date.now() - T0) / 1000) };
  await ctx.close();
}
await browser.close(); stop();
const jf = path.join(out, `${TAG}${MODE}-edges.json`);
fs.writeFileSync(jf, JSON.stringify(report, null, 1));
console.log('wrote', jf);
