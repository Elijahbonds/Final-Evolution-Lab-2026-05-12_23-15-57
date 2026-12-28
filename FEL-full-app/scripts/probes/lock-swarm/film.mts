// LOCK-SWARM film rig (lane/lock-swarm, 2026-12-28; the approach is fight-moves'): the yard's fights in the REAL running mode on the frame clock.
//   JOB=bundle APPDIR=<app> SITE=<dir>    the page from that tree (esbuild; no Next): the tree before this lane, and this one
//   JOB=film   OUT=<dir> SIDES='today=<site>={..};new=<site>={..}' TAKES=a,b [W= H=] [TAG=]   the takes, both sides, the game's own camera
//   JOB=time   OUT=<dir> SIDES=...          20 enemies round the player on the phone tier: ms a frame, sides in turn, 4 rounds
// Models come from the smoke worktree's public/ (PUBLIC=<app>). /home/user/wt/cpu-run.sh 900 env JOB=... npx tsx .../film.mts    PORT 4006
import { chromium, type Page } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..');
const E = process.env, JOB = E.JOB ?? 'film', OUT = E.OUT ?? '/tmp/lock-swarm', PORT = Number(E.PORT ?? 4006), PUBLIC_APP = E.PUBLIC ?? '/home/user/wt/smoke/FEL-full-app';
if (JOB === 'bundle') {
  const SITE = E.SITE!, dir = path.resolve(E.APPDIR ?? APP); fs.mkdirSync(SITE, { recursive: true });
  await createRequire(path.join(APP, 'package.json'))('esbuild').build({ absWorkingDir: dir, entryPoints: [path.join(dir, 'scripts/probes/lock-swarm/entry.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020', tsconfig: path.join(dir, 'tsconfig.json'), jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"development"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"development"}};' }, loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'ls.js') });
  fs.writeFileSync(path.join(SITE, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;height:100%;background:#000;overflow:hidden}</style></head><body><div id="root"></div><script src="/ls.js"></script></body></html>');
  console.log('built', SITE, (fs.statSync(path.join(SITE, 'ls.js')).size / 1e6).toFixed(1), 'MB'); process.exit(0);
}
fs.mkdirSync(path.join(OUT, 'fr'), { recursive: true });
const SIDES = (E.SIDES ?? '').split(';').filter(Boolean).map((s) => { const [name, site, ...j] = s.split('='); return { name, site, feel: JSON.parse(j.join('=') || '{}') as Record<string, number> }; });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const servers: ChildProcess[] = [], portOf = new Map<string, number>();
const stop = () => { for (const s of servers) try { s.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => process.exit(143));
for (const { site } of SIDES) if (!portOf.has(site)) {
  const port = PORT + portOf.size * 100; portOf.set(site, port); servers.push(spawn(process.execPath, [path.join(PUBLIC_APP, 'scripts/probes/hoops-gap/serve.mjs'), site, String(port)], { stdio: 'ignore' }));
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/index.html`)).ok) break; } catch { /* not yet */ } await sleep(250); }
}
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] });
const W = Number(E.W ?? 640), H = Number(E.H ?? 360);
async function open(site: string, feel: Record<string, number>, phone = false, q = 'mode=adventure&at=camp'): Promise<{ page: Page; errors: string[]; close(): Promise<void> }> {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, ...(phone ? { isMobile: true, hasTouch: true } : {}) }); await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage(), errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${portOf.get(site)}/index.html?${q}&perf=off&feel=${encodeURIComponent(JSON.stringify(feel))}`, { waitUntil: 'load' });
  await page.waitForFunction('window.__phase === "ready" || window.__phase === "playing" || window.__err', null, { timeout: 300000 });
  for (let k = 0; k < 20 && await page.evaluate('window.__phase') !== 'playing'; k++) { await page.evaluate(`window.__bus.emit({t:'button',btn:'START',pressed:true}); window.__bus.emit({t:'button',btn:'START',pressed:false})`); await sleep(500); }
  const err = await page.evaluate('window.__err'); if (err) throw new Error(String(err));
  await page.evaluate(`window.__VC_CFG = { startPaused: false, seed: ${Number(E.SEED ?? 7)} }`);
  await page.evaluate(fs.readFileSync(path.join(HERE, '../_vclock-page.js'), 'utf8')); await page.evaluate(fs.readFileSync(path.join(HERE, 'page.js'), 'utf8'));
  return { page, errors, close: () => ctx.close() };
}
const done = (p: Page, sec: number) => p.waitForFunction('window.__ls.done', null, { timeout: sec * 1000, polling: 300 }).then(() => true).catch(() => false);
const X = -1, Z = 150;
/** Ready: the player stands at the camp's middle looking up the yard, nobody else there. */
async function stand(p: Page, at: [number, number, number] = [X, Z, 0]): Promise<void> {
  const dir = `${Math.sin(at[2]).toFixed(3)}, ${Math.cos(at[2]).toFixed(3)}`;
  await p.evaluate(`(() => { const F = window.__ls; F.reset(${at[0]}, ${at[1]}); F.run({ frames: 280, tick: (f) => { if (f % 20 === 0) F.reset(${at[0]}, ${at[1]}); if (f < 220 && f % 20 > 1) F.stick(${dir}); else F.raw(0, 0); } }); })()`); await done(p, 90);
}
interface Take { at?: [number, number, number]; frames: number; every: number; foes: [string, number, number][]; hold?: boolean; tick: string }
const TEN: [string, number, number][] = [['brute', -3, 11], ['brute', 4, 12], ['skitter', -6, 9], ['skitter', 6, 9], ['caster', -2, 14], ['caster', 3, 15], ['flyer', -5, 13], ['flyer', 5, 13], ['swarm', 0, 10], ['swarm', 1.6, 10]];
const TAKES: Record<string, Take> = {
  // the stick held sideways on a locked enemy for 4 s
  circle: { frames: 270, every: 4, hold: true, foes: [['brute', 0, 5]], tick: `if (f === 8) F.tap('R1'); if (f === 24) F.raw(1, 0); if (f === 160) F.raw(0, -1); if (f === 230) F.raw(0, 0);` },
  // a press with the stick toward the one on the right, a flick left twice, then the locked one falls
  pick: { frames: 230, every: 4, hold: true, foes: [['brute', 0, 8], ['skitter', 6, 7], ['swarm', -5, 8]], tick: `if (f === 14) F.raw(0.9, 0.5); if (f === 18) F.tap('R1'); if (f === 26) F.raw(0, 0); if (f === 80) F.raw(-1, 0, 'R'); if (f === 86) F.raw(0, 0, 'R'); if (f === 130) F.raw(-1, 0, 'R'); if (f === 136) F.raw(0, 0, 'R'); if (f === 170) { const p = window.__FEL_DEV__.scene.metadata.adventure.host.player, a = p.lock && F.held.find((q) => q.id === p.lock.actorId); if (a) { F.held = F.held.filter((q) => q !== a); a.stats.hp.cur = 0; } }` },
  // one in front, one that comes from behind while the player looks away
  behind: { frames: 280, every: 4, foes: [['brute', 0, 9], ['skitter', -2.5, -12], ['brute', 3, -13]], tick: `const p = window.__FEL_DEV__.scene.metadata.adventure.host.player; p.stats.hp.cur = p.stats.hp.max;` },
  // the back to a wall 6 m high and an enemy in front; then along the wall with it on the right
  wall: { at: [-14, 194.6, Math.PI], frames: 200, every: 4, hold: true, foes: [['brute', 0, 6]], tick: `if (f === 10) F.tap('R1'); if (f === 90) F.raw(1, 0); if (f === 180) F.raw(0, 0);` },
  side: { at: [-14, 194.6, -Math.PI / 2], frames: 200, every: 4, hold: true, foes: [['brute', 0, 6]], tick: `if (f === 10) F.tap('R1'); if (f === 60) F.raw(1, 0); if (f === 180) F.raw(0, 0);` },
  crowd: { frames: 1500, every: 5, foes: TEN, tick: 'F.bot(f);' },
};
if (JOB === 'film') {
  const want = (E.TAKES ?? Object.keys(TAKES).join(',')).split(','), tag = E.TAG ?? '', file = path.join(OUT, `film${tag}.json`), all: Record<string, unknown> = {};
  for (const side of SIDES) {
    const o = await open(side.site, side.feel);
    for (const name of want) {
      const t = TAKES[name], id = `${name}${tag}-${side.name}`, at = Date.now(); await stand(o.page, t.at);
      await o.page.evaluate(`(() => { const F = window.__ls; F.k = 0; F.next = 0; F.rollUntil = 0; window.__vc.reseed && window.__vc.reseed(11); F.crowd(${JSON.stringify(t.foes)}, ${!!t.hold}); F.run({ frames: ${t.frames}, every: ${t.every}, tick: (f) => { ${t.tick} } }); })()`);
      const ok = await done(o.page, 400), got = await o.page.evaluate('({ rows: window.__ls.rows, shots: window.__ls.shots, ms: window.__ls.ms })') as { rows: { me: number[]; cam: number; seen: number; lockSeen: number | null; lock: string | null; foes: unknown[][]; ev: unknown[][] }[]; shots: string[]; ms: number[] };
      got.shots.forEach((u, i) => fs.writeFileSync(path.join(OUT, 'fr', `${id}-${String(i).padStart(3, '0')}.jpg`), Buffer.from(u.split(',')[1], 'base64')));
      all[id] = got.rows; const R = got.rows; let turn = 0; for (let i = 6; i < R.length; i++) { const d = R[i].cam - R[i - 6].cam; turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 10); }
      const locked = R.filter((r) => r.lockSeen !== null);
      console.log(JSON.stringify({ id, ok, sec: Math.round((Date.now() - at) / 1000), frames: R.length, locks: [...new Set(R.map((r) => r.lock))], bothSeen: locked.length ? +(locked.filter((r) => r.seen && r.lockSeen).length / locked.length).toFixed(2) : null, turnMax: +turn.toFixed(1), kos: R.flatMap((r) => r.ev).filter((e) => e[0] === 'ko').length, hitsTaken: R.flatMap((r) => r.ev).filter((e) => e[1] === 'player' && e[2] === 'hit').length, msMid: got.ms.sort((a, b) => a - b)[got.ms.length >> 1] }));
      fs.writeFileSync(file, JSON.stringify(all));
    }
    if (o.errors.length) console.log(side.name, 'errors', [...new Set(o.errors)].slice(0, 5));
    await o.close();
  }
}
if (JOB === 'horde') {   // The Hundred in the running mode: BOT=stand|fight WAVES=5,9 SEEDS=1 FRAMES=1800 EVERY=0; one page a run
  const bots = (E.BOT ?? 'stand,fight').split(','), waves = (E.WAVES ?? '5').split(',').map(Number), F = Number(E.FRAMES ?? 1500), every = Number(E.EVERY ?? 0), all: Record<string, unknown> = {}, tag = E.TAG ?? '';
  for (const w of waves) for (const side of SIDES) for (const bot of bots) {
    const o = await open(side.site, side.feel, E.PHONE === '1', `mode=${E.MODE ?? 'karate'}&wave=${w}`), id = `horde${tag}-w${w}-${bot}-${side.name}-s${E.SEED ?? 7}`, at = Date.now();
    await o.page.waitForFunction('window.__FEL_DEV__.scene.metadata.karateNeo && window.__FEL_DEV__.scene.metadata.karateNeo.enemies >= 8', null, { timeout: 60000, polling: 200 }).catch(() => {}); await sleep(1500);
    await o.page.evaluate(`window.__ls.horde({ frames: ${F}, every: ${every}, bot: '${bot}' })`);
    const ok = await o.page.waitForFunction('window.__ls.H.done', null, { timeout: 500000, polling: 300 }).then(() => true).catch(() => false);
    const got = await o.page.evaluate('({ rows: window.__ls.H.rows, shots: window.__ls.H.shots })') as { rows: { me: number[]; hits: number; strikes: number; foes: [number, number, number, string, number, number, number][] }[]; shots: string[] };
    got.shots.forEach((u, i) => fs.writeFileSync(path.join(OUT, 'fr', `${id}-${String(i).padStart(3, '0')}.jpg`), Buffer.from(u.split(',')[1], 'base64')));
    all[id] = got.rows; fs.writeFileSync(path.join(OUT, `horde${tag}.json`), JSON.stringify(all));
    const R = got.rows, starts: number[] = [], was = new Map<number, string>(), waitN = new Map<number, number>(); let near = 0, blind = 0, inMax = 0, atMax = 0, longest = 0, stunIn = 0; const who = new Set<number>(), offFor = new Map<number, number>();
    R.forEach((r, i) => { let inside = 0, at = 0; for (const [fid, x, z, ph, seen, isIn] of r.foes) {
      if (Math.hypot(x - r.me[0], z - r.me[1]) < 1.8) near++; if (isIn) inside++; if (isIn && ph === 'stun') stunIn++;
      if (ph === 'windup' || ph === 'strike') at++;
      if (ph === 'windup' && was.get(fid) !== 'windup') { starts.push(i); who.add(fid); waitN.set(fid, i); if (!seen && (offFor.get(fid) ?? 0) < 24) blind++; }
      offFor.set(fid, seen ? 0 : (offFor.get(fid) ?? 0) + 1); longest = Math.max(longest, i - (waitN.get(fid) ?? i)); if (!waitN.has(fid)) waitN.set(fid, i); was.set(fid, ph); }
      inMax = Math.max(inMax, inside); atMax = Math.max(atMax, at); });
    const same = starts.filter((s, i) => i && s - starts[i - 1] < 6).length;
    console.log(JSON.stringify({ id, ok, wall: Math.round((Date.now() - at) / 1000), frames: R.length, bodies: Math.max(...R.map((r) => r.foes.length)), nearAvg: +(near / R.length).toFixed(1), windups: starts.length, sameBeat: same, unwarnedOffScreen: blind, attackingMax: atMax, insideMax: inMax, stunnedKeepingATurn: stunIn, whoStruck: who.size, longestWaitSec: +(longest / 60).toFixed(1), hitsTaken: R.length ? R[R.length - 1].hits - R[0].hits : 0, errors: [...new Set(o.errors)].slice(0, 3) }));
    await o.close();
  }
}
if (JOB === 'time') {
  // one page at a time, the sides in turn, a fresh page each (two pages at once share the processor and one that is paused never answers)
  const res: Record<string, { p50: number[]; p95: number[] }> = {};
  for (let round = 0; round < Number(E.ROUNDS ?? 4); round++) for (const side of SIDES) {
    const o = await open(side.site, side.feel, true); await stand(o.page);
    await o.page.evaluate(`(() => { const F = window.__ls; F.k = 0; F.next = 0; F.rollUntil = 0; F.crowd(${JSON.stringify([...TEN, ...TEN.map(([k, x, z]) => [k, -x * 1.3, z + 1])])}); F.run({ frames: ${Number(E.FRAMES ?? 260)}, tick: (f) => { const h = window.__FEL_DEV__.scene.metadata.adventure.host; for (const a of h.world.actors.values()) if (a.kind === 'monster') a.stats.hp.cur = a.stats.hp.max; F.bot(f); } }); })()`);
    const ok = await done(o.page, 120), got = await o.page.evaluate('({ ms: window.__ls.ms, tier: window.__FEL_DEV__.scene.metadata.felTier })') as { ms: number[]; tier: string }, ms = got.ms.slice(60).sort((a, b) => a - b), r = (res[side.name] ??= { p50: [], p95: [] });
    r.p50.push(ms[ms.length >> 1]); r.p95.push(ms[Math.floor(ms.length * 0.95)]); console.log(round, side.name, ok, got.tier, ms.length, r.p50.at(-1), r.p95.at(-1)); await o.close();
  }
  const med = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1]; for (const k in res) console.log(k.padEnd(9), 'median p50', med(res[k].p50), 'p95', med(res[k].p95));
  fs.writeFileSync(path.join(OUT, 'time.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res));
}
await browser.close(); stop(); process.exit(0);
