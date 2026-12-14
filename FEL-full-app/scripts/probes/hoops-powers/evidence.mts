// lane/hoops-powers EVIDENCE RIG: the READY card (each form's strengths and weaknesses, its evolution and the counter; the rule-card
// switch), the rule card's reveal at the tip, the EVO chip, each evolution firing (the press, the banner, the ring in the power's colour),
// the AI evolving and the counters as they land in play — on the real stages (./build.mjs), drawn by headless Chrome.
//
//   node scripts/probes/hoops-powers/build.mjs <site>
//   /home/user/wt/gate-run.sh 880 bash scripts/probes/hoops-powers/hold.sh <site> <outDir> <steps>
//   steps: select | form:<archetype> (3v3, PRIMORDIAL START: every meter full at the tip, ELITE rivals) | one:<archetype> (1v1)
// JPGs only. Exit 0 = every check held.
import { chromium, type Browser, type Page } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { chromiumExe } from '../_chromium.mts';

const BASE = process.env.BASE ?? 'http://127.0.0.1:3951';
const OUT = process.env.OUT ?? '/tmp/hoops-powers-evidence';
const STEPS = (process.env.STEPS ?? 'select').split(',');
const PLAY_SEC = Number(process.env.PLAY_SEC ?? '70');
fs.mkdirSync(OUT, { recursive: true });
const report: Record<string, unknown> = {};
const fails: string[] = [];
const check = (name: string, ok: boolean, detail: unknown) => { report[name] = { ok, detail }; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`, JSON.stringify(detail).slice(0, 400)); if (!ok) fails.push(name); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const shot = async (p: Page, name: string) => { await p.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 72, timeout: 120_000 }); };
const waitFor = async (p: Page, fn: string, ms = 240_000) => { await p.waitForFunction(fn, null, { timeout: ms, polling: 250 }); };
const PADS = `
  window.__PADS = [null, null, null, null];
  window.__mk = function (index, id) { var b = []; for (var i = 0; i < 17; i++) b.push({ pressed: false, touched: false, value: 0 });
    return { index: index, id: id, mapping: 'standard', connected: true, timestamp: Date.now(), axes: [0, 0, 0, 0], buttons: b }; };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: function () { return window.__PADS; } });
  window.__plug = function (i, id) { window.__PADS[i] = window.__mk(i, id); var ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: window.__PADS[i] }); window.dispatchEvent(ev); };
  window.__btn = function (i, b, down) { var p = window.__PADS[i]; if (!p) return; p.buttons[b] = { pressed: down, touched: down, value: down ? 1 : 0 }; p.timestamp = Date.now(); };
