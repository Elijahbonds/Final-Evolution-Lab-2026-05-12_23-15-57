// pres-shots — the evidence stills for lane/variety-presentation (2026-12-08): a lineup of the court's bodies, the hero's sweat at the
// start and late in the game, the intro's close-up and the winner's celebration, with the frame's draws, active meshes and texture MB.
//
// It drives the hoops-gap rig (scripts/probes/hoops-gap/build.mjs's dev bundle of the REAL mode through runMode, served by
// hoops-gap/serve.mjs), like art-plan/art-shots.mjs. One page load per run; QS= carries the knobs for the side of the A/B (e.g.
// QS='look.npcBodyVariety=0&look.npcAccessoryVariety=0&look.npcShoeVariety=0&look.gameSweat=0&pres.introCloseUp=0&pres.celebrateCam=0
// &pres.dof=0&pres.broadcastGrade=0' for "before"). Read-only on the game: it moves bodies only while the mode is READY (before play;
// put back before START), parks the camera only on a stopped loop, and asks for the win through the harness's dev seam
// (scene.metadata.felPres.win → ctx.end('WIN')), which is the path a real win takes.
//
//   node scripts/probes/hoops-gap/build.mjs <site> pres --dev
//   PORT=3941 /home/user/wt/gate-run.sh 890 node scripts/probes/variety-presentation/pres-shots.mjs <site> <outDir> <label> desktop|phone
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [site, out, LABEL = 'after', prof = 'desktop'] = process.argv.slice(2);
if (!site || !out) { console.error('usage: pres-shots.mjs <siteDir> <outDir> <label> <desktop|phone>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const MODE = process.env.MODE ?? 'threevthree';
const PORT = process.env.PORT ?? '3941';
const TAG = process.env.BUNDLE ?? 'pres';
const { chromium } = await import('playwright-core');
const exe = process.env.CHROMIUM_EXE ?? (() => { const r = '/opt/pw-browsers'; const d = fs.readdirSync(r).filter((x) => /^chromium-\d+$/.test(x)).sort().pop(); return `${r}/${d}/chrome-linux64/chrome`; })();

const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));

