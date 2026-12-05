// watchers — the court watchers' pictures (lane/watchers, 2026-12-05; owner card: "People watching around the 1v1 and 3v3 courts" →
// "Yes, add watchers"). Read-only: no feel value is written, nothing but JPGs and a JSON.
//
// It drives the hoops-gap rig (scripts/probes/hoops-gap/build.mjs's DEV bundle of the real mode through runMode, served by
// hoops-gap/serve.mjs) on the art-plan profiles (desktop 1280×720 DPR 1; phone 390×844 DPR 3, touch + mobile tier).
//
//   node scripts/probes/hoops-gap/build.mjs <site> art --dev
//   PORT=3965 /home/user/wt/gate-run.sh 890 node scripts/probes/watchers/watcher-shots.mjs <site> <outDir> <mode> [desktop,phone]
//   env: QS=<extra query> (e.g. 'feel={"art.courtWatchers":0}' for the before), TAG (file tag), PLAY_MS (default 9000),
//        STRIP=1 (a reaction strip: REACT=<kind> staged on the watchers, STRIP_N stills STRIP_MS of wall time apart), LOC=<location>
//
// Per profile it writes, the loop stopped and each still rendered by hand:
//   <mode>-<profile>-<tag>-game.jpg     the game's own camera PLAY_MS into play
//   <mode>-<profile>-<tag>-side.jpg     a camera parked over the near (+x) side, looking across at the far sideline and the far corner
//   <mode>-<profile>-<tag>-strip-<i>.jpg (STRIP=1) the side camera while the watchers react, the loop running
//   <mode>-<profile>-<tag>.json         draws, active meshes, the watchers' count and how many the lens guard hid, per still
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [site, out, MODE = 'onevone', profArg = 'desktop,phone'] = process.argv.slice(2);
if (!site || !out) { console.error('usage: watcher-shots.mjs <siteDir> <outDir> [mode] [desktop,phone]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3965';
const TAG = process.env.TAG ?? 'after';
const { chromium } = await import('playwright-core');
const exe = process.env.CHROMIUM_EXE ?? (() => { const r = '/opt/pw-browsers'; const d = fs.readdirSync(r).filter((x) => /^chromium-\d+$/.test(x)).sort().pop(); return `${r}/${d}/chrome-linux64/chrome`; })();

const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));

