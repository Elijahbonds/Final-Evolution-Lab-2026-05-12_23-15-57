// closeup — the player's face and skin on a phone, ONE frozen frame, drawn once per phone file of the kit body (lane/phone-ktx2, owner
// card v32: art.phoneKtx2 goes on only if "the frozen-frame phone close-up of the player's face and skin is clearly sharper than today").
//
// owner-picks-1208 compared two LOADS (the knob 0 | 1), so the pose differed between the pictures. This draws every candidate in the same
// frame: the 1v1 through the hoops-gap rig (the real mode, runMode; this lane's entry adds Babylon's SceneLoader on the window), on the
// phone profile (mobile tier), played PLAY_MS, the loop stopped, the game camera parked PARK metres in front of the player's head (34°
// round, as sharp-edges/edge-shots.mjs parks it); then for each variant the variant's GLB is loaded into a container (from its bytes, so
// no file name: the phone texture cap never touches it, and the reference keeps its full size) and its maps are put on the player's
// materials by name (`skin (Base Color)` …, the glTF loader's names), the frame drawn and captured. Nothing else changes between them.
//
// CONTROL: the first variant must be the file the player loaded (today: `.mobile.glb`); its swap is drawn and compared with the frame
// as loaded — the pixels must be identical, or the swap itself changes the picture and nothing here is evidence.
//
// Per variant: the face crop (the Head bone) and the head-and-shoulders crop (the Neck bone), each with PSNR against the REFERENCE
// variant (the kit file, desktop's maps; higher = closer to what desktop draws) and the detail energy (look-venues/edges.mjs's metric:
// summed luminance steps ≥ 8 per pixel); the uploaded skin map's size and GL format (the GPU's real choice, e.g. 0x9274 ETC2 RGB).
//
//   node scripts/probes/hoops-gap/build.mjs <site> ktx2 --dev    (with ENTRY=../phone-ktx2/entry.mjs)
//   PORT=3959 /home/user/wt/gate-run.sh 890 node scripts/probes/phone-ktx2/closeup.mjs <site> <outDir> phone
// env: VARIANTS='today=/models/candidates/fel-kit-male.mobile.glb;ref=/models/candidates/fel-kit-male.glb;…' (first = the loaded file;
//      one named `ref` = the reference)  PARK (0.9)  PLAY_MS (6000)  BUNDLE (ktx2)  QS (extra query)  TAG
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const sharp = require('sharp');

const [site, out, profArg = 'phone'] = process.argv.slice(2);
if (!site || !out) { console.error('usage: closeup.mjs <siteDir> <outDir> [phone,sideways]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3959';
const BUNDLE = process.env.BUNDLE ?? 'ktx2';
const TAG = process.env.TAG ? `${process.env.TAG}-` : '';
const PARK = Number(process.env.PARK ?? 0.9);
// a variant: `<name>=<glb url>[+@<skin map url>]` — the GLB's maps put on the player by name, and (with `@`) the skin material's albedo
// replaced by that map (the runtime's skin library map: playerIdentity applySkinMap puts `/models/skins/<tone>-1024.jpg` there on a phone)
const VARIANTS = (process.env.VARIANTS ?? 'today=/models/candidates/fel-kit-male.mobile.glb;ref=/models/candidates/fel-kit-male.glb+@/models/skins/light-male.jpg;etc1s=/models/candidates/fel-kit-male.mobile-ktx2.glb')
  .split(';').filter(Boolean).map((s) => { const [name, spec] = s.split('='); const [url, skin] = spec.split('+@'); return { name, url, skin: skin ?? null }; });
const { chromium } = await import('playwright-core');
const exe = process.env.CHROMIUM_EXE ?? (() => { const r = '/opt/pw-browsers'; const d = fs.readdirSync(r).filter((x) => /^chromium-\d+$/.test(x)).sort().pop(); return `${r}/${d}/chrome-linux64/chrome`; })();

const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));

function energy(buf, w, h, ch) {
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = 0.299 * buf[i * ch] + 0.587 * buf[i * ch + 1] + 0.114 * buf[i * ch + 2];
  let e = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = L[y * w + x];
    if (x + 1 < w) { const d = Math.abs(L[y * w + x + 1] - v); if (d >= 8) e += d; }
    if (y + 1 < h) { const d = Math.abs(L[(y + 1) * w + x] - v); if (d >= 8) e += d; }
  }
  return +(e / (w * h)).toFixed(2);
}
function psnr(a, b) { let se = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; se += d * d; } return se === 0 ? Infinity : +(10 * Math.log10(255 * 255 / (se / a.length))).toFixed(2); }

