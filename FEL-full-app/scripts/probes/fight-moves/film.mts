// FIGHT-MOVES film rig (lane/fight-moves, 2026-12-28): the Adventure's fight in the REAL running mode, on the frame clock (_vclock-page.js).
//   JOB=bundle SITE=<dir>              the page (esbuild; no Next). For true old code: copy this folder into a checkout of it and bundle there
//   JOB=prove  SITE= OUT= FACES=yard,story   a scripted fight to its end; which clip was on the hero at every strike, guard, roll and dash frame
//   JOB=film   SITE= OUT= SIDES='today={..};new={..}' TAKES=a,b   the takes below, both sides, from the game camera and the side (then sheet.py)
// Models: this checkout's own public/ when it has the models, else PUBLIC=<app>.
//   env JOB=... npx tsx scripts/probes/fight-moves/film.mts      PORT 4005 (docs/LANES.md)
import { chromium, devices, type Page } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..');
const E = process.env, JOB = E.JOB ?? 'prove', OUT = E.OUT ?? '/tmp/fight-moves', SITE = E.SITE ?? path.join(OUT, 'site'), PORT = Number(E.PORT ?? 4005);
const PUBLIC_APP = E.PUBLIC ?? (fs.existsSync(path.join(APP, 'public/models')) ? APP : '/home/user/wt/smoke/FEL-full-app');
fs.mkdirSync(OUT, { recursive: true });
if (JOB === 'bundle') {
  fs.mkdirSync(path.join(SITE, 'play/adventure'), { recursive: true });
  const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
  await esbuild.build({ absWorkingDir: APP, entryPoints: [path.join(HERE, 'entry.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"development"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"development"}};' }, loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'fm.js') });
  execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(SITE, 'fm.css')], { cwd: APP, stdio: 'ignore' });
  fs.writeFileSync(path.join(SITE, 'play/adventure/index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fm.css"><style>html,body,#root{margin:0;height:100%;background:#000;overflow:hidden}</style></head><body><div id="root"></div><script src="/fm.js"></script></body></html>');
  console.log('built', (fs.statSync(path.join(SITE, 'fm.js')).size / 1e6).toFixed(1), 'MB'); process.exit(0);
}
const server = spawn(process.execPath, [path.join(PUBLIC_APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => process.exit(143));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), ORIGIN = `http://127.0.0.1:${PORT}/play/adventure/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(ORIGIN)).ok) break; } catch { /* not yet */ } await sleep(250); }
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const W = Number(E.W ?? 480), H = Number(E.H ?? 270);

async function open(face: string, feel: Record<string, number>, extra = ''): Promise<{ page: Page; errors: string[]; close(): Promise<void> }> {
  const ctx = await browser.newContext(E.PHONE ? { ...devices['iPhone 13'], viewport: { width: W, height: H }, deviceScaleFactor: 1 } : { viewport: { width: W, height: H }, deviceScaleFactor: 1 });   // PHONE=1 W=390 H=700: a phone, upright
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage(), errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (/FEL-ANIM\] (REFUSED|MISSING)/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  const q = `perf=off&feel=${encodeURIComponent(JSON.stringify(feel))}${feel['combat.lockFeet'] ? '&lockFeet=1' : ''}${extra}`;
  await page.goto(`${ORIGIN}?${face === 'story' ? 'face=story&beat=b08-camp1' : `mode=${face === 'yard' ? 'adventure&face=yard&at=camp' : face}`}&${q}`, { waitUntil: 'load' });
  if (face === 'story') {
    const pick = await page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 180000 }).then((h) => h.getAttribute('data-testid'));
    if (pick === 'adventure-partner-picker') { await page.locator('[data-testid^="partner-species-"]').first().click(); await sleep(300); await page.getByTestId('adventure-partner-confirm').click(); }
    await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 300000 });
    await page.getByTestId('adventure-start').click();
    for (let k = 0; k < 60; k++) { if (await page.evaluate(`(() => { const a = window.__FEL_DEV__?.scene?.metadata?.adventure; if (!a) return null; if (a.session.paused) a.session.runner.skipScene(); return a.session.paused; })()`).catch(() => null) === false) break; await sleep(300); }
  } else {
    await page.waitForFunction('window.__phase === "ready" || window.__phase === "playing" || window.__err', null, { timeout: 300000 });
    for (let k = 0; k < 20 && await page.evaluate('window.__phase') !== 'playing'; k++) { await page.evaluate(`window.__bus.emit({t:'button',btn:'START',pressed:true}); window.__bus.emit({t:'button',btn:'START',pressed:false})`); await sleep(500); }
  }
  await page.evaluate(`window.__VC_CFG = { startPaused: false, seed: 7 }`);
  await page.evaluate(fs.readFileSync(path.join(HERE, '../_vclock-page.js'), 'utf8'));
  await page.evaluate(fs.readFileSync(path.join(HERE, 'page.js'), 'utf8'));
  const err = await page.evaluate('window.__err'); if (err) throw new Error(String(err));
  return { page, errors, close: () => ctx.close() };
}
const done = (p: Page, sec: number) => p.waitForFunction('window.__fm.done', null, { timeout: sec * 1000, polling: 500 }).then(() => true).catch(() => false);
interface Row { f: number; t: number; st: string; move: string | null; mt: number; hit: boolean; dash: number; roll: number; hom: number; guard: boolean; stun: number; clips: [string, number, number][] | null; ev: unknown[][]; [k: string]: unknown }
const save = (name: string, url?: string) => { if (url) fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64')); };

// JOB=ask FACES=<face> ASK=<js>: open the mode and print what an expression says of it (who stands where), before trusting a longer run.
if (JOB === 'ask') { for (const face of (E.FACES ?? 'yard').split(',')) { const o = await open(face, sides()[0][1]); console.log(face, JSON.stringify(await o.page.evaluate(E.ASK ?? '1'), null, 1)); await o.close(); } }

if (JOB === 'prove') {
  const summary: Record<string, unknown> = {};
  for (const face of (E.FACES ?? 'yard,story').split(',')) for (const [side, feel] of sides()) {
    const o = await open(face, feel);
    if (face === 'yard') await o.page.evaluate(`(() => { const h = window.__FEL_DEV__.scene.metadata.adventure.host; for (const a of [...h.world.actors.values()]) if (a.kind === 'monster' && !/skitter|swarm.1/.test(a.id)) h.despawn(a.id); h.player.warp = { x: -1, y: 0, z: 152 }; })()`);
    if (face === 'story') await o.page.evaluate(`(() => { const p = window.__FEL_DEV__.scene.metadata.adventure.host.player; p.warp = { x: 0, y: 0, z: -318 }; })()`);   // 12 m short of the first camp
    const t0 = Date.now();
    await o.page.evaluate(`window.__fm.run({ frames: ${E.FRAMES ?? 900}, every: 1, views: ['game'] }); window.__fm.shoot = (r) => window.__fm.shots.length < 60 && !!(r.ev.length || r.roll > 0.2 && r.roll < 0.25 || r.guard && r.f % 15 === 0); window.__fm.pins = [window.__fm.bot]`);
    const ok = await done(o.page, 400);
    const { rows, shots, won } = await o.page.evaluate('({ rows: window.__fm.rows, shots: window.__fm.shots, won: !!window.__fm.won })') as { rows: Row[]; shots: { f: number; game?: string }[]; won: boolean };
    const top = (r: Row) => (r.over as [string, number] | null)?.[1] ? `${(r.over as [string, number])[0]} (top half)` : (r.clips ?? []).slice().sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'none';
    const tally = (sel: (r: Row) => boolean) => { const c: Record<string, number> = {}; for (const r of rows) if (sel(r)) c[top(r)] = (c[top(r)] ?? 0) + 1; return c; };
    summary[`${face}-${side}`] = {
      finished: won, wallSec: Math.round((Date.now() - t0) / 1000), done: ok, frames: rows.length,
      swings: rows.filter((r, i) => r.move && (!rows[i - 1] || rows[i - 1].move !== r.move || (rows[i - 1].mt as number) > r.mt)).length,
      hitsLanded: rows.flatMap((r) => r.ev).filter((e) => e[2] === 'hit' && e[0] === 'player').length, kos: rows.flatMap((r) => r.ev).filter((e) => e[0] === 'ko').length,
      clipWhileSwinging: tally((r) => !!r.move), clipOnTheHitFrame: tally((r) => !!r.move && r.hit && r.mt < 0.16 && r.mt > 0), clipWhileGuarding: tally((r) => r.guard && !r.move), clipWhileRolling: tally((r) => r.roll > 0), clipWhileDashing: tally((r) => r.dash > 0 || r.hom > 0), clipWhileCasting: tally((r) => !!r.cast), casts: rows.filter((r, i) => r.cast && !rows[i - 1]?.cast).length, rolls: rows.filter((r, i) => r.roll > 0 && !(rows[i - 1]?.roll > 0)).length, dashes: rows.filter((r, i) => r.dash > 0 && !(rows[i - 1]?.dash > 0)).length, heroHiddenFrames: rows.filter((r) => (r.hid as number) >= 2).length, longestHidden: Math.max(0, ...rows.map((r, i) => { let n = 0; while (rows[i + n] && (rows[i + n].hid as number) >= 2) n++; return n; })), errors: [...new Set(o.errors)].slice(0, 6),
    };
    console.log(face, side, JSON.stringify(summary[`${face}-${side}`], null, 1));
    fs.writeFileSync(path.join(OUT, `prove-${face}-${side}.json`), JSON.stringify(rows));
    for (const s of shots.slice(0, 60)) { const r = rows[s.f]; save(`p-${face}-${side}-${String(s.f).padStart(4, '0')}-${r?.move ?? (r?.roll ? 'roll' : r?.guard ? 'guard' : 'ev')}.jpg`, s.game); }
    await o.close();
  }
  fs.writeFileSync(path.join(OUT, 'prove.json'), JSON.stringify(summary, null, 1));
}

// ── the takes: each on a fresh stand in the camp, one brute held still in front (or at the side); [frame, events] pairs are pad presses ──
const b = (btn: string, f: number, hold = 2): [number, object[]][] => [[f, [{ t: 'button', btn, pressed: true }]], [f + hold, [{ t: 'button', btn, pressed: false }]]];
const st = (f: number, x: number, y: number): [number, object[]] => [f, [{ t: 'stick', side: 'L', x, y: -y }]];
const trig = (f: number, hold: number): [number, object[]][] => [[f, [{ t: 'trigger', side: 'R', value: 1 }]], [f + hold, [{ t: 'trigger', side: 'R', value: 0 }]]];
const slot = (f: number, n: number): [number, object[]][] => Array.from({ length: n }, (_, k) => [[f + k * 4, [{ t: 'dpad', dir: 'right', pressed: true }]], [f + k * 4 + 2, [{ t: 'dpad', dir: 'right', pressed: false }]]] as [number, object[]][]).flat();
interface Take { /** A foe of the camp by its own id, live (default: the brute, held still). */ who?: string; frames: number; from: number; foe: [number, number] | null; live?: boolean; script: [number, object[]][] }
const TAKES: Record<string, Take> = {
  // real hits: a live foe, nothing held still, its own answer to each blow
  hitSkitter: { who: 'skitter.1', live: true, frames: 96, from: 8, foe: [0, 1.5], script: [...b('X', 10), ...b('X', 24), ...b('X', 38)] },
  hitBrute: { live: true, frames: 96, from: 8, foe: [0, 1.7], script: [...b('Y', 10), ...b('Y', 32)] },
  string: { frames: 74, from: 8, foe: [0, 1.5], script: [...b('X', 10), ...b('X', 24), ...b('X', 38)] },
  heavies: { frames: 74, from: 8, foe: [0, 1.5], script: [...b('Y', 10), ...b('Y', 30)] },
  beside: { frames: 46, from: 8, foe: [1.4, -0.2], script: [...b('X', 10), ...b('X', 24)] },
  run: { frames: 60, from: 18, foe: [0, 7], script: [st(0, 0, 1), ...b('X', 34), ...b('X', 46)] },
  far: { frames: 74, from: 8, foe: [0, 3], script: [...b('X', 10), ...b('X', 24), ...b('X', 38)] },
  guard: { frames: 150, from: 8, foe: [0, 1.6], live: true, script: [...b('L1', 14, 132)] },
  rollLeft: { frames: 60, from: 18, foe: [0, 2.4], script: [...b('R1', 4), st(16, -1, 0), ...b('B', 20), st(30, 0, 0)] },
  rollRight: { frames: 60, from: 18, foe: [0, 2.4], script: [...b('R1', 4), st(16, 1, 0), ...b('B', 20), st(30, 0, 0)] },
  rollHold: { frames: 80, from: 18, foe: [0, 9], script: [...b('R1', 4), st(16, 1, 0), ...b('B', 20), ...b('X', 28)] },
  rollBack: { frames: 60, from: 18, foe: [0, 2.4], script: [...b('R1', 4), ...b('B', 20)] },
  rollIn: { frames: 60, from: 18, foe: [0, 4], script: [...b('R1', 4), st(16, 0, 1), ...b('B', 20), st(30, 0, 0)] },
  circle: { frames: 90, from: 20, foe: [0, 3], script: [...b('R1', 4), st(12, 1, 0), ...b('X', 60), st(74, 0, -1)] },
  runRight: { frames: 80, from: 30, foe: [0, 4], script: [...b('R1', 4), st(12, 1, 0)] },
  runLeft: { frames: 80, from: 30, foe: [0, 4], script: [...b('R1', 4), st(12, -1, 0)] },
  runBack: { frames: 80, from: 30, foe: [0, 3], script: [...b('R1', 4), st(12, 0, -1)] },
  charge: { frames: 90, from: 8, foe: [0, 2], script: [...b('Y', 12, 60)] },
  rollStrike: { frames: 70, from: 18, foe: [0, 3.6], script: [...b('R1', 4), st(16, 0, 1), ...b('B', 20), st(30, 0, 0), ...b('X', 34)] },
  // the eight stick strikes, each on the press that throws it (knob combat.stickStrikesV1); the stick is let go again at once
  sideL: { frames: 46, from: 8, foe: [0, 1.6], script: [st(10, 1, 0), ...b('X', 11), st(13, 0, 0)] },
  backL: { frames: 46, from: 8, foe: [0, 1.6], script: [st(10, 0, -1), ...b('X', 11), st(13, 0, 0)] },
  sideY: { frames: 50, from: 8, foe: [0, 1.6], script: [st(10, 1, 0), ...b('Y', 11), st(13, 0, 0)] },
  linkF: { frames: 54, from: 8, foe: [0, 1.6], script: [...b('X', 10), st(23, 0, 1), ...b('X', 24), st(26, 0, 0)] },
  linkB: { frames: 54, from: 8, foe: [0, 1.6], script: [...b('X', 10), st(23, 0, -1), ...b('X', 24), st(26, 0, 0)] },
  endL: { frames: 74, from: 24, foe: [0, 1.6], script: [...b('X', 10), ...b('X', 24), st(37, 1, 0), ...b('X', 38), st(40, 0, 0)] },
  endY: { frames: 74, from: 24, foe: [0, 1.6], script: [...b('X', 10), ...b('X', 24), st(37, 1, 0), ...b('Y', 38), st(40, 0, 0)] },
  sweep: { frames: 74, from: 24, foe: [0, 1.6], script: [...b('X', 10), ...b('X', 24), st(37, 0, -1), ...b('X', 38), st(40, 0, 0)] },
  jumpSpin: { frames: 60, from: 8, foe: [0, 2], script: [...b('A', 10), ...b('Y', 20)] },
  dash: { frames: 50, from: 14, foe: null, script: [st(14, 0, 1), ...b('B', 18), st(34, 0, 0)] },
  bolt: { frames: 60, from: 8, foe: [0, 5], script: [...trig(12, 4)] },
  jumpKick: { frames: 60, from: 8, foe: [0, 2], script: [...b('A', 10), ...b('X', 20)] },
};
if (JOB === 'film') {
  const want = (E.TAKES ?? Object.keys(TAKES).join(',')).split(','), frames = path.join(OUT, 'fr'), rowsOf: Record<string, Row[]> = {}; fs.mkdirSync(frames, { recursive: true });
  for (const [side, feel] of sides()) {
    const o = await open('yard', feel);
    for (const name of want) {
      const t = TAKES[name];
      await o.page.evaluate(`(() => { const F = window.__fm, h = window.__FEL_DEV__.scene.metadata.adventure.host, p = h.player; for (const a of [...h.world.actors.values()]) if (a.kind === 'monster') h.despawn(a.id);
        p.warp = { x: -1, y: 0, z: 150 }; p.lock = null; for (const k of ['hp', 'stamina', 'energy']) p.stats[k].cur = p.stats[k].max; F.body = {}; F.pins = [];
        for (const btn of ['A', 'B', 'X', 'Y', 'L1', 'R1']) window.__bus.emit({ t: 'button', btn, pressed: false }); window.__bus.emit({ t: 'stick', side: 'L', x: 0, y: 0 }); window.__bus.emit({ t: 'stick', side: 'L', x: 0, y: -0.4 }); F.run({ frames: 40, views: [] }); })()`);
      await done(o.page, 60); await o.page.evaluate(`window.__bus.emit({ t: 'stick', side: 'L', x: 0, y: 0 }); window.__fm.run({ frames: 40, views: [] })`); await done(o.page, 60);
      await o.page.evaluate(`(() => { const F = window.__fm, h = window.__FEL_DEV__.scene.metadata.adventure.host, p = h.player; ${t.foe ? `const y = p.facingYaw, r = [${t.foe}], at = { x: p.pos.x + Math.cos(y) * r[0] + Math.sin(y) * r[1], y: 0, z: p.pos.z - Math.sin(y) * r[0] + Math.cos(y) * r[1] };
        const d = h.spawnMonster(window.__FM.MONSTERS['${(t.who ?? 'brute.1').split('.')[0]}'], '${t.who ?? 'brute.1'}', at)   /* an id of the camp: the yard draws no other */; ${t.live ? 'p.stats.hp.cur = p.stats.hp.max;' : "F.pins = [() => { d.stats.hp.cur = d.stats.hp.max; d.stunSec = Math.max(d.stunSec, 0.3); }];"}` : ''}
        const q = h.partnerActor; if (q) F.pins.push(() => { q.warp = { x: p.pos.x + 40, y: 0, z: p.pos.z - 20 }; });   // the partner fights elsewhere
        F.run({ frames: ${t.frames}, from: ${t.from}, every: 2, views: ['game', 'side'], script: ${JSON.stringify(t.script)}, sideYaw: p.facingYaw, sideR: 4.4 }); })()`);
      await done(o.page, 120);
      const got = await o.page.evaluate('({ rows: window.__fm.rows, shots: window.__fm.shots })') as { rows: Row[]; shots: { f: number; game?: string; side?: string }[] };
      rowsOf[`${name}-${side}`] = got.rows;
      got.shots.forEach((s, i) => { save(`fr/${name}-${side}-game-${String(i).padStart(3, '0')}.jpg`, s.game); save(`fr/${name}-${side}-side-${String(i).padStart(3, '0')}.jpg`, s.side); });
      console.log(side, name, 'shots', got.shots.length, 'hidden', got.rows.filter((r) => (r.hid as number) >= 2).length, 'of', got.rows.length, 'moves', [...new Set(got.rows.map((r) => r.move).filter(Boolean))].join(','), 'clips', [...new Set(got.rows.map((r) => (r.over as [string] | null)?.[0] ?? r.clips?.[r.clips.length - 1]?.[0]))].join(','), 'ev', got.rows.flatMap((r) => r.ev).map((e) => e.join('/')).join(' ').slice(0, 160));
    }
    if (o.errors.length) console.log(side, 'errors', [...new Set(o.errors)].slice(0, 5));
    await o.close(); fs.writeFileSync(path.join(OUT, 'film.json'), JSON.stringify(rowsOf));
  }
}
function sides(): [string, Record<string, number>][] { return (E.SIDES ?? 'today={}').split(';').filter(Boolean).map((s) => { const i = s.indexOf('='); return [s.slice(0, i), JSON.parse(s.slice(i + 1))]; }); }
await browser.close(); stop(); process.exit(0);
