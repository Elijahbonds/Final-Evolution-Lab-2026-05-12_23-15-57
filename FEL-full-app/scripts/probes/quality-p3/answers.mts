// QUALITY-P3, the decision card of 2026-12-29 (moment text, the last five score bars): the mode's own HUD, pictured IN THE REAL GAME
// at 390 x 844 and 844 x 390. For each scene: start it, play a few seconds, hold the frame (stop the render loop, so the mode cannot
// overwrite what is placed), then put each HUD patch on the mode's own HUD through the game's dev handle (__FEL_DEV__.hud, published
// on this loopback rig by `?hooks=1`) and shoot it. So the court, the bar and every slot are the host's own; the VALUES are placed,
// not earned (said on every sheet). A reading (each HUD text in the top third: words, colour, box) is written beside each picture.
//   npx tsx scripts/probes/quality-p3/answers.mts <outDir> --site=<tag> --tag=<tag> --plan=moments|bars|p4 [--only=duel,sprint]
//        [--sizes=phone,side,desk] [--feel=ui.scoreBarsOne:0] [--port=3661] [--play=6]
// The site is one states.mts built (`states.mts <outDir> --tag=<tag> --build-only`).
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIZES, type SizeId } from '../visual-pass/lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? '/tmp/quality-p3');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const TAG = arg('tag') ?? 'after';
const SITE = path.join(OUT, `site-${arg('site') ?? TAG}`);
const PORT = Number(arg('port') ?? 3661);
const PLAY = Number(arg('play') ?? 6);
const FEEL = arg('feel') ?? '';
const PLAN = arg('plan') ?? 'bars';
const SZ = ((arg('sizes') ?? 'phone,side').split(',')) as SizeId[];
const SHOTS = path.join(OUT, PLAN); fs.mkdirSync(SHOTS, { recursive: true });

type Patch = Record<string, unknown>;
/** scene → the HUD patches to place, one picture each. */
const PLANS: Record<string, Record<string, Patch[]>> = {
  // the five words of the card, each in a host that says it (or, where no running mode says it, in the host that would)
  moments: {
    skateboard: [{ banner: 'SAVED IT!' }],
    soccer: [{ banner: 'SAVED!' }, { banner: 'PARRIED CLEAR — SAVED' }, { banner: 'SAVED' }],
    duel: [{ banner: 'GUARD IMPACT! FREE HIT!' }],
    carnival: [{ banner: 'SAVED!' }, { banner: 'HIT!' }],
    derby: [{ banner: 'CRUSHED!' }, { banner: 'STRIKE!' }, { banner: 'STRIKE — LOOKING · 1 STRIKE' }],
  },
  // the five bars, each filled the way a busy moment fills it
  bars: {
    bigair: [{ score: 8450, attempt: 2, phase: 'Run', nextFoot: 'L', combo: 3, best: '9120', banner: 'BACKFLIP', note: 'UNDER-ROTATED', judge: '8.5' }],
    sprint: [{ clock: '6.42', distance: '60 m', phase: 'Drive', speed: '9.8', top: '10.1', rival: '0.3 m back', gap: '+0.12', sub13: '-0.31', split: '30 m 4.11 (−0.06)', falseStarts: 1, falseStartRule: 'two and you are out', hint: 'Alternate L / R on the beat' }],
    brainbrawl: [{ score: 1200, clock: 12, streak: 3, strikes: '✕✕' }, { score: 1200, clock: 3, roundKind: 'review', reviewOf: '3/5', reviewRight: 2 }],
    soccer: [{ round: 'KICK 3/5', clock: 8, score: 2, flow: 74, kinetic: 'KINETIC' }, { round: 'KICK 3/5', clock: 2, score: '2 GOALS', flow: 20, combo: 4 }],
    volleyball: [{ round: 'RALLY 4', score: 12, blockReady: 'READY', combo: 3 }],
    duel: [{ hp: 84, guard: 60, foeHp: 52, foeGuard: 35, foeChi: 70, round: 2, wins: 1, foeWins: 0, timeLeft: 41, hint: 'A slash · B guard' }, { hp: 20, guard: 5, foeHp: 100, foeGuard: 100, foeChi: 100, round: 3, wins: 1, foeWins: 1, timeLeft: 8 }],
  },
  // QUALITY-P4 (2026-12-29): the timing games' bar when it fits (the plain kick row) and when it does not (FLOW with KINETIC, a
  // combo; Beach Rally's FLOW with the block chip), and the sprint's SUB-13 chip when behind. The first soccer patch is the control:
  // a row that fits must be the same picture before and after.
  p4: {
    soccer: [{ round: 'KICK 3/5', clock: 8, score: 2, flow: 74 }, { round: 'KICK 3/5', clock: 8, score: 2, flow: 74, kinetic: 'KINETIC' }, { round: 'KICK 3/5', clock: 2, score: '2 GOALS', flow: 20, kinetic: 'KINETIC', combo: 4 }],
    volleyball: [{ round: 'RALLY 4', score: 12, blockReady: 'READY', combo: 3 }],
    sprint: [{ clock: '6.42', distance: '60 m', phase: 'Drive', speed: '9.8', top: '10.1', rival: '0.3 m back', gap: '-0.12', sub13: '-0.31' }, { clock: '6.42', distance: '60 m', phase: 'Drive', gap: '+0.12', sub13: '+0.31' }],
  },
};
const plan = PLANS[PLAN]; if (!plan) { console.error('no such plan', PLAN); process.exit(1); }
const ONLY = (arg('only') ?? Object.keys(plan).join(',')).split(',').filter(Boolean);

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