const PROFILES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'] });
const T0 = Date.now(); const say = (m) => console.log(`[${LABEL} ${prof} ${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
const ctx = await browser.newContext(PROFILES[prof]);
const page = await ctx.newPage();
const errs = [], lines = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
page.on('console', (m) => { const t = m.text(); if (/^\[FEL-(VARIETY|PRES|ACC|TIER|EDGES)\]/.test(t) && lines.length < 80) lines.push(t.slice(0, 220)); });
await page.goto(`http://127.0.0.1:${PORT}/${TAG}.html?mode=${MODE}&tier=pro&perf=off${process.env.QS ? '&' + process.env.QS : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
const ev = (fn, arg) => page.evaluate(fn, arg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = false;
for (let i = 0; i < 600; i++) { const ph = await ev(() => [window.__phase, window.__err, !!window.__FEL_DEV__?.scene]).catch(() => null); if (ph?.[1]) { say('error ' + ph[1]); break; } if (ph && ph[0] === 'ready' && ph[2]) { ok = true; break; } await sleep(500); }
if (!ok) { say('never ready'); await browser.close(); stop(); process.exit(1); }
for (let i = 0, last = -1, st = 0; i < 120 && st < 8; i++) { const n = await ev(() => window.__FEL_DEV__.scene.meshes.length); st = n === last ? st + 1 : 0; last = n; await sleep(500); }
say('ready, settled');

// page helpers: stop / restart the harness's own loop, count the frame, park the camera, find the bodies
await ev(() => {
  const W = window; const s = W.__FEL_DEV__.scene; const e = s.getEngine();
  W.__P = {
    hold() { if (!W.__loops) { W.__loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); } },
    go() { if (W.__loops) { for (const f of W.__loops) e.runRenderLoop(f); W.__loops = null; } },
    count() {
      let texB = 0; for (const t of e.getLoadedTexturesCache?.() ?? []) { const w = t.width || 0, h = t.height || 0; texB += w * h * 4 * (t.isCube ? 6 : 1) * (t.generateMipMaps ? 1.33 : 1); }
      e._drawCalls?.fetchNewFrame?.(); s.render(); return { drawCalls: e._drawCalls?.current ?? null, activeMeshes: s.getActiveMeshes().length, textureMB: +(texB / 1048576).toFixed(1), meshes: s.meshes.length, skinned: s.meshes.filter((m) => m.skeleton && m.isEnabled() && m.isVisible).length };
    },
    park(p, t, fov) {
      const cam = s.activeCamera; const V = cam.position.constructor;
      if (W.__PARK) s.onBeforeRenderObservable.remove(W.__PARK);
      W.__PARK = s.onBeforeRenderObservable.add(() => { cam.position.copyFrom(new V(p.x, p.y, p.z)); cam.setTarget?.(new V(t.x, t.y, t.z)); if (fov) cam.fov = fov; cam.minZ = Math.min(cam.minZ, 0.05); });
    },
    unpark() { if (W.__PARK) s.onBeforeRenderObservable.remove(W.__PARK); W.__PARK = null; },
    bodies() {
      const top = (n) => { let r = n; while (r.parent) r = r.parent; return r; };
      const out = [];
      for (const sk of s.skeletons) {
        if (!sk.bones.some((b) => /(^|:)Head$/.test(b.name))) continue;
        const mesh = s.meshes.find((m) => m.skeleton === sk && m.isEnabled()); if (!mesh) continue;
        const root = top(mesh); if (out.some((o) => o.root === root)) continue;
        const bone = (n) => { const b = sk.bones.find((x) => x.name === n || x.name === `mixamorig:${n}`); const tn = b?.getTransformNode(); if (!tn) return null; tn.computeWorldMatrix(true); const p = tn.getAbsolutePosition(); return { x: p.x, y: p.y, z: p.z }; };
        out.push({ root, bone });
      }
      return out;
    },
  };
});

// ── 1. THE LINEUP (READY: nothing plays yet) and the sweat at the start ──
const counts = {};
const lineup = await ev(() => {
  const W = window; const s = W.__FEL_DEV__.scene; const B = W.__P.bodies();
  const hero = W.__FEL_DEV__.hero?.(); const top = (n) => { let r = n; while (r?.parent) r = r.parent; return r; };
  const heroTop = hero ? top(hero) : null;
  B.sort((a, b) => (a.root === heroTop ? -1 : b.root === heroTop ? 1 : 0));
  W.__saved = B.map((b) => ({ root: b.root, p: b.root.position.clone(), q: b.root.rotationQuaternion?.clone() ?? null, r: b.root.rotation.clone() }));
  const Q = (b) => b.root.rotationQuaternion;
  const n = B.length, gap = 1.05;
  B.forEach((b, i) => {
    const x = (i - (n - 1) / 2) * gap;
    b.root.position.set(x, b.root.position.y, 0);
    // face the camera (+z): measure the toes' heading, turn by the difference
    b.root.computeWorldMatrix(true);
    const a0 = b.bone('LeftFoot'), t0 = b.bone('LeftToeBase');
    const cur = a0 && t0 ? Math.atan2(t0.x - a0.x, t0.z - a0.z) : 0;
    const turn = -cur;
    if (Q(b)) { const QC = Q(b).constructor; b.root.rotationQuaternion = QC.RotationYawPitchRoll(turn, 0, 0).multiply(Q(b)); } else b.root.rotation.y += turn;
  });
  return { n };
});
say('lineup ' + JSON.stringify(lineup));
await ev(() => window.__P.park({ x: 0, y: 1.25, z: 7.4 }, { x: 0, y: 0.95, z: 0 }, 0.72));
{ const s0 = await ev(() => window.__FEL_DEV__.scene.getFrameId()); for (let i = 0; i < 120; i++) { await sleep(500); if ((await ev(() => window.__FEL_DEV__.scene.getFrameId())) - s0 >= 4) break; } }   // the accessories refit on the first frames
await ev(() => window.__P.hold());
counts.lineup = await ev(() => window.__P.count());
say('lineup counts ' + JSON.stringify(counts.lineup));
// sharp-edges (2026-12-08): the multisampling must survive the presentation shots — the samples on the camera's first post pass, per still
const msaa = {};
const samplesNow = () => ev(() => { const c = window.__FEL_DEV__.scene.activeCamera; const pp = (c?._postProcesses ?? []).filter(Boolean); return pp.length ? { first: pp[0].name, samples: pp[0].samples, dof: pp.some((p) => /circleOfConfusion|depthOfField/i.test(p.name)) } : null; });
const shoot = async (name) => { msaa[name] = await samplesNow().catch(() => null); const f = path.join(out, `${MODE}-${prof}-${LABEL}-${name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 82, timeout: 240000 }); say('shot ' + name); return path.basename(f); };
const shots = {};
shots.lineup = await shoot('lineup');
// the same row, close: the three in the middle
await ev(() => { window.__P.park({ x: 0, y: 1.35, z: 3.6 }, { x: 0, y: 1.1, z: 0 }, 0.72); const s = window.__FEL_DEV__.scene; s.render(); s.render(); });
shots.lineupClose = await shoot('lineup-close');
// the hero's sweat at the start: chest-up, front, 1.5 m
const bodyShot = async (name) => {
  const ok2 = await ev(() => {
    const W = window; const s = W.__FEL_DEV__.scene; const hero = W.__FEL_DEV__.hero?.(); if (!hero) return false;
    const top = (n) => { let r = n; while (r.parent) r = r.parent; return r; };
    const B = W.__P.bodies(); const h = B.find((b) => b.root === top(hero)) ?? B[0];
    const head = h.bone('Head'), a = h.bone('LeftFoot'), t = h.bone('LeftToeBase'); if (!head || !a || !t) return false;
    let fx = t.x - a.x, fz = t.z - a.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    const c = Math.cos(0.45), sn = Math.sin(0.45); const rx = fx * c - fz * sn, rz = fx * sn + fz * c;
    const aim = { x: head.x, y: head.y - 0.28, z: head.z };
    W.__P.park({ x: aim.x + rx * 1.45, y: aim.y + 0.12, z: aim.z + rz * 1.45 }, aim, 0.7);
    s.render(); s.render(); return true;
  });
  if (ok2) shots[name] = await shoot(name); else say('no hero for ' + name);
};
await bodyShot('sweat-start');
// put the bodies back where the mode stood them, and let it play
await ev(() => { const W = window; for (const v of W.__saved) { v.root.position.copyFrom(v.p); if (v.q) v.root.rotationQuaternion = v.q; else v.root.rotation.copyFrom(v.r); } W.__P.unpark(); W.__P.go(); });
await sleep(1000);

// ── 2. THE INTRO: START, then freeze on the player shot's close end ──
const FREEZE_T = Number(process.env.FREEZE_T ?? 3.1);
await ev((ft) => { const W = window; const s = W.__FEL_DEV__.scene; W.__frozeIntro = false; W.__IO = s.onAfterRenderObservable.add(() => { const p = s.metadata?.felPres?.pres; if (!W.__frozeIntro && p && p.last.introT >= ft) { W.__frozeIntro = true; W.__introK = p.last.k; W.__P.hold(); } }); }, FREEZE_T);
// ONE press wakes it (a second START while playing is a pause, and a counted press skips the intro): then wait for the phase
await ev(() => { window.__bus?.emit({ t: 'button', btn: 'START', pressed: true }); window.__bus?.emit({ t: 'button', btn: 'START', pressed: false }); });
for (let i = 0; i < 480; i++) { if ((await ev(() => window.__phase)) === 'playing') break; await sleep(250); }
say('playing');
for (let i = 0; i < 240; i++) { if (await ev(() => window.__frozeIntro)) break; await sleep(250); }
const introInfo = await ev(() => { const s = window.__FEL_DEV__.scene; const c = s.activeCamera; const t = c.getTarget(); const h = window.__FEL_DEV__.hero?.()?.getAbsolutePosition?.(); const r = (v) => v ? [v.x, v.y, v.z].map((x) => +x.toFixed(2)) : null; return { froze: window.__frozeIntro, k: window.__introK ?? null, t: s.metadata?.felPres?.pres?.last?.introT ?? null, cam: r(c.position), target: r(t), hero: r(h), fov: +c.fov.toFixed(3) }; });
say('intro ' + JSON.stringify(introInfo));
if (introInfo.froze) { await ev(() => { const s = window.__FEL_DEV__.scene; s.render(); }); shots.intro = await shoot('intro'); }
await ev(() => { const W = window; W.__FEL_DEV__.scene.onAfterRenderObservable.remove(W.__IO); W.__P.go(); });

// ── 3. LATE GAME: play on, then the hero's sweat and the court frame's counts ──
// play on until the game's sweat is full (QS sets a tiny look.gameSweatFullMin), or PLAY_MS at most
{ const until = Date.now() + Number(process.env.PLAY_MS ?? 150000); while (Date.now() < until) { const lv = await ev(() => window.__FEL_DEV__.scene.metadata?.felPres?.sweat?.() ?? null); if (lv === null || lv >= 0.99) break; await sleep(1000); } }
await ev(() => window.__P.hold());
counts.court = await ev(() => window.__P.count());
counts.sweat = await ev(() => window.__FEL_DEV__.scene.metadata?.felPres?.sweat?.() ?? null);
say('court counts ' + JSON.stringify(counts.court) + ' sweat ' + counts.sweat);
shots.court = await shoot('court');
await bodyShot('sweat-late');
await ev(() => { window.__P.unpark(); window.__P.go(); });

// ── 4. THE WIN: the harness's end, through the seam; freeze CEL_MS in ──
const CEL_MS = Number(process.env.CEL_MS ?? 1900);
const won = await ev(() => { const p = window.__FEL_DEV__.scene.metadata?.felPres; if (!p) return 'no seam'; p.win(); return p.pres.celebrating ? 'celebrating' : 'no celebration'; });
say('win: ' + won);
if (won === 'celebrating') {
  // time on the celebration's own clock (frames are slow here): freeze once it is CEL_MS of shot in
  await ev((ms) => { const W = window; const s = W.__FEL_DEV__.scene; let t = 0; W.__CO = s.onAfterRenderObservable.add(() => { t += Math.min(0.1, s.getEngine().getDeltaTime() / 1000); if (t * 1000 >= ms && !W.__loops) W.__P.hold(); }); }, CEL_MS);
  for (let i = 0; i < 120; i++) { if (await ev(() => !!window.__loops)) break; await sleep(250); }
} else { await sleep(2500); await ev(() => window.__P.hold()); }
await ev(() => window.__FEL_DEV__.scene.render());
shots.celebrate = await shoot('celebrate');
const phaseEnd = await ev(() => window.__phase);
await ev(() => { window.__P.go(); });
// the card comes when the celebration's own clock runs out (slow frames here): written now, rewritten once the phase is 'ended'
let phaseAfter = await ev(() => window.__phase);
const write = (extra = {}) => fs.writeFileSync(path.join(out, `${MODE}-${prof}-${LABEL}.json`), JSON.stringify({ msaa, label: LABEL, profile: prof, mode: MODE, qs: process.env.QS ?? '', at: new Date().toISOString(), counts, introInfo, won, phaseEnd, phaseAfter, shots, lines, errs: errs.slice(0, 8), wallS: Math.round((Date.now() - T0) / 1000), ...extra }, null, 1));
write();
{ const t1 = Date.now(); while (Date.now() - t1 < Number(process.env.END_WAIT_MS ?? 60000)) { phaseAfter = await ev(() => window.__phase); if (phaseAfter === 'ended') break; await sleep(1000); } }
say(`phase at the still ${phaseEnd}, then ${phaseAfter}`);

write();
await browser.close(); stop();
console.log('wrote', path.join(out, `${MODE}-${prof}-${LABEL}.json`));