const PROFILES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  phoneside: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'] });
const report = { mode: MODE, tag: TAG, qs: process.env.QS ?? '', at: new Date().toISOString(), profiles: {} };
for (const prof of profArg.split(',')) {
  const T0 = Date.now(); const say = (m) => console.log(`[${MODE} ${prof} ${TAG} ${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
  const ctx = await browser.newContext(PROFILES[prof]);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const lines = []; page.on('console', (m) => { const t = m.text(); if (/FEL-(WATCHERS|CROWD|TIER)/.test(t) && lines.length < 40) lines.push(t.slice(0, 220)); });
  const loc = process.env.LOC ? `&location=${process.env.LOC}` : '';
  await page.goto(`http://127.0.0.1:${PORT}/art.html?mode=${MODE}&tier=pro&perf=off${loc}${process.env.QS ? '&' + encodeURI(process.env.QS) : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  let ok = false;
  for (let i = 0; i < 700; i++) { const ph = await ev(() => [window.__phase, window.__err, !!window.__FEL_DEV__?.scene]).catch(() => null); if (ph?.[1]) { say('error ' + ph[1]); break; } if (ph && (ph[0] === 'ready' || ph[0] === 'playing') && ph[2]) { ok = true; break; } await new Promise((r) => setTimeout(r, 500)); }
  if (!ok) { say('never ready'); report.profiles[prof] = { error: 'never ready', errs, lines }; await ctx.close(); continue; }
  for (let i = 0; i < 120; i++) { const p = await ev(() => window.__phase); if (p === 'playing') break; await ev(() => { window.__bus?.emit({ t: 'button', btn: 'START', pressed: true }); window.__bus?.emit({ t: 'button', btn: 'START', pressed: false }); }); await new Promise((r) => setTimeout(r, 1500)); }
  // the player's first press skips the broadcast intro (ModeHarness: any counted input; hoops.kickoffCamClean 2 cuts to the high view)
  for (let i = 0; i < 2; i++) { await new Promise((r) => setTimeout(r, 1500)); await ev(() => { window.__bus?.emit({ t: 'button', btn: 'A', pressed: true }); window.__bus?.emit({ t: 'button', btn: 'A', pressed: false }); }); }
  await new Promise((r) => setTimeout(r, Number(process.env.PLAY_MS ?? 9000)));
  // wait for the watchers' blocks (the crowd builds 20 frames after the mount, then loads and bakes its bodies)
  for (let i = 0; i < 90; i++) { const n = await ev(() => window.__FEL_DEV__.scene.meshes.filter((m) => /^__crowd_cw\d+_/.test(m.name)).length); if (n > 0 || /courtWatchers":0/.test(process.env.QS ?? '')) break; await new Promise((r) => setTimeout(r, 1000)); }
  const stats = () => ev(() => {
    const s = window.__FEL_DEV__.scene, e = s.getEngine();
    const blocks = s.meshes.filter((m) => /^__crowd_cw\d+_/.test(m.name));
    return { draws: e._drawCalls?.current ?? null, active: s.getActiveMeshes().length, watchers: blocks.length, hidden: blocks.filter((m) => !m.isEnabled()).length, tier: s.metadata?.felTier, cam: s.activeCamera ? [s.activeCamera.position.x, s.activeCamera.position.y, s.activeCamera.position.z].map((x) => +x.toFixed(2)) : null };
  });
  const shots = {};
  const shoot = async (name) => { const f = path.join(out, `${MODE}-${prof}-${TAG}-${name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 240000 }); shots[name] = { file: path.basename(f), ...(await stats()) }; say('shot ' + name + ' ' + JSON.stringify(shots[name])); };
  // the game's own camera, frozen
  await ev(() => { const s = window.__FEL_DEV__.scene; s.getEngine().stopRenderLoop(); for (let i = 0; i < 3; i++) s.render(); });
  await shoot('game');
  // the side camera: over the near (+x) apron, a person's eye height, looking across the court at the far sideline and the far corner
  const park = (p) => ev((p) => {
    // a camera of the probe's own, made the active one (the game's look pipelines added to it): the mode keeps steering its own camera,
    // nobody steers this one. The lens guard reads scene.activeCamera, so it judges this view.
    const s = window.__FEL_DEV__.scene; const game = window.__W_GAME ?? (window.__W_GAME = s.activeCamera);
    const V = game.position.constructor;
    let cam = window.__W_CAM;
    if (!cam) {
      const C = game.constructor;
      cam = window.__W_CAM = game.getClassName() === 'ArcRotateCamera' ? new C('w_probe', 0, 1, 10, new V(0, 0, 0), s) : new C('w_probe', game.position.clone(), s);
      cam.fov = game.fov; cam.minZ = game.minZ; cam.maxZ = game.maxZ;
      for (const pl of s.postProcessRenderPipelineManager?.supportedPipelines ?? []) { try { pl.addCamera?.(cam); } catch { /* a pipeline that takes no camera */ } }
    }
    if (cam.getClassName() === 'ArcRotateCamera') { cam.setPosition(new V(...p.pos)); cam.setTarget(new V(...p.at)); }
    else { cam.position.copyFrom(new V(...p.pos)); cam.setTarget(new V(...p.at)); }
    s.activeCamera = cam;
    for (let i = 0; i < 3; i++) s.render();
    return cam.getClassName();
  }, p);
  const SIDE = { pos: [7.5, 2.6, 13.5], at: [-6.5, 1.1, 2.5] };
  await park(SIDE);
  await shoot('side');
  if (process.env.STRIP === '1') {
    // a close camera on the far sideline (the two pairs), the game clock stepped by hand: 0.1 s a render, STRIP_STEP renders a still
    const kind = process.env.REACT ?? 'dunk';
    await park({ pos: [-3.2, 1.75, 4.6], at: [-10, 1.15, 4.8] });
    await ev(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.getDeltaTime = () => 100; });
    await shoot(`strip-${kind}-0`);
    const fired = await ev((k) => { const w = window.__FEL_DEV__.scene.metadata?.felWatchers; if (!w) return null; w.react(k, 1); return { fans: w.fans }; }, kind);
    say('strip react ' + kind + ' ' + JSON.stringify(fired));
    const n = Number(process.env.STRIP_N ?? 8), step = Number(process.env.STRIP_STEP ?? 4);
    for (let i = 1; i < n; i++) { await ev((k) => { const s = window.__FEL_DEV__.scene; for (let r = 0; r < k; r++) s.render(); }, step); await shoot(`strip-${kind}-${i}`); }
  }
  report.profiles[prof] = { shots, lines, errs: errs.slice(0, 5), wallS: Math.round((Date.now() - T0) / 1000) };
  await ctx.close();
}
await browser.close(); stop();
fs.writeFileSync(path.join(out, `${MODE}-${TAG}-shots.json`), JSON.stringify(report, null, 1));
console.log('wrote', path.join(out, `${MODE}-${TAG}-shots.json`));