/** Every HUD text in the frame: words, drawn colour, the plate under it, its box; and the frame's own first row. */
const READ = `(() => {
  const frame = document.querySelector('[data-hud-frame]'); if (!frame) return { frame: null, texts: [] };
  const texts = []; const seen = new Set();
  const w = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const t = (n.nodeValue || '').trim(); const el = n.parentElement; if (!t || !el || seen.has(el)) continue; seen.add(el);
    const s = getComputedStyle(el); const r = el.getBoundingClientRect(); if (r.width < 2 || s.display === 'none' || s.visibility === 'hidden') continue;
    let bg = 'none'; for (let p = el; p && p !== frame; p = p.parentElement) { const b = getComputedStyle(p).backgroundColor; if (b && b !== 'rgba(0, 0, 0, 0)') { bg = b; break; } }
    texts.push({ text: t.slice(0, 48), call: el.getAttribute('data-hud-call'), color: s.color, plate: bg, px: Math.round(parseFloat(s.fontSize) * 10) / 10, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }); }
  const bar = frame.querySelector('[data-hud-top-bar]'); const fr = frame.getBoundingClientRect();
  return { vw: innerWidth, vh: innerHeight, frame: [Math.round(fr.left), Math.round(fr.top), Math.round(fr.width), Math.round(fr.height)], kitBar: bar ? bar.getAttribute('data-hud-top-bar') : null,
    barBox: bar ? (() => { const r = bar.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; })() : null, texts };
})()`;

const outFile = path.join(OUT, `${PLAN}-${TAG}.json`);
const results: Record<string, unknown> = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
const launch = () => chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let browser = await launch();
for (const size of SZ) for (const scene of ONLY) {
  const patches = plan[scene]; if (!patches) { console.log(scene, 'not in the plan'); continue; }
  const id = `${size}-${scene}`;
  let timer: NodeJS.Timeout | undefined;
  const hung = await Promise.race([(async () => {
    const ctx = await browser.newContext(SIZES[size]);
    const page = await ctx.newPage();
    const t0 = Date.now();
    try {
      await page.goto(`${base}#${scene}?hooks=1${FEEL ? `&feel=${FEEL}` : ''}`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 90000 });
      const start = page.getByText(/tap to start/i).first();
      const started = await start.waitFor({ state: 'visible', timeout: 150000 }).then(() => true).catch(() => false);
      if (!started) { results[id] = { error: 'no start card within 150 s' }; console.log(id, 'NO START'); await ctx.close(); return false; }
      await page.waitForTimeout(600);
      { const bb = await start.boundingBox(); if (bb) { if (SIZES[size].hasTouch) await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); } }
      for (let t = 0; t < 40; t++) { const p = await page.evaluate(() => document.querySelector('[data-splash-phase]')?.getAttribute('data-splash-phase') ?? null); if (!p || p === 'playing') break; await page.waitForTimeout(1000); }
      let handle = false;
      for (let t = 0; t < 10 && !handle; t++) { handle = await page.evaluate(() => { const d = (window as any).__FEL_DEV__; return !!(d?.hud && d?.scene); }); if (!handle) await page.waitForTimeout(500); }
      if (!handle) { results[id] = { error: 'no dev handle: the HUD could not be filled' }; console.log(id, 'NO HANDLE'); await page.screenshot({ path: path.join(SHOTS, `${TAG}-${id}-nohandle.jpg`), type: 'jpeg', quality: 86 }); await ctx.close(); return false; }
      await page.waitForTimeout(PLAY * 1000);
      await page.evaluate(() => { (window as any).__FEL_DEV__.scene.getEngine().stopRenderLoop(); });
      const rows: unknown[] = [];
      for (let i = 0; i < patches.length; i++) {
        if ('banner' in patches[i]) { await page.evaluate(() => { (window as any).__FEL_DEV__.hud({ banner: '' }); }); await page.waitForTimeout(250); }
        await page.evaluate((p) => { (window as any).__FEL_DEV__.hud(p); }, patches[i]);
        await page.waitForTimeout(900);
        const read = await page.evaluate(READ);
        const file = `${TAG}-${id}-${i}.jpg`;
        await page.screenshot({ path: path.join(SHOTS, file), type: 'jpeg', quality: 88, timeout: 120000 });
        rows.push({ patch: patches[i], file, read });
      }
      results[id] = { rows }; fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
      console.log(id, 'ok', Math.round((Date.now() - t0) / 1000) + 's');
    } catch (e) { results[id] = { error: String(e).slice(0, 200) }; console.log(id, 'FAILED', String(e).slice(0, 160)); }
    fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
    await ctx.close().catch(() => {});
    return false;
  })(), new Promise<boolean>((res) => { timer = setTimeout(() => res(true), 420000); })]);
  clearTimeout(timer);
  if (hung) { results[id] = { error: 'no answer in 420 s' }; fs.writeFileSync(outFile, JSON.stringify(results, null, 1)); console.log(id, 'HUNG: new browser'); try { browser.process()?.kill('SIGKILL'); } catch { /* gone */ } browser = await launch(); }
}
await browser.close().catch(() => {});
stop();
console.log('done');
process.exit(0);
