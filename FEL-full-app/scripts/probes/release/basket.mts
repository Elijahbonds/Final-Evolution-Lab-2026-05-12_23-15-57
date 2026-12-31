// The release basket check: does the game play on after a made basket? For 1v1, 3v3, the 3-Point contest and the Dunk Contest it runs the
// REAL mode (runMode, desktop, the knobs as shipped), gets one basket, and wants 5 s of drawn frames after it and no page error at any time.
// One line per mode: PASS; FAIL (a page error, no new frame for 60 s, or no glass board, which is where the fault lived); TIME (the frames kept
// coming but the hold was too short). Exit 0, 1 on any FAIL, 2 when only TIME. Two modes a hold: a desktop page needs a core or two. Written for the freeze of 2026-12-25 (HoopJuice.punch on the glass backboard).
// It stands alone: it can be run from another folder on any checkout (APP), and builds its own page. Normally through ./basket-hold.sh.
//   APP=<checkout>/FEL-full-app OUT=<dir> npx tsx basket.mts
//   MODES=onevone,threevthree (the default) or threepoint,dunk   PORT=3983   BUDGET_SEC=760   AFTER_SEC=5   FEEL='{"knob.id":0}' (default: none, as shipped)
//   OLD=<git rev>: the control. glassBackboard.ts and HoopJuice.ts are read from that revision in the page's bundle only (no file is changed).
// The game's own test seams it uses: 1v1 and 3v3 scene.metadata.onevone/.threevthree offense() (gives me the ball) and ?dummy=1 (1v1: the rival
// stands off); all else is input on the game's own InputBus, timed by what the HUD shows. No basket is faked: it counts when the hoop's own
// "[JUICE-LOOK] punch" line is logged. Time runs 1/30 s a drawn frame, so a slow machine only takes longer.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const APP = path.resolve(process.env.APP ?? process.cwd()), OUT = path.resolve(process.env.OUT ?? '/tmp/release-basket'), PORT = Number(process.env.PORT ?? 3983);
const KEYS = (process.env.MODES ?? 'onevone,threevthree').split(','), BUDGET = Number(process.env.BUDGET_SEC ?? 760) * 1000, AFTER = Math.round(Number(process.env.AFTER_SEC ?? 5) * 30), OLD = process.env.OLD ?? '';
const req = createRequire(path.join(APP, 'package.json')), t0 = Date.now(), sec = (): number => Math.round((Date.now() - t0) / 1000);
fs.mkdirSync(OUT, { recursive: true });