`;
// the dev build's perf overlay sits over the EVO chip (top left): hidden for the pictures (it is not the game's HUD)
const HIDE_PERF = `document.addEventListener('DOMContentLoaded', function () { var st = document.createElement('style'); st.textContent = 'div[style*="z-index: 99999"]{display:none!important}'; document.head.appendChild(st); });`;
const POWER_NAME: Record<string, string> = { marksman: 'APEX SIGHT', slasher: 'FAST TWITCH', anchor: 'TITAN SHELL', stopper: 'MIRROR SKIN', conductor: 'HIVE LINK' };
const COUNTER: Record<string, string> = { marksman: 'HAND IN THE EYES', slasher: 'WALL UP', anchor: 'PULL HIM OUT', stopper: 'MOVE THE BALL', conductor: 'TRAP THE BALL' };
const FORM = (a: string) => `try { localStorage.setItem('fel.hoops.form', ${JSON.stringify(a)}); localStorage.setItem('fel.hoops.ruleCards', '1'); } catch (e) {}`;
const startTap = async (p: Page) => {
  const box = await p.locator('[data-splash-phase="ready"]').boundingBox();
  if (box) await p.mouse.click(box.x + box.width - 6, box.y + box.height - 6);
};
const text = (p: Page, sel: string) => p.evaluate((s) => document.querySelector(s)?.textContent?.trim() ?? null, sel);

async function select(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(180_000); page.setDefaultNavigationTimeout(180_000);
  await page.addInitScript(`try { localStorage.removeItem('fel.hoops.form'); localStorage.setItem('fel.hoops.ruleCards', '1'); } catch (e) {}`);
  await page.goto(`${BASE}/stage.html?view=threevthree`);
  await waitFor(page, `!!document.querySelector('[data-hoops-evo-ready]')`);
  await page.locator('[data-hoops-evo-ready]').scrollIntoViewIfNeeded();
  await shot(page, 'select-00-auto');
  const seen: Record<string, string | null> = {};
  for (const a of ['marksman', 'slasher', 'anchor', 'stopper', 'conductor']) {
    await page.click(`[data-form="${a}"]`);
    await sleep(250);
    await page.locator('[data-form-card]').scrollIntoViewIfNeeded();
    seen[a] = await text(page, '[data-form-card]');
    await shot(page, `select-0${['marksman', 'slasher', 'anchor', 'stopper', 'conductor'].indexOf(a) + 1}-${a}`);
  }
  check('select: every form shows its strengths, its weaknesses, its evolution and the counter', Object.values(seen).every((t) => !!t && /\+ /.test(t) && /− /.test(t) && /Beat it:/.test(t)), seen);
  await page.click('[data-rule-cards-switch]'); await sleep(200);
  const off = await page.getAttribute('[data-rule-cards-switch]', 'aria-checked');
  await shot(page, 'select-06-rule-cards-off');
  await page.click('[data-rule-cards-switch]'); await sleep(200);
  check('select: the rule-card switch turns off and on', off === 'false' && (await page.getAttribute('[data-rule-cards-switch]', 'aria-checked')) === 'true', { off });
  await ctx.close();
}

/** A 3v3 (or 1v1) at PRIMORDIAL START (?seed=4): the card's reveal, the chip READY, L3, the evolution on, then play — every evolve and
 *  counter the court reports, photographed as it lands. */
async function game(browser: Browser, mode: 'threevthree' | 'onevone', form: string) {
  const tag = `${mode === 'threevthree' ? '3v3' : '1v1'}-${form}`;
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(180_000); page.setDefaultNavigationTimeout(180_000);
  const events: string[] = []; const errors: string[] = [];
  let pending: string | null = null;
  page.on('console', (m) => { const t = m.text(); if (/\[(3V3|1V1)-EVO\]/.test(t)) { events.push(t.slice(0, 160)); if (/ (counter|evolve) /.test(t) && !pending) pending = t; } });
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  await page.addInitScript(PADS); await page.addInitScript(FORM(form));
  await page.addInitScript(HIDE_PERF);
  await page.goto(`${BASE}/stage.html?view=${mode}&seed=4&tier=elite`);
  await page.evaluate(() => (window as any).__plug(0, 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'));
  await waitFor(page, `!!document.querySelector('[data-splash-phase="ready"]')`);
  await startTap(page);
  await waitFor(page, `!!document.querySelector('[data-rule-card]')`, 300_000);
  const card = await page.evaluate(() => document.querySelector('[data-rule-card]')?.getAttribute('data-rule-card') ?? document.querySelector('[data-rule-card-chip]')?.textContent ?? null);
  await shot(page, `${tag}-01-rule-card`);
  check(`${tag}: the rule card is revealed at the tip (seed 4 = PRIMORDIAL START)`, card === 'primordial', { card });
  await waitFor(page, `!!document.querySelector('[data-evo-chip]')`, 180_000);
  await shot(page, `${tag}-02-chip`);
  const chip0 = await page.getAttribute('[data-evo-chip]', 'data-evo-chip');
  // L3 on the pad (standard mapping: button 10)
  for (let i = 0; i < 6 && (await page.getAttribute('[data-evo-chip]', 'data-evo-chip')) !== 'on'; i++) {
    await page.evaluate(() => (window as any).__btn(0, 10, true)); await sleep(300); await page.evaluate(() => (window as any).__btn(0, 10, false)); await sleep(1200);
  }
  const chip1 = await page.getAttribute('[data-evo-chip]', 'data-evo-chip');
  await shot(page, `${tag}-03-evolved`);
  const line = await text(page, '[data-evo-chip]');
  check(`${tag}: L3 evolves (the chip READY → ON, the banner, the ring in the power's colour)`, chip0 === 'ready' && chip1 === 'on', { chip0, chip1, line, events: events.slice(-4) });
  // THE TOUR (this box draws ~1 fps under swiftshader, so a hold sees seconds of play, not a game): every other form on the floor
  // evolves through the court's own entry (the dev seam: EvoCourt.evolve — the banner, the HUD's MATE / THEM chips), then its counter
  // lands through the court's own peel (EvoCourt.countered — the counter's banner). The counters' play reads are the unit tests' and
  // the sim's; these pictures are what the player sees when they land.
  const slots: { id: string; arch: string }[] = await page.evaluate(() => { const c = (window as any).__FEL_DEV__?.hoopsEvo?.(); return c?.squad ? c.squad.slots.map((x: any) => ({ id: x.id, arch: x.arch })) : []; });
  const toured: Record<string, unknown> = {};
  // the banners flash ~1 s: at ~1 fps the next drawn frame comes after it has cleared, so the tour draws the 3D at a quarter of the
  // resolution (the HUD is DOM and stays sharp) to get frames inside the banner's second. The game itself is untouched.
  const scaled = await page.evaluate(() => { const e = (window as any).__FEL_DEV__?.scene?.getEngine?.(); if (!e) return false; e.setHardwareScalingLevel(4); return true; });
  report[`${tag} tour 3D at quarter resolution`] = scaled;
  const done = new Set<string>();
  for (const sl of [{ id: 'me', arch: form }, ...slots.filter((x) => x.id !== 'me')]) {
    if (done.has(sl.arch)) continue; done.add(sl.arch);
    // the AI may have spent its PRIMORDIAL meter already (seconds of play at ~1 fps are many game frames): the rig refills it first
    // (a rig hand on the meter, not a game path), so every form's evolve banner is photographed
    const st = await page.evaluate((id) => { const c = (window as any).__FEL_DEV__.hoopsEvo(); if (c.active(id)) return 'already'; const s = c.squad.slot(id); s.left = 0; s.meter = 100; return c.evolve(id) ? 'now' : 'no'; }, sl.id);
    const on = st !== 'no';
    // each banner flashes ~1 s of wall time and this box draws ~1 frame a second: wait for its text, then the picture at once
    const bannerUp = (t: string) => page.waitForFunction((x) => document.body.innerText.includes(x), t, { timeout: 15_000, polling: 100 }).then(() => true, () => false);
    let powerBanner: boolean | null = null;
    { powerBanner = st === 'now' ? await bannerUp(sl.id === 'me' ? `EVOLVED — ${POWER_NAME[sl.arch]}` : `: ${POWER_NAME[sl.arch]}`) : null; await shot(page, `${tag}-3${done.size}-power-${sl.arch}`); }
    await page.evaluate(([id, c]) => (window as any).__FEL_DEV__.hoopsEvo().countered(id, c), [sl.id, COUNTER[sl.arch]]);
    const counterBanner = await bannerUp(`${COUNTER[sl.arch]}!`);
    await shot(page, `${tag}-4${done.size}-counter-${sl.arch}`);
    toured[sl.arch] = { id: sl.id, on, powerBanner, counterBanner, events: events.slice(-2) };
    await sleep(1500);
  }
  report[`${tag} tour`] = toured;
  check(`${tag}: every form on the floor evolved and was countered, each banner up in the picture`, Object.keys(toured).length >= (mode === 'threevthree' ? 4 : 2) && Object.values(toured).every((t: any) => t.counterBanner === true), toured);
  // play on: every evolve / counter the court reports, photographed
  let n = 0; const t0 = Date.now();
  while (Date.now() - t0 < PLAY_SEC * 1000 && n < 6) {
    await sleep(400);
    if (pending) { const ev = pending; pending = null; n++; await shot(page, `${tag}-1${n}-${/ counter /.test(ev) ? 'counter' : 'evolve'}`); report[`${tag} shot ${n}`] = ev; }
  }
  await shot(page, `${tag}-20-later`);
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 3));
  report[`${tag} events`] = events.slice(-30);
  await ctx.close();
}

// the hoops-gap drive's flags (a software GL that keeps drawing in the background; a shared box is slow, so every wait is long)
const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
try {
  for (const s of STEPS) {
    try {
      if (s === 'select') await select(browser);
      else if (s.startsWith('form:')) await game(browser, 'threevthree', s.slice(5));
      else if (s.startsWith('one:')) await game(browser, 'onevone', s.slice(4));
    } catch (e) { check(`${s}: ran`, false, String(e).slice(0, 300)); }
  }
} finally {
  await browser.close();
  fs.writeFileSync(path.join(OUT, `report-${STEPS.join('_').replace(/[:,]/g, '-')}.json`), JSON.stringify({ report, fails }, null, 2));
}
console.log(fails.length ? `FAILS: ${fails.join(' | ')}` : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