const PROFILES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  sideways: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'] });
const report = { at: new Date().toISOString(), park: PARK, variants: VARIANTS, profiles: {} };
for (const prof of profArg.split(',')) {
  const T0 = Date.now(); const say = (m) => console.log(`[${prof} ${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
  const ctx = await browser.newContext(PROFILES[prof]);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${PORT}/${BUNDLE}.html?mode=onevone&tier=pro&perf=off${process.env.QS ? '&' + encodeURI(process.env.QS) : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  let ok = false;
  for (let i = 0; i < 600; i++) { const ph = await ev(() => [window.__phase, window.__err, !!window.__FEL_DEV__?.scene]).catch(() => null); if (ph?.[1]) { say('error ' + ph[1]); break; } if (ph && (ph[0] === 'ready' || ph[0] === 'playing') && ph[2]) { ok = true; break; } await new Promise((r) => setTimeout(r, 500)); }
  if (!ok) { say('never ready'); report.profiles[prof] = { error: 'never ready', errs }; await ctx.close(); continue; }
  for (let i = 0, last = -1, st = 0; i < 120 && st < 8; i++) { const n = await ev(() => window.__FEL_DEV__.scene.meshes.length); st = n === last ? st + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 500)); }
  say('ready; START');
  for (let i = 0; i < 10; i++) { const ph = await ev(() => window.__phase); if (ph === 'playing') break; await ev(() => { window.__bus?.emit({ t: 'button', btn: 'START', pressed: true }); window.__bus?.emit({ t: 'button', btn: 'START', pressed: false }); }); await new Promise((r) => setTimeout(r, 1500)); }
  await new Promise((r) => setTimeout(r, Number(process.env.PLAY_MS ?? 6000)));
  // freeze: the loop stopped, every animation group paused where it is (so the extra renders below do not move the body)
  await ev(() => {
    const s = window.__FEL_DEV__.scene; s.getEngine().stopRenderLoop(); for (const g of s.animationGroups) if (g.isPlaying) g.pause(); s.animationsEnabled = false; s.render();
    // the pose held: procedural layers (polish, IK, look-at) run on their own clocks in the frame's observers, so every node's local
    // transform, every bone's local matrix and every morph influence is snapshotted now and put back before each camera render
    const nodes = [...s.transformNodes, ...s.meshes].map((n) => ({ n, p: n.position.clone(), q: n.rotationQuaternion ? n.rotationQuaternion.clone() : null, r: n.rotation.clone(), sc: n.scaling.clone() }));
    const bones = s.skeletons.flatMap((sk) => sk.bones.map((b) => ({ b, m: b.getLocalMatrix().clone() })));
    const morphs = s.meshes.filter((m) => m.morphTargetManager).flatMap((m) => Array.from({ length: m.morphTargetManager.numTargets }, (_, i) => { const t = m.morphTargetManager.getTarget(i); return { t, w: t.influence }; }));
    window.__HOLD_OBS = s.onBeforeCameraRenderObservable.add(() => {
      for (const x of nodes) { x.n.position.copyFrom(x.p); if (x.q) x.n.rotationQuaternion.copyFrom(x.q); else x.n.rotation.copyFrom(x.r); x.n.scaling.copyFrom(x.sc); }
      for (const x of bones) { x.b.getLocalMatrix().copyFrom(x.m); x.b.markAsDirty(); }
      for (const x of morphs) x.t.influence = x.w;
    });
    s.render();
  });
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
    const a = 0.6; const rx = fx * Math.cos(a) - fz * Math.sin(a), rz = fx * Math.sin(a) + fz * Math.cos(a);
    const t = new V(best.head.x, best.head.y - 0.02, best.head.z), p = new V(t.x + rx * dist, t.y + 0.05, t.z + rz * dist);
    window.__PARK_OBS = s.onBeforeRenderObservable.add(() => { cam.position.copyFrom(p); cam.setTarget?.(t); cam.minZ = Math.min(cam.minZ, 0.05); });
    for (let i = 0; i < 4; i++) s.render();
    return 'parked';
  }, PARK);
  say('park ' + parked);
  const loaded = await ev(() => {
    const D = window.__FEL_DEV__; const hero = D.hero(); const seen = new Set(); const out = [];
    for (const m of [hero, ...hero.getChildMeshes(false)]) { const mat = m.material; if (!mat || seen.has(mat)) continue; seen.add(mat); const t = mat.albedoTexture; const it = t?.getInternalTexture?.();
      out.push({ mesh: m.name, mat: mat.name, albedo: t ? t.name : null, url: t?.url ?? null, w: it?.width, h: it?.height, format: it ? '0x' + it.format.toString(16) : null, color: mat.albedoColor ? [mat.albedoColor.r, mat.albedoColor.g, mat.albedoColor.b].map((v) => +v.toFixed(3)) : null }); }
    return out;
  });
  say('as loaded: ' + JSON.stringify(loaded.filter((x) => /skin|eye/i.test(`${x.mat} ${x.albedo}`))));
  // the crops: the Head and the Neck bones projected through the camera (CSS px)
  const targets = await ev(() => {
    const D = window.__FEL_DEV__; const s = D.scene; const e = s.getEngine(); const cam = s.activeCamera; const V = cam.position.constructor;
    const vp = cam.viewport.toGlobal(e.getRenderWidth(), e.getRenderHeight()); const k = e.getHardwareScalingLevel();
    const proj = (p) => { const q = V.Project(p, s.getTransformMatrix().constructor.Identity(), s.getTransformMatrix(), vp); return { x: +(q.x * k).toFixed(1), y: +(q.y * k).toFixed(1), z: +q.z.toFixed(4) }; };
    const heroNode = D.hero(); heroNode.computeWorldMatrix(true); const hp = heroNode.getAbsolutePosition();
    const bone = (name) => { let best = null, bd = Infinity; for (const sk of s.skeletons) { const b = sk.bones.find((x) => x.name === name || x.name === `mixamorig:${name}`); const tn = b?.getTransformNode(); if (!tn) continue; tn.computeWorldMatrix(true); const p = tn.getAbsolutePosition().clone(); const d = Math.hypot(p.x - hp.x, p.z - hp.z); if (d < bd) { bd = d; best = p; } } return best; };
    const head = bone('Head'), neck = bone('Neck');
    return { face: head ? proj(head.add(new V(0, 0.07, 0))) : null, shoulders: neck ? proj(neck) : null };
  });
  say('targets ' + JSON.stringify(targets));
  const dpr = PROFILES[prof].deviceScaleFactor;
  const half = { face: prof === 'phone' ? 95 : 70, shoulders: prof === 'phone' ? 150 : 110 };   // CSS px
  const variants = {};
  const shot = async (vname) => {
    await ev(() => { const s = window.__FEL_DEV__.scene; for (let i = 0; i < 3; i++) s.render(); });
    const full = path.join(out, `${TAG}${prof}-${vname}-full.png`);
    await page.screenshot({ path: full, type: 'png', timeout: 240000 });
    const meta = await sharp(full).metadata();
    const crops = {};
    for (const [k, t] of Object.entries(targets)) {
      if (!t || t.z < 0 || t.z > 1) continue;
      const hw = half[k] * dpr; const left = Math.max(0, Math.min(meta.width - 2 * hw, Math.round(t.x * dpr - hw))); const top = Math.max(0, Math.min(meta.height - 2 * hw, Math.round(t.y * dpr - hw)));
      const raw = await sharp(full).extract({ left, top, width: 2 * hw, height: 2 * hw }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const f = path.join(out, `${TAG}${prof}-${vname}-${k}.png`);
      await sharp(full).extract({ left, top, width: 2 * hw, height: 2 * hw }).png().toFile(f);
      crops[k] = { file: path.basename(f), box: [left, top, 2 * hw, 2 * hw], energyPerPx: energy(raw.data, raw.info.width, raw.info.height, raw.info.channels), raw: raw.data };
    }
    const fj = full.replace(/\.png$/, '.jpg'); await sharp(full).jpeg({ quality: 88 }).toFile(fj); fs.unlinkSync(full);
    return { crops, full: path.basename(fj) };
  };
  const asLoaded = await shot('as-loaded');
  for (const v of VARIANTS) {
    const r = await ev(async ({ url, skin: skinUrl }) => {
      const D = window.__FEL_DEV__; const s = D.scene; const L = window.__KTX2_PROBE.SceneLoader;
      const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
      const c = await L.LoadAssetContainerAsync('', buf, s, undefined, '.glb');
      // wait for every map of the container to be uploaded
      for (let i = 0; i < 400 && c.textures.some((t) => !t.isReady()); i++) await new Promise((res) => setTimeout(res, 50));
      const byName = new Map(c.textures.map((t) => [t.name, t]));
      const hero = D.hero(); const meshes = [hero, ...hero.getChildMeshes(false)].filter((m) => m.material);
      const SLOTS = ['albedoTexture', 'bumpTexture', 'metallicTexture', 'ambientTexture', 'emissiveTexture', 'opacityTexture', 'diffuseTexture'];
      let swapped = 0; const seen = new Set(); const skin = [];
      for (const m of meshes) {
        const mats = m.material.subMaterials ? m.material.subMaterials.filter(Boolean) : [m.material];
        for (const mat of mats) {
          if (seen.has(mat)) continue; seen.add(mat);
          window.__ORIG ??= new Map();
          if (!window.__ORIG.has(mat)) window.__ORIG.set(mat, Object.fromEntries(SLOTS.map((k) => [k, mat[k]])));
          const orig = window.__ORIG.get(mat);
          for (const k of SLOTS) {
            const o = orig[k]; if (!o || !o.name) continue;
            const n = byName.get(o.name); if (!n) continue;
            n.coordinatesIndex = o.coordinatesIndex; n.level = o.level; if (o.uScale !== undefined) { n.uScale = o.uScale; n.vScale = o.vScale; n.uOffset = o.uOffset; n.vOffset = o.vOffset; }
            mat[k] = n; swapped++;
            if (/^skin/.test(o.name) && k === 'albedoTexture') { const it = n.getInternalTexture(); skin.push({ name: n.name, w: it?.width, h: it?.height, format: '0x' + (it?.format ?? 0).toString(16), mips: !!it?.generateMipMaps }); }
          }
        }
      }
      window.__CONTAINERS ??= []; window.__CONTAINERS.push(c);
      // the skin material (the runtime's skin library map on it): back to the as-loaded map, or to the variant's own
      for (const mat of seen) {
        if (!/skin/i.test(mat.name)) continue;
        const o = window.__ORIG.get(mat).albedoTexture; if (!o) continue;
        let t = o;
        if (skinUrl) { window.__SKINS ??= new Map(); t = window.__SKINS.get(skinUrl); if (!t) { t = new o.constructor(skinUrl, s, false, o.invertY, o.samplingMode); window.__SKINS.set(skinUrl, t); }
          for (let i = 0; i < 400 && !t.isReady(); i++) await new Promise((res) => setTimeout(res, 50)); t.coordinatesIndex = o.coordinatesIndex; }
        mat.albedoTexture = t; const it = t.getInternalTexture();
        skin.push({ mat: mat.name, name: t.name, w: it?.width, h: it?.height, format: '0x' + (it?.format ?? 0).toString(16) });
      }
      return { swapped, skin, textures: c.textures.length };
    }, v);
    say(`${v.name} (${v.url}): ${JSON.stringify(r)}`);
    variants[v.name] = { ...(await shot(v.name)), swap: r };
  }
  // the control: the loaded file's maps put back by the swap draw the frame exactly as loaded
  const first = VARIANTS[0].name;
  const control = Object.fromEntries(Object.keys(asLoaded.crops).map((k) => [k, psnr(asLoaded.crops[k].raw, variants[first].crops[k].raw)]));
  say(`control (${first} swapped in vs as loaded): ${JSON.stringify(control)} (Infinity = identical)`);
  // each variant against the reference
  const refV = variants.ref;
  for (const [vname, v] of Object.entries(variants)) for (const [k, c] of Object.entries(v.crops)) c.psnrVsRef = refV ? psnr(c.raw, refV.crops[k].raw) : null;
  for (const [vname, v] of Object.entries(variants)) say(`${vname}: ${Object.entries(v.crops).map(([k, c]) => `${k} energy ${c.energyPerPx} PSNR-vs-ref ${c.psnrVsRef}`).join(' · ')}`);
  const strip = (v) => ({ ...v, crops: Object.fromEntries(Object.entries(v.crops).map(([k, c]) => [k, { ...c, raw: undefined }])) });
  report.profiles[prof] = { targets, loaded, control, asLoaded: strip(asLoaded), variants: Object.fromEntries(Object.entries(variants).map(([k, v]) => [k, strip(v)])), errs: errs.slice(0, 5), wallS: Math.round((Date.now() - T0) / 1000) };
  await ctx.close();
}
await browser.close(); stop();
const jf = path.join(out, `${TAG}closeup.json`);
fs.writeFileSync(jf, JSON.stringify(report, (k, v) => (v === Infinity ? 'identical' : v), 1));
console.log('wrote', jf);