// ── the page ──
const ENTRY = `
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { setFeelUser, setFeelSession, setFeelOverride, feel } from '@/lib/feel-panel/feel';
import { Logger } from '@babylonjs/core';
const W = window as any, q = new URLSearchParams(location.search), bus = new InputBus(), hud: Record<string, any> = {};
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }
W.__feel = (id: string) => (feel as any)(id, 1); W.__bus = bus; W.__hud = hud; void Logger;
runMode((MODES as any)[q.get('mode')!], { canvas: document.getElementById('c') as HTMLCanvasElement, input: bus, guest: true,
  onPhase: (p: string, d: unknown) => { W.__phase = p; if (p === 'error') W.__err = String(d); if (p === 'ready') setTimeout(() => bus.emit({ t: 'button', btn: 'START', pressed: true } as any), 50); },
  onHud: (u: any) => { Object.assign(hud, u); }, resultSink: async () => {} } as any).catch((e: any) => { W.__phase = 'error'; W.__err = String(e?.message ?? e); });
`;
const old = (rel: string): string => execFileSync('git', ['-C', APP, 'show', `${OLD}:./${rel}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
async function build(): Promise<void> {
  const esbuild = req('esbuild');
  await esbuild.build({ absWorkingDir: APP, stdin: { contents: ENTRY, resolveDir: APP, sourcefile: 'basket-entry.ts', loader: 'ts' }, bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'),
    define: { 'process.env.NODE_ENV': '"development"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"development"}};' }, loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(OUT, 'basket.js'),
    plugins: OLD ? [{ name: 'old', setup(b: any) { b.onLoad({ filter: /lib\/babylon\/visual\/(glassBackboard|HoopJuice)\.ts$/ }, (a: any) => ({ contents: old(path.relative(APP, a.path)), loader: 'ts', resolveDir: path.dirname(a.path) })); } }] : [] });
}
const HTML = '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}</style><canvas id="c"></canvas><script src="/basket.js"></script>';
const TYPE: Record<string, string> = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const server = http.createServer((r, s) => {
  const u = path.posix.normalize(decodeURIComponent(new URL(r.url ?? '/', 'http://x').pathname)); if (u === '/') { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(HTML); return; }
  const f = u === '/basket.js' ? path.join(OUT, 'basket.js') : path.join(APP, 'public', u);
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': TYPE[path.extname(f)] ?? 'application/octet-stream', 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(s);
});

// ── in the page: 1/30 s a drawn frame, the same dice, then the player ──
const INIT = `(() => { const rn = performance.now.bind(performance); let vt = rn(), last = -1, lr = rn(); const raf = window.requestAnimationFrame.bind(window);
  performance.now = () => { const r = rn(); if (window.__phase !== 'playing' && r - lr > 3000) { vt += r - lr; lr = r; } return vt; };
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== last) { last = ts; vt += 1000 / 30; lr = rn(); } cb(vt); });
  let t = 7; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  window.__P = { frames: 0, basket: -1, tries: 0, lines: [] }; const info = console.info.bind(console);
  console.info = (...a) => { const s = String(a[0]), P = window.__P; if (/\\[JUICE-LOOK\\]|\\[DUNK-LAUNCH\\]|\\[3PT-SHOT\\]|\\[DUNK-IMPACT\\]/.test(s)) P.lines.push(P.frames + ' ' + s.slice(0, 140)); if (s.includes('[JUICE-LOOK] punch') && P.basket < 0) { P.basket = P.frames; P.draw && P.draw(); } if (s.includes('[DUNK-LAUNCH]')) P.launched = true; info(...a); };
})()`;
const PLAY = (mode: string): string => `(() => { const P = window.__P, H = window.__hud, bus = window.__bus, scene = window.__FEL_DEV__.scene, e = scene.getEngine(), md = () => scene.metadata || {};
  e.setHardwareScalingLevel(8); P.tier = md().felTier || 'desktop'; P.knob = window.__feel('art.glassBackboard'); P.glass = scene.materials.some((m) => m.pluginManager && m.pluginManager.getPlugin('FELArtGlassCut')) || scene.meshes.some((m) => m.name === 'vb_rl_ring_pane' && m.isEnabled() && m.material); let mask = 0, quiet = true, seen = null;
  P.draw = () => { quiet = false; if (seen) seen.layerMask = mask; seen = null; };   // nothing is drawn on the way to the basket (cheap); everything from the basket on
  const btn = (b, on) => bus.emit({ t: 'button', btn: b, pressed: on }), green = () => { const g = String(H.shotMeterGreen || '').split(',').map(Number); return g[0] > 0 ? g[0] : 0.62; };
  let f = 0, down = false, freed = false;
  const jumper = (seam) => { if (f === 1) { P.tries++; seam.offense(); down = freed = false; } if (f === 30) { btn('X', true); down = true; } const t = Number(H.shotMeterT) || 0;
    if (down && f > 34 && !freed && t >= green() - 0.025) { btn('X', false); freed = true; } if (f > 200) { if (down && !freed) btn('X', false); f = 0; } };
  const three = () => { const s = md().felHoops && md().felHoops.probe(); if (!s || s.phase !== 'shoot') { if (down) { btn('A', false); down = false; } f = 0; return; } if (!down && f >= 8) { btn('A', true); down = true; P.tries++; f = 8; } else if (down && f > 9 && s.active && s.t >= s.green - 0.02) { btn('A', false); down = false; f = -20; } else if (down && f > 90) { btn('A', false); down = false; f = -10; } };
  const dunk = () => { const s = md().felHoops && md().felHoops.probe(); if (!s) return; if (s.phase === 'approach' && s.turn === 'player' && !freed) { if (f < 20) return; P.tries++; P.launched = false; bus.emit({ t: 'trigger', side: 'R', value: 1 }); freed = true; }
    if (freed && (P.launched || f > 200) && !down) { bus.emit({ t: 'trigger', side: 'R', value: 0 }); down = true; } if (down && H.slamBeat === 'beat' && !P.slam) { P.slam = P.frames; btn('A', true); } if (P.slam && P.frames === P.slam + 4) btn('A', false); if (down && s.phase === 'approach' || f > 420) { freed = down = false; P.slam = 0; f = 0; } };
  scene.onAfterRenderObservable.add(() => { P.frames++; f++; const c = scene.activeCamera; if (quiet && c && c !== seen) { P.draw(); quiet = true; seen = c; mask = c.layerMask; c.layerMask = 0; } if (P.basket >= 0) { if (down && ${JSON.stringify(mode)} !== 'dunk') { btn('X', false); btn('A', false); down = false; } if (P.slam && P.frames === P.slam + 4) btn('A', false); return; }
    ${mode === 'dunk' ? 'dunk()' : mode === 'threepoint' ? 'three()' : `{ const s = md()[${JSON.stringify(mode)}]; if (s) jumper(s); }`}; }); })()`;

type End = 'PASS' | 'FAIL' | 'TIME';   // TIME: every frame came, but the basket or its 5 s did not fit in the hold: nothing is proven either way
interface Row { mode: string; end: End; why: string }
async function check(b: any, mode: string): Promise<Row> {
  const errs: string[] = [], log: string[] = [], ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); await ctx.addInitScript({ content: INIT }); const p = await ctx.newPage(); p.setDefaultTimeout(240000);
  p.on('pageerror', (e: Error) => { errs.push(e.message.split('\n')[0].slice(0, 160)); log.push(`${sec()}s PAGE ERROR ${e.stack ?? e.message}`); }); p.on('console', (m: any) => { if (m.type() === 'error' || /JUICE-LOOK|Unable|DUNK-|3PT-SHOT/.test(m.text())) log.push(`${sec()}s ${m.type()} ${m.text().slice(0, 700)}`); });
  const left = (): number => BUDGET - (Date.now() - t0), done = (end: End, why: string): Row => ({ mode, end: errs.length ? 'FAIL' : end, why: errs.length ? `page error: ${errs[0]}${errs.length > 1 ? ` (+${errs.length - 1})` : ''}; ${why}` : why });
  let P: any = null;
  try {
    await p.goto(`http://127.0.0.1:${PORT}/?mode=${mode}&dummy=1&perf=off${process.env.FEEL ? `&feel=${encodeURIComponent(process.env.FEEL)}` : ''}`, { waitUntil: 'domcontentloaded' });
    for (;;) { const ph = await p.evaluate('window.__phase'); if (ph === 'playing') break; if (ph === 'error') return done('FAIL', `did not start: ${await p.evaluate('window.__err')}`); if (left() < 0) return done('TIME', `still "${ph}" when the time ran out`); await p.waitForTimeout(500); }
    await p.waitForTimeout(1000); await p.evaluate(PLAY(mode)); console.log(`  ${sec()}s ${mode} playing`);
    let at = -1, since = Date.now();
    for (;;) {
      P = await p.evaluate(`(({ draw, ...x }) => ({ ...x, h: String((window.__hud || {}).hint || '').slice(0, 60), ph: window.__phase }))(window.__P)`); if (P.frames !== at) { at = P.frames; since = Date.now(); }
      const after = P.basket < 0 ? 'no basket' : `basket on try ${P.tries}, ${((P.frames - P.basket) / 30).toFixed(1)} s of play drawn after it`, kit = `glass board ${P.glass ? 'on' : 'OFF'}, tier ${P.tier}`;
      if (P.tier === 'mobile') return done('FAIL', 'the page ran as a phone, where the glass board is off: this proves nothing'); if (!P.glass) return done('FAIL', `the glass board is not on (art.glassBackboard ${P.knob}): this proves nothing`);
      if (errs.length) { await p.waitForTimeout(6000); const f2 = await p.evaluate('window.__P.frames'); return done('FAIL', `${after}; the picture ${f2 > P.frames ? 'went on' : `stopped at frame ${f2}`}; ${kit}`); }
      if (P.basket >= 0 && P.frames - P.basket >= AFTER) return done('PASS', `${after}; ${(P.lines.find((l: string) => l.includes('punch')) ?? '').replace(/^\d+ \[JUICE-LOOK\] /, '')}; ${kit}`);
      if (Date.now() - since > 60000) return done('FAIL', `FROZEN: the picture stopped at frame ${at} (nothing new for 60 s); ${after}; ${kit}`);
      if (left() < 0) return done('TIME', `drawn on, ran out of time at frame ${at} (${P.tries} tries); ${after}; ${kit}; phase ${P.ph}`);
      await p.waitForTimeout(500);
    }
  } catch (e) { return done('FAIL', `probe: ${(e as Error).message.split('\n')[0].slice(0, 200)}`); } finally { if (P) P.badShaders = await p.evaluate(`[...new Set((window.__FEL_DEV__?.scene.meshes ?? []).flatMap((m) => (m.subMeshes ?? []).filter((x) => { try { return x.effect && x.effect.getCompilationError(); } catch { return false; } }).map((x) => m.name + ' / ' + (x.getMaterial()?.name))))]`).catch(() => []); if (P?.badShaders?.length) console.log(`  note: ${mode}: ${P.badShaders.length} mesh(es) whose shader did not compile: ${P.badShaders.slice(0, 4).join(', ')}`); fs.writeFileSync(path.join(OUT, `${mode}.log`), `${log.join('\n')}\n${JSON.stringify(P, null, 1)}\n`); await ctx.close().catch(() => undefined); }
}

await build(); console.log(`page built in ${sec()}s from ${APP}${OLD ? `, with glassBackboard.ts and HoopJuice.ts of ${OLD} (control)` : ''}`);
await new Promise<void>((ok, no) => { server.once('error', no); server.listen(PORT, '127.0.0.1', () => ok()); });
const { chromium } = req('playwright-core'), { chromiumExe } = await import(pathToFileURL(path.join(APP, 'scripts/probes/_chromium.mts')).href);
const rows = await Promise.all(KEYS.map(async (m) => { const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); try { const r = await check(b, m); console.log(`${r.end} ${r.mode}: ${r.why} (${sec()}s)`); return r; } finally { await b.close(); } }));
server.close();
const n = (e: End): number => rows.filter((r) => r.end === e).length, out = n('FAIL') ? 1 : n('TIME') ? 2 : 0;
console.log(out === 0 ? `PASS all ${rows.length} modes, ${AFTER / 30} s after a basket each` : `${out === 1 ? 'FAIL' : 'TIME'}: ${n('PASS')} passed, ${n('FAIL')} failed, ${n('TIME')} ran out of time`); process.exit(out);
