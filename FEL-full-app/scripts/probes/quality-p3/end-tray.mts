// QUALITY-P3, the end screen's actions (Q18; owner, decision card 2026-12-29: "One main action, two others, rest under "More""):
// the END CARD FIXTURE (app/dev/end-screen: the real EndScreen fed sample runs; the rig cannot finish a real game on software GL
// in a reasonable time, so the card is the fixture's and the scene behind it is a stand-in) pictured at 390 x 844, 844 x 390 and
// 1440 x 900, and DRIVEN: the tray shot, More tapped open and shot, then the focus walked with the keyboard and with a pad (a
// stand-in navigator.getGamepads the probe presses) through the tray, into More and back out. Every button's box is read.
//   npx tsx scripts/probes/quality-p3/end-tray.mts <outDir> --site=<tag> --tag=<tag> [--feel=ui.endActionsMore:0] [--sizes=phone,side,desk]
//        [--only=end-win,end-story] [--port=3671]
// The site is one states.mts built (`states.mts <outDir> --tag=<tag> --build-only`).
import { chromium, type Page } from 'playwright-core';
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
const PORT = Number(arg('port') ?? 3671);
const FEEL = arg('feel') ?? '';
const SZ = ((arg('sizes') ?? 'phone,side,desk').split(',')) as SizeId[];
const SHOTS = path.join(OUT, 'end'); fs.mkdirSync(SHOTS, { recursive: true });
/** scene → the page's own query (a game opened from a Venice court: the way back). */
const SCENES: Record<string, string> = { 'end-win': '', 'end-venice': '?from=venice&spot=court.ones', 'end-story': '', 'end-loss': '' };
const ONLY = (arg('only') ?? Object.keys(SCENES).join(',')).split(',').filter(Boolean);

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

/** The tray and (if open) the sheet: each button's words, id, box and font size; the tray's box; the card's box; what has focus. */
const READ = `(() => {
  const R = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  const btn = (el) => { const s = getComputedStyle(el); return { id: el.dataset.endFocus || null, kit: el.dataset.hudButton || null, label: (el.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 40), box: R(el.getBoundingClientRect()), px: Math.round(parseFloat(s.fontSize) * 10) / 10, bg: s.backgroundColor, color: s.color, focused: el.dataset.focused === 'true', ring: s.boxShadow !== 'none' && el.dataset.focused === 'true' }; };
  const foot = document.querySelector('[data-end-actions]'); const card = document.querySelector('[data-end-screen] [role=dialog]'); const sheet = document.querySelector('[data-end-more-layer] [role=dialog]');
  return { vw: innerWidth, vh: innerHeight, reveal: document.querySelector('[data-end-screen]')?.getAttribute('data-reveal') ?? null,
    card: card ? R(card.getBoundingClientRect()) : null, tray: foot ? R(foot.getBoundingClientRect()) : null, trayShare: foot ? Math.round(foot.getBoundingClientRect().height / innerHeight * 1000) / 10 : null,
    trayButtons: foot ? [...foot.querySelectorAll('button')].map(btn) : [], sheet: sheet ? R(sheet.getBoundingClientRect()) : null, sheetButtons: sheet ? [...sheet.querySelectorAll('button')].map(btn) : [],
    focus: document.querySelector('[data-end-screen] [data-focused="true"]')?.getAttribute('data-end-focus') ?? null, active: document.activeElement?.getAttribute?.('data-end-focus') ?? null,
    log: document.querySelector('[data-fixture-log]')?.textContent ?? null };
})()`;
const focusOf = (page: Page) => page.evaluate(() => ({ focus: [...document.querySelectorAll('[data-end-screen] [data-focused="true"]')].map((e) => e.getAttribute('data-end-focus')).join('+') || null, more: !!document.querySelector('[data-end-more-layer]'), log: document.querySelector('[data-fixture-log]')?.textContent ?? null }));

const outFile = path.join(OUT, `end-${TAG}.json`);
const results: Record<string, unknown> = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const size of SZ) for (const scene of ONLY) {
  const id = `${size}-${scene}`;
  const ctx = await browser.newContext(SIZES[size]);
  const page = await ctx.newPage();
  // a stand-in pad the probe presses: the card reads navigator.getGamepads every frame
  await page.addInitScript(`window.__PAD = { index: 0, buttons: Array.from({ length: 17 }, function () { return { pressed: false }; }), axes: [0, 0, 0, 0] };
    Object.defineProperty(navigator, 'getGamepads', { value: function () { return [window.__PAD]; }, configurable: true });`);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const tap = async (sel: string): Promise<boolean> => {
    const bb = await page.locator(sel).first().boundingBox({ timeout: 4000 }).catch(() => null); if (!bb) return false;
    const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
    if (SIZES[size].hasTouch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    return true;
  };
  const shot = (state: string) => page.screenshot({ path: path.join(SHOTS, `${TAG}-${id}-${state}.jpg`), type: 'jpeg', quality: 88, timeout: 120000 });
  const padPress = async (i: number) => { await page.evaluate((n) => { (window as any).__PAD.buttons[n] = { pressed: true }; }, i); await page.waitForTimeout(120); await page.evaluate((n) => { (window as any).__PAD.buttons[n] = { pressed: false }; }, i); await page.waitForTimeout(180); };
  try {
    const fixture = scene === 'end-venice' ? 'end-win' : scene;
    await page.goto(`${base}${SCENES[scene] ?? ''}#${fixture}${FEEL ? `?feel=${FEEL}` : ''}`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 90000 });
    await page.waitForSelector('[data-end-screen][data-reveal="done"]', { timeout: 60000 });
    await page.waitForTimeout(900);
    const row: Record<string, unknown> = { tray: await page.evaluate(READ) };
    await shot('tray');
    const hasMore = await page.locator('[data-end-focus="more"]').count();
    if (hasMore) {
      // 1. touch (or the mouse): open More, shoot it, close it on the dark around the card
      row.opened = await tap('[data-end-focus="more"]'); await page.waitForTimeout(500);
      row.more = await page.evaluate(READ); await shot('more');
      if (SIZES[size].hasTouch) await page.touchscreen.tap(6, 6); else await page.mouse.click(6, 6);
      await page.waitForTimeout(400);
      row.closedByScrim = await focusOf(page);
      // 2. the keyboard: walk the tray to More, in, down to the end, out with Escape, in again, Close with Enter
      const keys: unknown[] = [];
      const key = async (k: string) => { await page.keyboard.press(k); await page.waitForTimeout(260); keys.push({ key: k, ...(await focusOf(page)) }); };
      for (let i = 0; i < 4; i++) await key('ArrowUp');          // to the top of the card's grid, wherever the focus was
      for (let i = 0; i < 6; i++) await key('ArrowLeft');
      for (let i = 0; i < 8 && (await focusOf(page)).focus !== 'primary'; i++) await key('ArrowDown');
      for (let i = 0; i < 4 && (await focusOf(page)).focus !== 'modes'; i++) await key('ArrowDown');
      for (let i = 0; i < 6 && (await focusOf(page)).focus !== 'more'; i++) await key('ArrowRight');
      await key('Enter');
      for (let i = 0; i < 6; i++) await key('ArrowDown');
      await key('Escape');
      await key('Enter');
      for (let i = 0; i < 6; i++) await key('ArrowDown');
      await key('Enter');                                        // Close
      await key('ArrowLeft');
      row.keys = keys;
      // 3. the pad: A opens More from the More button, d-pad down walks it, B closes it; B again leaves the card
      const pad: unknown[] = [];
      const press = async (name: string, i: number) => { await padPress(i); pad.push({ pad: name, ...(await focusOf(page)) }); };
      for (let i = 0; i < 3 && (await focusOf(page)).focus !== 'more'; i++) await press('right', 15);
      await press('A', 0);
      await press('down', 13); await press('down', 13); await press('up', 12);
      await shot('more-pad');
      await press('B', 1);
      await press('left', 14);
      await press('up', 12);
      row.pad = pad;
      await shot('after-nav');
    }
    row.errors = errors.slice(0, 3);
    results[id] = row; fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
    const t = row.tray as { trayShare: number; trayButtons: { box: number[] }[] };
    console.log(id, 'ok', 'tray', `${t.trayShare}% of the height`, 'shortest button', Math.min(...t.trayButtons.map((b) => b.box[3])), 'px', errors.length ? `ERRORS ${errors[0]}` : '');
  } catch (e) { results[id] = { error: String(e).slice(0, 300) }; fs.writeFileSync(outFile, JSON.stringify(results, null, 1)); console.log(id, 'FAILED', String(e).slice(0, 200)); }
  await ctx.close().catch(() => {});
}
await browser.close().catch(() => {});
stop();
console.log('done');
process.exit(0);
